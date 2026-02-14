import type { IHttp, IHttpRequest, IHttpResponse } from '@rocket.chat/apps-engine/definition/accessors';
import type { ISettingRead } from '@rocket.chat/apps-engine/definition/accessors/ISettingRead';
import type { IUser } from '@rocket.chat/apps-engine/definition/users';
import { SETTING_IDS, type JiraAuthType } from '../settings/Settings';

export interface JiraConfig {
    baseUrl: string;
    apiPath: string;
    authType: JiraAuthType;
    basicUsername?: string;
    basicToken?: string;
    bearerToken?: string;
    projectKey: string;
    issueType: string;
}

export interface JiraCreateIssueInput {
    summary: string;
    description?: string;
    labels?: string[];
    priority?: string;
    assignToMe?: boolean;
}

export interface JiraCreatedIssue {
    key: string;
    self?: string;
    browseUrl?: string;
}

type JiraUserRef = { accountId?: string; name?: string };

function normalizeBaseUrl(url: string): string {
    return url.replace(/\/+$/, '');
}

function normalizeApiPath(path: string): string {
    if (!path.startsWith('/')) {
        return `/${path}`;
    }
    return path.replace(/\/+$/, '');
}

function isApiV3(apiPath: string): boolean {
    return /\/rest\/api\/3$/.test(apiPath);
}

function toAdf(text: string): object {
    return {
        type: 'doc',
        version: 1,
        content: [
            {
                type: 'paragraph',
                content: [{ type: 'text', text }],
            },
        ],
    };
}

export async function readJiraConfig(settings: ISettingRead): Promise<JiraConfig> {
    const baseUrl = String(await settings.getValueById(SETTING_IDS.JIRA_BASE_URL) || '').trim();
    const apiPath = String(await settings.getValueById(SETTING_IDS.JIRA_API_PATH) || '').trim() || '/rest/api/2';
    const authType = (await settings.getValueById(SETTING_IDS.JIRA_AUTH_TYPE)) as JiraAuthType;
    const basicUsername = String(await settings.getValueById(SETTING_IDS.JIRA_BASIC_USERNAME) || '').trim();
    const basicToken = String(await settings.getValueById(SETTING_IDS.JIRA_BASIC_TOKEN) || '').trim();
    const bearerToken = String(await settings.getValueById(SETTING_IDS.JIRA_BEARER_TOKEN) || '').trim();
    const projectKey = String(await settings.getValueById(SETTING_IDS.JIRA_PROJECT_KEY) || '').trim();
    const issueType = String(await settings.getValueById(SETTING_IDS.JIRA_ISSUE_TYPE) || '').trim() || 'Task';

    if (!baseUrl) {
        throw new Error('Jira Base URL is not configured');
    }
    if (!projectKey) {
        throw new Error('Default Jira Project Key is not configured');
    }

    if (authType === 'basic') {
        if (!basicUsername || !basicToken) {
            throw new Error('Jira Basic auth is selected but username/token is missing');
        }
    } else if (authType === 'bearer') {
        if (!bearerToken) {
            throw new Error('Jira Bearer auth is selected but token is missing');
        }
    } else {
        throw new Error(`Unsupported Jira auth type: ${String(authType)}`);
    }

    return {
        baseUrl: normalizeBaseUrl(baseUrl),
        apiPath: normalizeApiPath(apiPath),
        authType,
        basicUsername,
        basicToken,
        bearerToken,
        projectKey,
        issueType,
    };
}

export class JiraClient {
    constructor(private readonly http: IHttp, private readonly config: JiraConfig) {}

    private buildHeaders(): Record<string, string> {
        const headers: Record<string, string> = {
            Accept: 'application/json',
            'Content-Type': 'application/json',
        };

        if (this.config.authType === 'basic') {
            const raw = `${this.config.basicUsername}:${this.config.basicToken}`;
            headers.Authorization = `Basic ${Buffer.from(raw, 'utf8').toString('base64')}`;
        } else {
            headers.Authorization = `Bearer ${this.config.bearerToken}`;
        }

        return headers;
    }

    private url(path: string): string {
        return `${this.config.baseUrl}${this.config.apiPath}${path}`;
    }

    private withHeaders(options?: IHttpRequest): IHttpRequest {
        return {
            ...(options || {}),
            headers: {
                ...this.buildHeaders(),
                ...((options && options.headers) || {}),
            },
        };
    }

    private async findAssignableUserByQuery(projectKey: string, query: string): Promise<JiraUserRef | null> {
        // Jira Cloud: /user/search?query=...
        // Jira Server/DC: might support /user/search?query=... or older /user/search?username=...
        const tryUrls = [
            this.url(`/user/assignable/search?project=${encodeURIComponent(projectKey)}&query=${encodeURIComponent(query)}`),
            this.url(`/user/search?query=${encodeURIComponent(query)}`),
            this.url(`/user/search?username=${encodeURIComponent(query)}`),
        ];

        for (const u of tryUrls) {
            const res = await this.http.get(u, this.withHeaders());
            if (res.statusCode >= 200 && res.statusCode < 300 && Array.isArray(res.data) && res.data.length) {
                const user = res.data[0] as any;
                return { accountId: user.accountId, name: user.name };
            }
        }

        return null;
    }

    private getUserQueryFromRocketChatUser(user: IUser): string | null {
        const emails = (user.emails || []).map((e) => e.address).filter(Boolean);
        if (emails.length) {
            return emails[0];
        }
        return user.username || null;
    }

    public async createIssue(input: JiraCreateIssueInput, rcUserForAssign?: IUser): Promise<JiraCreatedIssue> {
        const payload: any = {
            fields: {
                project: { key: this.config.projectKey },
                issuetype: { name: this.config.issueType },
                summary: input.summary,
            },
        };

        if (input.description && input.description.trim()) {
            payload.fields.description = isApiV3(this.config.apiPath) ? toAdf(input.description) : input.description;
        }

        if (input.labels && input.labels.length) {
            payload.fields.labels = input.labels;
        }

        if (input.priority && input.priority.trim()) {
            payload.fields.priority = { name: input.priority.trim() };
        }

        if (input.assignToMe && rcUserForAssign) {
            const query = this.getUserQueryFromRocketChatUser(rcUserForAssign);
            if (query) {
                const jiraUser = await this.findAssignableUserByQuery(this.config.projectKey, query);
                if (jiraUser) {
                    if (isApiV3(this.config.apiPath)) {
                        if (jiraUser.accountId) {
                            payload.fields.assignee = { accountId: jiraUser.accountId };
                        }
                    } else {
                        if (jiraUser.name) {
                            payload.fields.assignee = { name: jiraUser.name };
                        }
                    }
                }
            }
        }

        const res = await this.http.post(this.url('/issue'), this.withHeaders({ data: payload }));

        if (res.statusCode < 200 || res.statusCode >= 300) {
            const details = typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
            throw new Error(`Jira create issue failed: HTTP ${res.statusCode} ${details}`);
        }

        const key = (res.data as any)?.key as string;
        const self = (res.data as any)?.self as string | undefined;
        const browseUrl = key ? `${this.config.baseUrl}/browse/${key}` : undefined;

        if (!key) {
            throw new Error('Jira did not return issue key');
        }

        return { key, self, browseUrl };
    }
}


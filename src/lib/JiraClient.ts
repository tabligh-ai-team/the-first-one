import { IHttp } from '@rocket.chat/apps-engine/definition/accessors';
import { JiraConfig, JiraIssueCreated, JiraIssueInput } from '../types';

const trimTrailingSlash = (value: string): string => value.replace(/\/+$/, '');
const trimLeadingSlash = (value: string): string => value.replace(/^\/+/, '');

const safeJsonParse = (content: string): unknown => {
    try {
        return JSON.parse(content);
    } catch {
        return undefined;
    }
};

export class JiraClient {
    public async createIssue(http: IHttp, config: JiraConfig, input: JiraIssueInput): Promise<JiraIssueCreated> {
        const url = `${trimTrailingSlash(config.baseUrl)}/${trimLeadingSlash(config.apiPath)}`;
        const authHeader = `Basic ${Buffer.from(`${config.username}:${config.token}`).toString('base64')}`;

        const fields: Record<string, unknown> = {
            project: { key: input.projectKey },
            summary: input.summary,
            issuetype: { name: input.issueType },
            description: input.description ?? input.summary,
        };

        if (input.priority) {
            fields.priority = { name: input.priority };
        }

        if (input.assignee) {
            fields.assignee = { [config.assigneeField]: input.assignee };
        }

        const response = await http.post(url, {
            headers: {
                Authorization: authHeader,
                Accept: 'application/json',
                'Content-Type': 'application/json',
            },
            data: { fields },
            timeout: config.timeoutMs,
            rejectUnauthorized: config.verifyTls,
        });

        if (response.statusCode < 200 || response.statusCode > 299) {
            throw new Error(`Jira create issue failed (${response.statusCode}): ${this.extractError(response.data, response.content)}`);
        }

        const payload = typeof response.data === 'object' && response.data !== null
            ? response.data as Record<string, unknown>
            : safeJsonParse(response.content ?? '') as Record<string, unknown> | undefined;

        const issueKey = payload?.key;
        if (typeof issueKey !== 'string' || issueKey.length === 0) {
            throw new Error('Jira response missing issue key.');
        }

        return {
            key: issueKey,
            url: `${trimTrailingSlash(config.baseUrl)}/browse/${issueKey}`,
        };
    }

    private extractError(data: unknown, content?: string): string {
        if (data && typeof data === 'object') {
            const asObj = data as Record<string, unknown>;

            const errors = asObj.errors;
            if (errors && typeof errors === 'object') {
                const items = Object.entries(errors as Record<string, unknown>)
                    .map(([field, message]) => `${field}: ${String(message)}`);

                if (items.length > 0) {
                    return items.join(', ');
                }
            }

            const errorMessages = asObj.errorMessages;
            if (Array.isArray(errorMessages) && errorMessages.length > 0) {
                return errorMessages.map((item) => String(item)).join(', ');
            }
        }

        if (content && content.length > 0) {
            return content;
        }

        return 'Unknown Jira API error';
    }
}

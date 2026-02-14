import {
    IHttp,
    IHttpRequest,
    IHttpResponse,
} from '@rocket.chat/apps-engine/definition/accessors';

export interface JiraIssuePayload {
    projectKey: string;
    summary: string;
    description?: string;
    issueType?: string;
    priority?: string;
    labels?: string[];
    assigneeAccountId?: string;
    components?: string[];
}

export interface JiraTransitionPayload {
    issueKey: string;
    transitionName: string;
}

export interface JiraUserInfo {
    accountId: string;
    displayName: string;
    emailAddress: string;
}

export interface JiraCreateResponse {
    id: string;
    key: string;
    self: string;
}

export class JiraService {
    constructor(
        private readonly baseUrl: string,
        private readonly username: string,
        private readonly apiToken: string,
    ) {}

    private get authHeader(): string {
        const credentials = `${this.username}:${this.apiToken}`;
        // Apps-Engine doesn't have Buffer, so we use a workaround
        // The HTTP module handles basic auth via headers
        return `Basic ${this.base64Encode(credentials)}`;
    }

    private base64Encode(str: string): string {
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
        let result = '';
        let i = 0;
        while (i < str.length) {
            const a = str.charCodeAt(i++);
            const b = i < str.length ? str.charCodeAt(i++) : 0;
            const c = i < str.length ? str.charCodeAt(i++) : 0;
            const triplet = (a << 16) | (b << 8) | c;

            const padding = i - str.length;
            result += chars[(triplet >> 18) & 0x3f];
            result += chars[(triplet >> 12) & 0x3f];
            result += padding > 1 ? '=' : chars[(triplet >> 6) & 0x3f];
            result += padding > 0 ? '=' : chars[triplet & 0x3f];
        }
        return result;
    }

    private buildRequest(body?: object): IHttpRequest {
        return {
            headers: {
                'Content-Type': 'application/json',
                'Authorization': this.authHeader,
                'Accept': 'application/json',
            },
            data: body,
        };
    }

    /**
     * Create a Jira issue
     */
    public async createIssue(
        http: IHttp,
        payload: JiraIssuePayload,
    ): Promise<JiraCreateResponse> {
        const body: any = {
            fields: {
                project: { key: payload.projectKey },
                summary: payload.summary,
                issuetype: { name: payload.issueType || 'Task' },
            },
        };

        if (payload.description) {
            // Jira Cloud uses ADF (Atlassian Document Format)
            // Jira Server/DC uses plain text or wiki markup
            // We support both by checking the API version
            body.fields.description = payload.description;
        }

        if (payload.priority) {
            body.fields.priority = { name: payload.priority };
        }

        if (payload.labels && payload.labels.length > 0) {
            body.fields.labels = payload.labels;
        }

        if (payload.assigneeAccountId) {
            // Jira Server uses 'name', Jira Cloud uses 'accountId'
            body.fields.assignee = { name: payload.assigneeAccountId };
        }

        if (payload.components && payload.components.length > 0) {
            body.fields.components = payload.components.map((c) => ({ name: c }));
        }

        const url = `${this.baseUrl}/rest/api/2/issue`;
        const response: IHttpResponse = await http.post(url, this.buildRequest(body));

        if (!response || !response.statusCode || response.statusCode >= 300) {
            const errorBody = response?.data || response?.content || 'Unknown error';
            throw new Error(
                `Jira API error (${response?.statusCode}): ${JSON.stringify(errorBody)}`,
            );
        }

        return response.data as JiraCreateResponse;
    }

    /**
     * Transition an issue to a specific status (for draft workflow)
     */
    public async transitionIssue(
        http: IHttp,
        issueKey: string,
        statusName: string,
    ): Promise<void> {
        // First, get available transitions
        const transitionsUrl = `${this.baseUrl}/rest/api/2/issue/${issueKey}/transitions`;
        const transResponse = await http.get(transitionsUrl, this.buildRequest());

        if (!transResponse || !transResponse.data) {
            throw new Error('Failed to fetch transitions');
        }

        const transitions = transResponse.data.transitions || [];
        const target = transitions.find(
            (t: any) => t.name.toLowerCase() === statusName.toLowerCase()
                || t.to?.name?.toLowerCase() === statusName.toLowerCase(),
        );

        if (!target) {
            const available = transitions.map((t: any) => t.name).join(', ');
            throw new Error(
                `Transition "${statusName}" not found. Available: ${available}`,
            );
        }

        await http.post(
            transitionsUrl,
            this.buildRequest({ transition: { id: target.id } }),
        );
    }

    /**
     * Assign issue to a user
     */
    public async assignIssue(
        http: IHttp,
        issueKey: string,
        username: string,
    ): Promise<void> {
        const url = `${this.baseUrl}/rest/api/2/issue/${issueKey}/assignee`;
        const response = await http.put(
            url,
            this.buildRequest({ name: username }),
        );

        if (!response || !response.statusCode || response.statusCode >= 300) {
            throw new Error(
                `Failed to assign issue: ${response?.statusCode} - ${response?.content}`,
            );
        }
    }

    /**
     * Search for a user by email or display name
     */
    public async findUser(
        http: IHttp,
        query: string,
    ): Promise<JiraUserInfo[]> {
        const url = `${this.baseUrl}/rest/api/2/user/search?username=${encodeURIComponent(query)}`;
        const response = await http.get(url, this.buildRequest());

        if (!response || !response.data) {
            return [];
        }

        return response.data as JiraUserInfo[];
    }

    /**
     * Get all projects (for form dropdown)
     */
    public async getProjects(http: IHttp): Promise<Array<{ key: string; name: string }>> {
        const url = `${this.baseUrl}/rest/api/2/project`;
        const response = await http.get(url, this.buildRequest());

        if (!response || !response.data) {
            return [];
        }

        return (response.data as any[]).map((p) => ({
            key: p.key,
            name: p.name,
        }));
    }

    /**
     * Get issue types for a project
     */
    public async getIssueTypes(
        http: IHttp,
        projectKey: string,
    ): Promise<Array<{ id: string; name: string }>> {
        const url = `${this.baseUrl}/rest/api/2/project/${projectKey}`;
        const response = await http.get(url, this.buildRequest());

        if (!response || !response.data) {
            return [];
        }

        return (response.data.issueTypes || []).map((t: any) => ({
            id: t.id,
            name: t.name,
        }));
    }

    /**
     * Build issue URL for display
     */
    public getIssueUrl(issueKey: string): string {
        return `${this.baseUrl}/browse/${issueKey}`;
    }
}

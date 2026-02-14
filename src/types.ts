export type JiraAssigneeField = 'accountId' | 'name';

export interface JiraConfig {
    baseUrl: string;
    apiPath: string;
    username: string;
    token: string;
    defaultProject: string;
    defaultIssueType: string;
    defaultPriority?: string;
    assigneeField: JiraAssigneeField;
    userMap: Record<string, string>;
    timeoutMs: number;
    verifyTls: boolean;
}

export interface JiraIssueInput {
    projectKey: string;
    issueType: string;
    summary: string;
    description?: string;
    priority?: string;
    assignee?: string;
}

export interface JiraIssueCreated {
    key: string;
    url: string;
}

export interface JiraDraft {
    projectKey: string;
    issueType: string;
    summary: string;
    description?: string;
    priority?: string;
    selfAssign: boolean;
    updatedAt: string;
}

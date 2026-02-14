import { IConfigurationExtend } from '@rocket.chat/apps-engine/definition/accessors';
import { SettingType } from '@rocket.chat/apps-engine/definition/settings';

export enum SettingId {
    JiraBaseUrl = 'jira_base_url',
    JiraApiPath = 'jira_api_path',
    JiraUsername = 'jira_username',
    JiraToken = 'jira_token',
    JiraDefaultProject = 'jira_default_project',
    JiraDefaultIssueType = 'jira_default_issue_type',
    JiraDefaultPriority = 'jira_default_priority',
    JiraAssigneeField = 'jira_assignee_field',
    JiraUserMapJson = 'jira_user_map_json',
    JiraTimeoutMs = 'jira_timeout_ms',
    JiraVerifyTls = 'jira_verify_tls',
}

export const registerSettings = async (configuration: IConfigurationExtend): Promise<void> => {
    await configuration.settings.provideSetting({
        id: SettingId.JiraBaseUrl,
        type: SettingType.STRING,
        packageValue: 'http://jira:8080',
        required: true,
        public: false,
        i18nLabel: 'Jira Base URL',
        i18nDescription: 'Base URL of internal Jira server (without trailing slash).',
    });

    await configuration.settings.provideSetting({
        id: SettingId.JiraApiPath,
        type: SettingType.STRING,
        packageValue: '/rest/api/2/issue',
        required: true,
        public: false,
        i18nLabel: 'Jira Create Issue API Path',
        i18nDescription: 'Jira endpoint path for creating issues.',
    });

    await configuration.settings.provideSetting({
        id: SettingId.JiraUsername,
        type: SettingType.STRING,
        packageValue: '',
        required: true,
        public: false,
        i18nLabel: 'Jira API Username',
        i18nDescription: 'Jira username/email used for API authentication.',
    });

    await configuration.settings.provideSetting({
        id: SettingId.JiraToken,
        type: SettingType.PASSWORD,
        packageValue: '',
        required: true,
        public: false,
        i18nLabel: 'Jira API Token / Password',
        i18nDescription: 'Token or password used for Jira API basic auth.',
    });

    await configuration.settings.provideSetting({
        id: SettingId.JiraDefaultProject,
        type: SettingType.STRING,
        packageValue: 'OPS',
        required: true,
        public: false,
        i18nLabel: 'Default Jira Project Key',
        i18nDescription: 'Default project key used by /jira quick and drafts.',
    });

    await configuration.settings.provideSetting({
        id: SettingId.JiraDefaultIssueType,
        type: SettingType.STRING,
        packageValue: 'Task',
        required: true,
        public: false,
        i18nLabel: 'Default Jira Issue Type',
        i18nDescription: 'Default issue type for automatic issue creation.',
    });

    await configuration.settings.provideSetting({
        id: SettingId.JiraDefaultPriority,
        type: SettingType.STRING,
        packageValue: '',
        required: false,
        public: false,
        i18nLabel: 'Default Jira Priority',
        i18nDescription: 'Optional default priority (e.g. Medium, High).',
    });

    await configuration.settings.provideSetting({
        id: SettingId.JiraAssigneeField,
        type: SettingType.SELECT,
        packageValue: 'accountId',
        required: true,
        public: false,
        values: [
            { key: 'accountId', i18nLabel: 'accountId' },
            { key: 'name', i18nLabel: 'name' },
        ],
        i18nLabel: 'Jira assignee field key',
        i18nDescription: 'Use accountId for modern Jira, name for legacy server setups.',
    });

    await configuration.settings.provideSetting({
        id: SettingId.JiraUserMapJson,
        type: SettingType.STRING,
        packageValue: '{}',
        required: false,
        public: false,
        multiline: true,
        i18nLabel: 'Rocket.Chat username -> Jira assignee map (JSON)',
        i18nDescription: 'Example: {\"ali\":\"5f8a123...\",\"sara\":\"jira.sara\"}',
    });

    await configuration.settings.provideSetting({
        id: SettingId.JiraTimeoutMs,
        type: SettingType.NUMBER,
        packageValue: 10000,
        required: true,
        public: false,
        i18nLabel: 'Jira HTTP timeout (ms)',
        i18nDescription: 'HTTP timeout to prevent hanging slash commands.',
    });

    await configuration.settings.provideSetting({
        id: SettingId.JiraVerifyTls,
        type: SettingType.BOOLEAN,
        packageValue: true,
        required: true,
        public: false,
        i18nLabel: 'Verify Jira TLS certificate',
        i18nDescription: 'Disable only for internal test environments with self-signed certs.',
    });
};

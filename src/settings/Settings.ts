import {
    SettingType,
    type ISetting,
} from '@rocket.chat/apps-engine/definition/settings';

export const SETTING_IDS = {
    JIRA_BASE_URL: 'jira_base_url',
    JIRA_API_PATH: 'jira_api_path',
    JIRA_AUTH_TYPE: 'jira_auth_type',
    JIRA_BASIC_USERNAME: 'jira_basic_username',
    JIRA_BASIC_TOKEN: 'jira_basic_token',
    JIRA_BEARER_TOKEN: 'jira_bearer_token',
    JIRA_PROJECT_KEY: 'jira_project_key',
    JIRA_ISSUE_TYPE: 'jira_issue_type',
    JIRA_DEFAULT_ASSIGN_MODE: 'jira_default_assign_mode',
} as const;

export type JiraAuthType = 'basic' | 'bearer';
export type JiraDefaultAssignMode = 'none' | 'me';

export function getAppSettings(): Array<ISetting> {
    return [
        {
            id: SETTING_IDS.JIRA_BASE_URL,
            type: SettingType.STRING,
            packageValue: '',
            required: true,
            public: false,
            i18nLabel: 'Jira Base URL',
            i18nDescription: 'مثال: http://jira:8080 یا https://jira.company.local',
        },
        {
            id: SETTING_IDS.JIRA_API_PATH,
            type: SettingType.STRING,
            packageValue: '/rest/api/2',
            required: true,
            public: false,
            i18nLabel: 'Jira API Path',
            i18nDescription: 'برای Jira Server معمولاً /rest/api/2 و برای Cloud معمولاً /rest/api/3',
        },
        {
            id: SETTING_IDS.JIRA_AUTH_TYPE,
            type: SettingType.SELECT,
            packageValue: 'basic',
            required: true,
            public: false,
            i18nLabel: 'Jira Auth Type',
            i18nDescription: 'Basic = username:token ، Bearer = PAT',
            values: [
                { key: 'basic', i18nLabel: 'Basic' },
                { key: 'bearer', i18nLabel: 'Bearer' },
            ],
        },
        {
            id: SETTING_IDS.JIRA_BASIC_USERNAME,
            type: SettingType.STRING,
            packageValue: '',
            required: false,
            public: false,
            i18nLabel: 'Jira Basic Username',
            i18nDescription: 'برای Basic auth (اکانت سرویس/شخصی)',
        },
        {
            id: SETTING_IDS.JIRA_BASIC_TOKEN,
            type: SettingType.PASSWORD,
            packageValue: '',
            required: false,
            public: false,
            i18nLabel: 'Jira Basic Token/Password',
            i18nDescription: 'API Token (ترجیحاً) یا پسورد',
        },
        {
            id: SETTING_IDS.JIRA_BEARER_TOKEN,
            type: SettingType.PASSWORD,
            packageValue: '',
            required: false,
            public: false,
            i18nLabel: 'Jira Bearer Token',
            i18nDescription: 'Personal Access Token (PAT) برای Jira DC/Server',
        },
        {
            id: SETTING_IDS.JIRA_PROJECT_KEY,
            type: SettingType.STRING,
            packageValue: '',
            required: true,
            public: false,
            i18nLabel: 'Default Jira Project Key',
            i18nDescription: 'مثال: OPS',
        },
        {
            id: SETTING_IDS.JIRA_ISSUE_TYPE,
            type: SettingType.STRING,
            packageValue: 'Task',
            required: true,
            public: false,
            i18nLabel: 'Default Issue Type',
            i18nDescription: 'مثال: Task / Bug / Story',
        },
        {
            id: SETTING_IDS.JIRA_DEFAULT_ASSIGN_MODE,
            type: SettingType.SELECT,
            packageValue: 'none',
            required: true,
            public: false,
            i18nLabel: 'Default assign mode',
            i18nDescription: 'رفتار پیش‌فرض برای /jira <summary>',
            values: [
                { key: 'none', i18nLabel: 'Unassigned' },
                { key: 'me', i18nLabel: 'Assign to me' },
            ],
        },
    ];
}


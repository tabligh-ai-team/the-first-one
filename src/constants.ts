export const COMMAND_USAGE = [
    '*Jira bridge commands*',
    '`/jira quick <summary>` → create issue with defaults',
    '`/jira form` → open modal form and submit',
    '`/jira draft save <summary> | <description>` → save draft',
    '`/jira draft send` → create issue from draft',
    '`/jira draft clear` → delete your draft',
    '`/jira mine <summary>` → create issue and assign to yourself',
].join('\n');

export const MODAL_ID = 'jira-create-modal-v1';

export const BLOCK_ID_PROJECT = 'jira_project';
export const BLOCK_ID_ISSUE_TYPE = 'jira_issue_type';
export const BLOCK_ID_SUMMARY = 'jira_summary';
export const BLOCK_ID_DESCRIPTION = 'jira_description';
export const BLOCK_ID_PRIORITY = 'jira_priority';

export const INPUT_ACTION_ID = 'value';
export const DRAFT_ASSOC_KEY = 'jira-draft-v1';

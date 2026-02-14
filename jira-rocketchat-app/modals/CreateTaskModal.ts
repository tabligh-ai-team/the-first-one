import {
    IModify,
    IRead,
    IHttp,
} from '@rocket.chat/apps-engine/definition/accessors';
import {
    IUIKitModalViewParam,
} from '@rocket.chat/apps-engine/definition/uikit/UIKitInteractionResponder';
import {
    BlockElementType,
    ButtonStyle,
    TextObjectType,
} from '@rocket.chat/apps-engine/definition/uikit';

export const MODAL_ID = 'jira-create-task-modal';

export const BLOCK_IDS = {
    PROJECT: 'project_key',
    SUMMARY: 'summary',
    DESCRIPTION: 'description',
    ISSUE_TYPE: 'issue_type',
    PRIORITY: 'priority',
    LABELS: 'labels',
    ASSIGNEE: 'assignee',
    COMPONENTS: 'components',
    AS_DRAFT: 'as_draft',
};

export const ACTION_IDS = {
    PROJECT: 'action_project_key',
    SUMMARY: 'action_summary',
    DESCRIPTION: 'action_description',
    ISSUE_TYPE: 'action_issue_type',
    PRIORITY: 'action_priority',
    LABELS: 'action_labels',
    ASSIGNEE: 'action_assignee',
    COMPONENTS: 'action_components',
    AS_DRAFT: 'action_as_draft',
};

export function buildCreateTaskModal(options: {
    defaultProject?: string;
    prefillSummary?: string;
    triggerId: string;
    projects?: Array<{ key: string; name: string }>;
}): IUIKitModalViewParam {
    const projectOptions = (options.projects || []).map((p) => ({
        text: { type: TextObjectType.PLAINTEXT as const, text: `${p.key} - ${p.name}` },
        value: p.key,
    }));

    const priorityOptions = [
        { text: { type: TextObjectType.PLAINTEXT as const, text: 'Highest' }, value: 'Highest' },
        { text: { type: TextObjectType.PLAINTEXT as const, text: 'High' }, value: 'High' },
        { text: { type: TextObjectType.PLAINTEXT as const, text: 'Medium' }, value: 'Medium' },
        { text: { type: TextObjectType.PLAINTEXT as const, text: 'Low' }, value: 'Low' },
        { text: { type: TextObjectType.PLAINTEXT as const, text: 'Lowest' }, value: 'Lowest' },
    ];

    const issueTypeOptions = [
        { text: { type: TextObjectType.PLAINTEXT as const, text: 'Task' }, value: 'Task' },
        { text: { type: TextObjectType.PLAINTEXT as const, text: 'Bug' }, value: 'Bug' },
        { text: { type: TextObjectType.PLAINTEXT as const, text: 'Story' }, value: 'Story' },
        { text: { type: TextObjectType.PLAINTEXT as const, text: 'Epic' }, value: 'Epic' },
        { text: { type: TextObjectType.PLAINTEXT as const, text: 'Sub-task' }, value: 'Sub-task' },
    ];

    const blocks: any[] = [
        // Project selector
        {
            type: 'input',
            blockId: BLOCK_IDS.PROJECT,
            label: {
                type: TextObjectType.PLAINTEXT,
                text: 'Project',
            },
            element: {
                type: 'static_select',
                actionId: ACTION_IDS.PROJECT,
                placeholder: {
                    type: TextObjectType.PLAINTEXT,
                    text: 'Select project...',
                },
                options: projectOptions,
                ...(options.defaultProject
                    ? {
                        initialValue: options.defaultProject,
                    }
                    : {}),
            },
        },
        // Issue type
        {
            type: 'input',
            blockId: BLOCK_IDS.ISSUE_TYPE,
            label: {
                type: TextObjectType.PLAINTEXT,
                text: 'Issue Type',
            },
            element: {
                type: 'static_select',
                actionId: ACTION_IDS.ISSUE_TYPE,
                placeholder: {
                    type: TextObjectType.PLAINTEXT,
                    text: 'Select issue type...',
                },
                options: issueTypeOptions,
                initialValue: 'Task',
            },
        },
        // Summary
        {
            type: 'input',
            blockId: BLOCK_IDS.SUMMARY,
            label: {
                type: TextObjectType.PLAINTEXT,
                text: 'Summary',
            },
            element: {
                type: 'plain_text_input',
                actionId: ACTION_IDS.SUMMARY,
                placeholder: {
                    type: TextObjectType.PLAINTEXT,
                    text: 'Task summary...',
                },
                ...(options.prefillSummary
                    ? { initialValue: options.prefillSummary }
                    : {}),
            },
        },
        // Description
        {
            type: 'input',
            blockId: BLOCK_IDS.DESCRIPTION,
            optional: true,
            label: {
                type: TextObjectType.PLAINTEXT,
                text: 'Description',
            },
            element: {
                type: 'plain_text_input',
                actionId: ACTION_IDS.DESCRIPTION,
                multiline: true,
                placeholder: {
                    type: TextObjectType.PLAINTEXT,
                    text: 'Detailed description...',
                },
            },
        },
        // Priority
        {
            type: 'input',
            blockId: BLOCK_IDS.PRIORITY,
            optional: true,
            label: {
                type: TextObjectType.PLAINTEXT,
                text: 'Priority',
            },
            element: {
                type: 'static_select',
                actionId: ACTION_IDS.PRIORITY,
                placeholder: {
                    type: TextObjectType.PLAINTEXT,
                    text: 'Select priority...',
                },
                options: priorityOptions,
                initialValue: 'Medium',
            },
        },
        // Labels
        {
            type: 'input',
            blockId: BLOCK_IDS.LABELS,
            optional: true,
            label: {
                type: TextObjectType.PLAINTEXT,
                text: 'Labels (comma-separated)',
            },
            element: {
                type: 'plain_text_input',
                actionId: ACTION_IDS.LABELS,
                placeholder: {
                    type: TextObjectType.PLAINTEXT,
                    text: 'bug, frontend, urgent',
                },
            },
        },
        // Assignee
        {
            type: 'input',
            blockId: BLOCK_IDS.ASSIGNEE,
            optional: true,
            label: {
                type: TextObjectType.PLAINTEXT,
                text: 'Assignee (Jira username)',
            },
            element: {
                type: 'plain_text_input',
                actionId: ACTION_IDS.ASSIGNEE,
                placeholder: {
                    type: TextObjectType.PLAINTEXT,
                    text: 'jira.username',
                },
            },
        },
        // Save as Draft checkbox
        {
            type: 'actions',
            blockId: BLOCK_IDS.AS_DRAFT,
            elements: [
                {
                    type: 'button',
                    actionId: ACTION_IDS.AS_DRAFT,
                    text: {
                        type: TextObjectType.PLAINTEXT,
                        text: 'Save as Draft',
                    },
                    value: 'false',
                    style: undefined,
                },
            ],
        },
    ];

    return {
        id: MODAL_ID,
        title: {
            type: TextObjectType.PLAINTEXT,
            text: 'Create Jira Task',
        },
        submit: {
            type: BlockElementType.BUTTON,
            actionId: 'submit_create_task',
            text: {
                type: TextObjectType.PLAINTEXT,
                text: 'Create Task',
            },
        } as any,
        close: {
            type: BlockElementType.BUTTON,
            actionId: 'close_create_task',
            text: {
                type: TextObjectType.PLAINTEXT,
                text: 'Cancel',
            },
        } as any,
        blocks,
    };
}

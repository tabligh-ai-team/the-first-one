import type { BlockBuilder } from '@rocket.chat/apps-engine/definition/uikit';
import { UIKitSurfaceType } from '@rocket.chat/apps-engine/definition/uikit';

export const MODAL_IDS = {
    CREATE: 'jira_create_issue_modal',
    DRAFT: 'jira_save_draft_modal',
} as const;

export const MODAL_BLOCKS = {
    SUMMARY_BLOCK: 'jira_summary_block',
    SUMMARY_ACTION: 'jira_summary',

    DESC_BLOCK: 'jira_desc_block',
    DESC_ACTION: 'jira_desc',

    LABELS_BLOCK: 'jira_labels_block',
    LABELS_ACTION: 'jira_labels',

    PRIORITY_BLOCK: 'jira_priority_block',
    PRIORITY_ACTION: 'jira_priority',

    ASSIGN_BLOCK: 'jira_assign_block',
    ASSIGN_ACTION: 'jira_assign',
} as const;

export type ModalMode = 'create' | 'draft';

export function buildJiraIssueModal(params: {
    blockBuilder: BlockBuilder;
    mode: ModalMode;
    defaultSummary?: string;
    projectKey: string;
    issueType: string;
}): { view: any } {
    const bb = params.blockBuilder;

    bb.addSectionBlock({
        text: bb.newMarkdownTextObject(`*Jira Issue*  \nProject: \`${params.projectKey}\`  \nType: \`${params.issueType}\``),
    });

    bb.addInputBlock({
        blockId: MODAL_BLOCKS.SUMMARY_BLOCK,
        label: bb.newPlainTextObject('Summary'),
        element: bb.newPlainTextInputElement({
            actionId: MODAL_BLOCKS.SUMMARY_ACTION,
            initialValue: params.defaultSummary || '',
            placeholder: bb.newPlainTextObject('مثال: Fix login redirect'),
        }),
        optional: false,
    });

    bb.addInputBlock({
        blockId: MODAL_BLOCKS.DESC_BLOCK,
        label: bb.newPlainTextObject('Description'),
        element: bb.newPlainTextInputElement({
            actionId: MODAL_BLOCKS.DESC_ACTION,
            multiline: true,
            placeholder: bb.newPlainTextObject('جزئیات/کانتکست/لینک‌ها...'),
        }),
        optional: true,
    });

    bb.addInputBlock({
        blockId: MODAL_BLOCKS.LABELS_BLOCK,
        label: bb.newPlainTextObject('Labels (comma-separated)'),
        element: bb.newPlainTextInputElement({
            actionId: MODAL_BLOCKS.LABELS_ACTION,
            placeholder: bb.newPlainTextObject('ops, incident, backend'),
        }),
        optional: true,
    });

    bb.addInputBlock({
        blockId: MODAL_BLOCKS.PRIORITY_BLOCK,
        label: bb.newPlainTextObject('Priority (optional)'),
        element: bb.newStaticSelectElement({
            actionId: MODAL_BLOCKS.PRIORITY_ACTION,
            placeholder: bb.newPlainTextObject('Select priority'),
            options: [
                { text: bb.newPlainTextObject('Highest'), value: 'Highest' },
                { text: bb.newPlainTextObject('High'), value: 'High' },
                { text: bb.newPlainTextObject('Medium'), value: 'Medium' },
                { text: bb.newPlainTextObject('Low'), value: 'Low' },
                { text: bb.newPlainTextObject('Lowest'), value: 'Lowest' },
            ],
        }),
        optional: true,
    });

    bb.addInputBlock({
        blockId: MODAL_BLOCKS.ASSIGN_BLOCK,
        label: bb.newPlainTextObject('Assignee'),
        element: bb.newStaticSelectElement({
            actionId: MODAL_BLOCKS.ASSIGN_ACTION,
            placeholder: bb.newPlainTextObject('Select'),
            options: [
                { text: bb.newPlainTextObject('Unassigned'), value: 'none' },
                { text: bb.newPlainTextObject('Assign to me'), value: 'me' },
            ],
            initialValue: 'none',
        }),
        optional: true,
    });

    const view = {
        id: params.mode === 'create' ? MODAL_IDS.CREATE : MODAL_IDS.DRAFT,
        type: UIKitSurfaceType.MODAL,
        title: bb.newPlainTextObject(params.mode === 'create' ? 'Create Jira Issue' : 'Save Jira Draft'),
        blocks: bb.getBlocks(),
        close: bb.newButtonElement({ text: bb.newPlainTextObject('Cancel') }),
        submit: bb.newButtonElement({ text: bb.newPlainTextObject(params.mode === 'create' ? 'Create' : 'Save Draft') }),
    };

    return { view };
}


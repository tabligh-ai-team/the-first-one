import { App } from '@rocket.chat/apps-engine/definition/App';
import {
    IConfigurationExtend,
    IEnvironmentRead,
    IHttp,
    IModify,
    IPersistence,
    IRead,
} from '@rocket.chat/apps-engine/definition/accessors';
import { IRoom } from '@rocket.chat/apps-engine/definition/rooms';
import { SlashCommandContext } from '@rocket.chat/apps-engine/definition/slashcommands';
import {
    IUIKitInteractionHandler,
    IUIKitResponse,
    UIKitViewSubmitInteractionContext,
} from '@rocket.chat/apps-engine/definition/uikit';
import { JiraSlashCommand } from './commands/JiraSlashCommand';
import {
    BLOCK_ID_DESCRIPTION,
    BLOCK_ID_ISSUE_TYPE,
    BLOCK_ID_PRIORITY,
    BLOCK_ID_PROJECT,
    BLOCK_ID_SUMMARY,
    COMMAND_USAGE,
    INPUT_ACTION_ID,
    MODAL_ID,
} from './constants';
import { JiraClient } from './lib/JiraClient';
import { clearDraft, getDraft, saveDraft } from './lib/draftStore';
import { registerSettings, SettingId } from './settings';
import { JiraConfig, JiraDraft, JiraIssueInput } from './types';
import { IUIKitModalViewParam } from '@rocket.chat/apps-engine/definition/uikit/UIKitInteractionResponder';

type ViewState = Record<string, Record<string, unknown>>;

export class JiraBridgeApp extends App implements IUIKitInteractionHandler {
    private readonly jiraClient = new JiraClient();

    protected async extendConfiguration(configuration: IConfigurationExtend, _environmentRead: IEnvironmentRead): Promise<void> {
        await registerSettings(configuration);
        await configuration.slashCommands.provideSlashCommand(new JiraSlashCommand(this));
    }

    public async handleJiraSlashCommand(
        context: SlashCommandContext,
        read: IRead,
        modify: IModify,
        http: IHttp,
        persistence: IPersistence,
    ): Promise<void> {
        const args = context.getArguments();
        if (args.length === 0) {
            await this.replyToRoom(read, modify, context.getRoom(), COMMAND_USAGE, context.getThreadId());
            return;
        }

        const [subCommandRaw, ...rest] = args;
        const subCommand = subCommandRaw.toLowerCase();

        switch (subCommand) {
            case 'quick':
            case 'q':
                await this.createFromCommand(context, read, modify, http, rest, false);
                return;
            case 'mine':
            case 'me':
                await this.createFromCommand(context, read, modify, http, rest, true);
                return;
            case 'form':
            case 'f':
                await this.openCreateModal(context, read, modify);
                return;
            case 'draft':
                await this.handleDraftCommand(context, read, modify, http, persistence, rest);
                return;
            default:
                await this.replyToRoom(read, modify, context.getRoom(), COMMAND_USAGE, context.getThreadId());
        }
    }

    public async executeViewSubmitHandler(
        context: UIKitViewSubmitInteractionContext,
        read: IRead,
        http: IHttp,
        _persistence: IPersistence,
        modify: IModify,
    ): Promise<IUIKitResponse> {
        const data = context.getInteractionData();
        const responder = context.getInteractionResponder();

        if (data.view.id !== MODAL_ID) {
            return responder.successResponse();
        }

        const config = await this.readConfig(read);
        const state = (data.view.state ?? {}) as ViewState;
        const issue = this.issueFromViewState(state, config);

        if (!issue.summary) {
            return responder.viewErrorResponse({
                viewId: data.view.id,
                errors: {
                    [BLOCK_ID_SUMMARY]: 'Summary is required.',
                },
            });
        }

        try {
            const created = await this.jiraClient.createIssue(http, config, issue);

            if (data.room) {
                await this.replyToRoom(
                    read,
                    modify,
                    data.room,
                    `Jira issue created: *${created.key}* ${created.url}`,
                    data.threadId,
                );
            }
        } catch (error) {
            return responder.viewErrorResponse({
                viewId: data.view.id,
                errors: {
                    [BLOCK_ID_SUMMARY]: this.shortError(error),
                },
            });
        }

        return responder.successResponse();
    }

    private async openCreateModal(context: SlashCommandContext, read: IRead, modify: IModify): Promise<void> {
        const triggerId = context.getTriggerId();
        if (!triggerId) {
            await this.replyToRoom(
                read,
                modify,
                context.getRoom(),
                'Cannot open modal from this client. Use a desktop/web client and retry.',
                context.getThreadId(),
            );
            return;
        }

        const config = await this.readConfig(read);
        const block = modify.getCreator().getBlockBuilder();

        block.addInputBlock({
            blockId: BLOCK_ID_PROJECT,
            label: block.newPlainTextObject('Project Key'),
            element: block.newPlainTextInputElement({
                actionId: INPUT_ACTION_ID,
                initialValue: config.defaultProject,
            }),
        });

        block.addInputBlock({
            blockId: BLOCK_ID_ISSUE_TYPE,
            label: block.newPlainTextObject('Issue Type'),
            element: block.newPlainTextInputElement({
                actionId: INPUT_ACTION_ID,
                initialValue: config.defaultIssueType,
            }),
        });

        block.addInputBlock({
            blockId: BLOCK_ID_SUMMARY,
            label: block.newPlainTextObject('Summary'),
            element: block.newPlainTextInputElement({
                actionId: INPUT_ACTION_ID,
                minLength: 3,
            }),
        });

        block.addInputBlock({
            blockId: BLOCK_ID_DESCRIPTION,
            label: block.newPlainTextObject('Description'),
            optional: true,
            element: block.newPlainTextInputElement({
                actionId: INPUT_ACTION_ID,
                multiline: true,
            }),
        });

        block.addInputBlock({
            blockId: BLOCK_ID_PRIORITY,
            label: block.newPlainTextObject('Priority (optional)'),
            optional: true,
            element: block.newPlainTextInputElement({
                actionId: INPUT_ACTION_ID,
                initialValue: config.defaultPriority ?? '',
            }),
        });

        const modal: IUIKitModalViewParam = {
            id: MODAL_ID,
            title: block.newPlainTextObject('Create Jira Issue'),
            submit: block.newButtonElement({
                text: block.newPlainTextObject('Create'),
            }),
            close: block.newButtonElement({
                text: block.newPlainTextObject('Cancel'),
            }),
            blocks: block.getBlocks(),
        };

        await modify.getUiController().openModalView(modal, { triggerId }, context.getSender());
    }

    private async createFromCommand(
        context: SlashCommandContext,
        read: IRead,
        modify: IModify,
        http: IHttp,
        args: Array<string>,
        assignToSender: boolean,
    ): Promise<void> {
        const raw = args.join(' ').trim();
        const { summary, description } = this.splitSummaryAndDescription(raw);

        if (!summary) {
            await this.replyToRoom(read, modify, context.getRoom(), COMMAND_USAGE, context.getThreadId());
            return;
        }

        const config = await this.readConfig(read);
        const issue: JiraIssueInput = {
            projectKey: config.defaultProject,
            issueType: config.defaultIssueType,
            summary,
            description,
            priority: config.defaultPriority,
        };

        if (assignToSender) {
            const assignee = this.resolveAssignee(config, context.getSender().username);
            if (!assignee) {
                await this.replyToRoom(
                    read,
                    modify,
                    context.getRoom(),
                    `No Jira assignee mapping for @${context.getSender().username}. Add it in app setting "${SettingId.JiraUserMapJson}".`,
                    context.getThreadId(),
                );
                return;
            }

            issue.assignee = assignee;
        }

        try {
            const created = await this.jiraClient.createIssue(http, config, issue);
            await this.replyToRoom(
                read,
                modify,
                context.getRoom(),
                `Jira issue created: *${created.key}* ${created.url}`,
                context.getThreadId(),
            );
        } catch (error) {
            await this.replyToRoom(
                read,
                modify,
                context.getRoom(),
                `Jira create failed: ${this.shortError(error)}`,
                context.getThreadId(),
            );
        }
    }

    private async handleDraftCommand(
        context: SlashCommandContext,
        read: IRead,
        modify: IModify,
        http: IHttp,
        persistence: IPersistence,
        args: Array<string>,
    ): Promise<void> {
        const action = (args[0] ?? '').toLowerCase();
        const payload = args.slice(1).join(' ').trim();

        if (!action) {
            await this.replyToRoom(
                read,
                modify,
                context.getRoom(),
                'Usage: `/jira draft save <summary> | <description>`, `/jira draft send`, `/jira draft clear`',
                context.getThreadId(),
            );
            return;
        }

        const userId = context.getSender().id;
        const config = await this.readConfig(read);

        if (action === 'save') {
            const { summary, description } = this.splitSummaryAndDescription(payload);
            if (!summary) {
                await this.replyToRoom(read, modify, context.getRoom(), 'Draft summary is required.', context.getThreadId());
                return;
            }

            const draft: JiraDraft = {
                projectKey: config.defaultProject,
                issueType: config.defaultIssueType,
                summary,
                description,
                priority: config.defaultPriority,
                selfAssign: false,
                updatedAt: new Date().toISOString(),
            };

            await saveDraft(persistence, userId, draft);
            await this.replyToRoom(
                read,
                modify,
                context.getRoom(),
                'Draft saved. Run `/jira draft send` when ready.',
                context.getThreadId(),
            );
            return;
        }

        if (action === 'clear') {
            await clearDraft(persistence, userId);
            await this.replyToRoom(read, modify, context.getRoom(), 'Draft cleared.', context.getThreadId());
            return;
        }

        if (action === 'send') {
            const draft = await getDraft(read.getPersistenceReader(), userId);
            if (!draft) {
                await this.replyToRoom(read, modify, context.getRoom(), 'No draft found.', context.getThreadId());
                return;
            }

            const issue: JiraIssueInput = {
                projectKey: draft.projectKey,
                issueType: draft.issueType,
                summary: draft.summary,
                description: draft.description,
                priority: draft.priority,
            };

            if (draft.selfAssign) {
                const assignee = this.resolveAssignee(config, context.getSender().username);
                if (!assignee) {
                    await this.replyToRoom(
                        read,
                        modify,
                        context.getRoom(),
                        `No Jira assignee mapping for @${context.getSender().username}.`,
                        context.getThreadId(),
                    );
                    return;
                }

                issue.assignee = assignee;
            }

            try {
                const created = await this.jiraClient.createIssue(http, config, issue);
                await clearDraft(persistence, userId);
                await this.replyToRoom(
                    read,
                    modify,
                    context.getRoom(),
                    `Draft sent to Jira: *${created.key}* ${created.url}`,
                    context.getThreadId(),
                );
            } catch (error) {
                await this.replyToRoom(
                    read,
                    modify,
                    context.getRoom(),
                    `Jira create failed from draft: ${this.shortError(error)}`,
                    context.getThreadId(),
                );
            }

            return;
        }

        await this.replyToRoom(
            read,
            modify,
            context.getRoom(),
            'Unknown draft action. Use `save`, `send`, or `clear`.',
            context.getThreadId(),
        );
    }

    private issueFromViewState(state: ViewState, config: JiraConfig): JiraIssueInput {
        const projectKey = this.readStateValue(state, BLOCK_ID_PROJECT) || config.defaultProject;
        const issueType = this.readStateValue(state, BLOCK_ID_ISSUE_TYPE) || config.defaultIssueType;
        const summary = this.readStateValue(state, BLOCK_ID_SUMMARY);
        const description = this.readStateValue(state, BLOCK_ID_DESCRIPTION);
        const priority = this.readStateValue(state, BLOCK_ID_PRIORITY) || config.defaultPriority;

        return {
            projectKey,
            issueType,
            summary,
            description: description || undefined,
            priority: priority || undefined,
        };
    }

    private readStateValue(state: ViewState, blockId: string): string {
        const raw = state?.[blockId]?.[INPUT_ACTION_ID];
        if (typeof raw === 'string') {
            return raw.trim();
        }

        if (raw && typeof raw === 'object') {
            const fromValue = (raw as { value?: unknown }).value;
            if (typeof fromValue === 'string') {
                return fromValue.trim();
            }
        }

        return '';
    }

    private splitSummaryAndDescription(raw: string): { summary: string; description?: string } {
        const [summaryPart, ...descriptionParts] = raw.split('|');
        const summary = summaryPart?.trim() ?? '';
        const description = descriptionParts.join('|').trim();
        return {
            summary,
            description: description || undefined,
        };
    }

    private resolveAssignee(config: JiraConfig, rocketChatUsername: string): string | undefined {
        return config.userMap[rocketChatUsername];
    }

    private shortError(error: unknown): string {
        if (error instanceof Error) {
            return error.message.slice(0, 180);
        }

        return 'Unknown error';
    }

    private async replyToRoom(
        read: IRead,
        modify: IModify,
        room: IRoom,
        text: string,
        threadId?: string,
    ): Promise<void> {
        const sender = await read.getUserReader().getAppUser();
        if (!sender) {
            return;
        }

        const builder = modify.getCreator().startMessage();
        builder.setSender(sender);
        builder.setRoom(room);
        builder.setText(text);
        if (threadId) {
            builder.setThreadId(threadId);
        }

        await modify.getCreator().finish(builder);
    }

    private async readConfig(read: IRead): Promise<JiraConfig> {
        const settings = read.getEnvironmentReader().getSettings();

        const assigneeFieldRaw = String(await settings.getValueById(SettingId.JiraAssigneeField));
        const timeoutRaw = Number(await settings.getValueById(SettingId.JiraTimeoutMs));
        const verifyTlsRaw = await settings.getValueById(SettingId.JiraVerifyTls);

        return {
            baseUrl: String(await settings.getValueById(SettingId.JiraBaseUrl)).trim(),
            apiPath: String(await settings.getValueById(SettingId.JiraApiPath)).trim(),
            username: String(await settings.getValueById(SettingId.JiraUsername)).trim(),
            token: String(await settings.getValueById(SettingId.JiraToken)),
            defaultProject: String(await settings.getValueById(SettingId.JiraDefaultProject)).trim(),
            defaultIssueType: String(await settings.getValueById(SettingId.JiraDefaultIssueType)).trim(),
            defaultPriority: String(await settings.getValueById(SettingId.JiraDefaultPriority)).trim() || undefined,
            assigneeField: assigneeFieldRaw === 'name' ? 'name' : 'accountId',
            userMap: this.parseUserMap(await settings.getValueById(SettingId.JiraUserMapJson)),
            timeoutMs: Number.isFinite(timeoutRaw) && timeoutRaw >= 1000 ? timeoutRaw : 10000,
            verifyTls: typeof verifyTlsRaw === 'boolean' ? verifyTlsRaw : String(verifyTlsRaw).toLowerCase() !== 'false',
        };
    }

    private parseUserMap(raw: unknown): Record<string, string> {
        if (typeof raw !== 'string' || raw.trim().length === 0) {
            return {};
        }

        try {
            const parsed = JSON.parse(raw) as Record<string, unknown>;
            return Object.entries(parsed).reduce<Record<string, string>>((acc, [key, value]) => {
                if (typeof value === 'string' && value.trim().length > 0) {
                    acc[key] = value.trim();
                }

                return acc;
            }, {});
        } catch (error) {
            this.getLogger().warn(`Invalid ${SettingId.JiraUserMapJson} JSON: ${(error as Error).message}`);
            return {};
        }
    }
}

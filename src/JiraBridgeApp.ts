import type { IConfigurationExtend, IHttp, IModify, IPersistence, IRead } from '@rocket.chat/apps-engine/definition/accessors';
import { App } from '@rocket.chat/apps-engine/definition/App';
import type { IAppInfo } from '@rocket.chat/apps-engine/definition/metadata';
import { AppMethod } from '@rocket.chat/apps-engine/definition/metadata';
import type { ILogger } from '@rocket.chat/apps-engine/definition/accessors/ILogger';
import type { IUIKitInteractionHandler, IUIKitResponse } from '@rocket.chat/apps-engine/definition/uikit';
import type { UIKitViewSubmitInteractionContext } from '@rocket.chat/apps-engine/definition/uikit/UIKitInteractionContext';
import { JiraCommand } from './commands/JiraCommand';
import { getAppSettings, SETTING_IDS } from './settings/Settings';
import { MODAL_BLOCKS, MODAL_IDS } from './ui/JiraIssueModal';
import { DraftRepository } from './lib/DraftRepository';
import { JiraClient, readJiraConfig } from './lib/JiraClient';

function getStateValue(state: any, blockId: string, actionId: string): any {
    if (!state || !state[blockId]) {
        return undefined;
    }
    return state[blockId][actionId];
}

function toLabels(raw?: string): string[] | undefined {
    if (!raw) {
        return undefined;
    }
    const labels = raw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    return labels.length ? labels : undefined;
}

async function notifyUser(modify: IModify, read: IRead, user: any, room: any, text: string): Promise<void> {
    const appUser = await read.getUserReader().getAppUser();
    if (!appUser) {
        return;
    }
    const builder = modify.getNotifier().getMessageBuilder();
    builder.setRoom(room).setSender(appUser).setText(text);
    await modify.getNotifier().notifyUser(user, builder.getMessage());
}

export class JiraBridgeApp extends App implements IUIKitInteractionHandler {
    private readonly drafts = new DraftRepository();

    constructor(info: IAppInfo, logger: ILogger) {
        super(info, logger);
    }

    public async initialize(configurationExtend: IConfigurationExtend): Promise<void> {
        configurationExtend.slashCommands.provideSlashCommand(new JiraCommand());
        for (const setting of getAppSettings()) {
            configurationExtend.settings.provideSetting(setting);
        }
    }

    public async [AppMethod.UIKIT_VIEW_SUBMIT](
        context: UIKitViewSubmitInteractionContext,
        read: IRead,
        http: IHttp,
        persistence: IPersistence,
        modify: IModify,
    ): Promise<IUIKitResponse> {
        const responder = context.getInteractionResponder();
        const data = context.getInteractionData();
        const { user, room, view } = data;

        const state = (view as any)?.state || {};
        const summary = String(getStateValue(state, MODAL_BLOCKS.SUMMARY_BLOCK, MODAL_BLOCKS.SUMMARY_ACTION) || '').trim();
        const description = String(getStateValue(state, MODAL_BLOCKS.DESC_BLOCK, MODAL_BLOCKS.DESC_ACTION) || '').trim();
        const labelsRaw = String(getStateValue(state, MODAL_BLOCKS.LABELS_BLOCK, MODAL_BLOCKS.LABELS_ACTION) || '').trim();
        const priority = String(getStateValue(state, MODAL_BLOCKS.PRIORITY_BLOCK, MODAL_BLOCKS.PRIORITY_ACTION) || '').trim();
        const assignChoice = String(getStateValue(state, MODAL_BLOCKS.ASSIGN_BLOCK, MODAL_BLOCKS.ASSIGN_ACTION) || '').trim();

        if (!summary) {
            return responder.viewErrorResponse({
                viewId: view.id,
                errors: {
                    [MODAL_BLOCKS.SUMMARY_ACTION]: 'Summary is required',
                },
            });
        }

        const assignToMe =
            assignChoice === 'me' ||
            (assignChoice === '' && (await read.getEnvironmentReader().getSettings().getValueById(SETTING_IDS.JIRA_DEFAULT_ASSIGN_MODE)) === 'me');

        try {
            const config = await readJiraConfig(read.getEnvironmentReader().getSettings());

            if (view.id === MODAL_IDS.DRAFT) {
                const saved = await this.drafts.save(
                    user.id,
                    {
                        summary,
                        description: description || undefined,
                        labels: toLabels(labelsRaw),
                        priority: priority || undefined,
                        assignToMe,
                    },
                    persistence,
                    read,
                );
                await notifyUser(modify, read, user, room, `Draft saved: \`${saved.id}\` (${saved.summary})`);
                return responder.successResponse();
            }

            if (view.id === MODAL_IDS.CREATE) {
                const client = new JiraClient(http, config);
                const created = await client.createIssue(
                    {
                        summary,
                        description: description || undefined,
                        labels: toLabels(labelsRaw),
                        priority: priority || undefined,
                        assignToMe,
                    },
                    user,
                );
                await notifyUser(modify, read, user, room, `Created: *${created.key}* ${created.browseUrl ? `(${created.browseUrl})` : ''}`);
                return responder.successResponse();
            }

            await notifyUser(modify, read, user, room, `Unknown modal: ${view.id}`);
            return responder.successResponse();
        } catch (e) {
            await notifyUser(modify, read, user, room, `Error: ${e instanceof Error ? e.message : String(e)}`);
            return responder.errorResponse();
        }
    }
}


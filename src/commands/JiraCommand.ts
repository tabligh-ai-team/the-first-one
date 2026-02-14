import type { IHttp, IModify, IPersistence, IRead } from '@rocket.chat/apps-engine/definition/accessors';
import type { ISlashCommand } from '@rocket.chat/apps-engine/definition/slashcommands';
import { SlashCommandContext } from '@rocket.chat/apps-engine/definition/slashcommands';
import type { IUIKitInteractionParam } from '@rocket.chat/apps-engine/definition/accessors/IUIController';
import { readJiraConfig, JiraClient } from '../lib/JiraClient';
import { DraftRepository } from '../lib/DraftRepository';
import { SETTING_IDS, type JiraDefaultAssignMode } from '../settings/Settings';
import { buildJiraIssueModal } from '../ui/JiraIssueModal';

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

async function notify(modify: IModify, read: IRead, context: SlashCommandContext, text: string): Promise<void> {
    const sender = context.getSender();
    const room = context.getRoom();
    const appUser = await read.getUserReader().getAppUser();
    if (!appUser) {
        return;
    }
    const builder = modify.getNotifier().getMessageBuilder();
    builder.setRoom(room).setSender(appUser).setText(text);
    await modify.getNotifier().notifyUser(sender, builder.getMessage());
}

export class JiraCommand implements ISlashCommand {
    public command = 'jira';
    public i18nDescription = 'Create Jira issues (quick, modal, drafts)';
    public i18nParamsExample = 'help | <summary> | me <summary> | form | draft ...';
    public providesPreview = false;

    private readonly drafts = new DraftRepository();

    public async executor(context: SlashCommandContext, read: IRead, modify: IModify, http: IHttp, persistence: IPersistence): Promise<void> {
        const args = context.getArguments();
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'help' || sub === '-h' || sub === '--help') {
            await notify(
                modify,
                read,
                context,
                [
                    '*Jira Command*',
                    '`/jira <summary>` create issue سریع (unassigned یا مطابق setting)',
                    '`/jira me <summary>` create + assign to me',
                    '`/jira form` فرم (Modal) + Create',
                    '`/jira draft` فرم (Modal) + Save Draft',
                    '`/jira draft save <summary>` ذخیره draft سریع',
                    '`/jira draft list` لیست draftها',
                    '`/jira draft send <id>` ارسال draft و ساخت issue',
                    '`/jira draft me <id>` ارسال draft و assign to me',
                    '`/jira draft delete <id>` حذف draft',
                ].join('\n'),
            );
            return;
        }

        if (sub === 'form') {
            await this.openModal({ mode: 'create', context, read, modify });
            return;
        }

        if (sub === 'draft') {
            await this.handleDraft(context, read, modify, http, persistence);
            return;
        }

        if (sub === 'me') {
            const summary = args.slice(1).join(' ').trim();
            if (!summary) {
                await notify(modify, read, context, 'Summary لازم است. مثال: `/jira me Fix prod error`');
                return;
            }
            await this.createFromText({ summary, assignToMe: true }, context, read, modify, http);
            return;
        }

        // default: quick create from all args
        const summary = args.join(' ').trim();
        if (!summary) {
            await notify(modify, read, context, 'Summary لازم است. مثال: `/jira Deploy fix to staging`');
            return;
        }
        const settings = read.getEnvironmentReader().getSettings();
        const defaultAssign = (await settings.getValueById(SETTING_IDS.JIRA_DEFAULT_ASSIGN_MODE)) as JiraDefaultAssignMode;
        await this.createFromText({ summary, assignToMe: defaultAssign === 'me' }, context, read, modify, http);
    }

    private async createFromText(
        input: { summary: string; assignToMe?: boolean },
        context: SlashCommandContext,
        read: IRead,
        modify: IModify,
        http: IHttp,
    ): Promise<void> {
        try {
            const settings = read.getEnvironmentReader().getSettings();
            const config = await readJiraConfig(settings);
            const client = new JiraClient(http, config);
            const created = await client.createIssue({ summary: input.summary, assignToMe: !!input.assignToMe }, context.getSender());
            await notify(modify, read, context, `Created: *${created.key}* ${created.browseUrl ? `(${created.browseUrl})` : ''}`);
        } catch (e) {
            await notify(modify, read, context, `Error: ${e instanceof Error ? e.message : String(e)}`);
        }
    }

    private async openModal(params: { mode: 'create' | 'draft'; context: SlashCommandContext; read: IRead; modify: IModify; defaultSummary?: string }): Promise<void> {
        const triggerId = params.context.getTriggerId();
        if (!triggerId) {
            await notify(params.modify, params.read, params.context, 'Rocket.Chat triggerId در دسترس نیست؛ نمی‌تونم Modal باز کنم. (معمولاً روی برخی کلاینت‌ها/کانتکست‌ها)');
            return;
        }

        try {
            const settings = params.read.getEnvironmentReader().getSettings();
            const config = await readJiraConfig(settings);
            const bb = params.modify.getCreator().getBlockBuilder();
            const { view } = buildJiraIssueModal({
                blockBuilder: bb,
                mode: params.mode,
                defaultSummary: params.defaultSummary,
                projectKey: config.projectKey,
                issueType: config.issueType,
            });

            const ui = params.modify.getUiController();
            const interactionContext: IUIKitInteractionParam = {
                triggerId,
            };
            await ui.openSurfaceView(view, interactionContext, params.context.getSender());
        } catch (e) {
            await notify(params.modify, params.read, params.context, `Error: ${e instanceof Error ? e.message : String(e)}`);
        }
    }

    private async handleDraft(context: SlashCommandContext, read: IRead, modify: IModify, http: IHttp, persistence: IPersistence): Promise<void> {
        const rest = context.getArguments().slice(1);
        const action = (rest[0] || '').toLowerCase();
        const userId = context.getSender().id;

        if (!action) {
            await this.openModal({ mode: 'draft', context, read, modify });
            return;
        }

        if (action === 'save') {
            const summary = rest.slice(1).join(' ').trim();
            if (!summary) {
                await notify(modify, read, context, 'Summary لازم است. مثال: `/jira draft save بررسی مشکل لاگین`');
                return;
            }
            const saved = await this.drafts.save(userId, { summary }, persistence, read);
            await notify(modify, read, context, `Draft saved: \`${saved.id}\` (${saved.summary})`);
            return;
        }

        if (action === 'list') {
            const drafts = await this.drafts.list(userId, read);
            if (!drafts.length) {
                await notify(modify, read, context, 'هیچ draftای ندارید.');
                return;
            }
            const lines = drafts.slice(0, 20).map((d) => `- \`${d.id}\` ${d.summary}`);
            await notify(modify, read, context, ['*Drafts*', ...lines].join('\n'));
            return;
        }

        if (action === 'delete') {
            const id = String(rest[1] || '').trim();
            if (!id) {
                await notify(modify, read, context, 'مثال: `/jira draft delete ab12cd34`');
                return;
            }
            const ok = await this.drafts.delete(userId, id, persistence, read);
            await notify(modify, read, context, ok ? `Draft deleted: \`${id}\`` : `Draft not found: \`${id}\``);
            return;
        }

        if (action === 'send' || action === 'me') {
            const id = String(rest[1] || '').trim();
            if (!id) {
                await notify(modify, read, context, `مثال: \`/jira draft ${action} ab12cd34\``);
                return;
            }
            const draft = await this.drafts.get(userId, id, read);
            if (!draft) {
                await notify(modify, read, context, `Draft not found: \`${id}\``);
                return;
            }

            try {
                const settings = read.getEnvironmentReader().getSettings();
                const config = await readJiraConfig(settings);
                const client = new JiraClient(http, config);
                const created = await client.createIssue(
                    {
                        summary: draft.summary,
                        description: draft.description,
                        labels: draft.labels,
                        priority: draft.priority,
                        assignToMe: action === 'me' ? true : !!draft.assignToMe,
                    },
                    context.getSender(),
                );
                await this.drafts.delete(userId, id, persistence, read);
                await notify(modify, read, context, `Created from draft \`${id}\`: *${created.key}* ${created.browseUrl ? `(${created.browseUrl})` : ''}`);
            } catch (e) {
                await notify(modify, read, context, `Error: ${e instanceof Error ? e.message : String(e)}`);
            }
            return;
        }

        await notify(modify, read, context, 'Unknown draft action. Try `/jira help`.');
    }
}

// NOTE: apps-compiler's VM loader has an edge-case when a module has exactly one runtime export.
// Keeping a second runtime export avoids packaging-time import shape issues.
export const JIRA_COMMAND_RUNTIME_MARKER = 1;


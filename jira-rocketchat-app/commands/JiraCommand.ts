import {
    ISlashCommand,
    SlashCommandContext,
} from '@rocket.chat/apps-engine/definition/slashcommands';
import {
    IHttp,
    IModify,
    IPersistence,
    IRead,
} from '@rocket.chat/apps-engine/definition/accessors';
import { IRoom } from '@rocket.chat/apps-engine/definition/rooms';
import { IUser } from '@rocket.chat/apps-engine/definition/users';
import { JiraSubcommand } from '../enums/JiraSubcommand';
import { SettingKey } from '../enums/SettingKey';
import { JiraService, JiraIssuePayload } from '../services/JiraService';
import { buildCreateTaskModal, MODAL_ID } from '../modals/CreateTaskModal';
import { JiraApp } from '../JiraApp';

export class JiraCommand implements ISlashCommand {
    public command = 'jira';
    public i18nParamsExample = 'jira_command_params';
    public i18nDescription = 'jira_command_description';
    public providesPreview = false;

    constructor(private readonly app: JiraApp) {}

    public async executor(
        context: SlashCommandContext,
        read: IRead,
        modify: IModify,
        http: IHttp,
        persis: IPersistence,
    ): Promise<void> {
        const args = context.getArguments();
        const sender = context.getSender();
        const room = context.getRoom();
        const triggerId = context.getTriggerId();

        if (!args || args.length === 0) {
            await this.sendHelp(modify, sender, room);
            return;
        }

        const subcommand = args[0].toLowerCase();
        const restArgs = args.slice(1).join(' ').trim();

        try {
            switch (subcommand) {
                case JiraSubcommand.Quick:
                    await this.handleQuick(restArgs, sender, room, read, modify, http);
                    break;

                case JiraSubcommand.Form:
                    if (!triggerId) {
                        await this.notifyUser(modify, sender, room,
                            ':warning: Cannot open form: no trigger ID. Please try again.');
                        return;
                    }
                    await this.handleForm(restArgs, triggerId, sender, room, read, modify, http);
                    break;

                case JiraSubcommand.Draft:
                    await this.handleDraft(restArgs, sender, room, read, modify, http);
                    break;

                case JiraSubcommand.Me:
                    await this.handleMe(restArgs, sender, room, read, modify, http);
                    break;

                case JiraSubcommand.Help:
                    await this.sendHelp(modify, sender, room);
                    break;

                default:
                    // If no subcommand matched, treat the whole thing as a quick create
                    const fullText = args.join(' ').trim();
                    if (fullText) {
                        await this.handleQuick(fullText, sender, room, read, modify, http);
                    } else {
                        await this.sendHelp(modify, sender, room);
                    }
                    break;
            }
        } catch (error: any) {
            const errMsg = error?.message || 'Unknown error occurred';
            await this.notifyUser(modify, sender, room,
                `:x: *Error:* ${errMsg}`);
        }
    }

    /**
     * /jira quick <summary>
     * Creates a task instantly with default settings
     */
    private async handleQuick(
        summary: string,
        sender: IUser,
        room: IRoom,
        read: IRead,
        modify: IModify,
        http: IHttp,
    ): Promise<void> {
        if (!summary) {
            await this.notifyUser(modify, sender, room,
                ':warning: Usage: `/jira quick <task summary>`');
            return;
        }

        const jira = await this.getJiraService(read);
        const projectKey = await this.getSetting(read, SettingKey.DefaultProjectKey);
        const issueType = await this.getSetting(read, SettingKey.DefaultIssueType) || 'Task';

        const result = await jira.createIssue(http, {
            projectKey,
            summary,
            issueType,
        });

        const issueUrl = jira.getIssueUrl(result.key);
        await this.notifyUser(modify, sender, room,
            `:white_check_mark: Task created: [${result.key}](${issueUrl}) - ${summary}`);
    }

    /**
     * /jira form [optional prefill summary]
     * Opens interactive modal
     */
    private async handleForm(
        prefillSummary: string,
        triggerId: string,
        sender: IUser,
        room: IRoom,
        read: IRead,
        modify: IModify,
        http: IHttp,
    ): Promise<void> {
        const jira = await this.getJiraService(read);
        const defaultProject = await this.getSetting(read, SettingKey.DefaultProjectKey);

        // Fetch projects for dropdown
        let projects: Array<{ key: string; name: string }> = [];
        try {
            projects = await jira.getProjects(http);
        } catch (e) {
            // Fallback: use default project only
            if (defaultProject) {
                projects = [{ key: defaultProject, name: defaultProject }];
            }
        }

        if (projects.length === 0 && defaultProject) {
            projects = [{ key: defaultProject, name: defaultProject }];
        }

        const modal = buildCreateTaskModal({
            defaultProject,
            prefillSummary: prefillSummary || undefined,
            triggerId,
            projects,
        });

        await modify.getUiController().openModalView(modal, { triggerId }, sender);
    }

    /**
     * /jira draft <summary>
     * Creates a task and transitions it to draft/backlog status
     */
    private async handleDraft(
        summary: string,
        sender: IUser,
        room: IRoom,
        read: IRead,
        modify: IModify,
        http: IHttp,
    ): Promise<void> {
        if (!summary) {
            await this.notifyUser(modify, sender, room,
                ':warning: Usage: `/jira draft <task summary>`');
            return;
        }

        const jira = await this.getJiraService(read);
        const projectKey = await this.getSetting(read, SettingKey.DefaultProjectKey);
        const issueType = await this.getSetting(read, SettingKey.DefaultIssueType) || 'Task';
        const draftStatus = await this.getSetting(read, SettingKey.DraftStatusName) || 'Backlog';

        const result = await jira.createIssue(http, {
            projectKey,
            summary,
            issueType,
            labels: ['draft'],
        });

        // Try to transition to draft status
        try {
            await jira.transitionIssue(http, result.key, draftStatus);
        } catch (e: any) {
            // If transition fails, the issue is still created — just notify
            const issueUrl = jira.getIssueUrl(result.key);
            await this.notifyUser(modify, sender, room,
                `:warning: Task created as [${result.key}](${issueUrl}) but could not transition to "${draftStatus}": ${e.message}\nLabel "draft" was added instead.`);
            return;
        }

        const issueUrl = jira.getIssueUrl(result.key);
        await this.notifyUser(modify, sender, room,
            `:memo: Draft saved: [${result.key}](${issueUrl}) - ${summary} (status: ${draftStatus})`);
    }

    /**
     * /jira me <summary>
     * Creates a task and assigns it to the command sender
     */
    private async handleMe(
        summary: string,
        sender: IUser,
        room: IRoom,
        read: IRead,
        modify: IModify,
        http: IHttp,
    ): Promise<void> {
        if (!summary) {
            await this.notifyUser(modify, sender, room,
                ':warning: Usage: `/jira me <task summary>`');
            return;
        }

        const jira = await this.getJiraService(read);
        const projectKey = await this.getSetting(read, SettingKey.DefaultProjectKey);
        const issueType = await this.getSetting(read, SettingKey.DefaultIssueType) || 'Task';

        // Try to find Jira user by RC email or username
        const senderEmail = sender.emails?.[0]?.address || '';
        const senderUsername = sender.username;
        let jiraUsername: string | undefined;

        // Strategy: try email first, then username
        if (senderEmail) {
            const users = await jira.findUser(http, senderEmail);
            if (users.length > 0) {
                // For Jira Server, accountId is actually the username/key
                jiraUsername = (users[0] as any).name || (users[0] as any).key || users[0].accountId;
            }
        }

        if (!jiraUsername && senderUsername) {
            const users = await jira.findUser(http, senderUsername);
            if (users.length > 0) {
                jiraUsername = (users[0] as any).name || (users[0] as any).key || users[0].accountId;
            }
        }

        // Create with assignee if found, otherwise create first then assign
        const payload: JiraIssuePayload = {
            projectKey,
            summary,
            issueType,
        };

        if (jiraUsername) {
            payload.assigneeAccountId = jiraUsername;
        }

        const result = await jira.createIssue(http, payload);

        // If we couldn't set assignee during creation, try POST-assign
        if (!jiraUsername) {
            // Fallback: assign using sender's RC username
            try {
                await jira.assignIssue(http, result.key, senderUsername);
                jiraUsername = senderUsername;
            } catch (e: any) {
                const issueUrl = jira.getIssueUrl(result.key);
                await this.notifyUser(modify, sender, room,
                    `:white_check_mark: Task created: [${result.key}](${issueUrl}) - ${summary}\n:warning: Could not auto-assign. Please assign manually. (Tried: ${senderEmail || senderUsername})`);
                return;
            }
        }

        const issueUrl = jira.getIssueUrl(result.key);
        await this.notifyUser(modify, sender, room,
            `:bust_in_silhouette: Task created & assigned to you: [${result.key}](${issueUrl}) - ${summary}`);
    }

    /**
     * Show help/usage information
     */
    private async sendHelp(
        modify: IModify,
        sender: IUser,
        room: IRoom,
    ): Promise<void> {
        const helpText = [
            '*Jira Task Creator — Commands:*',
            '',
            '`/jira quick <summary>` — Create a task instantly with defaults',
            '`/jira form` — Open interactive form to fill in all details',
            '`/jira form <summary>` — Open form with pre-filled summary',
            '`/jira draft <summary>` — Create a task and save as draft (Backlog)',
            '`/jira me <summary>` — Create a task and assign to yourself',
            '`/jira help` — Show this help message',
            '',
            '*Examples:*',
            '`/jira quick Fix login page timeout issue`',
            '`/jira draft Research caching strategies for API`',
            '`/jira me Review PR #142 security concerns`',
            '`/jira form`',
        ].join('\n');

        await this.notifyUser(modify, sender, room, helpText);
    }

    /**
     * Send an ephemeral message (only visible to the sender)
     */
    private async notifyUser(
        modify: IModify,
        sender: IUser,
        room: IRoom,
        text: string,
    ): Promise<void> {
        const msg = modify.getCreator().startMessage()
            .setSender(sender)
            .setRoom(room)
            .setText(text)
            .setUsernameAlias('Jira Bot')
            .setEmojiAvatar(':ticket:');

        await modify.getNotifier().notifyUser(sender, msg.getMessage());
    }

    /**
     * Build JiraService from app settings
     */
    private async getJiraService(read: IRead): Promise<JiraService> {
        const baseUrl = await this.getSetting(read, SettingKey.JiraBaseUrl);
        const username = await this.getSetting(read, SettingKey.JiraUsername);
        const apiToken = await this.getSetting(read, SettingKey.JiraApiToken);

        if (!baseUrl || !username || !apiToken) {
            throw new Error(
                'Jira is not configured. An admin must set Jira URL, Username, and API Token in App Settings.',
            );
        }

        return new JiraService(
            baseUrl.replace(/\/+$/, ''),  // trim trailing slash
            username,
            apiToken,
        );
    }

    /**
     * Retrieve a single setting value
     */
    private async getSetting(read: IRead, key: string): Promise<string> {
        const setting = await read.getEnvironmentReader().getSettings().getById(key);
        return setting?.value || '';
    }
}

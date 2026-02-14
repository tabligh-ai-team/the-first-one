import {
    IAppAccessors,
    IConfigurationExtend,
    IConfigurationModify,
    IEnvironmentRead,
    IHttp,
    ILogger,
    IModify,
    IPersistence,
    IRead,
} from '@rocket.chat/apps-engine/definition/accessors';
import { App } from '@rocket.chat/apps-engine/definition/App';
import { IAppInfo } from '@rocket.chat/apps-engine/definition/metadata';
import {
    ISetting,
    SettingType,
} from '@rocket.chat/apps-engine/definition/settings';
import {
    UIKitViewSubmitInteractionContext,
    IUIKitResponse,
} from '@rocket.chat/apps-engine/definition/uikit';
import { RoomType } from '@rocket.chat/apps-engine/definition/rooms';
import { SettingKey } from './enums/SettingKey';
import { JiraCommand } from './commands/JiraCommand';
import { JiraService } from './services/JiraService';
import {
    MODAL_ID,
    BLOCK_IDS,
    ACTION_IDS,
} from './modals/CreateTaskModal';

export class JiraApp extends App {
    constructor(info: IAppInfo, logger: ILogger, accessors: IAppAccessors) {
        super(info, logger, accessors);
    }

    public async extendConfiguration(
        configuration: IConfigurationExtend,
        environmentRead: IEnvironmentRead,
    ): Promise<void> {
        // Register slash command
        await configuration.slashCommands.provideSlashCommand(
            new JiraCommand(this),
        );

        // Register settings
        await configuration.settings.provideSetting({
            id: SettingKey.JiraBaseUrl,
            type: SettingType.STRING,
            packageValue: '',
            required: true,
            public: false,
            i18nLabel: 'Jira Base URL',
            i18nDescription: 'Base URL of your Jira instance (e.g. http://jira.internal:8080)',
        });

        await configuration.settings.provideSetting({
            id: SettingKey.JiraUsername,
            type: SettingType.STRING,
            packageValue: '',
            required: true,
            public: false,
            i18nLabel: 'Jira Username',
            i18nDescription: 'Username for Jira API authentication (service account recommended)',
        });

        await configuration.settings.provideSetting({
            id: SettingKey.JiraApiToken,
            type: SettingType.PASSWORD,
            packageValue: '',
            required: true,
            public: false,
            i18nLabel: 'Jira API Token / Password',
            i18nDescription: 'API token (Cloud) or password (Server/DC) for Jira authentication',
        });

        await configuration.settings.provideSetting({
            id: SettingKey.DefaultProjectKey,
            type: SettingType.STRING,
            packageValue: '',
            required: true,
            public: false,
            i18nLabel: 'Default Project Key',
            i18nDescription: 'Default Jira project key for quick/draft/me commands (e.g. DEV, PROJ)',
        });

        await configuration.settings.provideSetting({
            id: SettingKey.DefaultIssueType,
            type: SettingType.STRING,
            packageValue: 'Task',
            required: false,
            public: false,
            i18nLabel: 'Default Issue Type',
            i18nDescription: 'Default issue type name (e.g. Task, Bug, Story). Default: Task',
        });

        await configuration.settings.provideSetting({
            id: SettingKey.DraftStatusName,
            type: SettingType.STRING,
            packageValue: 'Backlog',
            required: false,
            public: false,
            i18nLabel: 'Draft Status Name',
            i18nDescription: 'Status name to transition to when using /jira draft (e.g. Backlog, Draft, To Do)',
        });
    }

    /**
     * Handle modal form submission
     */
    public async executeViewSubmitHandler(
        context: UIKitViewSubmitInteractionContext,
        read: IRead,
        http: IHttp,
        persistence: IPersistence,
        modify: IModify,
    ): Promise<IUIKitResponse> {
        const { view, user } = context.getInteractionData();

        if (view.id !== MODAL_ID) {
            return context.getInteractionResponder().successResponse();
        }

        try {
            const state = view.state as any;

            // Extract form values from state
            const projectKey = state?.[BLOCK_IDS.PROJECT]?.[ACTION_IDS.PROJECT];
            const summary = state?.[BLOCK_IDS.SUMMARY]?.[ACTION_IDS.SUMMARY];
            const description = state?.[BLOCK_IDS.DESCRIPTION]?.[ACTION_IDS.DESCRIPTION] || '';
            const issueType = state?.[BLOCK_IDS.ISSUE_TYPE]?.[ACTION_IDS.ISSUE_TYPE] || 'Task';
            const priority = state?.[BLOCK_IDS.PRIORITY]?.[ACTION_IDS.PRIORITY] || 'Medium';
            const labelsRaw = state?.[BLOCK_IDS.LABELS]?.[ACTION_IDS.LABELS] || '';
            const assignee = state?.[BLOCK_IDS.ASSIGNEE]?.[ACTION_IDS.ASSIGNEE] || '';

            if (!projectKey || !summary) {
                return context.getInteractionResponder().viewErrorResponse({
                    viewId: view.id,
                    errors: {
                        [BLOCK_IDS.SUMMARY]: !summary ? 'Summary is required' : '',
                        [BLOCK_IDS.PROJECT]: !projectKey ? 'Project is required' : '',
                    },
                });
            }

            // Parse labels
            const labels = labelsRaw
                ? labelsRaw.split(',').map((l: string) => l.trim()).filter(Boolean)
                : [];

            // Build Jira service
            const jira = await this.getJiraService(read);

            // Create issue
            const result = await jira.createIssue(http, {
                projectKey,
                summary,
                description: description || undefined,
                issueType,
                priority,
                labels: labels.length > 0 ? labels : undefined,
                assigneeAccountId: assignee || undefined,
            });

            const issueUrl = jira.getIssueUrl(result.key);

            // Send confirmation message to user's DM or a general notification
            // We'll use the app's bot to notify
            const appUser = await read.getUserReader().getAppUser();
            if (appUser) {
                const dmRoom = await this.getDmRoom(read, modify, user, appUser);
                if (dmRoom) {
                    const msg = modify.getCreator().startMessage()
                        .setRoom(dmRoom)
                        .setText(`:white_check_mark: *Jira Task Created via Form*\n\n`
                            + `*Key:* [${result.key}](${issueUrl})\n`
                            + `*Project:* ${projectKey}\n`
                            + `*Type:* ${issueType}\n`
                            + `*Summary:* ${summary}\n`
                            + `*Priority:* ${priority}\n`
                            + (labels.length > 0 ? `*Labels:* ${labels.join(', ')}\n` : '')
                            + (assignee ? `*Assignee:* ${assignee}\n` : '')
                            + (description ? `*Description:* ${description}\n` : ''))
                        .setUsernameAlias('Jira Bot')
                        .setEmojiAvatar(':ticket:');

                    await modify.getCreator().finish(msg);
                }
            }

            return context.getInteractionResponder().successResponse();
        } catch (error: any) {
            this.getLogger().error('Modal submit error:', error);

            return context.getInteractionResponder().viewErrorResponse({
                viewId: view.id,
                errors: {
                    [BLOCK_IDS.SUMMARY]: `Jira Error: ${error?.message || 'Unknown error'}`,
                },
            });
        }
    }

    /**
     * Get or create DM room between user and app bot
     */
    private async getDmRoom(
        read: IRead,
        modify: IModify,
        user: any,
        appUser: any,
    ): Promise<any> {
        // Try to find existing DM
        const usernames = [user.username, appUser.username].sort();
        const roomName = usernames.join('x');

        try {
            const existingRoom = await read.getRoomReader().getDirectByUsernames(usernames);
            if (existingRoom) {
                return existingRoom;
            }
        } catch (e) {
            // Room doesn't exist, create it
        }

        // Create DM
        const roomBuilder = modify.getCreator().startRoom()
            .setType(RoomType.DIRECT_MESSAGE)
            .setCreator(appUser)
            .setMembersToBeAddedByUsernames(usernames);

        const roomId = await modify.getCreator().finish(roomBuilder);
        return read.getRoomReader().getById(roomId);
    }

    /**
     * Build JiraService from settings
     */
    private async getJiraService(read: IRead): Promise<JiraService> {
        const baseUrl = await this.getSettingValue(read, SettingKey.JiraBaseUrl);
        const username = await this.getSettingValue(read, SettingKey.JiraUsername);
        const apiToken = await this.getSettingValue(read, SettingKey.JiraApiToken);

        if (!baseUrl || !username || !apiToken) {
            throw new Error('Jira is not configured. Set URL, Username, and Token in App Settings.');
        }

        return new JiraService(
            baseUrl.replace(/\/+$/, ''),
            username,
            apiToken,
        );
    }

    private async getSettingValue(read: IRead, key: string): Promise<string> {
        const setting = await read.getEnvironmentReader().getSettings().getById(key);
        return setting?.value || '';
    }
}

import { IHttp, IModify, IPersistence, IRead } from '@rocket.chat/apps-engine/definition/accessors';
import { ISlashCommand, SlashCommandContext } from '@rocket.chat/apps-engine/definition/slashcommands';
import { JiraBridgeApp } from '../JiraBridgeApp';

export class JiraSlashCommand implements ISlashCommand {
    public command = 'jira';
    public i18nParamsExample = 'quick "summary"';
    public i18nDescription = 'Create Jira issues from Rocket.Chat';
    public providesPreview = false;

    constructor(private readonly app: JiraBridgeApp) {}

    public async executor(
        context: SlashCommandContext,
        read: IRead,
        modify: IModify,
        http: IHttp,
        persistence: IPersistence,
    ): Promise<void> {
        await this.app.handleJiraSlashCommand(context, read, modify, http, persistence);
    }
}

# Jira Task Creator — Rocket.Chat App

A Rocket.Chat app that provides a `/jira` slash command to create Jira tasks directly from chat.

## Commands

| Command | Description |
|---|---|
| `/jira quick <summary>` | Create a task instantly with default project & type |
| `/jira form` | Open an interactive modal form with all fields |
| `/jira form <summary>` | Open form with pre-filled summary |
| `/jira draft <summary>` | Create task as draft (transitions to Backlog status, adds `draft` label) |
| `/jira me <summary>` | Create task and auto-assign to yourself |
| `/jira help` | Show help message |

If you type `/jira <anything>` without a recognized subcommand, it falls back to `quick` mode.

## Architecture

```
├── JiraApp.ts              # Main app entry, settings registration, modal submit handler
├── commands/
│   └── JiraCommand.ts      # Slash command router + all subcommand handlers
├── services/
│   └── JiraService.ts      # Jira REST API v2 client (create, transition, assign, search)
├── modals/
│   └── CreateTaskModal.ts  # UIKit modal builder for /jira form
├── enums/
│   ├── JiraSubcommand.ts   # Subcommand enum
│   └── SettingKey.ts       # Settings key enum
└── i18n/
    ├── en.json
    └── fa.json
```

## Settings (Admin Panel)

After installing the app, configure these in **Administration > Apps > Jira Task Creator > Settings**:

| Setting | Required | Description |
|---|---|---|
| Jira Base URL | Yes | e.g. `http://jira.internal:8080` |
| Jira Username | Yes | Service account username |
| Jira API Token / Password | Yes | API token (Cloud) or password (Server/DC) |
| Default Project Key | Yes | e.g. `DEV`, `PROJ` |
| Default Issue Type | No | Default: `Task` |
| Draft Status Name | No | Default: `Backlog` |

## Installation

### Option 1: Deploy via CLI

```bash
cd jira-rocketchat-app
npm install
npm run build
# Deploy directly to your Rocket.Chat instance
npx @rocket.chat/apps-cli deploy \
  --url http://rocketchat.internal:3000 \
  --username admin \
  --password admin
```

### Option 2: Package & Upload

```bash
npm install
npm run build
npx @rocket.chat/apps-cli package
```

Upload the generated `.zip` file via **Administration > Apps > Upload App**.

## Network Requirements

Both Rocket.Chat and Jira must be accessible from each other on the Docker network. If they're on the same `docker-compose` network, use the service name as the hostname:

```yaml
# docker-compose example
services:
  rocketchat:
    # ...
    networks:
      - internal

  jira:
    # ...
    networks:
      - internal

networks:
  internal:
    driver: bridge
```

Then set Jira Base URL to `http://jira:8080` (or whatever port Jira uses).

## User Mapping (for `/jira me`)

The `/jira me` command tries to find the Jira user by:
1. The sender's Rocket.Chat email address
2. The sender's Rocket.Chat username

For best results, ensure Jira usernames or emails match Rocket.Chat usernames/emails.

## Jira API Compatibility

- Uses **REST API v2** (`/rest/api/2/`) — works with both **Jira Server/DC** and **Jira Cloud**
- For Jira Server: uses `name` field for assignee
- Authentication: Basic Auth with username + password/token

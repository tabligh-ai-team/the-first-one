## Rocket.Chat → Jira (/jira) App

Rocket.Chat App برای ساخت Issue در Jira (هر دو روی Docker و داخل شبکه داخلی).

### Commands

- **quick create**: `/jira <summary>`
- **quick create + assign to me**: `/jira me <summary>`
- **modal create (فرم)**: `/jira form`
- **modal draft (ذخیره پیش‌نویس)**: `/jira draft`
- **draft quick save**: `/jira draft save <summary>`
- **draft list**: `/jira draft list`
- **draft send**: `/jira draft send <id>`
- **draft send + assign to me**: `/jira draft me <id>`
- **draft delete**: `/jira draft delete <id>`

### App settings (Rocket.Chat Admin → Apps → Jira Task Command)

- `jira_base_url`: مثل `http://jira:8080` یا `https://jira.company.local`
- `jira_api_path`: پیش‌فرض `'/rest/api/2'` (برای Jira Cloud معمولاً `'/rest/api/3'`)
- `jira_auth_type`: `basic` یا `bearer`
- `jira_basic_username` / `jira_basic_token`: برای Basic (ترجیحاً API token)
- `jira_bearer_token`: برای PAT (Bearer)
- `jira_project_key`: مثل `OPS`
- `jira_issue_type`: مثل `Task`
- `jira_default_assign_mode`: `none` یا `me`

### Packaging / Install

```bash
npm install
npm run package
```

فایل خروجی: `dist/jira-task-command_0.1.0.zip`

بعدش در Rocket.Chat: Admin → Apps → Upload App.

### Docker / Network notes

- این App داخل پروسس Rocket.Chat اجرا می‌شه؛ پس `jira_base_url` باید از داخل کانتینر Rocket.Chat resolve بشه.
- اگر Jira و Rocket.Chat روی یک docker network مشترک هستند، می‌تونید از hostname سرویس‌ها استفاده کنید (مثل `http://jira:8080`).

### Security expectations (پیشنهادی)

- یک **service account** با حداقل Permission برای `Create Issues` بسازید.
- توکن را فقط در Settings اپ ست کنید و دسترسی نصب/تنظیم اپ را محدود کنید.

## Rocket.Chat -> Jira Bridge (Internal Docker Network)

این پروژه یک **Rocket.Chat App** می‌سازد که با slash command `/jira` در Jira داخلی شما issue ایجاد می‌کند.

### قابلیت‌ها

- `/jira quick <summary>`  
  ساخت سریع issue با مقادیر پیش‌فرض (Project/IssueType/Priority).

- `/jira form`  
  باز شدن فرم تعاملی (Modal) و ثبت issue بعد از تکمیل فیلدها.

- `/jira draft save <summary> | <description>`  
  ذخیره Draft اختصاصی هر کاربر.

- `/jira draft send`  
  ارسال Draft ذخیره‌شده به Jira.

- `/jira draft clear`  
  حذف Draft.

- `/jira mine <summary>`  
  ساخت issue و assign مستقیم به خود کاربر (از طریق map کاربر Rocket.Chat به Jira).

---

## معماری

- اجرای کامل integration داخل Rocket.Chat App (Apps-Engine)؛
- بدون نیاز به باز کردن endpoint عمومی؛
- ارتباط مستقیم با Jira از داخل شبکه Docker داخلی؛
- Draftها در persistence خود App ذخیره می‌شوند (per-user).

---

## ساخت و Typecheck

```bash
npm install
npm run typecheck
```

---

## بسته‌بندی App برای نصب در Rocket.Chat

```bash
npx @rocket.chat/apps-cli package
```

خروجی zip را در Rocket.Chat > Administration > Apps > Upload بارگذاری کنید.

---

## تنظیمات مهم داخل Rocket.Chat App

بعد از نصب، این settingها را مقداردهی کنید:

- `Jira Base URL`  
  مثال: `http://jira:8080`

- `Jira Create Issue API Path`  
  پیش‌فرض: `/rest/api/2/issue`

- `Jira API Username`
- `Jira API Token / Password`
- `Default Jira Project Key`
- `Default Jira Issue Type`
- `Default Jira Priority` (اختیاری)
- `Jira assignee field key` (`accountId` یا `name`)
- `Rocket.Chat username -> Jira assignee map (JSON)`  
  مثال:
  ```json
  {
    "ali": "5f8a1234567890abcd",
    "sara": "jira.sara"
  }
  ```
- `Jira HTTP timeout (ms)`  
- `Verify Jira TLS certificate` (برای self-signed آزمایشی می‌توانید false بگذارید)

---

## Command Examples

```text
/jira quick قطعی VPN شعبه تهران
/jira quick گزارش باگ لاگین | کاربر بعد از MFA وارد نمی‌شود
/jira form
/jira draft save تحقیق انتخاب Elastic version | اول benchmark بگیر
/jira draft send
/jira mine رسیدگی به alert های backup
```

---

## Docker Network نکته عملیاتی

Rocket.Chat و Jira باید روی یک network مشترک باشند تا `Jira Base URL` قابل resolve باشد (مثل `http://jira:8080`).

نمونه:

```yaml
networks:
  internal_net:
    driver: bridge

services:
  rocketchat:
    image: registry.rocket.chat/rocketchat/rocket.chat:latest
    networks: [internal_net]

  jira:
    image: atlassian/jira-software:latest
    networks: [internal_net]
```

---

## نکات امنیتی/معماری

- توکن Jira فقط در App settings ذخیره می‌شود (password type) و در log چاپ نمی‌شود.
- timeout اجباری است تا slash command بلاک نشود.
- self-assign فقط با map صریح username انجام می‌شود تا اشتباه assign اتفاق نیفتد.

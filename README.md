# J.A.R.V.I.S.

A local voice-enabled assistant with a browser interface, configurable AI providers, email integration, and project browsing.

## Requirements

- Node.js
- Windows PowerShell and a microphone for the optional speech listener
- A local model server or API credentials for AI features

## Run

```powershell
npm install
npm start
```

Open `http://127.0.0.1:3030`. On Windows, `start-jarvis.bat` starts the server and opens the interface once it is listening.

To choose the directory Jarvis can browse, set `JARVIS_PROJECTS_DIR` before starting the server. If unset, it uses the directory containing the Jarvis project. Workspace file reads are limited to UTF-8 files under 512 KB.

Settings, email cache, saved preferences, and reminders are stored locally in `jarvis_config.json`, `jarvis_emails.json`, and `jarvis_personal.json`. These files are intentionally excluded from version control. Conversation history is stored in the browser.

## Example requests

- `Search GitHub for local voice assistants`
- `Compare prices of Sony WH-1000XM6`
- `Remember that I prefer concise replies`
- `Show memories`
- `Remind me in 15 minutes to take a break`
- `Remind me tomorrow at 9 am to review my notes`
- `Show reminders`

While Jarvis is open, due reminders appear in its interface. You can enable desktop notifications in Settings. Undelivered overdue reminders are delivered the next time you open Jarvis. Saved personal context is shared with local models; you can opt into using it with cloud providers in Settings. Memory and reminder commands work with the inference engine offline.

To rebuild the interface styles or run the integration tests, use `npm run build` and `npm test`.

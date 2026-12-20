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

Open `http://localhost:3030`. On Windows, `start-jarvis.bat` starts the server and opens the interface.

To choose the directory Jarvis can browse, set `JARVIS_PROJECTS_DIR` before starting the server. If unset, it uses the `Documents\Code` folder in your user profile.

Settings and generated email data are stored locally in `jarvis_config.json` and `jarvis_emails.json`. These files are intentionally excluded from version control; do not commit credentials or personal data.

# Chikki Assistant PC companion

Chikki's web app can queue two safe PC actions for a paired local companion: opening an `http(s)` URL and locking the screen. It does not execute arbitrary shell commands, read files, access credentials, shut down the computer, or provide unrestricted remote control.

## Server secret

Set a private `CHIKKI_PC_AGENT_TOKEN` in the cloud service environment. Do not commit the token to GitHub or place it in client-side code.

## Windows PC

Install Node.js, download this repository, and run the agent from PowerShell:

```powershell
$env:CHIKKI_SERVER_URL = "https://your-chikki-cloud-domain.example"
$env:CHIKKI_PC_AGENT_TOKEN = "use-the-same-private-token-as-the-server"
npm run pc-agent
```

Keep the process running while you want PC commands to be available. The mobile Chikki Assistant sends authenticated user requests to the cloud API; the local agent polls the cloud queue and executes only the allowlisted actions.

## API endpoints

- `GET /api/pc/status` — authenticated app status
- `POST /api/pc/actions` — authenticated enqueue endpoint with `open_url` or `lock_screen`
- `GET /api/pc/commands` — private agent polling endpoint protected by `X-Chikki-PC-Token`
- `POST /api/pc/heartbeat` — private agent heartbeat endpoint

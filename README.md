# StudyMate

AI StudyMate is an AI-powered LeetCode study assistant for Windows. It tracks solved problems, syncs progress to **Google Sheets** and **Notion**, analyzes your weak topics with **Coral SQL**, recommends problems with **Gemini**, and can schedule study sessions into **Google Calendar**.

Built for learners and hackathons: no Docker required, no paid platforms required, and the repo is ready for GitHub.

---

## Project workflow

1. Configure backend credentials and integration secrets.
2. Start the backend and frontend.
3. Use the UI to mark problems solved and view AI recommendations.
4. Connect Google Calendar to schedule study sessions automatically.

---

## Quick start

### 1. Open the project

Clone the repo and open it in your editor.

### 2. Configure environment variables

Copy the example file:

```powershell
copy backend\.env.example backend\.env
```

Edit `backend/.env` and add your values.

### 3. Add Google Sheets credentials

Save your Google service account key as:

```text
backend/credentials.json
```

### 4. Optional: Add Google Calendar OAuth client

Save your OAuth client file as:

```text
backend/google_oauth_client.json
```

And add any calendar-specific configuration to `.env` if needed.

### 5. Start the project

Run the launcher:

```powershell
start_project.bat
```

On macOS/Linux use `./start_project.sh` instead. Either launcher will:

- create a Python virtual environment
- install backend dependencies
- start the backend on `http://127.0.0.1:8000`
- start the frontend on `http://127.0.0.1:5173`

---

## What to configure

Copy `backend/.env.example` to `backend/.env` and fill in the keys.

| Variable | Purpose |
|----------|---------|
| `NOTION_API_KEY` | Notion integration token ([create integration](https://www.notion.so/my-integrations)) |
| `NOTION_DATABASE_ID` | Notion database ID for LeetCode progress |
| `GOOGLE_SHEET_NAME` | Google Sheets title (default: `AI StudyMate LeetCode Progress`) |
| `GEMINI_API_KEY` | Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey) |
| `GOOGLE_CREDENTIALS_PATH` | Path to service account JSON (default: `credentials.json`) |

> Note: Google Sheets integration uses a service account JSON file, not a plain API key.

---

## Google Sheets setup

1. In Google Cloud Console, create a project.
2. Enable APIs: Google Sheets API and Google Drive API.
3. Create a service account and download the JSON key.
4. Save it as `backend/credentials.json`.
5. Run:

```powershell
python scripts\setup_google_sheet.py
```

6. If necessary, open the spreadsheet URL printed by the script and share the sheet with the service account email as Editor.
- [Sample Google sheet](https://docs.google.com/spreadsheets/d/1ImCpmKlE1EMQuX1eMdgtiLKhuvkij-hNDaBx3AZK2LI/edit)

### Auto-created sheet columns

- `problem`
- `topic`
- `difficulty`
- `status`
- `time_taken`
- `weakness_score`
- `date_solved`

---

## Notion setup

1. Create a Notion integration at https://www.notion.so/my-integrations.
2. Create a database with these properties:
   - **Problem Name** (title)
   - **Topic** (text)
   - **Difficulty** (select: Easy, Medium, Hard)
   - **Status** (select: Solved, Unsolved, In Progress)
   - **Time Taken** (number)
   - **Date** (date)
   - **Platform** (select: LeetCode)
   [Sample notion sheet](https://app.notion.com/p/37de5faf8e7c83599ce9012e0bfcae7d?v=366e5faf8e7c83199d2408bfc0595d36)
3. Share the database with your integration.
4. Put the database ID into `NOTION_DATABASE_ID`.
5. Verify the integration:

```powershell
python scripts\setup_notion.py
```

---

## Google Calendar setup

1. Create an OAuth client in Google Cloud Console.
2. Add `http://127.0.0.1:8000/calendar/oauth2callback` as an authorized redirect URI.
3. Download the OAuth client JSON and save it as:

```text
backend/google_oauth_client.json
```

4. In the app, click **Connect Google Calendar** and complete the consent flow.
5. Refresh calendar status in the UI, then click **Schedule to Calendar** to create study sessions.

---

## Application workflow

### Backend

- `backend/app/main.py` starts a FastAPI server.
- Routes include:
  - `POST /solve` — log solved problems and sync to Sheets, Notion, and Coral
  - `GET /recommend` — return AI recommendations and weak topics
  - `GET /stats` — summary stats
  - `POST /calendar/schedule` — schedule recommended study sessions
  - `GET /calendar/auth_url` — start Google Calendar auth flow
  - `GET /calendar/status` — check if calendar is connected

### Frontend

- Uses React, Vite, and Tailwind.
- Displays AI recommendations and an option to connect Google Calendar.
- Schedules recommended problems as calendar events.

---

## Coral SQL

Coral is installed at `backend/coral/coral.exe`.

Configure it with:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\configure_coral.ps1
```

Queries can analyze weak topics and unsolved problems.

Example:

```sql
SELECT topic, AVG(weakness_score) AS avg_weak
FROM sheets.leetcode_progress
GROUP BY topic
ORDER BY avg_weak DESC;
```

Run Coral tests:

```powershell
powershell -File scripts\test_coral_sql.ps1
```

---

## Repository structure

```text
mystudymate/
├── backend/          # FastAPI backend, services, Coral files
├── frontend/         # React + Vite frontend
├── scripts/          # setup and helper scripts
├──  # project bootstrapper
└── README.md   # this documentation
```

---

## GitHub-ready notes

- Keep `backend/.env`, `backend/credentials.json`, and `backend/google_oauth_client.json` out of version control.
- Use `.gitignore` to exclude generated files, tokens, and local secrets.
- Commit only source code, scripts, and documentation.

---

## Troubleshooting

- If the frontend cannot connect: verify the backend is running at `http://127.0.0.1:8000`.
- If Google Calendar auth fails: confirm the redirect URI is registered.
- If Notion sync fails: ensure `NOTION_API_KEY` and `NOTION_DATABASE_ID` are correct.
- If Google Sheets setup fails: ensure the service account has Editor access to the spreadsheet.
- If PowerShell scripts are blocked:

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

---

## Youtube
- https://youtu.be/lRFkDgFjvaU

## License

MIT License — free to use for learning, hackathons, and personal projects.


---

## Running the tests

```bash
cd backend
pip install -r requirements.txt -r requirements-dev.txt
python -m pytest -q          # offline: no Google/Notion/Gemini credentials needed

cd ../frontend
npm ci && npm run build      # type-checks and builds
```

The same checks run on every pull request via GitHub Actions (`.github/workflows/ci.yml`).


## Deployment

The repository does not contain a hosting-provider deployment manifest or a hard-coded production API URL. Configure the frontend API URL in your hosting provider's environment settings when creating a new deployment. See the project setup instructions above for local development.


## Troubleshooting

**"Can't reach the backend"**
The banner now says *why*. On a free hosting plan the server sleeps when idle and can take a minute or two to wake,
so the app retries for up to ~2 minutes before giving up. If it still fails:

| Reason shown | What to check |
|--------------|---------------|
| "VITE_API_URL was not set when this site was built" | Set `VITE_API_URL` on the frontend host to your backend URL and **redeploy the frontend** (Vite bakes it in at build time). |
| "no /health route" | `VITE_API_URL` points at the wrong service. |
| "HTTP 502/503" | Backend is still booting or crashed: check its logs. |
| "browser could not connect" | Server down, wrong URL, or CORS. If you set `CORS_ORIGINS`, it must include your frontend's URL. |

Open `<your backend URL>/health` in a browser. It should return `{"status":"ok", ...}` and shows whether Google
credentials (`sheets_configured`) and server-side voice (`voice_transcription`) are set up.

**Microphone: "speech-recognition service could not connect"**
Chrome's built-in speech recognition talks to Google's servers, which some browsers (Brave, some Chromium builds)
and networks (VPNs, firewalls) block. StudyMate now falls back automatically: tap the mic, speak, tap again to send,
and the audio is transcribed by the backend. This needs `GEMINI_API_KEY` set on the backend. Typing always works.


## Render environment variables (backend service)

| Key | Value | Notes |
|-----|-------|-------|
| `GOOGLE_CREDENTIALS_JSON` | the **entire** service-account JSON on one line | **Required.** `credentials.json` does not exist on Render, so `GOOGLE_CREDENTIALS_PATH` does nothing there. Make it one line with `python3 -c "import json;print(json.dumps(json.load(open('credentials.json'))))"` |
| `GOOGLE_SHEET_ID` | id from the sheet URL | Share the sheet with the `client_email` in the JSON as **Editor** |
| `GEMINI_API_KEY` | your key | Optional: AI advice + microphone fallback |
| `GEMINI_MODEL` | e.g. `gemini-3.5-flash` | Optional: leave empty to auto-select |
| `NOTION_API_KEY`, `NOTION_DATABASE_ID` | | Optional |

Not needed on Render: `API_BASE_URL` (unused), `OAUTHLIB_INSECURE_TRANSPORT` (only for plain-http local dev; the app sets it itself when needed), `GOOGLE_CREDENTIALS_PATH`.

Frontend (static site): `VITE_API_URL=https://<your-backend>.onrender.com`. It is baked in at build time, so **redeploy the frontend after changing it**.

Check it worked: open `https://<your-backend>.onrender.com/health`. You want `"sheets_configured": true`. The `hints` list says what is still missing.

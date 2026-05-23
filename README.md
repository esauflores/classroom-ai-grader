# Classroom AI Grader

AI-powered grading system for Google Classroom assignments. Built on Google Cloud with a React frontend, Hono.js API, and a Python AI pipeline using Gemini.

## How It Works

1. Teacher signs in with Google — grants access to Classroom courses, rosters, and submissions
2. The pipeline extracts courses, students, assignments, and submissions from Google Classroom API
3. Submission attachments are downloaded from Google Drive to Cloud Storage
4. Gemini on Vertex AI grades submissions
5. Results are stored in BigQuery and displayed in the dashboard

## Modules

### `app/` — React + Vite + TypeScript frontend

| Variable                | Required | Description                |
| ----------------------- | -------- | -------------------------- |
| `VITE_GOOGLE_CLIENT_ID` | yes      | Google OAuth web client ID |

Sign-in page and dashboard displaying grading stats (student performance, assignment stats, grade distribution). Built with React 19, Tailwind CSS, Framer Motion, Recharts, Zustand, Google OAuth.

### `api/` — Hono.js API server (TypeScript)

| Variable               | Required | Description                                            |
| ---------------------- | -------- | ------------------------------------------------------ |
| `GCP_PROJECT_ID`       | yes      | Google Cloud project ID                                |
| `GCP_DATASET_ID`       | no       | BigQuery dataset (default: `classroom_grader`)         |
| `GCP_LOCATION`         | yes      | BigQuery location                                      |
| `GOOGLE_CLIENT_ID`     | yes      | Google OAuth web client ID                             |
| `GOOGLE_CLIENT_SECRET` | yes      | Google OAuth client secret                             |
| `GOOGLE_REDIRECT_URI`  | yes      | OAuth redirect URI (e.g. `http://localhost:5173`)      |
| `CORS_ORIGIN`          | no       | Allowed CORS origin (default: `http://localhost:5173`) |

Handles teacher registration (Google OAuth, stores refresh tokens in Secret Manager) and serves analytics queries from BigQuery.

### `pipeline/` — Python AI grading pipeline

| Variable         | Required | Description                                        |
| ---------------- | -------- | -------------------------------------------------- |
| `GCP_PROJECT_ID` | yes      | Google Cloud project ID                            |
| `GCP_DATASET_ID` | no       | BigQuery dataset (default: `classroom_grader`)     |
| `GCP_LOCATION`   | yes      | Vertex AI location                                 |
| `AI_MODEL`       | no       | Gemini model version (default: `gemini-2.5-flash`) |

Runs on demand (not a server). Requires access to:

- **Google Classroom API** — fetches courses, students, assignments, submissions (uses stored OAuth tokens)
- **Google Drive API** — downloads submission attachments to Cloud Storage
- **Secret Manager** — reads teacher OAuth tokens
- **BigQuery** — reads/writes grading data
- **Vertex AI** — runs Gemini for grading

## Getting Started

```bash
# Copy environment variables
cp .env.example .env

# Start web services
docker compose up
```

The pipeline is not included in compose — run it separately or trigger on demand.

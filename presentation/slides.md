---
theme: default
title: Classroom AI Grader
info: AI-powered grading pipeline for Google Classroom
author: César Flores
---

# Classroom AI Grader

### César Flores

---

# The Problem

| Teacher | Student |
|---------|---------|
| 60 students, 3 courses | Submitted but no feedback |
| Grading takes my evenings | Did I get it right? |
| Resubmissions waste time | Can I improve before the deadline? |
| Can't spot who's falling behind | I want to fix my work |

**Both sides need faster, better feedback.**

---

# The Solution

An automated pipeline that grades assignments with AI and shows actionable analytics.

- Teacher connects once, pipeline runs on schedule
- Every submission gets instant AI feedback
- Dashboard shows who needs help at a glance

---

# System Architecture

```
Teacher ──► React (OAuth) ──► Hono API ──► Secret Manager (token)
                                               │
                                               ▼
Cloud Scheduler ──► Cloud Run ──► extract() ──► BigQuery ◄── Grade ◄── GCS
     │                 Job          │  ▲          ▲  │         │        ▲
     │                              │  │          │  │         │        │
     │              ┌───────────────┘  │          │  │         │        │
     │              ▼                  │          │  │         ▼        │
     │         Google Classroom ───────┘          │  │    Vertex AI     │
     │              │                             │  │    Gemini        │
     │              ▼                             │  │         │        │
     │         Google Drive ──────────────────────┘  │         │        │
     │                                               │         └────────┘
     │                                               │
     ▼                                               ▼
  Every 5 min                                   Hono API ──► React Dashboard
```

---

# 1. Connect Once

Teacher signs in with Google. Credentials stored securely.

Courses, assignments, and student rosters sync automatically.

**One-time setup — no repeated logins.**

---

# 2. AI Grades Everything

**Gemini 2.5 Flash** evaluates every submission.

- **With a rubric** → scores each criterion
- **No rubric** → grades on correctness, completeness, quality, effort

Code, essays, spreadsheets, notebooks — all handled.

---

# 3. Student Performance

Open `/stats`, pick a course, see:

- **At-risk students** with lowest scores
- **Top performers**
- Full student table with averages
- Grade distribution charts per assignment

Click any student → individual history with AI feedback.

---

# 4. Assignment Deep Dive

Click any assignment to see:

- Submitted vs total enrolled
- Min / Max / Average scores
- Late submissions flagged
- Grade distribution chart
- Every submission with score and feedback

---

# 5. Resubmissions, Handled

Student submits → AI grades → Feedback delivered

Student improves → Resubmits → **Auto re-graded**

Dashboard shows only the **best score** per submission.

---

# Architecture

| Layer | Technology |
|-------|-----------|
| Pipeline | Python · Vertex AI Gemini 2.5 |
| API | Hono · TypeScript · Node.js |
| Frontend | React · Vite · Tailwind · Recharts |
| Storage | Google Cloud Storage |
| Warehouse | BigQuery |
| Auth | OAuth 2.0 · Secret Manager |
| Deploy | Cloud Run · Cloud Build · Cloud Scheduler |

---

# Key Features

- 🔐 OAuth 2.0 — auto-refresh tokens, no hardcoded credentials
- 📂 Multi-course support with per-course filtering
- 🤖 AI grading — rubric-based or criteria-based
- 🔄 Resubmission detection and automatic re-grading
- ⏰ Late submission flagging
- ♻️ Idempotent — safe to re-run at any time

---

# Thank You

**Classroom AI Grader**

César Flores

# AttendAI — AI-Based Smart Attendance Monitoring System

Live face-recognition attendance + generative-AI reports + role-based dashboards.
Built with FastAPI, React (CRA + Tailwind), MongoDB, OpenCV, and Google Gemini.

## Roles & default credentials
| Role    | Email                  | Password    |
|---------|------------------------|-------------|
| Admin   | admin@attendai.com     | Admin@123   |
| Teacher | teacher@attendai.com   | Teacher@123 |
| Student | student1@attendai.com  | Student@123 |

Additional students: `student2/3/4@attendai.com` (same password).

## Feature highlights
- **Auth** — JWT, bcrypt, role-based access (admin/teacher/student), forgot/change password.
- **Admin console** — CRUD teachers/students/subjects, view attendance, defaulters, reports.
- **Live webcam attendance** — OpenCV multi-face detection + phash embedding matching, duplicate prevention, unknown-face warnings, confidence scores.
- **Face registration** — students capture 3–5 photos or upload images.
- **AI Chatbot (Gemini 2.5 Flash)** — role-aware Q&A grounded on today's data.
- **AI reports** — daily / weekly / monthly markdown reports.
- **Parent-email drafting** — click a defaulter to generate a formal email.
- **Predictive risk** — low/medium/high per student based on attendance %.
- **Dashboards** — Recharts line + pie charts, IBM Carbon-style square-edge UI, dark & light mode.

## Stack
- Frontend: React 19 (CRA) + Tailwind + Recharts + lucide-react + IBM Plex Sans.
- Backend: FastAPI, motor (MongoDB async), PyJWT, bcrypt, OpenCV, ImageHash, `emergentintegrations`.
- Storage: MongoDB (auto-seeded on first boot).
- LLM: Google Gemini 2.5 Flash via the Emergent Universal LLM Key.

## Local run
Everything runs under supervisor. Services auto-reload on file changes.
- Frontend on `:3000` (proxied via preview URL).
- Backend on `:8001`, all routes under `/api/*`.

Environment variables live in `/app/backend/.env` and `/app/frontend/.env`.

## Notes / design decisions
- The problem statement asked for MySQL + `face_recognition` (dlib) + IBM watsonx.ai. To ship a working demo in this container:
  - **MySQL → MongoDB** (chosen by the user as fallback since mysqld was unavailable).
  - **face_recognition → OpenCV Haar + `imagehash.phash`** (lightweight, no native compilation).
  - **IBM watsonx → Google Gemini 2.5 Flash** (chosen by the user; free via Emergent LLM key).

## Directory layout
```
/app
├── backend/
│   ├── server.py            # all FastAPI routes
│   ├── requirements.txt
│   └── .env
├── frontend/
│   ├── src/
│   │   ├── App.js
│   │   ├── index.css        # IBM Carbon theme
│   │   ├── components/{AppShell,Chatbot}.jsx
│   │   ├── pages/{Landing,Login,Dashboard,LiveAttendance,FaceRegister,Users,Subjects,Attendance,Reports,Defaulters}.jsx
│   │   └── lib/{api,auth,theme}.js(x)
│   └── .env
└── memory/{PRD.md,test_credentials.md}
```

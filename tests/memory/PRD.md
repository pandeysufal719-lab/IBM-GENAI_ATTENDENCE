# AttendAI – PRD

## Original problem statement
Build "AttendAI – AI-Based Smart Attendance Monitoring System Using Computer Vision and Generative AI". Multi-role platform (Admin / Teacher / Student) with live webcam face-recognition attendance, anti-proxy checks, generative-AI reports, predictive analytics, chatbot, dashboards, and CRUD management. Upgraded into a **college-ERP-style** system with subject-wise attendance, timetable, internal marks, audit logs, PDF/Excel exports, and enhanced face pipeline.

## Tech stack (as delivered)
- **Frontend**: React (CRA), Tailwind, Recharts, lucide-react, IBM Plex Sans, IBM Carbon-style design.
- **Backend**: FastAPI + JWT + MongoDB (motor). MySQL requested but the container has no mysqld; MongoDB (user-approved fallback) is used.
- **Vision**: OpenCV Haar cascade (detection) + perceptual hashing (`imagehash.phash`) + top-3-mean matching + variance-based liveness check. Replaces `face_recognition`/dlib for container reliability.
- **Generative AI**: Google **Gemini 2.5 Flash** via `emergentintegrations` and the Emergent Universal LLM key (chosen over IBM watsonx.ai since no IBM credentials).

## User personas
- **Admin** – manages teachers/students/subjects/timetable, reviews audit logs, sees system-wide analytics, generates reports.
- **Teacher** – runs live webcam attendance, auto-selects current subject from timetable, edits records, records internal marks, generates AI reports.
- **Student** – registers face (min 5 images), sees personal attendance %, AI feedback, timetable, internal marks, risk level.

## Core requirements (all delivered)
1. Role-based auth (JWT, bcrypt, forgot-password, change-password).
2. Admin CRUD for teachers/students/subjects with full ERP fields.
3. Extended **Student** profile: name, email, roll number, enrollment number, phone, department, semester, section.
4. Extended **Subject** profile: code, name, department, semester, section, faculty.
5. Face registration (webcam capture + upload) — **minimum 5 images enforced** + variance-based **liveness/spoof check**.
6. Live webcam attendance — multi-face detection, top-3-mean similarity matching, confidence scores, duplicate prevention, unknown-face warnings, spoof detection.
7. **Weekly timetable** module (day/start/end/subject/semester/section/faculty) + `GET /timetable/current` returns the slot currently running. Live attendance can `auto_slot` to only mark during scheduled classes.
8. **Internal Assessment** module: Assignment /20 + Class Test /25 + Mid Sem /30 + Attendance /25 → total /100 (attendance auto-computed).
9. Attendance history — filter by subject/date range, edit, CSV/**PDF**/**Excel** exports.
10. Analytics: totals, 7-day trend, subject breakdown, defaulters list, per-student risk (low/medium/high).
11. Gemini-powered: chatbot (grounded on live data), daily/weekly/monthly reports, parent-email drafts, **trend analysis**, **faculty recommendations**.
12. **Audit logs** for every login / user CRUD / timetable CRUD / face registration / etc.
13. IBM Carbon-style UI: sidebar+topbar, dark/light mode toggle, staggered card animations, subtle hover elevation.

## What's been implemented (2026-01-08)
### Session 1 – MVP
- FastAPI backend (`/app/backend/server.py`) with 20+ endpoints (auth, users, subjects, face, attendance, analytics, ai, chat).
- Auto seed on startup: 1 admin, 1 teacher, 4 students, 4 subjects, 30 days of synthetic attendance.
- OpenCV + phash face pipeline (0.70 threshold, duplicate-per-day check, unknown/low-confidence warnings).
- Gemini chat / report / parent-email via `emergentintegrations`.
- React frontend: Landing, Login, role-guarded routes, dashboards, live attendance, face registration, users/subjects/attendance/reports/defaulters pages, floating chatbot, dark/light theme.

### Session 2 – College-ERP upgrade
- Extended `User`/`Subject` models with ERP fields; auto-backfill for existing rows.
- **Timetable** collection + endpoints (list/create/update/delete/current) + weekly grid UI.
- **Internal marks** collection + list/upsert endpoints + editable UI with attendance auto-calc.
- **Audit logs** utility + admin-only viewer.
- **PDF & Excel export** endpoints (reportlab + openpyxl) and buttons on Attendance & Reports pages.
- Enhanced face registration: **min 5 images**, variance-based liveness rejection, near-duplicate embedding filter.
- Enhanced attendance mark: `auto_slot` mode auto-selects subject from current timetable slot; variance spoof check; top-3-mean embedding match.
- AI `/trend` and `/faculty-recommendations` endpoints powered by Gemini.
- 3 additional teachers seeded; students seeded with enrollment_number / phone / semester / section.
- Weekly timetable seeded (Mon-Fri, 5 slots/day for CSE Sem 5 Section A).
- Sidebar nav expanded (Timetable, Internal Marks, Audit Logs per role).
- Staggered dashboard card animations + hover elevate.

## Testing status
- **Iteration 1** (MVP): 25/27 backend + all 3 role frontend flows passed.
- **Iteration 2** (upgrade): 45/50 (3 critical bugs identified).
- **Iteration 3** (retest): **23/23 upgrade tests + 27/27 regression tests pass**. No open issues.

## Backlog / P1
- Split `server.py` into per-domain routers (auth, users, subjects, timetable, internal, attendance, analytics, ai, reports, face, audit).
- Real face-recognition library (dlib/insightface) instead of phash for higher accuracy.
- Email delivery for parent notifications (SendGrid/Resend).
- Rate-limit AI endpoints; return 503 for LLM quota errors.
- Session-based attendance grouping (currently per single frame).
- Backfill script for enrollment_number/phone on pre-existing students.

## P2
- Docker compose for local install.
- Streaming chatbot responses via SSE.
- Bulk CSV import for students.
- Real IBM Granite / watsonx.ai adapter (needs user's IBM Cloud key).
- Semester/section-scoped reporting UI.

"""AttendAI upgrade v2 tests: timetable, internal marks, audit, exports, AI trend/rec,
face register enhancements, attendance auto_slot, extended user/subject schema."""
import os
import io
import base64
import uuid
import pytest
import requests
from PIL import Image

BASE_URL = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
API = f"{BASE_URL}/api"

ADMIN = ("admin@attendai.com", "Admin@123")
TEACHER = ("teacher@attendai.com", "Teacher@123")
STUDENT = ("student1@attendai.com", "Student@123")


def _login(email, password):
    return requests.post(f"{API}/auth/login", json={"email": email, "password": password}, timeout=15)


def _headers(t):
    return {"Authorization": f"Bearer {t}", "Content-Type": "application/json"}


@pytest.fixture(scope="session")
def admin_token():
    r = _login(*ADMIN); assert r.status_code == 200; return r.json()["access_token"]


@pytest.fixture(scope="session")
def teacher_token():
    r = _login(*TEACHER); assert r.status_code == 200; return r.json()["access_token"]


@pytest.fixture(scope="session")
def student_token():
    r = _login(*STUDENT); assert r.status_code == 200; return r.json()["access_token"]


def _blank_url(color=(255, 255, 255)):
    img = Image.new("RGB", (200, 200), color)
    buf = io.BytesIO(); img.save(buf, format="PNG")
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()


def _noisy_url():
    import numpy as np
    arr = (np.random.rand(200, 200, 3) * 255).astype("uint8")
    img = Image.fromarray(arr)
    buf = io.BytesIO(); img.save(buf, format="PNG")
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()


# ------------- Timetable -------------
class TestTimetable:
    def test_list_timetable_seeded(self, admin_token):
        r = requests.get(f"{API}/timetable", headers=_headers(admin_token))
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, list)
        assert len(data) >= 1, "Expected seeded timetable slots"

    def test_current_slot_shape(self, student_token):
        r = requests.get(f"{API}/timetable/current", headers=_headers(student_token))
        assert r.status_code == 200
        d = r.json()
        assert "now" in d and "day" in d and "slot" in d

    def test_teacher_cannot_post(self, teacher_token, admin_token):
        subs = requests.get(f"{API}/subjects", headers=_headers(admin_token)).json()
        r = requests.post(f"{API}/timetable",
            json={"day": "Monday", "start_time": "16:00", "end_time": "17:00",
                  "subject_id": subs[0]["id"]},
            headers=_headers(teacher_token))
        assert r.status_code == 403

    def test_admin_crud_timetable(self, admin_token):
        subs = requests.get(f"{API}/subjects", headers=_headers(admin_token)).json()
        r = requests.post(f"{API}/timetable",
            json={"day": "Saturday", "start_time": "10:00", "end_time": "11:00",
                  "subject_id": subs[0]["id"], "semester": 5, "section": "A"},
            headers=_headers(admin_token))
        assert r.status_code == 200, r.text
        body = r.json()
        assert "_id" not in body, f"ObjectId leaked into POST /timetable response: {body}"
        tid = body["id"]
        r2 = requests.patch(f"{API}/timetable/{tid}",
            json={"day": "Saturday", "start_time": "11:00", "end_time": "12:00",
                  "subject_id": subs[0]["id"]},
            headers=_headers(admin_token))
        assert r2.status_code == 200
        r3 = requests.delete(f"{API}/timetable/{tid}", headers=_headers(admin_token))
        assert r3.status_code == 200


# ------------- Internal Marks -------------
class TestInternal:
    def test_list_internal_seeded(self, admin_token):
        r = requests.get(f"{API}/internal", headers=_headers(admin_token))
        assert r.status_code == 200
        rows = r.json()
        assert len(rows) >= 1
        row = rows[0]
        for k in ("assignment", "class_test", "mid_sem", "attendance_marks",
                  "attendance_percent", "total"):
            assert k in row

    def test_student_only_sees_own(self, student_token, admin_token):
        me = requests.get(f"{API}/auth/me", headers=_headers(student_token)).json()
        r = requests.get(f"{API}/internal", headers=_headers(student_token))
        assert r.status_code == 200
        for row in r.json():
            assert row["student_id"] == me["id"]

    def test_upsert_and_persist(self, teacher_token, admin_token):
        students = requests.get(f"{API}/users?role=student", headers=_headers(admin_token)).json()
        subs = requests.get(f"{API}/subjects", headers=_headers(admin_token)).json()
        r = requests.post(f"{API}/internal",
            json={"student_id": students[0]["id"], "subject_id": subs[0]["id"],
                  "assignment": 18, "class_test": 22, "mid_sem": 27},
            headers=_headers(teacher_token))
        assert r.status_code == 200
        # verify persistence
        rows = requests.get(f"{API}/internal",
                            params={"student_id": students[0]["id"], "subject_id": subs[0]["id"]},
                            headers=_headers(admin_token)).json()
        assert any(row["assignment"] == 18 and row["class_test"] == 22 and row["mid_sem"] == 27
                   for row in rows)

    def test_upsert_out_of_range(self, teacher_token, admin_token):
        students = requests.get(f"{API}/users?role=student", headers=_headers(admin_token)).json()
        subs = requests.get(f"{API}/subjects", headers=_headers(admin_token)).json()
        r = requests.post(f"{API}/internal",
            json={"student_id": students[0]["id"], "subject_id": subs[0]["id"],
                  "assignment": 25, "class_test": 10, "mid_sem": 10},
            headers=_headers(teacher_token))
        assert r.status_code == 400


# ------------- Audit -------------
class TestAudit:
    def test_admin_can_list(self, admin_token):
        # login itself should have created an entry
        r = requests.get(f"{API}/audit-logs", headers=_headers(admin_token))
        assert r.status_code == 200
        docs = r.json()
        assert isinstance(docs, list) and len(docs) >= 1
        assert any(d["action"] == "auth.login" for d in docs)

    def test_teacher_forbidden(self, teacher_token):
        r = requests.get(f"{API}/audit-logs", headers=_headers(teacher_token))
        assert r.status_code == 403


# ------------- Reports (PDF/Excel) -------------
class TestReports:
    def test_pdf_export(self, admin_token):
        r = requests.get(f"{API}/reports/attendance.pdf", headers=_headers(admin_token))
        assert r.status_code == 200
        assert r.headers.get("content-type", "").startswith("application/pdf")
        assert r.content[:4] == b"%PDF"

    def test_xlsx_export(self, teacher_token):
        r = requests.get(f"{API}/reports/attendance.xlsx", headers=_headers(teacher_token))
        assert r.status_code == 200
        ct = r.headers.get("content-type", "")
        assert "spreadsheetml" in ct or "openxmlformats" in ct

    def test_student_forbidden(self, student_token):
        r = requests.get(f"{API}/reports/attendance.pdf", headers=_headers(student_token))
        assert r.status_code == 403


# ------------- AI trend/recommendations -------------
class TestAI2:
    def test_trend(self, admin_token):
        r = requests.get(f"{API}/ai/trend", headers=_headers(admin_token), timeout=60)
        if r.status_code == 500 and ("budget" in r.text.lower() or "quota" in r.text.lower()):
            pytest.skip("LLM quota exhausted")
        assert r.status_code == 200, r.text
        assert r.json().get("analysis")

    def test_faculty_rec(self, teacher_token):
        r = requests.get(f"{API}/ai/faculty-recommendations",
                         headers=_headers(teacher_token), timeout=60)
        if r.status_code == 500 and ("budget" in r.text.lower() or "quota" in r.text.lower()):
            pytest.skip("LLM quota exhausted")
        assert r.status_code == 200, r.text
        assert r.json().get("recommendations")


# ------------- Face register enhancements -------------
class TestFaceRegister:
    def test_min_images(self, student_token):
        r = requests.post(f"{API}/face/register",
            json={"images": [_blank_url()] * 3},
            headers=_headers(student_token))
        assert r.status_code == 400
        assert "5" in r.text or "minimum" in r.text.lower() or "at least" in r.text.lower()

    def test_low_variance_no_face(self, student_token):
        # 5 blank white images -> liveness fails / no usable face
        r = requests.post(f"{API}/face/register",
            json={"images": [_blank_url()] * 5},
            headers=_headers(student_token))
        assert r.status_code == 400
        assert "usable" in r.text.lower() or "liveness" in r.text.lower() or "face" in r.text.lower()


# ------------- Attendance mark auto_slot -------------
class TestAttendanceAutoSlot:
    def test_auto_slot(self, teacher_token):
        r = requests.post(f"{API}/attendance/mark",
            json={"image": _noisy_url(), "auto_slot": True},
            headers=_headers(teacher_token))
        # Either 400 (no slot) or 200 (there is a slot). Both acceptable.
        assert r.status_code in (200, 400)

    def test_manual_subject(self, teacher_token, admin_token):
        subs = requests.get(f"{API}/subjects", headers=_headers(admin_token)).json()
        r = requests.post(f"{API}/attendance/mark",
            json={"image": _noisy_url(), "subject_id": subs[0]["id"], "auto_slot": False},
            headers=_headers(teacher_token))
        assert r.status_code == 200


# ------------- Extended schema -------------
class TestExtendedSchema:
    def test_student_has_new_fields(self, admin_token):
        students = requests.get(f"{API}/users?role=student", headers=_headers(admin_token)).json()
        assert len(students) >= 1
        # Backfill: every student row must have semester and section keys populated
        for s in students:
            assert "enrollment_number" in s and "phone" in s and "semester" in s and "section" in s, \
                f"Extended fields missing on student row: {s}"
            assert s.get("semester") == 5, f"Backfill semester!=5 on {s['email']}"
            assert s.get("section") == "A", f"Backfill section!='A' on {s['email']}"

    def test_subject_has_semester_section(self, admin_token):
        subs = requests.get(f"{API}/subjects", headers=_headers(admin_token)).json()
        assert any(s.get("semester") is not None and s.get("section") for s in subs), \
            "No seeded subject has semester/section"

    def test_create_user_persists_new_fields(self, admin_token):
        email = f"test_{uuid.uuid4().hex[:6]}@attendai.com"
        r = requests.post(f"{API}/users", json={
            "email": email, "password": "Passw0rd!", "name": "TEST Extended",
            "role": "student", "roll_no": "TEST-8888",
            "enrollment_number": "EN-TEST-8888", "phone": "+91-9000000000",
            "semester": 6, "section": "B"
        }, headers=_headers(admin_token))
        assert r.status_code == 200, r.text
        uid = r.json()["id"]
        # verify GET
        got = requests.get(f"{API}/users?role=student", headers=_headers(admin_token)).json()
        me = next((u for u in got if u["id"] == uid), None)
        assert me is not None
        assert me.get("enrollment_number") == "EN-TEST-8888"
        assert me.get("phone") == "+91-9000000000"
        assert me.get("semester") == 6
        assert me.get("section") == "B"
        # cleanup
        requests.delete(f"{API}/users/{uid}", headers=_headers(admin_token))

    def test_create_subject_persists_semester_section(self, admin_token):
        code = f"TST{uuid.uuid4().hex[:4].upper()}"
        r = requests.post(f"{API}/subjects",
            json={"code": code, "name": "TEST Subj Ext", "department": "CS",
                  "semester": 7, "section": "C"},
            headers=_headers(admin_token))
        assert r.status_code == 200
        sid = r.json()["id"]
        subs = requests.get(f"{API}/subjects", headers=_headers(admin_token)).json()
        me = next((s for s in subs if s["id"] == sid), None)
        assert me is not None
        assert me.get("semester") == 7
        assert me.get("section") == "C"
        # PATCH semester/section
        rp = requests.patch(f"{API}/subjects/{sid}",
            json={"code": code, "name": "TEST Subj Ext", "department": "CS",
                  "semester": 8, "section": "D"},
            headers=_headers(admin_token))
        assert rp.status_code == 200, rp.text
        subs2 = requests.get(f"{API}/subjects", headers=_headers(admin_token)).json()
        me2 = next((s for s in subs2 if s["id"] == sid), None)
        assert me2 is not None
        assert me2.get("semester") == 8
        assert me2.get("section") == "D"
        requests.delete(f"{API}/subjects/{sid}", headers=_headers(admin_token))

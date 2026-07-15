"""AttendAI backend test suite covering auth, RBAC, CRUD, attendance, analytics, and AI."""
import os
import base64
import io
import uuid
import pytest
import requests
from PIL import Image

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
API = f"{BASE_URL}/api"

ADMIN = ("admin@attendai.com", "Admin@123")
TEACHER = ("teacher@attendai.com", "Teacher@123")
STUDENT = ("student1@attendai.com", "Student@123")


def _login(email, password):
    r = requests.post(f"{API}/auth/login", json={"email": email, "password": password}, timeout=15)
    return r


def _headers(token):
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}


@pytest.fixture(scope="session")
def admin_token():
    r = _login(*ADMIN)
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


@pytest.fixture(scope="session")
def teacher_token():
    r = _login(*TEACHER)
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


@pytest.fixture(scope="session")
def student_token():
    r = _login(*STUDENT)
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


def _blank_data_url():
    img = Image.new("RGB", (200, 200), (128, 128, 128))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()


# ---------------- Auth ----------------
class TestAuth:
    def test_admin_login(self):
        r = _login(*ADMIN)
        assert r.status_code == 200
        d = r.json()
        assert "access_token" in d and d["user"]["role"] == "admin"

    def test_teacher_login(self):
        r = _login(*TEACHER)
        assert r.status_code == 200
        assert r.json()["user"]["role"] == "teacher"

    def test_student_login(self):
        r = _login(*STUDENT)
        assert r.status_code == 200
        assert r.json()["user"]["role"] == "student"

    def test_invalid_login(self):
        r = _login("admin@attendai.com", "bad")
        assert r.status_code == 401

    def test_me(self, admin_token):
        r = requests.get(f"{API}/auth/me", headers=_headers(admin_token))
        assert r.status_code == 200
        assert r.json()["email"] == ADMIN[0]

    def test_me_invalid_token(self):
        r = requests.get(f"{API}/auth/me", headers=_headers("garbage"))
        assert r.status_code == 401

    def test_change_password_and_revert(self, student_token):
        r = requests.post(f"{API}/auth/change-password",
                          json={"old_password": "Student@123", "new_password": "Student@123x"},
                          headers=_headers(student_token))
        assert r.status_code == 200
        # revert
        r2 = requests.post(f"{API}/auth/change-password",
                           json={"old_password": "Student@123x", "new_password": "Student@123"},
                           headers=_headers(student_token))
        assert r2.status_code == 200

    def test_forgot_password_and_revert(self):
        r = requests.post(f"{API}/auth/forgot-password",
                          json={"email": "student2@attendai.com", "new_password": "Student@123"})
        assert r.status_code == 200
        r2 = _login("student2@attendai.com", "Student@123")
        assert r2.status_code == 200


# ---------------- Users CRUD & RBAC ----------------
class TestUsers:
    def test_list_users_admin(self, admin_token):
        r = requests.get(f"{API}/users?role=student", headers=_headers(admin_token))
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_student_forbidden_list_users(self, student_token):
        r = requests.get(f"{API}/users", headers=_headers(student_token))
        assert r.status_code == 403

    def test_create_update_delete_user(self, admin_token):
        email = f"test_{uuid.uuid4().hex[:8]}@attendai.com"
        body = {"email": email, "password": "Passw0rd!", "name": "TEST User",
                "role": "student", "roll_no": "TEST-9999"}
        r = requests.post(f"{API}/users", json=body, headers=_headers(admin_token))
        assert r.status_code == 200, r.text
        uid = r.json()["id"]
        assert r.json()["email"] == email

        r2 = requests.patch(f"{API}/users/{uid}", json={"name": "TEST User Updated"},
                            headers=_headers(admin_token))
        assert r2.status_code == 200
        assert r2.json()["name"] == "TEST User Updated"

        r3 = requests.delete(f"{API}/users/{uid}", headers=_headers(admin_token))
        assert r3.status_code == 200
        assert r3.json()["deleted"] == 1

    def test_teacher_forbidden_create_user(self, teacher_token):
        r = requests.post(f"{API}/users",
                          json={"email": "x@x.com", "password": "x", "name": "x", "role": "student"},
                          headers=_headers(teacher_token))
        assert r.status_code == 403


# ---------------- Subjects ----------------
class TestSubjects:
    def test_list_subjects_student(self, student_token):
        r = requests.get(f"{API}/subjects", headers=_headers(student_token))
        assert r.status_code == 200
        assert len(r.json()) >= 1

    def test_student_forbidden_create_subject(self, student_token):
        r = requests.post(f"{API}/subjects",
                          json={"code": "TST", "name": "test", "department": "CS"},
                          headers=_headers(student_token))
        assert r.status_code == 403

    def test_admin_crud_subject(self, admin_token):
        code = f"TST{uuid.uuid4().hex[:4].upper()}"
        r = requests.post(f"{API}/subjects",
                          json={"code": code, "name": "TEST Subj", "department": "CS"},
                          headers=_headers(admin_token))
        assert r.status_code == 200
        sid = r.json()["id"]
        r2 = requests.patch(f"{API}/subjects/{sid}",
                            json={"code": code, "name": "TEST Renamed", "department": "CS"},
                            headers=_headers(admin_token))
        assert r2.status_code == 200 and r2.json()["name"] == "TEST Renamed"
        r3 = requests.delete(f"{API}/subjects/{sid}", headers=_headers(admin_token))
        assert r3.status_code == 200 and r3.json()["deleted"] == 1


# ---------------- Face ----------------
class TestFace:
    def test_face_register_no_face(self, student_token):
        r = requests.post(f"{API}/face/register",
                          json={"images": [_blank_data_url()]},
                          headers=_headers(student_token))
        # Should be 400 not 500
        assert r.status_code == 400

    def test_face_status(self, student_token):
        r = requests.get(f"{API}/face/status", headers=_headers(student_token))
        assert r.status_code == 200
        assert "registered" in r.json()

    def test_face_reset(self, student_token):
        r = requests.delete(f"{API}/face/reset", headers=_headers(student_token))
        assert r.status_code == 200


# ---------------- Attendance ----------------
class TestAttendance:
    def test_mark_no_face(self, teacher_token, admin_token):
        subs = requests.get(f"{API}/subjects", headers=_headers(admin_token)).json()
        sid = subs[0]["id"]
        r = requests.post(f"{API}/attendance/mark",
                          json={"subject_id": sid, "image": _blank_data_url()},
                          headers=_headers(teacher_token))
        assert r.status_code == 200
        assert r.json()["faces_detected"] == 0

    def test_manual_attendance_and_edit(self, teacher_token, admin_token):
        subs = requests.get(f"{API}/subjects", headers=_headers(admin_token)).json()
        sid = subs[0]["id"]
        students = requests.get(f"{API}/users?role=student", headers=_headers(admin_token)).json()
        stu_id = students[0]["id"]
        r = requests.post(f"{API}/attendance/manual",
                          json={"student_id": stu_id, "subject_id": sid, "status": "present"},
                          headers=_headers(teacher_token))
        assert r.status_code == 200 and r.json()["ok"] is True

        # fetch and toggle
        recs = requests.get(f"{API}/attendance", params={"subject_id": sid, "student_id": stu_id},
                            headers=_headers(admin_token)).json()
        assert len(recs) >= 1
        aid = recs[0]["id"]
        r2 = requests.patch(f"{API}/attendance/{aid}", json={"status": "absent"},
                            headers=_headers(teacher_token))
        assert r2.status_code == 200

    def test_get_attendance_filter(self, admin_token):
        r = requests.get(f"{API}/attendance", params={"start": "2020-01-01", "end": "2099-01-01"},
                         headers=_headers(admin_token))
        assert r.status_code == 200
        assert isinstance(r.json(), list)


# ---------------- Analytics ----------------
class TestAnalytics:
    def test_overview(self, admin_token):
        r = requests.get(f"{API}/analytics/overview", headers=_headers(admin_token))
        assert r.status_code == 200
        d = r.json()
        for k in ("total_students", "daily_last_7", "subject_breakdown"):
            assert k in d
        assert len(d["daily_last_7"]) == 7

    def test_student_analytics(self, student_token, admin_token):
        me = requests.get(f"{API}/auth/me", headers=_headers(student_token)).json()
        r = requests.get(f"{API}/analytics/student/{me['id']}", headers=_headers(student_token))
        assert r.status_code == 200
        assert "per_subject" in r.json() and "risk" in r.json()

    def test_defaulters(self, admin_token):
        r = requests.get(f"{API}/analytics/defaulters?threshold=75",
                         headers=_headers(admin_token))
        assert r.status_code == 200
        assert isinstance(r.json(), list)


# ---------------- AI ----------------
class TestAI:
    def test_chat(self, admin_token):
        r = requests.post(f"{API}/ai/chat",
                          json={"message": "How many students are absent today?"},
                          headers=_headers(admin_token), timeout=60)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d.get("reply") and d.get("session_id")

    def test_report(self, teacher_token):
        r = requests.post(f"{API}/ai/report", json={"kind": "weekly"},
                          headers=_headers(teacher_token), timeout=60)
        assert r.status_code == 200, r.text
        assert r.json().get("markdown")

    def test_parent_email(self, teacher_token, admin_token):
        students = requests.get(f"{API}/users?role=student", headers=_headers(admin_token)).json()
        sid = students[0]["id"]
        r = requests.get(f"{API}/ai/parent-email/{sid}",
                         headers=_headers(teacher_token), timeout=60)
        assert r.status_code == 200, r.text
        assert r.json().get("email")

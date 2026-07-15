"""
AttendAI - AI-Based Smart Attendance Monitoring System
FastAPI backend with JWT auth, face recognition (perceptual hashing), and Gemini AI features.
"""
import os
import io
import uuid
import base64
import logging
from pathlib import Path
from datetime import datetime, timezone, timedelta, date
from typing import List, Optional, Dict, Any

import numpy as np
import cv2
from PIL import Image
import imagehash

from fastapi import FastAPI, APIRouter, HTTPException, Depends
from fastapi.responses import StreamingResponse
from fastapi.security import OAuth2PasswordBearer
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr
import bcrypt
import jwt as pyjwt

from emergentintegrations.llm.chat import LlmChat, UserMessage

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]
JWT_SECRET = os.environ["JWT_SECRET"]
JWT_ALGORITHM = os.environ["JWT_ALGORITHM"]
JWT_EXPIRE_MINUTES = int(os.environ["JWT_EXPIRE_MINUTES"])
EMERGENT_LLM_KEY = os.environ["EMERGENT_LLM_KEY"]

client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

app = FastAPI(title="AttendAI API", version="1.0.0")
api = APIRouter(prefix="/api")
oauth2 = OAuth2PasswordBearer(tokenUrl="/api/auth/login", auto_error=False)

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s - %(message)s")
log = logging.getLogger("attendai")


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()


def verify_password(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode(), hashed.encode())
    except Exception:
        return False


def create_token(user_id: str, role: str) -> str:
    payload = {
        "sub": user_id,
        "role": role,
        "exp": datetime.now(timezone.utc) + timedelta(minutes=JWT_EXPIRE_MINUTES),
        "iat": datetime.now(timezone.utc),
    }
    return pyjwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def decode_token(token: str) -> Dict[str, Any]:
    return pyjwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])


async def get_current_user(token: Optional[str] = Depends(oauth2)) -> Dict[str, Any]:
    if not token:
        raise HTTPException(401, "Not authenticated")
    try:
        payload = decode_token(token)
    except pyjwt.ExpiredSignatureError:
        raise HTTPException(401, "Token expired")
    except Exception:
        raise HTTPException(401, "Invalid token")
    user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password": 0})
    if not user:
        raise HTTPException(401, "User not found")
    return user


def require_role(*roles: str):
    async def wrapper(user=Depends(get_current_user)):
        if user["role"] not in roles:
            raise HTTPException(403, f"Requires role: {roles}")
        return user
    return wrapper


class UserOut(BaseModel):
    id: str
    email: EmailStr
    name: str
    role: str
    department: Optional[str] = None
    roll_no: Optional[str] = None
    employee_id: Optional[str] = None
    enrollment_number: Optional[str] = None
    phone: Optional[str] = None
    semester: Optional[int] = None
    section: Optional[str] = None
    created_at: str


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class ChangePassIn(BaseModel):
    old_password: str
    new_password: str


class ForgotPassIn(BaseModel):
    email: EmailStr
    new_password: str


class UserCreateIn(BaseModel):
    email: EmailStr
    password: str
    name: str
    role: str
    department: Optional[str] = None
    roll_no: Optional[str] = None
    employee_id: Optional[str] = None
    enrollment_number: Optional[str] = None
    phone: Optional[str] = None
    semester: Optional[int] = None
    section: Optional[str] = None


class UserUpdateIn(BaseModel):
    name: Optional[str] = None
    department: Optional[str] = None
    roll_no: Optional[str] = None
    employee_id: Optional[str] = None
    enrollment_number: Optional[str] = None
    phone: Optional[str] = None
    semester: Optional[int] = None
    section: Optional[str] = None
    password: Optional[str] = None


class Subject(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    code: str
    name: str
    department: str
    semester: Optional[int] = None
    section: Optional[str] = None
    teacher_id: Optional[str] = None
    created_at: str = Field(default_factory=now_iso)


class SubjectIn(BaseModel):
    code: str
    name: str
    department: str
    semester: Optional[int] = None
    section: Optional[str] = None
    teacher_id: Optional[str] = None


class FaceRegisterIn(BaseModel):
    images: List[str]
    require_min: int = 5


class AttendanceMarkIn(BaseModel):
    subject_id: Optional[str] = None
    image: str
    auto_slot: bool = False


class AttendanceEdit(BaseModel):
    status: str


class ChatIn(BaseModel):
    message: str
    session_id: Optional[str] = None


class ReportRequest(BaseModel):
    kind: str
    subject_id: Optional[str] = None
    student_id: Optional[str] = None
    start: Optional[str] = None
    end: Optional[str] = None


def decode_data_url(data_url: str) -> np.ndarray:
    if "," in data_url:
        data_url = data_url.split(",", 1)[1]
    raw = base64.b64decode(data_url)
    img = Image.open(io.BytesIO(raw)).convert("RGB")
    return np.array(img)


FACE_CASCADE = cv2.CascadeClassifier(
    cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
)


def detect_faces(rgb: np.ndarray) -> List[tuple]:
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    faces = FACE_CASCADE.detectMultiScale(gray, scaleFactor=1.15, minNeighbors=5, minSize=(60, 60))
    return [tuple(int(v) for v in f) for f in faces]


def embedding_for_face(rgb: np.ndarray, box) -> str:
    x, y, w, h = box
    crop = rgb[max(0, y):y + h, max(0, x):x + w]
    if crop.size == 0:
        return ""
    pil = Image.fromarray(crop).resize((96, 96))
    ph = imagehash.phash(pil, hash_size=16)
    return str(ph)


def face_similarity(a: str, b: str) -> float:
    if not a or not b:
        return 0.0
    try:
        ha = imagehash.hex_to_hash(a)
        hb = imagehash.hex_to_hash(b)
    except Exception:
        return 0.0
    total_bits = len(ha.hash) * len(ha.hash[0])
    dist = ha - hb
    return max(0.0, 1.0 - dist / total_bits)


# -------- Auth --------
@api.post("/auth/login", response_model=TokenOut)
async def login(body: LoginIn):
    user = await db.users.find_one({"email": body.email.lower()})
    if not user or not verify_password(body.password, user["password"]):
        raise HTTPException(401, "Invalid credentials")
    token = create_token(user["id"], user["role"])
    user.pop("_id", None)
    user.pop("password", None)
    await audit(user, "auth.login")
    return TokenOut(access_token=token, user=UserOut(**user))


@api.get("/auth/me", response_model=UserOut)
async def me(user=Depends(get_current_user)):
    return UserOut(**user)


@api.post("/auth/change-password")
async def change_password(body: ChangePassIn, user=Depends(get_current_user)):
    full = await db.users.find_one({"id": user["id"]})
    if not verify_password(body.old_password, full["password"]):
        raise HTTPException(400, "Old password incorrect")
    await db.users.update_one({"id": user["id"]}, {"$set": {"password": hash_password(body.new_password)}})
    return {"ok": True}


@api.post("/auth/forgot-password")
async def forgot_password(body: ForgotPassIn):
    user = await db.users.find_one({"email": body.email.lower()})
    if not user:
        raise HTTPException(404, "Email not registered")
    await db.users.update_one({"id": user["id"]}, {"$set": {"password": hash_password(body.new_password)}})
    return {"ok": True, "message": "Password reset. You can now log in."}


# -------- Users --------
@api.get("/users", response_model=List[UserOut])
async def list_users(role: Optional[str] = None, q: Optional[str] = None,
                     user=Depends(require_role("admin", "teacher"))):
    query: Dict[str, Any] = {}
    if role:
        query["role"] = role
    if q:
        query["$or"] = [{"name": {"$regex": q, "$options": "i"}}, {"email": {"$regex": q, "$options": "i"}}]
    docs = await db.users.find(query, {"_id": 0, "password": 0}).sort("created_at", -1).to_list(2000)
    return [UserOut(**d) for d in docs]


@api.post("/users", response_model=UserOut)
async def create_user(body: UserCreateIn, user=Depends(require_role("admin"))):
    if body.role not in {"admin", "teacher", "student"}:
        raise HTTPException(400, "Invalid role")
    if await db.users.find_one({"email": body.email.lower()}):
        raise HTTPException(400, "Email already in use")
    doc = {
        "id": str(uuid.uuid4()),
        "email": body.email.lower(),
        "password": hash_password(body.password),
        "name": body.name,
        "role": body.role,
        "department": body.department,
        "roll_no": body.roll_no,
        "employee_id": body.employee_id,
        "enrollment_number": body.enrollment_number,
        "phone": body.phone,
        "semester": body.semester,
        "section": body.section,
        "created_at": now_iso(),
    }
    await db.users.insert_one(doc)
    doc.pop("password")
    doc.pop("_id", None)
    await audit(user, "user.create", doc["id"], {"role": doc["role"], "email": doc["email"]})
    return UserOut(**doc)


@api.patch("/users/{user_id}", response_model=UserOut)
async def update_user(user_id: str, body: UserUpdateIn, user=Depends(require_role("admin"))):
    update = {k: v for k, v in body.model_dump(exclude_none=True).items()}
    if "password" in update:
        update["password"] = hash_password(update["password"])
    if not update:
        raise HTTPException(400, "Nothing to update")
    await db.users.update_one({"id": user_id}, {"$set": update})
    doc = await db.users.find_one({"id": user_id}, {"_id": 0, "password": 0})
    if not doc:
        raise HTTPException(404, "Not found")
    return UserOut(**doc)


@api.delete("/users/{user_id}")
async def delete_user(user_id: str, user=Depends(require_role("admin"))):
    if user_id == user["id"]:
        raise HTTPException(400, "Cannot delete yourself")
    r = await db.users.delete_one({"id": user_id})
    await db.face_embeddings.delete_many({"student_id": user_id})
    await audit(user, "user.delete", user_id)
    return {"deleted": r.deleted_count}


# -------- Subjects --------
@api.get("/subjects", response_model=List[Subject])
async def list_subjects(user=Depends(get_current_user)):
    docs = await db.subjects.find({}, {"_id": 0}).sort("code", 1).to_list(500)
    return [Subject(**d) for d in docs]


@api.post("/subjects", response_model=Subject)
async def create_subject(body: SubjectIn, user=Depends(require_role("admin"))):
    s = Subject(**body.model_dump())
    await db.subjects.insert_one(s.model_dump())
    return s


@api.patch("/subjects/{sid}", response_model=Subject)
async def update_subject(sid: str, body: SubjectIn, user=Depends(require_role("admin"))):
    await db.subjects.update_one({"id": sid}, {"$set": body.model_dump()})
    d = await db.subjects.find_one({"id": sid}, {"_id": 0})
    if not d:
        raise HTTPException(404, "Not found")
    return Subject(**d)


@api.delete("/subjects/{sid}")
async def delete_subject(sid: str, user=Depends(require_role("admin"))):
    r = await db.subjects.delete_one({"id": sid})
    return {"deleted": r.deleted_count}


# -------- Face --------
@api.post("/face/register")
async def face_register(body: FaceRegisterIn, user=Depends(get_current_user)):
    if user["role"] != "student":
        raise HTTPException(403, "Only students can register their face")
    if not body.images:
        raise HTTPException(400, "No images provided")
    if len(body.images) < body.require_min:
        raise HTTPException(400, f"Please provide at least {body.require_min} images for reliable recognition")

    embeddings = []
    hashes_seen: List[str] = []
    variance_warnings = 0
    for img_url in body.images:
        try:
            rgb = decode_data_url(img_url)
        except Exception:
            continue
        # basic liveness: image must not be uniform (flat colour = printed / screen photo)
        variance = float(rgb.astype("float32").var())
        if variance < 150.0:
            variance_warnings += 1
            continue
        faces = detect_faces(rgb)
        if not faces:
            continue
        faces = sorted(faces, key=lambda f: f[2] * f[3], reverse=True)
        emb = embedding_for_face(rgb, faces[0])
        if not emb:
            continue
        # dedupe near-identical shots
        if any(face_similarity(emb, h) > 0.985 for h in hashes_seen):
            continue
        hashes_seen.append(emb)
        embeddings.append({"hash": emb, "created_at": now_iso()})

    if len(embeddings) < body.require_min:
        raise HTTPException(400,
            f"Only {len(embeddings)} usable face(s) detected — need {body.require_min}. "
            f"Vary the angle, ensure good lighting, and avoid printed/screen photos.")
    await db.face_embeddings.update_one(
        {"student_id": user["id"]},
        {"$set": {"student_id": user["id"], "updated_at": now_iso()},
         "$push": {"embeddings": {"$each": embeddings}}},
        upsert=True,
    )
    doc = await db.face_embeddings.find_one({"student_id": user["id"]}, {"_id": 0})
    await audit(user, "face.register", user["id"], {"added": len(embeddings)})
    return {
        "ok": True, "count": len(doc.get("embeddings", [])),
        "added": len(embeddings),
        "liveness_warnings": variance_warnings,
    }


@api.get("/face/status")
async def face_status(user=Depends(get_current_user)):
    doc = await db.face_embeddings.find_one({"student_id": user["id"]}, {"_id": 0})
    return {"registered": bool(doc), "count": len(doc.get("embeddings", [])) if doc else 0}


@api.delete("/face/reset")
async def face_reset(user=Depends(get_current_user)):
    await db.face_embeddings.delete_many({"student_id": user["id"]})
    return {"ok": True}


# -------- Attendance --------
@api.post("/attendance/mark")
async def attendance_mark(body: AttendanceMarkIn, user=Depends(require_role("teacher", "admin"))):
    subject_id = body.subject_id
    slot_info = None
    if body.auto_slot or not subject_id:
        slot = await current_slot(user=user)  # type: ignore
        if slot and slot.get("slot"):
            subject_id = slot["slot"]["subject_id"]
            slot_info = slot["slot"]
        else:
            raise HTTPException(400, "No scheduled class right now. Pick a subject or wait for a slot.")
    subject = await db.subjects.find_one({"id": subject_id}, {"_id": 0})
    if not subject:
        raise HTTPException(404, "Subject not found")

    rgb = decode_data_url(body.image)
    # Basic liveness/spoof check: extremely uniform frames are likely printed photos or blank
    variance = float(rgb.astype("float32").var())
    if variance < 100.0:
        return {"faces_detected": 0, "recognized": [], "unknown": 0,
                "warnings": ["Possible spoof: frame variance too low (printed photo?)"],
                "subject": subject}

    faces = detect_faces(rgb)
    if not faces:
        return {"faces_detected": 0, "recognized": [], "unknown": 0,
                "warnings": ["No face detected"], "subject": subject, "slot": slot_info}

    all_embeds = await db.face_embeddings.find({}, {"_id": 0}).to_list(5000)
    student_ids = [e["student_id"] for e in all_embeds]
    students = await db.users.find({"id": {"$in": student_ids}, "role": "student"},
                                   {"_id": 0, "password": 0}).to_list(5000)
    student_map = {s["id"]: s for s in students}

    today = date.today().isoformat()
    already = await db.attendance.find(
        {"subject_id": subject_id, "date": today}, {"_id": 0}
    ).to_list(1000)
    already_ids = {a["student_id"] for a in already}

    recognized: List[Dict[str, Any]] = []
    warnings: List[str] = []
    unknown = 0
    THRESHOLD = 0.70

    for box in faces:
        emb = embedding_for_face(rgb, box)
        # score = mean of top-3 similarities for that student (more robust)
        best_id, best_score = None, 0.0
        for entry in all_embeds:
            sims = [face_similarity(emb, s["hash"]) for s in entry.get("embeddings", [])]
            if not sims: continue
            sims.sort(reverse=True)
            top_mean = sum(sims[:3]) / min(3, len(sims))
            if top_mean > best_score:
                best_score = top_mean
                best_id = entry["student_id"]

        if best_id and best_score >= THRESHOLD and best_id in student_map:
            if best_id in already_ids:
                warnings.append(f"Duplicate attempt for {student_map[best_id]['name']}")
                continue
            stu = student_map[best_id]
            rec = {
                "id": str(uuid.uuid4()),
                "student_id": best_id,
                "student_name": stu["name"],
                "roll_no": stu.get("roll_no"),
                "enrollment_number": stu.get("enrollment_number"),
                "semester": stu.get("semester"),
                "section": stu.get("section"),
                "subject_id": subject_id,
                "subject_code": subject["code"],
                "subject_name": subject["name"],
                "date": today,
                "time": datetime.now(timezone.utc).strftime("%H:%M:%S"),
                "confidence": round(best_score, 3),
                "status": "present",
                "marked_by": user["id"],
                "created_at": now_iso(),
                "bbox": list(box),
                "slot": slot_info,
            }
            await db.attendance.insert_one(rec)
            already_ids.add(best_id)
            rec.pop("_id", None)
            recognized.append(rec)
            if best_score < 0.80:
                warnings.append(f"Low-confidence match: {stu['name']} ({best_score:.2f})")
        else:
            unknown += 1

    if unknown > 0:
        warnings.append(f"{unknown} unknown face(s) — possible proxy attempt")

    return {
        "faces_detected": len(faces),
        "recognized": recognized,
        "unknown": unknown,
        "warnings": warnings,
        "subject": subject,
        "slot": slot_info,
    }


@api.get("/attendance")
async def get_attendance(
    subject_id: Optional[str] = None,
    student_id: Optional[str] = None,
    start: Optional[str] = None,
    end: Optional[str] = None,
    date_eq: Optional[str] = None,
    user=Depends(get_current_user),
):
    q: Dict[str, Any] = {}
    if user["role"] == "student":
        q["student_id"] = user["id"]
    elif student_id:
        q["student_id"] = student_id
    if subject_id:
        q["subject_id"] = subject_id
    if date_eq:
        q["date"] = date_eq
    else:
        if start:
            q.setdefault("date", {})["$gte"] = start
        if end:
            q.setdefault("date", {})["$lte"] = end
    docs = await db.attendance.find(q, {"_id": 0}).sort("created_at", -1).to_list(5000)
    return docs


@api.patch("/attendance/{att_id}")
async def edit_attendance(att_id: str, body: AttendanceEdit,
                          user=Depends(require_role("teacher", "admin"))):
    if body.status not in {"present", "absent"}:
        raise HTTPException(400, "Invalid status")
    r = await db.attendance.update_one({"id": att_id}, {"$set": {"status": body.status}})
    if r.matched_count == 0:
        raise HTTPException(404, "Attendance record not found")
    return {"ok": True}


@api.post("/attendance/manual")
async def manual_attendance(payload: Dict[str, Any],
                            user=Depends(require_role("teacher", "admin"))):
    student_id = payload.get("student_id")
    subject_id = payload.get("subject_id")
    status_val = payload.get("status", "present")
    if not student_id or not subject_id:
        raise HTTPException(400, "student_id and subject_id required")
    stu = await db.users.find_one({"id": student_id, "role": "student"}, {"_id": 0, "password": 0})
    sub = await db.subjects.find_one({"id": subject_id}, {"_id": 0})
    if not stu or not sub:
        raise HTTPException(404, "Student or subject not found")
    today = date.today().isoformat()
    existing = await db.attendance.find_one({"student_id": student_id, "subject_id": subject_id, "date": today})
    if existing:
        await db.attendance.update_one({"id": existing["id"]}, {"$set": {"status": status_val}})
        return {"ok": True, "updated": True}
    rec = {
        "id": str(uuid.uuid4()),
        "student_id": student_id,
        "student_name": stu["name"],
        "roll_no": stu.get("roll_no"),
        "subject_id": subject_id,
        "subject_code": sub["code"],
        "subject_name": sub["name"],
        "date": today,
        "time": datetime.now(timezone.utc).strftime("%H:%M:%S"),
        "confidence": 1.0,
        "status": status_val,
        "marked_by": user["id"],
        "created_at": now_iso(),
        "manual": True,
    }
    await db.attendance.insert_one(rec)
    return {"ok": True, "created": True}


# -------- Analytics --------
async def _overview() -> Dict[str, Any]:
    today = date.today().isoformat()
    total_students = await db.users.count_documents({"role": "student"})
    total_teachers = await db.users.count_documents({"role": "teacher"})
    total_subjects = await db.subjects.count_documents({})
    present_set = await db.attendance.distinct("student_id", {"date": today, "status": "present"})
    present_count = len(present_set)
    absent_count = max(0, total_students - present_count)
    percent = round((present_count / total_students * 100), 1) if total_students else 0.0
    daily = []
    for i in range(6, -1, -1):
        d = (date.today() - timedelta(days=i)).isoformat()
        c = await db.attendance.count_documents({"date": d, "status": "present"})
        daily.append({"date": d, "count": c})
    pipeline = [
        {"$match": {"status": "present"}},
        {"$group": {"_id": "$subject_name", "count": {"$sum": 1}}},
        {"$sort": {"count": -1}},
        {"$limit": 8},
    ]
    subj = [{"subject": r["_id"] or "N/A", "count": r["count"]} async for r in db.attendance.aggregate(pipeline)]
    return {
        "total_students": total_students,
        "total_teachers": total_teachers,
        "total_subjects": total_subjects,
        "present_today": present_count,
        "absent_today": absent_count,
        "attendance_percent_today": percent,
        "daily_last_7": daily,
        "subject_breakdown": subj,
    }


@api.get("/analytics/overview")
async def analytics_overview(user=Depends(get_current_user)):
    return await _overview()


async def _student_stats(student_id: str) -> Dict[str, Any]:
    all_recs = await db.attendance.find({"student_id": student_id}, {"_id": 0}).to_list(5000)
    total = len(all_recs)
    present = sum(1 for r in all_recs if r["status"] == "present")
    percent = round((present / total * 100), 1) if total else 0.0
    per_subject: Dict[str, Dict[str, int]] = {}
    for r in all_recs:
        key = r.get("subject_name") or "N/A"
        per_subject.setdefault(key, {"present": 0, "total": 0})
        per_subject[key]["total"] += 1
        if r["status"] == "present":
            per_subject[key]["present"] += 1
    subjects_stats = [
        {"subject": k, "present": v["present"], "total": v["total"],
         "percent": round(v["present"] / v["total"] * 100, 1) if v["total"] else 0}
        for k, v in per_subject.items()
    ]
    if total == 0:
        risk, prob = "low", 0.0
    elif percent >= 85:
        risk, prob = "low", 0.10
    elif percent >= 75:
        risk, prob = "medium", 0.35
    elif percent >= 60:
        risk, prob = "high", 0.65
    else:
        risk, prob = "high", 0.90
    return {
        "student_id": student_id,
        "total_classes": total,
        "attended": present,
        "percent": percent,
        "per_subject": subjects_stats,
        "history": sorted(all_recs, key=lambda x: x.get("date", ""), reverse=True)[:100],
        "risk": {"level": risk, "probability": prob},
    }


@api.get("/analytics/student/{student_id}")
async def student_analytics(student_id: str, user=Depends(get_current_user)):
    if user["role"] == "student" and user["id"] != student_id:
        raise HTTPException(403, "Not allowed")
    return await _student_stats(student_id)


@api.get("/analytics/defaulters")
async def defaulters(threshold: float = 75.0, user=Depends(require_role("admin", "teacher"))):
    students = await db.users.find({"role": "student"}, {"_id": 0, "password": 0}).to_list(2000)
    result = []
    for s in students:
        recs = await db.attendance.find({"student_id": s["id"]}, {"_id": 0}).to_list(5000)
        if not recs:
            continue
        p = sum(1 for r in recs if r["status"] == "present")
        pct = round(p / len(recs) * 100, 1)
        if pct < threshold:
            result.append({"student": s, "percent": pct, "attended": p, "total": len(recs)})
    result.sort(key=lambda x: x["percent"])
    return result


# -------- AI --------
async def _run_llm(system: str, prompt: str, session_id: Optional[str] = None) -> str:
    chat = LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=session_id or str(uuid.uuid4()),
        system_message=system,
    ).with_model("gemini", "gemini-2.5-flash")
    resp = await chat.send_message(UserMessage(text=prompt))
    return str(resp)


@api.post("/ai/chat")
async def ai_chat(body: ChatIn, user=Depends(get_current_user)):
    session_id = body.session_id or f"{user['id']}-default"
    today = date.today().isoformat()
    ctx: List[str] = [f"User: {user['name']} ({user['role']}) — today is {today}."]
    if user["role"] in ("admin", "teacher"):
        overview = await _overview()
        ctx.append(f"Overview: {overview}")
        present = await db.attendance.find({"date": today, "status": "present"}, {"_id": 0}).to_list(2000)
        present_names = sorted({d["student_name"] for d in present})
        ctx.append(f"Present today ({len(present_names)}): {', '.join(present_names[:50]) or 'none'}")
        defs = await defaulters(threshold=75.0, user=user)  # type: ignore
        ctx.append(f"Defaulters (<75%): {[(d['student']['name'], d['percent']) for d in defs[:15]]}")
    else:
        stats = await _student_stats(user["id"])
        ctx.append(f"Your stats: {stats['attended']}/{stats['total_classes']} = {stats['percent']}%. Risk: {stats['risk']['level']}.")
        ctx.append(f"Per subject: {stats['per_subject']}")

    system = (
        "You are AttendAI, a professional AI assistant for a smart attendance system. "
        "Answer concisely (max ~150 words), use bullet points where useful, reference concrete numbers. "
        "For predictions, base them on the provided data context."
    )
    prompt = "DATA CONTEXT:\n" + "\n".join(ctx) + f"\n\nUSER QUESTION: {body.message}"
    try:
        reply = await _run_llm(system, prompt, session_id=session_id)
    except Exception as e:
        log.exception("LLM error")
        raise HTTPException(500, f"AI service error: {e}")

    await db.chat_history.insert_one({
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        "session_id": session_id,
        "message": body.message,
        "reply": reply,
        "created_at": now_iso(),
    })
    return {"reply": reply, "session_id": session_id}


@api.get("/ai/history")
async def ai_history(session_id: Optional[str] = None, user=Depends(get_current_user)):
    q: Dict[str, Any] = {"user_id": user["id"]}
    if session_id:
        q["session_id"] = session_id
    docs = await db.chat_history.find(q, {"_id": 0}).sort("created_at", 1).to_list(200)
    return docs


@api.post("/ai/report")
async def ai_report(body: ReportRequest, user=Depends(require_role("admin", "teacher"))):
    today = date.today()
    if body.kind == "daily":
        start = end = today.isoformat()
    elif body.kind == "weekly":
        start = (today - timedelta(days=7)).isoformat()
        end = today.isoformat()
    elif body.kind == "monthly":
        start = (today - timedelta(days=30)).isoformat()
        end = today.isoformat()
    else:
        start = body.start or (today - timedelta(days=30)).isoformat()
        end = body.end or today.isoformat()

    q: Dict[str, Any] = {"date": {"$gte": start, "$lte": end}}
    if body.subject_id:
        q["subject_id"] = body.subject_id
    if body.student_id:
        q["student_id"] = body.student_id
    recs = await db.attendance.find(q, {"_id": 0}).to_list(10000)
    total_students = await db.users.count_documents({"role": "student"})
    present_by_day: Dict[str, int] = {}
    per_student: Dict[str, Dict[str, Any]] = {}
    per_subject: Dict[str, int] = {}
    for r in recs:
        if r["status"] != "present":
            continue
        present_by_day[r["date"]] = present_by_day.get(r["date"], 0) + 1
        per_subject[r.get("subject_name") or "N/A"] = per_subject.get(r.get("subject_name") or "N/A", 0) + 1
        s = per_student.setdefault(r["student_id"], {"name": r["student_name"], "count": 0})
        s["count"] += 1
    top = sorted(per_student.values(), key=lambda x: -x["count"])[:5]
    context = {
        "kind": body.kind, "start": start, "end": end,
        "total_records": len(recs),
        "unique_students_present": len(per_student),
        "total_students_in_system": total_students,
        "per_day": present_by_day,
        "per_subject": per_subject,
        "top_attendees": top,
    }
    system = (
        "You are a professional attendance analyst. Produce a markdown report with sections: "
        "Summary, Key Metrics, Trends, Top Attendees, Concerns / Defaulters, and Recommendations. "
        "Be concise and factual."
    )
    prompt = f"Generate a {body.kind} attendance report from the following JSON data:\n{context}"
    try:
        markdown = await _run_llm(system, prompt)
    except Exception as e:
        raise HTTPException(500, f"AI service error: {e}")
    return {"kind": body.kind, "start": start, "end": end, "markdown": markdown, "data": context}


@api.get("/ai/parent-email/{student_id}")
async def parent_email_draft(student_id: str, user=Depends(require_role("admin", "teacher"))):
    stu = await db.users.find_one({"id": student_id, "role": "student"}, {"_id": 0, "password": 0})
    if not stu:
        raise HTTPException(404, "Student not found")
    stats = await _student_stats(student_id)
    system = "You draft polite, formal parent notification emails from the college attendance office."
    prompt = (
        f"Draft an email to the parents of {stu['name']} (roll no: {stu.get('roll_no') or 'N/A'}). "
        f"Attendance: {stats['percent']}% ({stats['attended']}/{stats['total_classes']}). "
        f"Risk level: {stats['risk']['level']}. Include: greeting, concern, per-subject numbers, "
        f"recommendation, and sign-off from 'AttendAI - Office of Academic Affairs'."
    )
    try:
        text = await _run_llm(system, prompt)
    except Exception as e:
        raise HTTPException(500, f"AI service error: {e}")
    return {"student": stu, "email": text}


# -------- Audit log --------
async def audit(user, action: str, target: str = "", meta: Optional[Dict] = None):
    await db.audit_logs.insert_one({
        "id": str(uuid.uuid4()),
        "user_id": user.get("id") if user else None,
        "user_name": user.get("name") if user else "system",
        "role": user.get("role") if user else "system",
        "action": action,
        "target": target,
        "meta": meta or {},
        "created_at": now_iso(),
    })


@api.get("/audit-logs")
async def list_audit(limit: int = 200, user=Depends(require_role("admin"))):
    docs = await db.audit_logs.find({}, {"_id": 0}).sort("created_at", -1).to_list(limit)
    return docs


# -------- Timetable --------
class TimetableIn(BaseModel):
    day: str  # Monday..Sunday
    start_time: str  # "HH:MM"
    end_time: str
    subject_id: str
    department: Optional[str] = None
    semester: Optional[int] = None
    section: Optional[str] = None


@api.get("/timetable")
async def list_timetable(
    day: Optional[str] = None, semester: Optional[int] = None, section: Optional[str] = None,
    department: Optional[str] = None, teacher_id: Optional[str] = None,
    user=Depends(get_current_user),
):
    q: Dict[str, Any] = {}
    if day: q["day"] = day
    if semester is not None: q["semester"] = semester
    if section: q["section"] = section
    if department: q["department"] = department
    if teacher_id: q["teacher_id"] = teacher_id
    docs = await db.timetable.find(q, {"_id": 0}).sort("start_time", 1).to_list(500)
    return docs


@api.post("/timetable")
async def create_timetable(body: TimetableIn, user=Depends(require_role("admin"))):
    sub = await db.subjects.find_one({"id": body.subject_id}, {"_id": 0})
    if not sub:
        raise HTTPException(404, "Subject not found")
    entry = {
        "id": str(uuid.uuid4()),
        "day": body.day,
        "start_time": body.start_time,
        "end_time": body.end_time,
        "subject_id": sub["id"],
        "subject_code": sub["code"],
        "subject_name": sub["name"],
        "teacher_id": sub.get("teacher_id"),
        "department": body.department or sub["department"],
        "semester": body.semester if body.semester is not None else sub.get("semester"),
        "section": body.section or sub.get("section"),
        "created_at": now_iso(),
    }
    await db.timetable.insert_one(entry)
    entry.pop("_id", None)
    await audit(user, "timetable.create", entry["id"])
    return entry


@api.patch("/timetable/{tid}")
async def update_timetable(tid: str, body: TimetableIn, user=Depends(require_role("admin"))):
    sub = await db.subjects.find_one({"id": body.subject_id}, {"_id": 0})
    if not sub:
        raise HTTPException(404, "Subject not found")
    upd = {
        "day": body.day, "start_time": body.start_time, "end_time": body.end_time,
        "subject_id": sub["id"], "subject_code": sub["code"], "subject_name": sub["name"],
        "teacher_id": sub.get("teacher_id"),
        "department": body.department or sub["department"],
        "semester": body.semester if body.semester is not None else sub.get("semester"),
        "section": body.section or sub.get("section"),
    }
    r = await db.timetable.update_one({"id": tid}, {"$set": upd})
    if r.matched_count == 0:
        raise HTTPException(404, "Not found")
    await audit(user, "timetable.update", tid)
    return {"ok": True}


@api.delete("/timetable/{tid}")
async def delete_timetable(tid: str, user=Depends(require_role("admin"))):
    r = await db.timetable.delete_one({"id": tid})
    await audit(user, "timetable.delete", tid)
    return {"deleted": r.deleted_count}


@api.get("/timetable/current")
async def current_slot(user=Depends(get_current_user)):
    """Return the subject scheduled for right now (if any) based on the user's role/section."""
    from datetime import datetime as _dt
    now = _dt.now(timezone.utc).astimezone()
    day_name = now.strftime("%A")
    hhmm = now.strftime("%H:%M")
    q: Dict[str, Any] = {"day": day_name, "start_time": {"$lte": hhmm}, "end_time": {"$gte": hhmm}}
    if user.get("role") == "teacher":
        q["teacher_id"] = user["id"]
    if user.get("role") == "student":
        if user.get("semester") is not None: q["semester"] = user["semester"]
        if user.get("section"): q["section"] = user["section"]
    slot = await db.timetable.find_one(q, {"_id": 0})
    return {"now": hhmm, "day": day_name, "slot": slot}


# -------- Internal Marks --------
class InternalIn(BaseModel):
    student_id: str
    subject_id: str
    assignment: float = 0     # /20
    class_test: float = 0     # /25
    mid_sem: float = 0        # /30


def _internal_total(row: Dict[str, Any], attendance_percent: float) -> Dict[str, float]:
    """Attendance /25 (i.e. 100% -> 25). Total /100."""
    a = float(row.get("assignment") or 0)
    c = float(row.get("class_test") or 0)
    m = float(row.get("mid_sem") or 0)
    att_marks = round((attendance_percent / 100.0) * 25, 2)
    total = round(a + c + m + att_marks, 2)
    return {"assignment": a, "class_test": c, "mid_sem": m,
            "attendance_marks": att_marks, "attendance_percent": attendance_percent,
            "total": total}


@api.get("/internal")
async def list_internal(student_id: Optional[str] = None, subject_id: Optional[str] = None,
                        user=Depends(get_current_user)):
    q: Dict[str, Any] = {}
    if user["role"] == "student":
        q["student_id"] = user["id"]
    elif student_id:
        q["student_id"] = student_id
    if subject_id:
        q["subject_id"] = subject_id
    rows = await db.internal_marks.find(q, {"_id": 0}).to_list(2000)
    # attach attendance % per (student, subject)
    result = []
    for r in rows:
        att_recs = await db.attendance.find(
            {"student_id": r["student_id"], "subject_id": r["subject_id"]},
            {"_id": 0}
        ).to_list(5000)
        total = len(att_recs)
        present = sum(1 for x in att_recs if x["status"] == "present")
        pct = round(present / total * 100, 1) if total else 0.0
        result.append({**r, **_internal_total(r, pct)})
    return result


@api.post("/internal")
async def upsert_internal(body: InternalIn, user=Depends(require_role("admin", "teacher"))):
    stu = await db.users.find_one({"id": body.student_id, "role": "student"}, {"_id": 0, "password": 0})
    sub = await db.subjects.find_one({"id": body.subject_id}, {"_id": 0})
    if not stu or not sub:
        raise HTTPException(404, "Student or subject not found")
    for name, val, cap in [("assignment", body.assignment, 20), ("class_test", body.class_test, 25), ("mid_sem", body.mid_sem, 30)]:
        if val < 0 or val > cap:
            raise HTTPException(400, f"{name} must be between 0 and {cap}")
    upd = {
        "student_id": stu["id"], "student_name": stu["name"],
        "subject_id": sub["id"], "subject_code": sub["code"], "subject_name": sub["name"],
        "assignment": body.assignment, "class_test": body.class_test, "mid_sem": body.mid_sem,
        "updated_at": now_iso(),
    }
    existing = await db.internal_marks.find_one({"student_id": body.student_id, "subject_id": body.subject_id})
    if existing:
        await db.internal_marks.update_one({"id": existing["id"]}, {"$set": upd})
    else:
        upd["id"] = str(uuid.uuid4()); upd["created_at"] = now_iso()
        await db.internal_marks.insert_one(upd)
    await audit(user, "internal.upsert", f"{body.student_id}/{body.subject_id}")
    return {"ok": True}


# -------- Exports (PDF + Excel) --------
def _attendance_df(rows: List[Dict]) -> List[List[Any]]:
    header = ["Date", "Time", "Student", "Roll", "Subject", "Status", "Confidence"]
    body = [[r.get("date"), r.get("time"), r.get("student_name"),
             r.get("roll_no") or "", r.get("subject_code"), r.get("status"),
             r.get("confidence")] for r in rows]
    return [header, *body]


@api.get("/reports/attendance.xlsx")
async def export_attendance_xlsx(
    subject_id: Optional[str] = None, student_id: Optional[str] = None,
    start: Optional[str] = None, end: Optional[str] = None,
    user=Depends(require_role("admin", "teacher")),
):
    from openpyxl import Workbook
    q: Dict[str, Any] = {}
    if subject_id: q["subject_id"] = subject_id
    if student_id: q["student_id"] = student_id
    if start: q.setdefault("date", {})["$gte"] = start
    if end: q.setdefault("date", {})["$lte"] = end
    rows = await db.attendance.find(q, {"_id": 0}).sort("created_at", -1).to_list(50000)
    wb = Workbook(); ws = wb.active; ws.title = "Attendance"
    for line in _attendance_df(rows):
        ws.append(line)
    buf = io.BytesIO(); wb.save(buf); buf.seek(0)
    return StreamingResponse(buf, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=attendance.xlsx"})


@api.get("/reports/attendance.pdf")
async def export_attendance_pdf(
    subject_id: Optional[str] = None, student_id: Optional[str] = None,
    start: Optional[str] = None, end: Optional[str] = None,
    user=Depends(require_role("admin", "teacher")),
):
    from reportlab.lib.pagesizes import A4, landscape
    from reportlab.lib import colors
    from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer
    from reportlab.lib.styles import getSampleStyleSheet
    q: Dict[str, Any] = {}
    if subject_id: q["subject_id"] = subject_id
    if student_id: q["student_id"] = student_id
    if start: q.setdefault("date", {})["$gte"] = start
    if end: q.setdefault("date", {})["$lte"] = end
    rows = await db.attendance.find(q, {"_id": 0}).sort("created_at", -1).to_list(5000)
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=landscape(A4))
    styles = getSampleStyleSheet()
    elements = [Paragraph("<b>AttendAI — Attendance Report</b>", styles["Title"]),
                Paragraph(f"Range: {start or 'ALL'} → {end or 'ALL'} · Records: {len(rows)}",
                          styles["Normal"]), Spacer(1, 12)]
    data = _attendance_df(rows[:2000])
    t = Table(data, repeatRows=1)
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#161616")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTSIZE", (0, 0), (-1, -1), 8),
        ("GRID", (0, 0), (-1, -1), 0.3, colors.HexColor("#c6c6c6")),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1),
         [colors.whitesmoke, colors.white]),
    ]))
    elements.append(t)
    doc.build(elements); buf.seek(0)
    return StreamingResponse(buf, media_type="application/pdf",
        headers={"Content-Disposition": "attachment; filename=attendance.pdf"})


# -------- AI trend & recommendations --------
@api.get("/ai/trend")
async def ai_trend(user=Depends(require_role("admin", "teacher"))):
    overview = await _overview()
    system = ("You are an attendance-trend analyst. Given last-7-day counts + subject breakdown, "
              "write a short markdown analysis (max 120 words) with 3 bullets: (1) overall trajectory, "
              "(2) subject anomalies, (3) 1 concrete recommendation.")
    prompt = f"Data: {overview}"
    try: text = await _run_llm(system, prompt)
    except Exception as e: raise HTTPException(500, str(e))
    return {"analysis": text, "data": overview}


@api.get("/ai/faculty-recommendations")
async def ai_faculty_rec(user=Depends(require_role("admin", "teacher"))):
    defs = await defaulters(threshold=75.0, user=user)  # type: ignore
    top = defs[:10]
    system = ("You are advising a faculty member. Given a list of at-risk students with their "
              "attendance %, produce a markdown action-plan (max 150 words) with per-student bullets "
              "and 2 general recommendations at the end.")
    prompt = f"At-risk students: {[(d['student']['name'], d['percent']) for d in top]}"
    try: text = await _run_llm(system, prompt)
    except Exception as e: raise HTTPException(500, str(e))
    return {"recommendations": text, "students": top}


# -------- Seeding --------
async def seed_defaults():
    # Backfill: existing seeded students missing new fields
    await db.users.update_many(
        {"role": "student", "semester": {"$exists": False}},
        {"$set": {"semester": 5, "section": "A"}}
    )
    await db.users.update_many(
        {"role": "student", "enrollment_number": {"$exists": False}},
        {"$set": {"enrollment_number": None, "phone": None}}
    )
    await db.subjects.update_many(
        {"semester": {"$exists": False}},
        {"$set": {"semester": 5, "section": "A"}}
    )
    if await db.users.count_documents({"role": "admin"}) == 0:
        await db.users.insert_one({
            "id": str(uuid.uuid4()),
            "email": "admin@attendai.com",
            "password": hash_password("Admin@123"),
            "name": "System Admin",
            "role": "admin",
            "department": "Administration",
            "created_at": now_iso(),
        })
        log.info("Seeded default admin: admin@attendai.com / Admin@123")

    if await db.users.count_documents({"role": "teacher"}) == 0:
        for name, eid, dept in [
            ("Dr. Priya Sharma", "T-1001", "Computer Science"),
            ("Prof. Rajesh Kumar", "T-1002", "Computer Science"),
            ("Dr. Anita Verma", "T-1003", "Computer Science"),
        ]:
            slug = name.split()[-1].lower()
            await db.users.insert_one({
                "id": str(uuid.uuid4()),
                "email": f"{slug}@attendai.com" if slug != "sharma" else "teacher@attendai.com",
                "password": hash_password("Teacher@123"),
                "name": name,
                "role": "teacher",
                "department": dept,
                "employee_id": eid,
                "phone": "+91-98765-4321" + eid[-1],
                "created_at": now_iso(),
            })

    if await db.users.count_documents({"role": "student"}) == 0:
        for i, (name, roll, enr, phone) in enumerate([
            ("Aarav Mehta", "CSE-2101", "EN2024CSE001", "+91-9812340001"),
            ("Diya Kapoor", "CSE-2102", "EN2024CSE002", "+91-9812340002"),
            ("Rohan Singh", "CSE-2103", "EN2024CSE003", "+91-9812340003"),
            ("Sanya Patel", "CSE-2104", "EN2024CSE004", "+91-9812340004"),
        ]):
            await db.users.insert_one({
                "id": str(uuid.uuid4()),
                "email": f"student{i+1}@attendai.com",
                "password": hash_password("Student@123"),
                "name": name,
                "role": "student",
                "department": "Computer Science",
                "roll_no": roll,
                "enrollment_number": enr,
                "phone": phone,
                "semester": 5,
                "section": "A",
                "created_at": now_iso(),
            })

    if await db.subjects.count_documents({}) == 0:
        teachers = await db.users.find({"role": "teacher"}, {"_id": 0}).to_list(20)
        tids = [t["id"] for t in teachers] or [None]
        for i, (code, name) in enumerate([
            ("CS301", "Operating Systems"),
            ("CS302", "Database Systems"),
            ("CS303", "Computer Networks"),
            ("CS304", "Machine Learning"),
        ]):
            await db.subjects.insert_one(Subject(
                code=code, name=name, department="Computer Science",
                semester=5, section="A",
                teacher_id=tids[i % len(tids)],
            ).model_dump())

    # Timetable — CSE Sem 5 Section A, Mon-Fri
    if await db.timetable.count_documents({}) == 0:
        subs = await db.subjects.find({}, {"_id": 0}).to_list(50)
        if subs:
            slots = [
                ("09:00", "10:00"), ("10:00", "11:00"),
                ("11:15", "12:15"), ("13:00", "14:00"),
                ("14:00", "15:00"),
            ]
            days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]
            for di, day in enumerate(days):
                for si, (s, e) in enumerate(slots):
                    sub = subs[(di + si) % len(subs)]
                    await db.timetable.insert_one({
                        "id": str(uuid.uuid4()),
                        "day": day,
                        "start_time": s,
                        "end_time": e,
                        "subject_id": sub["id"],
                        "subject_code": sub["code"],
                        "subject_name": sub["name"],
                        "teacher_id": sub.get("teacher_id"),
                        "department": sub["department"],
                        "semester": sub.get("semester") or 5,
                        "section": sub.get("section") or "A",
                        "created_at": now_iso(),
                    })

    # Internal marks seed
    if await db.internal_marks.count_documents({}) == 0:
        students = await db.users.find({"role": "student"}, {"_id": 0}).to_list(100)
        subs = await db.subjects.find({}, {"_id": 0}).to_list(50)
        import random as _r
        _r.seed(11)
        for s in students:
            for sub in subs:
                await db.internal_marks.insert_one({
                    "id": str(uuid.uuid4()),
                    "student_id": s["id"],
                    "student_name": s["name"],
                    "subject_id": sub["id"],
                    "subject_code": sub["code"],
                    "subject_name": sub["name"],
                    "assignment": _r.randint(12, 20),   # /20
                    "class_test": _r.randint(15, 25),   # /25
                    "mid_sem": _r.randint(20, 30),      # /30
                    "created_at": now_iso(),
                    "updated_at": now_iso(),
                })

    # seed some historical attendance so charts aren't empty
    if await db.attendance.count_documents({}) == 0:
        students = await db.users.find({"role": "student"}, {"_id": 0}).to_list(100)
        subs = await db.subjects.find({}, {"_id": 0}).to_list(50)
        if students and subs:
            import random
            random.seed(7)
            for i in range(30, 0, -1):
                d = (date.today() - timedelta(days=i)).isoformat()
                for sub in subs:
                    for s in students:
                        if random.random() < 0.78:
                            await db.attendance.insert_one({
                                "id": str(uuid.uuid4()),
                                "student_id": s["id"],
                                "student_name": s["name"],
                                "roll_no": s.get("roll_no"),
                                "subject_id": sub["id"],
                                "subject_code": sub["code"],
                                "subject_name": sub["name"],
                                "date": d,
                                "time": "10:00:00",
                                "confidence": round(random.uniform(0.82, 0.98), 3),
                                "status": "present",
                                "marked_by": "seed",
                                "created_at": now_iso(),
                            })


@api.get("/")
async def root():
    return {"service": "AttendAI", "status": "ok"}


app.include_router(api)
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def startup():
    await seed_defaults()


@app.on_event("shutdown")
async def shutdown():
    client.close()

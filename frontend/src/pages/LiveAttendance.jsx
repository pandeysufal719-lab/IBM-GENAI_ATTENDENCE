import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { Camera, StopCircle, PlayCircle, ScanFace, AlertTriangle } from "lucide-react";

export default function LiveAttendance() {
  const videoRef = useRef(null);
  const [stream, setStream] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [subject, setSubject] = useState("");
  const [autoSlot, setAutoSlot] = useState(true);
  const [currentSlot, setCurrentSlot] = useState(null);
  const [running, setRunning] = useState(false);
  const [log, setLog] = useState([]);
  const [warnings, setWarnings] = useState([]);
  const [boxes, setBoxes] = useState([]);
  const timerRef = useRef(null);

  useEffect(() => {
    api.get("/subjects").then((r) => { setSubjects(r.data); if (r.data[0]) setSubject(r.data[0].id); });
    api.get("/timetable/current").then(r => setCurrentSlot(r.data));
  }, []);

  const start = async () => {
    if (!autoSlot && !subject) return alert("Select a subject or enable Auto slot");
    const s = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
    setStream(s);
    if (videoRef.current) videoRef.current.srcObject = s;
    setRunning(true);
    timerRef.current = setInterval(capture, 3500);
  };

  const stop = () => {
    setRunning(false);
    if (timerRef.current) clearInterval(timerRef.current);
    if (stream) stream.getTracks().forEach((t) => t.stop());
    setStream(null); setBoxes([]);
  };

  const capture = async () => {
    if (!videoRef.current) return;
    const v = videoRef.current;
    if (v.videoWidth === 0) return;
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth; canvas.height = v.videoHeight;
    canvas.getContext("2d").drawImage(v, 0, 0);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
    try {
      const payload = { image: dataUrl, auto_slot: autoSlot };
      if (!autoSlot) payload.subject_id = subject;
      const { data } = await api.post("/attendance/mark", payload);
      setWarnings(data.warnings || []);
      if (data.recognized?.length) {
        setLog((prev) => [
          ...data.recognized.map((r) => ({ ...r, ts: new Date().toLocaleTimeString() })),
          ...prev,
        ].slice(0, 50));
      }
      // update overlay boxes (scaled to displayed video)
      const scaleX = v.clientWidth / v.videoWidth;
      const scaleY = v.clientHeight / v.videoHeight;
      const bx = (data.recognized || []).map((r) => ({
        x: r.bbox[0] * scaleX, y: r.bbox[1] * scaleY,
        w: r.bbox[2] * scaleX, h: r.bbox[3] * scaleY,
        label: `${r.student_name} · ${(r.confidence * 100).toFixed(0)}%`,
      }));
      setBoxes(bx);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => () => stop(), []); // cleanup

  return (
    <div className="space-y-6" data-testid="live-attendance-page">
      <div>
        <div className="label-caps">Teacher tools</div>
        <h1 className="text-3xl font-semibold tracking-tight">Live Webcam Attendance</h1>
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 carbon-card p-4">
          <div className="flex flex-wrap items-center gap-3 mb-3">
            <label className="flex items-center gap-2 text-sm" data-testid="auto-slot-toggle">
              <input type="checkbox" checked={autoSlot} onChange={e=>setAutoSlot(e.target.checked)} disabled={running}/>
              Auto-select subject from timetable
            </label>
            {!autoSlot && (
              <select className="carbon-input max-w-xs" value={subject}
                data-testid="subject-select"
                onChange={(e) => setSubject(e.target.value)} disabled={running}>
                {subjects.map((s) => <option key={s.id} value={s.id}>{`${s.code} — ${s.name}`}</option>)}
              </select>
            )}
            {autoSlot && currentSlot?.slot && (
              <div className="text-xs px-3 py-1 border border-primary text-primary">
                Now: {currentSlot.slot.subject_code} — {currentSlot.slot.subject_name} ({currentSlot.slot.start_time}–{currentSlot.slot.end_time})
              </div>
            )}
            {autoSlot && !currentSlot?.slot && (
              <div className="text-xs px-3 py-1 border border-[hsl(var(--warning))] text-[hsl(var(--warning))]">
                No class scheduled right now
              </div>
            )}
            {!running ? (
              <button className="carbon-btn" onClick={start} data-testid="start-session-btn"><PlayCircle size={16}/> Start session</button>
            ) : (
              <button className="carbon-btn" style={{ background: "#DA1E28" }} onClick={stop} data-testid="stop-session-btn"><StopCircle size={16}/> Stop</button>
            )}
            {running && <span className="text-xs flex items-center gap-2 text-primary"><span className="w-2 h-2 bg-primary pulse-dot inline-block" /> Scanning every 3.5s</span>}
          </div>
          <div className="relative bg-black aspect-video">
            <video ref={videoRef} autoPlay muted playsInline className="w-full h-full object-contain" data-testid="webcam-video" />
            {boxes.map((b, i) => (
              <div key={i} className="absolute border-2 border-primary" style={{ left: b.x, top: b.y, width: b.w, height: b.h }}>
                <div className="absolute -top-6 left-0 bg-primary text-white text-[10px] px-1.5 py-0.5 whitespace-nowrap">{b.label}</div>
              </div>
            ))}
            {!stream && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-white/60 gap-2">
                <Camera size={40} strokeWidth={1.25} />
                <div className="label-caps text-white/50">Webcam idle</div>
              </div>
            )}
          </div>
          {warnings.length > 0 && (
            <div className="mt-3 border border-[hsl(var(--warning))]/60 p-3 space-y-1">
              {warnings.map((w, i) => (
                <div key={i} className="text-xs flex items-center gap-2 text-[hsl(var(--warning))]"><AlertTriangle size={14} /> {w}</div>
              ))}
            </div>
          )}
        </div>

        <div className="carbon-card p-4">
          <div className="label-caps mb-3 flex items-center gap-2"><ScanFace size={14} /> Recognized</div>
          <div className="space-y-2 max-h-[520px] overflow-auto scroll-hidden" data-testid="recognized-list">
            {log.length === 0 && <div className="text-xs text-muted-foreground">No recognitions yet.</div>}
            {log.map((r, i) => (
              <div key={i} className="border border-border p-2 text-sm">
                <div className="font-medium">{r.student_name}</div>
                <div className="text-xs text-muted-foreground flex justify-between">
                  <span>{r.roll_no || "-"} · {r.subject_code}</span>
                  <span>{r.ts} · {(r.confidence * 100).toFixed(0)}%</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

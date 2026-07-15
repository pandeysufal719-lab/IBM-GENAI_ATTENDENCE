import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { CalendarDays, Plus, Trash2, X, Clock } from "lucide-react";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function SlotForm({ subjects, initial, onClose, onSaved }) {
  const [f, setF] = useState(initial || {
    day: "Monday", start_time: "09:00", end_time: "10:00",
    subject_id: subjects[0]?.id || "", semester: 5, section: "A", department: "Computer Science",
  });
  const [err, setErr] = useState("");
  const save = async () => {
    try {
      if (initial?.id) await api.patch(`/timetable/${initial.id}`, f);
      else await api.post("/timetable", f);
      onSaved();
    } catch (e) { setErr(e?.response?.data?.detail || "Failed"); }
  };
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-card border border-border w-full max-w-md p-6">
        <div className="flex justify-between items-center mb-4">
          <div className="text-lg font-semibold">{initial ? "Edit" : "New"} Slot</div>
          <button onClick={onClose}><X size={18} /></button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><div className="label-caps mb-1">Day</div>
            <select className="carbon-input" value={f.day} onChange={e=>setF({...f, day:e.target.value})}>
              {DAYS.map(d=><option key={d} value={d}>{d}</option>)}
            </select></div>
          <div><div className="label-caps mb-1">Subject</div>
            <select className="carbon-input" value={f.subject_id} onChange={e=>setF({...f, subject_id:e.target.value})}>
              {subjects.map(s=><option key={s.id} value={s.id}>{`${s.code} — ${s.name}`}</option>)}
            </select></div>
          <div><div className="label-caps mb-1">Start</div><input type="time" className="carbon-input" value={f.start_time} onChange={e=>setF({...f, start_time:e.target.value})}/></div>
          <div><div className="label-caps mb-1">End</div><input type="time" className="carbon-input" value={f.end_time} onChange={e=>setF({...f, end_time:e.target.value})}/></div>
          <div><div className="label-caps mb-1">Semester</div><input type="number" className="carbon-input" value={f.semester||""} onChange={e=>setF({...f, semester:Number(e.target.value)})}/></div>
          <div><div className="label-caps mb-1">Section</div><input className="carbon-input" value={f.section||""} onChange={e=>setF({...f, section:e.target.value})}/></div>
        </div>
        {err && <div className="text-destructive text-sm mt-2">{err}</div>}
        <div className="flex gap-2 justify-end mt-4">
          <button className="carbon-btn-ghost" onClick={onClose}>Cancel</button>
          <button className="carbon-btn" onClick={save}>Save</button>
        </div>
      </div>
    </div>
  );
}

export default function Timetable() {
  const [slots, setSlots] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [now, setNow] = useState(null);
  const [semester, setSemester] = useState(5);
  const [section, setSection] = useState("A");
  const [show, setShow] = useState(false);
  const [editing, setEditing] = useState(null);

  const load = async () => {
    const [{data: t}, {data: s}, {data: c}] = await Promise.all([
      api.get("/timetable", { params: { semester, section } }),
      api.get("/subjects"),
      api.get("/timetable/current"),
    ]);
    setSlots(t); setSubjects(s); setNow(c);
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [semester, section]);

  // group by day
  const byDay = {};
  DAYS.forEach(d => byDay[d] = []);
  slots.forEach(s => (byDay[s.day] = byDay[s.day] || []).push(s));
  Object.values(byDay).forEach(a => a.sort((x, y) => x.start_time.localeCompare(y.start_time)));

  const del = async (id) => {
    if (!window.confirm("Delete slot?")) return;
    await api.delete(`/timetable/${id}`); load();
  };

  return (
    <div className="space-y-4" data-testid="timetable-page">
      <div className="flex justify-between items-end flex-wrap gap-3">
        <div>
          <div className="label-caps">College ERP · Weekly schedule</div>
          <h1 className="text-3xl font-semibold tracking-tight flex items-center gap-2"><CalendarDays size={22}/> Timetable</h1>
        </div>
        <div className="flex gap-2 items-end">
          <div><div className="label-caps mb-1">Semester</div><input type="number" className="carbon-input w-24" value={semester} onChange={e=>setSemester(Number(e.target.value))}/></div>
          <div><div className="label-caps mb-1">Section</div><input className="carbon-input w-20" value={section} onChange={e=>setSection(e.target.value)}/></div>
          <button className="carbon-btn" onClick={() => { setEditing(null); setShow(true); }}><Plus size={16}/> New slot</button>
        </div>
      </div>

      {now?.slot && (
        <div className="carbon-card p-4 border-l-4 border-l-primary" data-testid="current-slot">
          <div className="flex items-center gap-2 label-caps"><Clock size={12}/> Right now · {now.day} · {now.now}</div>
          <div className="mt-1 text-lg font-semibold">{now.slot.subject_code} — {now.slot.subject_name}</div>
          <div className="text-xs text-muted-foreground">{now.slot.start_time} – {now.slot.end_time} · Sem {now.slot.semester} / Sec {now.slot.section}</div>
        </div>
      )}

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
        {DAYS.map(d => (
          <div key={d} className="carbon-card p-3">
            <div className="label-caps mb-2 border-b border-border pb-2">{d}</div>
            <div className="space-y-2">
              {(byDay[d] || []).map(s => (
                <div key={s.id} className="border border-border p-2 hover:border-primary transition-colors">
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>{s.start_time} – {s.end_time}</span>
                    <button onClick={() => del(s.id)}><Trash2 size={12} className="hover:text-destructive"/></button>
                  </div>
                  <div className="font-medium text-sm mt-1">{s.subject_code}</div>
                  <div className="text-xs">{s.subject_name}</div>
                </div>
              ))}
              {(byDay[d] || []).length === 0 && <div className="text-xs text-muted-foreground">—</div>}
            </div>
          </div>
        ))}
      </div>

      {show && <SlotForm subjects={subjects} initial={editing}
        onClose={() => setShow(false)} onSaved={() => { setShow(false); load(); }} />}
    </div>
  );
}

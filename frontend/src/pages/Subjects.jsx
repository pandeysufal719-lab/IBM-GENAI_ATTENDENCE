import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Plus, Pencil, Trash2, X } from "lucide-react";

function SubjectForm({ initial, teachers, onClose, onSaved }) {
  const [f, setF] = useState(initial || { code: "", name: "", department: "Computer Science", semester: 5, section: "A", teacher_id: "" });
  const [err, setErr] = useState("");
  const save = async () => {
    try {
      const payload = { ...f, teacher_id: f.teacher_id || null };
      if (initial?.id) await api.patch(`/subjects/${initial.id}`, payload);
      else await api.post("/subjects", payload);
      onSaved();
    } catch (e) { setErr(e?.response?.data?.detail || "Failed"); }
  };
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-card border border-border w-full max-w-md p-6">
        <div className="flex justify-between items-center mb-4">
          <div className="text-lg font-semibold">{initial ? "Edit" : "New"} Subject</div>
          <button onClick={onClose}><X size={18} /></button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><div className="label-caps mb-1">Code</div><input className="carbon-input" value={f.code} onChange={e=>setF({...f,code:e.target.value})}/></div>
          <div><div className="label-caps mb-1">Name</div><input className="carbon-input" value={f.name} onChange={e=>setF({...f,name:e.target.value})}/></div>
          <div className="col-span-2"><div className="label-caps mb-1">Department</div><input className="carbon-input" value={f.department} onChange={e=>setF({...f,department:e.target.value})}/></div>
          <div><div className="label-caps mb-1">Semester</div><input type="number" className="carbon-input" value={f.semester||""} onChange={e=>setF({...f,semester:Number(e.target.value)})}/></div>
          <div><div className="label-caps mb-1">Section</div><input className="carbon-input" value={f.section||""} onChange={e=>setF({...f,section:e.target.value})}/></div>
          <div className="col-span-2"><div className="label-caps mb-1">Teacher</div>
            <select className="carbon-input" value={f.teacher_id||""} onChange={e=>setF({...f,teacher_id:e.target.value})}>
              <option value="">— Unassigned —</option>
              {teachers.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </div>
        </div>
        {err && <div className="text-destructive text-sm mt-2">{err}</div>}
        <div className="flex gap-2 justify-end mt-4"><button className="carbon-btn-ghost" onClick={onClose}>Cancel</button><button className="carbon-btn" onClick={save}>Save</button></div>
      </div>
    </div>
  );
}

export default function SubjectsPage() {
  const [items, setItems] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [show, setShow] = useState(false);
  const [editing, setEditing] = useState(null);

  const load = async () => {
    const [{ data: s }, { data: t }] = await Promise.all([
      api.get("/subjects"), api.get("/users", { params: { role: "teacher" } }),
    ]);
    setItems(s); setTeachers(t);
  };
  useEffect(() => { load(); }, []);

  return (
    <div className="space-y-4" data-testid="subjects-page">
      <div className="flex justify-between items-center">
        <div><div className="label-caps">Manage</div><h1 className="text-3xl font-semibold tracking-tight">Subjects</h1></div>
        <button className="carbon-btn" onClick={() => { setEditing(null); setShow(true); }}><Plus size={16}/> New Subject</button>
      </div>
      <div className="carbon-card">
        <table className="carbon-table">
          <thead><tr><th>Code</th><th>Name</th><th>Department</th><th>Sem</th><th>Sec</th><th>Teacher</th><th className="text-right">Actions</th></tr></thead>
          <tbody>
            {items.map(s => {
              const t = teachers.find(x => x.id === s.teacher_id);
              return (
                <tr key={s.id}>
                  <td className="font-mono">{s.code}</td>
                  <td>{s.name}</td><td>{s.department}</td>
                  <td>{s.semester ?? "-"}</td><td>{s.section || "-"}</td>
                  <td>{t?.name || "-"}</td>
                  <td className="text-right">
                    <button className="carbon-btn-ghost mr-2" onClick={() => { setEditing(s); setShow(true); }}><Pencil size={14}/></button>
                    <button className="carbon-btn-ghost" onClick={async () => { if(window.confirm("Delete?")){ await api.delete(`/subjects/${s.id}`); load(); } }}><Trash2 size={14}/></button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {show && <SubjectForm initial={editing} teachers={teachers} onClose={() => setShow(false)} onSaved={() => { setShow(false); load(); }} />}
    </div>
  );
}

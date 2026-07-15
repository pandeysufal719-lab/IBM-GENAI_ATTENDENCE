import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Plus, Trash2, Search, Pencil, X } from "lucide-react";

function UserForm({ role, initial, onClose, onSaved }) {
  const [f, setF] = useState(initial || { email: "", password: "", name: "", role, department: "Computer Science", roll_no: "", employee_id: "", enrollment_number: "", phone: "", semester: 5, section: "A" });
  const [err, setErr] = useState("");
  const save = async () => {
    try {
      if (initial?.id) {
        const { id, email, role: _r, created_at, ...rest } = f;
        const payload = { ...rest };
        if (!payload.password) delete payload.password;
        await api.patch(`/users/${initial.id}`, payload);
      } else {
        await api.post("/users", { ...f });
      }
      onSaved();
    } catch (e) { setErr(e?.response?.data?.detail || "Failed"); }
  };
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50" data-testid="user-form-modal">
      <div className="bg-card border border-border w-full max-w-lg p-6 fade-in max-h-[90vh] overflow-auto">
        <div className="flex justify-between items-center mb-4">
          <div className="text-lg font-semibold">{initial ? "Edit" : "New"} {role}</div>
          <button onClick={onClose}><X size={18} /></button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2"><div className="label-caps mb-1">Name</div><input className="carbon-input" value={f.name} onChange={e=>setF({...f, name:e.target.value})} data-testid="uf-name"/></div>
          <div className="col-span-2"><div className="label-caps mb-1">Email</div><input className="carbon-input" disabled={!!initial} value={f.email} onChange={e=>setF({...f, email:e.target.value})} data-testid="uf-email"/></div>
          <div className="col-span-2"><div className="label-caps mb-1">Password {initial && "(leave empty to keep)"}</div><input type="password" className="carbon-input" value={f.password||""} onChange={e=>setF({...f, password:e.target.value})} data-testid="uf-password"/></div>
          <div><div className="label-caps mb-1">Department</div><input className="carbon-input" value={f.department||""} onChange={e=>setF({...f, department:e.target.value})}/></div>
          <div><div className="label-caps mb-1">Phone</div><input className="carbon-input" value={f.phone||""} onChange={e=>setF({...f, phone:e.target.value})}/></div>
          {role === "student" && <>
            <div><div className="label-caps mb-1">Roll No</div><input className="carbon-input" value={f.roll_no||""} onChange={e=>setF({...f, roll_no:e.target.value})}/></div>
            <div><div className="label-caps mb-1">Enrollment No</div><input className="carbon-input" value={f.enrollment_number||""} onChange={e=>setF({...f, enrollment_number:e.target.value})}/></div>
            <div><div className="label-caps mb-1">Semester</div><input type="number" className="carbon-input" value={f.semester||""} onChange={e=>setF({...f, semester:Number(e.target.value)})}/></div>
            <div><div className="label-caps mb-1">Section</div><input className="carbon-input" value={f.section||""} onChange={e=>setF({...f, section:e.target.value})}/></div>
          </>}
          {role === "teacher" && <div><div className="label-caps mb-1">Employee ID</div><input className="carbon-input" value={f.employee_id||""} onChange={e=>setF({...f, employee_id:e.target.value})}/></div>}
        </div>
        {err && <div className="text-destructive text-sm mt-3">{err}</div>}
        <div className="flex gap-2 justify-end pt-4">
          <button className="carbon-btn-ghost" onClick={onClose}>Cancel</button>
          <button className="carbon-btn" onClick={save} data-testid="uf-save">Save</button>
        </div>
      </div>
    </div>
  );
}

export default function UsersPage({ role }) {
  const [items, setItems] = useState([]);
  const [q, setQ] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);

  const load = async () => {
    const { data } = await api.get("/users", { params: { role, q: q || undefined } });
    setItems(data);
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [role, q]);

  const del = async (id) => {
    if (!window.confirm("Delete this user?")) return;
    await api.delete(`/users/${id}`);
    load();
  };

  return (
    <div className="space-y-4" data-testid={`${role}s-page`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="label-caps">Manage</div>
          <h1 className="text-3xl font-semibold tracking-tight capitalize">{role}s</h1>
        </div>
        <div className="flex gap-2">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input className="carbon-input pl-9" placeholder="Search…" value={q} onChange={e=>setQ(e.target.value)} data-testid="user-search"/>
          </div>
          <button className="carbon-btn" onClick={() => { setEditing(null); setShowForm(true); }} data-testid="add-user-btn">
            <Plus size={16}/> New {role}
          </button>
        </div>
      </div>
      <div className="carbon-card">
        <table className="carbon-table">
          <thead><tr><th>Name</th><th>Email</th><th>Department</th><th>ID</th>{role === "student" && <><th>Sem</th><th>Sec</th></>}<th className="text-right">Actions</th></tr></thead>
          <tbody>
            {items.map((u) => (
              <tr key={u.id}>
                <td>{u.name}</td>
                <td>{u.email}</td>
                <td>{u.department || "-"}</td>
                <td>{u.roll_no || u.employee_id || "-"}</td>
                {role === "student" && <><td>{u.semester ?? "-"}</td><td>{u.section || "-"}</td></>}
                <td className="text-right">
                  <button className="carbon-btn-ghost mr-2" onClick={() => { setEditing(u); setShowForm(true); }} data-testid={`edit-${u.id}`}><Pencil size={14}/></button>
                  <button className="carbon-btn-ghost" onClick={() => del(u.id)} data-testid={`del-${u.id}`}><Trash2 size={14}/></button>
                </td>
              </tr>
            ))}
            {items.length === 0 && <tr><td colSpan={role === "student" ? 7 : 5} className="text-center text-muted-foreground py-6">No {role}s yet.</td></tr>}
          </tbody>
        </table>
      </div>
      {showForm && <UserForm role={role} initial={editing} onClose={() => setShowForm(false)} onSaved={() => { setShowForm(false); load(); }} />}
    </div>
  );
}

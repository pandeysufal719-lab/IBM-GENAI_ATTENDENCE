import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { GraduationCap, Save } from "lucide-react";

export default function Internal() {
  const { user } = useAuth();
  const [students, setStudents] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [rows, setRows] = useState([]);
  const [student, setStudent] = useState("");
  const [subject, setSubject] = useState("");
  const [msg, setMsg] = useState("");

  const load = async () => {
    const params = {};
    if (user.role === "student") { /* backend restricts */ }
    else if (student) params.student_id = student;
    if (subject) params.subject_id = subject;
    const { data } = await api.get("/internal", { params });
    setRows(data);
  };

  useEffect(() => {
    if (user.role !== "student") {
      api.get("/users", { params: { role: "student" } }).then(r => setStudents(r.data));
    }
    api.get("/subjects").then(r => setSubjects(r.data));
  }, [user.role]);

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [student, subject]);

  const save = async (r) => {
    setMsg("");
    try {
      await api.post("/internal", {
        student_id: r.student_id, subject_id: r.subject_id,
        assignment: Number(r.assignment)||0, class_test: Number(r.class_test)||0, mid_sem: Number(r.mid_sem)||0,
      });
      setMsg(`Saved for ${r.student_name} · ${r.subject_code}`); load();
    } catch (e) { setMsg(e?.response?.data?.detail || "Failed"); }
  };

  return (
    <div className="space-y-4" data-testid="internal-page">
      <div>
        <div className="label-caps">Internal Assessment</div>
        <h1 className="text-3xl font-semibold tracking-tight flex items-center gap-2"><GraduationCap size={22}/> Internal Marks</h1>
        <div className="text-xs text-muted-foreground mt-1">Total /100 = Assignment /20 + Class Test /25 + Mid Sem /30 + Attendance /25</div>
      </div>

      {user.role !== "student" && (
        <div className="flex gap-2">
          <select className="carbon-input max-w-xs" value={student} onChange={e=>setStudent(e.target.value)}>
            <option value="">All students</option>
            {students.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <select className="carbon-input max-w-xs" value={subject} onChange={e=>setSubject(e.target.value)}>
            <option value="">All subjects</option>
            {subjects.map(s=><option key={s.id} value={s.id}>{`${s.code} — ${s.name}`}</option>)}
          </select>
        </div>
      )}

      {msg && <div className="text-sm border-l-2 border-primary pl-2">{msg}</div>}

      <div className="carbon-card overflow-auto">
        <table className="carbon-table">
          <thead><tr>
            <th>Student</th><th>Subject</th>
            <th>Assign. /20</th><th>Test /25</th><th>Mid /30</th>
            <th>Att. %</th><th>Att. /25</th><th>Total /100</th>
            {user.role !== "student" && <th></th>}
          </tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.id}>
                <td>{r.student_name}</td><td>{r.subject_code} — {r.subject_name}</td>
                {user.role === "student" ? (
                  <>
                    <td>{r.assignment}</td><td>{r.class_test}</td><td>{r.mid_sem}</td>
                  </>
                ) : (
                  <>
                    <td><input className="carbon-input w-20" type="number" value={r.assignment}
                      onChange={e => setRows(rr => rr.map((x,j)=>j===i?{...x, assignment:e.target.value}:x))}/></td>
                    <td><input className="carbon-input w-20" type="number" value={r.class_test}
                      onChange={e => setRows(rr => rr.map((x,j)=>j===i?{...x, class_test:e.target.value}:x))}/></td>
                    <td><input className="carbon-input w-20" type="number" value={r.mid_sem}
                      onChange={e => setRows(rr => rr.map((x,j)=>j===i?{...x, mid_sem:e.target.value}:x))}/></td>
                  </>
                )}
                <td>{r.attendance_percent}%</td>
                <td>{r.attendance_marks}</td>
                <td className="font-semibold">{r.total}</td>
                {user.role !== "student" && <td><button className="carbon-btn" onClick={() => save(r)} data-testid={`save-${r.id}`}><Save size={14}/></button></td>}
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={9} className="text-center text-muted-foreground py-6">No records.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

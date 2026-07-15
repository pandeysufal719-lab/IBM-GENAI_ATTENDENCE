import { useEffect, useState } from "react";
import { api, API } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Download, FileType2, FileSpreadsheet } from "lucide-react";

export default function AttendanceList() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [subject, setSubject] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");

  const load = async () => {
    const { data } = await api.get("/attendance", { params: {
      subject_id: subject || undefined, start: start || undefined, end: end || undefined
    }});
    setItems(data);
  };

  useEffect(() => { api.get("/subjects").then(r => setSubjects(r.data)); }, []);
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [subject, start, end]);

  const toggle = async (id, cur) => {
    await api.patch(`/attendance/${id}`, { status: cur === "present" ? "absent" : "present" });
    load();
  };

  const csv = () => {
    const rows = [["Date","Time","Student","Roll","Subject","Status","Confidence"]];
    items.forEach(r => rows.push([r.date, r.time, r.student_name, r.roll_no||"", r.subject_code, r.status, r.confidence]));
    const blob = new Blob([rows.map(r => r.join(",")).join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = "attendance.csv"; a.click();
  };

  return (
    <div className="space-y-4" data-testid="attendance-page">
      <div className="flex justify-between items-end flex-wrap gap-3">
        <div><div className="label-caps">Records</div><h1 className="text-3xl font-semibold tracking-tight">Attendance</h1></div>
        <div className="flex gap-2">
          <button className="carbon-btn-ghost" onClick={csv}><Download size={14}/> CSV</button>
          {user?.role !== "student" && <>
            <button className="carbon-btn-ghost" onClick={async () => {
              const token = localStorage.getItem("attendai_token");
              const params = new URLSearchParams({ ...(subject && {subject_id: subject}), ...(start && {start}), ...(end && {end}) });
              const res = await fetch(`${API}/reports/attendance.pdf?${params}`, { headers: { Authorization: `Bearer ${token}` } });
              const b = await res.blob(); const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "attendance.pdf"; a.click();
            }} data-testid="att-pdf"><FileType2 size={14}/> PDF</button>
            <button className="carbon-btn-ghost" onClick={async () => {
              const token = localStorage.getItem("attendai_token");
              const params = new URLSearchParams({ ...(subject && {subject_id: subject}), ...(start && {start}), ...(end && {end}) });
              const res = await fetch(`${API}/reports/attendance.xlsx?${params}`, { headers: { Authorization: `Bearer ${token}` } });
              const b = await res.blob(); const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "attendance.xlsx"; a.click();
            }} data-testid="att-xlsx"><FileSpreadsheet size={14}/> Excel</button>
          </>}
        </div>
      </div>
      <div className="flex flex-wrap gap-2 items-end">
        <div><div className="label-caps mb-1">Subject</div>
          <select className="carbon-input" value={subject} onChange={e=>setSubject(e.target.value)}>
            <option value="">All</option>
            {subjects.map(s=><option key={s.id} value={s.id}>{`${s.code} — ${s.name}`}</option>)}
          </select></div>
        <div><div className="label-caps mb-1">From</div><input type="date" className="carbon-input" value={start} onChange={e=>setStart(e.target.value)} /></div>
        <div><div className="label-caps mb-1">To</div><input type="date" className="carbon-input" value={end} onChange={e=>setEnd(e.target.value)} /></div>
      </div>
      <div className="carbon-card overflow-auto">
        <table className="carbon-table">
          <thead><tr><th>Date</th><th>Time</th><th>Student</th><th>Roll</th><th>Subject</th><th>Confidence</th><th>Status</th></tr></thead>
          <tbody>
            {items.map(r => (
              <tr key={r.id}>
                <td>{r.date}</td><td>{r.time}</td>
                <td>{r.student_name}</td><td>{r.roll_no||"-"}</td>
                <td>{`${r.subject_code} — ${r.subject_name}`}</td>
                <td>{r.confidence}</td>
                <td>
                  {user?.role === "student" ? (
                    <span className={r.status === "present" ? "text-[hsl(var(--success))]" : "text-destructive"}>{r.status}</span>
                  ) : (
                    <button className={`text-xs px-2 py-0.5 ${r.status === "present" ? "bg-[hsl(var(--success))]/15 text-[hsl(var(--success))]" : "bg-destructive/15 text-destructive"}`}
                      onClick={() => toggle(r.id, r.status)} data-testid={`toggle-${r.id}`}>{r.status}</button>
                  )}
                </td>
              </tr>
            ))}
            {items.length === 0 && <tr><td colSpan={7} className="text-center text-muted-foreground py-6">No records.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

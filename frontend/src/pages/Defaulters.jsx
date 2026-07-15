import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { ShieldAlert, Mail, Loader2 } from "lucide-react";

export default function Defaulters() {
  const [items, setItems] = useState([]);
  const [threshold, setThreshold] = useState(75);
  const [email, setEmail] = useState(null);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    const { data } = await api.get("/analytics/defaulters", { params: { threshold } });
    setItems(data);
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [threshold]);

  const draft = async (id, name) => {
    setLoading(true); setEmail(null);
    try {
      const { data } = await api.get(`/ai/parent-email/${id}`);
      setEmail({ name, text: data.email });
    } catch (e) { alert("AI error"); }
    finally { setLoading(false); }
  };

  return (
    <div className="space-y-4" data-testid="defaulters-page">
      <div className="flex justify-between items-end">
        <div><div className="label-caps">Predictive analytics</div>
          <h1 className="text-3xl font-semibold tracking-tight flex items-center gap-2"><ShieldAlert size={22}/> Defaulters</h1></div>
        <div><div className="label-caps mb-1">Threshold %</div>
          <input type="number" className="carbon-input w-32" value={threshold} onChange={e=>setThreshold(Number(e.target.value))} />
        </div>
      </div>
      <div className="carbon-card">
        <table className="carbon-table">
          <thead><tr><th>Name</th><th>Roll</th><th>Attended</th><th>Total</th><th>Percent</th><th>Risk</th><th className="text-right">AI</th></tr></thead>
          <tbody>
            {items.map(d => {
              const risk = d.percent >= 75 ? "low" : d.percent >= 60 ? "medium" : "high";
              return (
                <tr key={d.student.id}>
                  <td>{d.student.name}</td><td>{d.student.roll_no||"-"}</td>
                  <td>{d.attended}</td><td>{d.total}</td>
                  <td className="font-medium">{d.percent}%</td>
                  <td><span className={risk==="high"?"text-destructive":risk==="medium"?"text-[hsl(var(--warning))]":"text-[hsl(var(--success))]"}>{risk}</span></td>
                  <td className="text-right">
                    <button className="carbon-btn-ghost" onClick={()=>draft(d.student.id, d.student.name)} data-testid={`email-${d.student.id}`}>
                      <Mail size={14}/> Draft parent email
                    </button>
                  </td>
                </tr>
              );
            })}
            {items.length === 0 && <tr><td colSpan={7} className="text-center text-muted-foreground py-6">No defaulters below {threshold}%.</td></tr>}
          </tbody>
        </table>
      </div>
      {loading && <div className="text-sm flex gap-2 items-center"><Loader2 size={14} className="animate-spin"/> Drafting…</div>}
      {email && (
        <div className="carbon-card p-6" data-testid="parent-email">
          <div className="label-caps mb-2">Draft email · {email.name}</div>
          <pre className="whitespace-pre-wrap text-sm font-sans">{email.text}</pre>
        </div>
      )}
    </div>
  );
}

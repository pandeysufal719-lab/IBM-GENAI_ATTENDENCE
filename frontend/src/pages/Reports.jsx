import { useState } from "react";
import { api, API } from "@/lib/api";
import { FileText, Loader2, Download, Sparkles, Users2, FileSpreadsheet, FileType2 } from "lucide-react";

export default function Reports() {
  const [kind, setKind] = useState("weekly");
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState(null);
  const [trend, setTrend] = useState(null);
  const [rec, setRec] = useState(null);

  const gen = async () => {
    setLoading(true); setReport(null);
    try {
      const { data } = await api.post("/ai/report", { kind });
      setReport(data);
    } catch (e) { alert(e?.response?.data?.detail || "Failed"); }
    finally { setLoading(false); }
  };

  const dl = () => {
    if (!report) return;
    const blob = new Blob([report.markdown], { type: "text/markdown" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = `attendai-${kind}-${report.start}.md`; a.click();
  };

  const exportFile = async (ext) => {
    const token = localStorage.getItem("attendai_token");
    const url = `${API}/reports/attendance.${ext}`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) return alert("Export failed");
    const blob = await res.blob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = `attendance.${ext}`; a.click();
  };

  const loadTrend = async () => {
    setTrend({ loading: true });
    try { const { data } = await api.get("/ai/trend"); setTrend(data); }
    catch (e) { setTrend({ error: e?.response?.data?.detail || "Failed" }); }
  };
  const loadRec = async () => {
    setRec({ loading: true });
    try { const { data } = await api.get("/ai/faculty-recommendations"); setRec(data); }
    catch (e) { setRec({ error: e?.response?.data?.detail || "Failed" }); }
  };

  return (
    <div className="space-y-4" data-testid="reports-page">
      <div>
        <div className="label-caps">Generative AI</div>
        <h1 className="text-3xl font-semibold tracking-tight flex items-center gap-2"><FileText size={22}/> Reports & AI Insights</h1>
      </div>

      <div className="carbon-card p-4 flex flex-wrap gap-2 items-end">
        <div><div className="label-caps mb-1">Report kind</div>
          <select className="carbon-input" value={kind} onChange={e=>setKind(e.target.value)} data-testid="report-kind">
            <option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option>
          </select></div>
        <button className="carbon-btn" onClick={gen} disabled={loading} data-testid="generate-report">
          {loading ? <Loader2 size={16} className="animate-spin"/> : <FileText size={16}/>} Generate AI report
        </button>
        {report && <button className="carbon-btn-ghost" onClick={dl}><Download size={14}/> .md</button>}
        <div className="flex-1" />
        <button className="carbon-btn-ghost" onClick={() => exportFile("pdf")} data-testid="export-pdf"><FileType2 size={14}/> Export PDF</button>
        <button className="carbon-btn-ghost" onClick={() => exportFile("xlsx")} data-testid="export-xlsx"><FileSpreadsheet size={14}/> Export Excel</button>
      </div>

      {report && (
        <div className="carbon-card p-6" data-testid="report-content">
          <div className="label-caps mb-3">{report.kind} · {report.start} → {report.end}</div>
          <pre className="whitespace-pre-wrap font-sans text-sm">{report.markdown}</pre>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        <div className="carbon-card p-4">
          <div className="flex items-center justify-between mb-2">
            <div className="label-caps flex items-center gap-1"><Sparkles size={12}/> Trend analysis</div>
            <button className="carbon-btn-ghost" onClick={loadTrend} data-testid="ai-trend-btn">Analyze</button>
          </div>
          {!trend && <div className="text-xs text-muted-foreground">Click &quot;Analyze&quot; to run Gemini trend analysis.</div>}
          {trend?.loading && <Loader2 size={14} className="animate-spin"/>}
          {trend?.analysis && <pre className="whitespace-pre-wrap text-sm font-sans">{trend.analysis}</pre>}
          {trend?.error && <div className="text-destructive text-xs">{trend.error}</div>}
        </div>
        <div className="carbon-card p-4">
          <div className="flex items-center justify-between mb-2">
            <div className="label-caps flex items-center gap-1"><Users2 size={12}/> Faculty recommendations</div>
            <button className="carbon-btn-ghost" onClick={loadRec} data-testid="ai-rec-btn">Get plan</button>
          </div>
          {!rec && <div className="text-xs text-muted-foreground">Actionable plan for at-risk students.</div>}
          {rec?.loading && <Loader2 size={14} className="animate-spin"/>}
          {rec?.recommendations && <pre className="whitespace-pre-wrap text-sm font-sans">{rec.recommendations}</pre>}
          {rec?.error && <div className="text-destructive text-xs">{rec.error}</div>}
        </div>
      </div>
    </div>
  );
}

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { ScrollText } from "lucide-react";

export default function AuditLogs() {
  const [items, setItems] = useState([]);
  useEffect(() => { api.get("/audit-logs").then(r => setItems(r.data)); }, []);
  return (
    <div className="space-y-4" data-testid="audit-page">
      <div>
        <div className="label-caps">Security</div>
        <h1 className="text-3xl font-semibold tracking-tight flex items-center gap-2"><ScrollText size={22}/> Audit Logs</h1>
      </div>
      <div className="carbon-card overflow-auto">
        <table className="carbon-table">
          <thead><tr><th>Timestamp</th><th>User</th><th>Role</th><th>Action</th><th>Target</th><th>Meta</th></tr></thead>
          <tbody>
            {items.map(a => (
              <tr key={a.id}>
                <td className="font-mono text-xs">{new Date(a.created_at).toLocaleString()}</td>
                <td>{a.user_name}</td>
                <td className="uppercase text-xs">{a.role}</td>
                <td className="font-mono text-xs">{a.action}</td>
                <td className="font-mono text-xs">{a.target || "-"}</td>
                <td className="font-mono text-[10px] max-w-xs truncate">{JSON.stringify(a.meta)}</td>
              </tr>
            ))}
            {items.length === 0 && <tr><td colSpan={6} className="text-center py-6 text-muted-foreground">No logs.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

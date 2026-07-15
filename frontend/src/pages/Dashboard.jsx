import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend,
} from "recharts";
import { Users, GraduationCap, CheckCircle2, XCircle, TrendingUp, Sparkles } from "lucide-react";

const COLORS = ["#0F62FE", "#24A148", "#F1C21B", "#DA1E28", "#8A3FFC", "#00A6A6"];

function Kpi({ icon: Icon, label, value, tint = "text-primary" }) {
  return (
    <div className="carbon-card p-5" data-testid={`kpi-${label.toLowerCase().replace(/\s+/g,'-')}`}>
      <div className="flex items-center justify-between">
        <div className="label-caps">{label}</div>
        <Icon size={18} className={tint} strokeWidth={1.5} />
      </div>
      <div className="text-3xl font-semibold mt-3 tracking-tight">{value}</div>
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const [overview, setOverview] = useState(null);
  const [me, setMe] = useState(null);

  useEffect(() => {
    if (user?.role === "student") {
      api.get(`/analytics/student/${user.id}`).then((r) => setMe(r.data));
    } else {
      api.get("/analytics/overview").then((r) => setOverview(r.data));
    }
  }, [user]);

  if (user?.role === "student") {
    if (!me) return <div className="label-caps">Loading…</div>;
    const subj = me.per_subject || [];
    const riskColor = me.risk.level === "low" ? "text-[hsl(var(--success))]"
      : me.risk.level === "medium" ? "text-[hsl(var(--warning))]" : "text-destructive";
    return (
      <div className="space-y-6" data-testid="student-dashboard">
        <div>
          <div className="label-caps">Student · {user.department}</div>
          <h1 className="text-3xl font-semibold tracking-tight">Hi {user.name.split(" ")[0]}, here&apos;s your attendance</h1>
        </div>
        <div className="grid md:grid-cols-4 gap-4 stagger">
          <Kpi icon={CheckCircle2} label="Attended" value={me.attended} />
          <Kpi icon={Users} label="Total Classes" value={me.total_classes} />
          <Kpi icon={TrendingUp} label="Percent" value={`${me.percent}%`} />
          <div className="carbon-card p-5">
            <div className="label-caps">Risk Level</div>
            <div className={`text-3xl font-semibold mt-3 capitalize ${riskColor}`}>{me.risk.level}</div>
            <div className="text-xs text-muted-foreground">probability {(me.risk.probability * 100).toFixed(0)}%</div>
          </div>
        </div>
        <div className="carbon-card p-5">
          <div className="label-caps mb-3">Per subject</div>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={subj}>
              <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="0" vertical={false} />
              <XAxis dataKey="subject" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip contentStyle={{ background: "#161616", color: "#fff", border: 0, borderRadius: 0 }} />
              <Bar dataKey="percent" fill="#0F62FE" />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="carbon-card p-5">
          <div className="label-caps mb-3">Recent history</div>
          <div className="overflow-auto">
            <table className="carbon-table">
              <thead><tr><th>Date</th><th>Subject</th><th>Status</th><th>Confidence</th></tr></thead>
              <tbody>
                {(me.history || []).slice(0, 20).map((h) => (
                  <tr key={h.id}>
                    <td>{h.date}</td>
                    <td>{h.subject_name}</td>
                    <td><span className={h.status === "present" ? "text-[hsl(var(--success))]" : "text-destructive"}>{h.status}</span></td>
                    <td>{h.confidence}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (!overview) return <div className="label-caps">Loading…</div>;

  return (
    <div className="space-y-6" data-testid="admin-dashboard">
      <div>
        <div className="label-caps">Dashboard · {user?.role}</div>
        <h1 className="text-3xl font-semibold tracking-tight flex items-center gap-2">
          <Sparkles size={20} className="text-primary" /> AttendAI Overview
        </h1>
      </div>
      <div className="grid md:grid-cols-4 gap-4 stagger">
        <Kpi icon={GraduationCap} label="Total Students" value={overview.total_students} />
        <Kpi icon={CheckCircle2} label="Present Today" value={overview.present_today} tint="text-[hsl(var(--success))]" />
        <Kpi icon={XCircle} label="Absent Today" value={overview.absent_today} tint="text-destructive" />
        <Kpi icon={TrendingUp} label="Attendance %" value={`${overview.attendance_percent_today}%`} />
      </div>
      <div className="grid lg:grid-cols-3 gap-4">
        <div className="carbon-card p-5 lg:col-span-2">
          <div className="label-caps mb-3">Daily attendance · last 7 days</div>
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={overview.daily_last_7}>
              <CartesianGrid stroke="hsl(var(--border))" vertical={false} />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip contentStyle={{ background: "#161616", color: "#fff", border: 0, borderRadius: 0 }} />
              <Line type="monotone" dataKey="count" stroke="#0F62FE" strokeWidth={2} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div className="carbon-card p-5">
          <div className="label-caps mb-3">Subject breakdown</div>
          <ResponsiveContainer width="100%" height={280}>
            <PieChart>
              <Pie dataKey="count" nameKey="subject" data={overview.subject_breakdown} outerRadius={90} label>
                {overview.subject_breakdown.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
              </Pie>
              <Tooltip contentStyle={{ background: "#161616", color: "#fff", border: 0, borderRadius: 0 }} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

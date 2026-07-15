import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";
import {
  LayoutDashboard, Users, GraduationCap, BookOpen, Camera, ClipboardList,
  FileText, Sparkles, LogOut, Sun, Moon, ScanFace, UserCircle2, ShieldAlert,
  CalendarDays, Award, ScrollText,
} from "lucide-react";

const NAV = {
  admin: [
    { to: "/app/dashboard", icon: LayoutDashboard, label: "Dashboard" },
    { to: "/app/teachers", icon: Users, label: "Teachers" },
    { to: "/app/students", icon: GraduationCap, label: "Students" },
    { to: "/app/subjects", icon: BookOpen, label: "Subjects" },
    { to: "/app/timetable", icon: CalendarDays, label: "Timetable" },
    { to: "/app/attendance", icon: ClipboardList, label: "Attendance" },
    { to: "/app/internal", icon: Award, label: "Internal Marks" },
    { to: "/app/reports", icon: FileText, label: "Reports" },
    { to: "/app/defaulters", icon: ShieldAlert, label: "Defaulters" },
    { to: "/app/audit", icon: ScrollText, label: "Audit Logs" },
  ],
  teacher: [
    { to: "/app/dashboard", icon: LayoutDashboard, label: "Dashboard" },
    { to: "/app/live", icon: Camera, label: "Live Attendance" },
    { to: "/app/timetable", icon: CalendarDays, label: "Timetable" },
    { to: "/app/students", icon: GraduationCap, label: "Students" },
    { to: "/app/attendance", icon: ClipboardList, label: "Attendance" },
    { to: "/app/internal", icon: Award, label: "Internal Marks" },
    { to: "/app/reports", icon: FileText, label: "Reports" },
    { to: "/app/defaulters", icon: ShieldAlert, label: "Defaulters" },
  ],
  student: [
    { to: "/app/dashboard", icon: LayoutDashboard, label: "Dashboard" },
    { to: "/app/face", icon: ScanFace, label: "Face Registration" },
    { to: "/app/timetable", icon: CalendarDays, label: "Timetable" },
    { to: "/app/my-attendance", icon: ClipboardList, label: "My Attendance" },
    { to: "/app/internal", icon: Award, label: "My Marks" },
  ],
};

export default function AppShell({ children }) {
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const nav = useNavigate();
  const links = NAV[user?.role] || [];

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      <aside className="w-64 shrink-0 bg-[#161616] text-white flex flex-col" data-testid="app-sidebar">
        <div className="px-5 py-5 border-b border-[#262626] flex items-center gap-2">
          <div className="w-7 h-7 bg-primary flex items-center justify-center">
            <Sparkles size={16} className="text-white" strokeWidth={1.75} />
          </div>
          <div>
            <div className="font-semibold tracking-tight">AttendAI</div>
            <div className="text-[10px] uppercase tracking-widest text-[#8d8d8d]">Smart Attendance</div>
          </div>
        </div>
        <nav className="flex-1 py-3">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to}
              className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`}
              data-testid={`nav-${l.label.toLowerCase().replace(/\s+/g,'-')}`}
            >
              <l.icon size={18} strokeWidth={1.5} />
              <span>{l.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="p-4 border-t border-[#262626] text-xs text-[#8d8d8d]">
          <div className="flex items-center gap-2">
            <UserCircle2 size={16} strokeWidth={1.5} />
            <div className="truncate">
              <div className="text-white text-sm">{user?.name}</div>
              <div className="uppercase tracking-widest text-[10px]">{user?.role}</div>
            </div>
          </div>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 border-b border-border bg-card flex items-center justify-between px-6 sticky top-0 z-10">
          <div className="flex items-center gap-3">
            <div className="label-caps">AttendAI · IBM-style Attendance Console</div>
          </div>
          <div className="flex items-center gap-2">
            <button className="carbon-btn-ghost" onClick={toggle} data-testid="theme-toggle" title="Toggle theme">
              {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <button className="carbon-btn-ghost" data-testid="logout-btn"
              onClick={() => { logout(); nav("/login"); }}>
              <LogOut size={16} /> <span className="hidden md:inline">Logout</span>
            </button>
          </div>
        </header>
        <main className="flex-1 p-6 overflow-auto fade-in">{children}</main>
      </div>
    </div>
  );
}

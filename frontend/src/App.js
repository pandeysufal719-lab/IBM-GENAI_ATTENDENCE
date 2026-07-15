import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/lib/auth";
import { ThemeProvider } from "@/lib/theme";
import AppShell from "@/components/AppShell";
import Chatbot from "@/components/Chatbot";
import Landing from "@/pages/Landing";
import Login from "@/pages/Login";
import Dashboard from "@/pages/Dashboard";
import LiveAttendance from "@/pages/LiveAttendance";
import FaceRegister from "@/pages/FaceRegister";
import UsersPage from "@/pages/Users";
import SubjectsPage from "@/pages/Subjects";
import AttendanceList from "@/pages/Attendance";
import Reports from "@/pages/Reports";
import Defaulters from "@/pages/Defaulters";
import Timetable from "@/pages/Timetable";
import Internal from "@/pages/Internal";
import AuditLogs from "@/pages/AuditLogs";
import "@/App.css";

function Guard({ children, roles }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-6 label-caps">Loading…</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/app/dashboard" replace />;
  return (
    <AppShell>
      {children}
      <Chatbot />
    </AppShell>
  );
}

export default function App() {
  return (
    <div className="App">
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<Landing />} />
              <Route path="/login" element={<Login />} />
              <Route path="/app/dashboard" element={<Guard><Dashboard /></Guard>} />
              <Route path="/app/live" element={<Guard roles={["teacher","admin"]}><LiveAttendance /></Guard>} />
              <Route path="/app/face" element={<Guard roles={["student"]}><FaceRegister /></Guard>} />
              <Route path="/app/teachers" element={<Guard roles={["admin"]}><UsersPage role="teacher" /></Guard>} />
              <Route path="/app/students" element={<Guard roles={["admin","teacher"]}><UsersPage role="student" /></Guard>} />
              <Route path="/app/subjects" element={<Guard roles={["admin"]}><SubjectsPage /></Guard>} />
              <Route path="/app/attendance" element={<Guard roles={["admin","teacher"]}><AttendanceList /></Guard>} />
              <Route path="/app/my-attendance" element={<Guard roles={["student"]}><AttendanceList /></Guard>} />
              <Route path="/app/reports" element={<Guard roles={["admin","teacher"]}><Reports /></Guard>} />
              <Route path="/app/defaulters" element={<Guard roles={["admin","teacher"]}><Defaulters /></Guard>} />
              <Route path="/app/timetable" element={<Guard><Timetable /></Guard>} />
              <Route path="/app/internal" element={<Guard><Internal /></Guard>} />
              <Route path="/app/audit" element={<Guard roles={["admin"]}><AuditLogs /></Guard>} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </div>
  );
}

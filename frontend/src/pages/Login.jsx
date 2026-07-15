import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { Sparkles, LogIn, ShieldCheck, KeyRound } from "lucide-react";

const DEMO = [
  { role: "Admin", email: "admin@attendai.com", pw: "Admin@123" },
  { role: "Teacher", email: "teacher@attendai.com", pw: "Teacher@123" },
  { role: "Student", email: "student1@attendai.com", pw: "Student@123" },
];

export default function LoginPage() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState("login"); // or 'forgot'
  const [newPw, setNewPw] = useState("");
  const [msg, setMsg] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setErr(""); setLoading(true);
    try {
      const u = await login(email, password);
      nav(u.role === "student" ? "/app/dashboard" : "/app/dashboard");
    } catch (e2) {
      setErr(e2?.response?.data?.detail || "Login failed");
    } finally { setLoading(false); }
  };

  const submitReset = async (e) => {
    e.preventDefault();
    setErr(""); setMsg(""); setLoading(true);
    try {
      const { api } = await import("@/lib/api");
      await api.post("/auth/forgot-password", { email, new_password: newPw });
      setMsg("Password reset. You can log in now.");
      setMode("login");
    } catch (e2) {
      setErr(e2?.response?.data?.detail || "Reset failed");
    } finally { setLoading(false); }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      <div className="hidden lg:block relative"
           style={{ backgroundImage: "url('https://images.pexels.com/photos/14902046/pexels-photo-14902046.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940')",
                    backgroundSize: "cover", backgroundPosition: "center" }}>
        <div className="absolute inset-0 bg-black/60" />
        <div className="relative z-10 h-full flex flex-col justify-between p-10 text-white">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-primary flex items-center justify-center"><Sparkles size={18} /></div>
            <div>
              <div className="font-semibold tracking-tight text-lg">AttendAI</div>
              <div className="label-caps text-white/70">Smart Attendance Console</div>
            </div>
          </div>
          <div className="max-w-md">
            <h1 className="text-4xl font-semibold tracking-tight leading-tight mb-4">
              Face-first attendance,<br/>backed by generative AI.
            </h1>
            <p className="text-white/70 leading-relaxed">
              Real-time webcam recognition, anti-proxy checks, predictive analytics,
              and an AI assistant that writes your reports for you.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-4 text-sm">
            <div><div className="label-caps text-white/60">Roles</div><div>Admin · Teacher · Student</div></div>
            <div><div className="label-caps text-white/60">AI</div><div>Google Gemini</div></div>
            <div><div className="label-caps text-white/60">Vision</div><div>OpenCV + pHash</div></div>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-center p-8 bg-background">
        <div className="w-full max-w-md">
          <div className="mb-8">
            <div className="label-caps mb-2">Secure sign in</div>
            <h2 className="text-3xl font-semibold tracking-tight">
              {mode === "login" ? "Welcome to AttendAI" : "Reset your password"}
            </h2>
            <p className="text-muted-foreground text-sm mt-2">
              {mode === "login"
                ? "Login with your role-based credentials."
                : "Enter your email and a new password."}
            </p>
          </div>

          <form onSubmit={mode === "login" ? submit : submitReset} className="space-y-4" data-testid="login-form">
            <div>
              <div className="label-caps mb-1">Email</div>
              <input className="carbon-input" data-testid="login-email"
                type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            {mode === "login" ? (
              <div>
                <div className="label-caps mb-1">Password</div>
                <input className="carbon-input" data-testid="login-password"
                  type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
              </div>
            ) : (
              <div>
                <div className="label-caps mb-1">New Password</div>
                <input className="carbon-input" data-testid="reset-newpw"
                  type="password" required value={newPw} onChange={(e) => setNewPw(e.target.value)} />
              </div>
            )}
            {err && <div className="text-destructive text-sm border-l-2 border-destructive pl-2" data-testid="login-error">{err}</div>}
            {msg && <div className="text-[hsl(var(--success))] text-sm">{msg}</div>}
            <button type="submit" className="carbon-btn w-full justify-center" disabled={loading}
              data-testid="login-submit-btn">
              {mode === "login" ? <><LogIn size={16} /> Sign in</> : <><KeyRound size={16} /> Reset password</>}
            </button>
            <div className="flex justify-between text-xs">
              <button type="button" className="text-primary hover:underline" data-testid="toggle-mode"
                onClick={() => { setMode(mode === "login" ? "forgot" : "login"); setErr(""); setMsg(""); }}>
                {mode === "login" ? "Forgot password?" : "Back to login"}
              </button>
              <Link to="/" className="text-muted-foreground hover:text-foreground">← Home</Link>
            </div>
          </form>

          <div className="mt-8 border-t border-border pt-6">
            <div className="label-caps mb-3 flex items-center gap-1"><ShieldCheck size={12} /> Demo credentials</div>
            <div className="space-y-2">
              {DEMO.map((d) => (
                <button key={d.role} type="button" data-testid={`demo-${d.role.toLowerCase()}`}
                  onClick={() => { setEmail(d.email); setPassword(d.pw); }}
                  className="w-full text-left text-xs border border-border px-3 py-2 hover:border-primary transition-colors">
                  <span className="font-medium">{d.role}</span>
                  <span className="text-muted-foreground ml-2">{d.email} · {d.pw}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

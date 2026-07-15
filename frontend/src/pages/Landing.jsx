import { Link } from "react-router-dom";
import { Sparkles, Camera, Brain, ShieldCheck, BarChart3, ArrowRight } from "lucide-react";

export default function Landing() {
  return (
    <div className="min-h-screen bg-[#161616] text-white">
      <header className="max-w-6xl mx-auto flex items-center justify-between px-6 py-5">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-primary flex items-center justify-center"><Sparkles size={18} /></div>
          <div>
            <div className="font-semibold tracking-tight">AttendAI</div>
            <div className="label-caps text-white/60">Smart Attendance</div>
          </div>
        </div>
        <Link to="/login" data-testid="landing-signin" className="carbon-btn">
          Sign in <ArrowRight size={16} />
        </Link>
      </header>

      <section className="max-w-6xl mx-auto px-6 pt-16 pb-24 grid lg:grid-cols-12 gap-10">
        <div className="lg:col-span-7">
          <div className="label-caps text-white/60 mb-4">AI-based · Computer Vision · Generative Reports</div>
          <h1 className="text-5xl lg:text-6xl font-semibold tracking-tight leading-[1.05] mb-6">
            Attendance that <span className="text-primary">sees</span>,<br />
            insights that <span className="text-primary">think</span>.
          </h1>
          <p className="text-white/70 text-lg max-w-xl leading-relaxed">
            AttendAI marks students present via live webcam face recognition, flags
            proxies in real-time, and lets teachers generate weekly reports with a single click.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/login" className="carbon-btn" data-testid="get-started-btn">Get started <ArrowRight size={16} /></Link>
            <a href="#features" className="carbon-btn-ghost text-white border-white/20 hover:bg-white/10">Explore features</a>
          </div>
        </div>
        <div className="lg:col-span-5 border border-white/10 p-6 bg-[#0f0f10]">
          <div className="label-caps text-white/50 mb-3">Live console</div>
          <div className="aspect-video bg-black relative overflow-hidden">
            <img alt="students" src="https://images.pexels.com/photos/5905902/pexels-photo-5905902.jpeg?auto=compress&cs=tinysrgb&w=800"
                 className="w-full h-full object-cover opacity-80" />
            <div className="absolute inset-4 border-2 border-primary border-dashed" />
            <div className="absolute top-6 left-6 bg-primary text-white text-xs px-2 py-1">Aarav Mehta · 0.94</div>
            <div className="absolute bottom-6 right-6 bg-black/70 text-white text-xs px-2 py-1">Faces: 4 · Unknown: 0</div>
          </div>
          <div className="grid grid-cols-3 gap-3 mt-4 text-xs">
            <div className="border border-white/10 p-3"><div className="label-caps text-white/50">Present</div><div className="text-2xl font-semibold mt-1">128</div></div>
            <div className="border border-white/10 p-3"><div className="label-caps text-white/50">Absent</div><div className="text-2xl font-semibold mt-1">12</div></div>
            <div className="border border-white/10 p-3"><div className="label-caps text-white/50">Attendance</div><div className="text-2xl font-semibold mt-1">91%</div></div>
          </div>
        </div>
      </section>

      <section id="features" className="max-w-6xl mx-auto px-6 pb-24">
        <div className="label-caps text-white/50 mb-3">Features</div>
        <h2 className="text-3xl font-semibold tracking-tight mb-10">Built for schools & colleges.</h2>
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { icon: Camera, title: "Live webcam attendance", desc: "Detects multiple faces per frame with confidence scores." },
            { icon: ShieldCheck, title: "Anti-proxy checks", desc: "Blocks duplicates, unknown faces, and low-confidence matches." },
            { icon: Brain, title: "AI reports & chatbot", desc: "Gemini-powered summaries, parent emails, and Q&A." },
            { icon: BarChart3, title: "Predictive analytics", desc: "Risk scores for each student trending below 75%." },
          ].map((f, i) => (
            <div key={i} className="border border-white/10 p-5">
              <f.icon size={20} className="text-primary" />
              <div className="mt-4 font-medium">{f.title}</div>
              <div className="text-sm text-white/60 mt-1 leading-relaxed">{f.desc}</div>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-white/10 py-6 text-center text-xs text-white/50">
        © 2026 AttendAI · Built for the IBM Academic Showcase
      </footer>
    </div>
  );
}

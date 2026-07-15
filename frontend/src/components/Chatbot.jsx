import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { MessageSquare, X, Send, Bot, Loader2 } from "lucide-react";

export default function Chatbot() {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState([
    { role: "bot", text: "Hi! I'm your AttendAI assistant. Ask me anything about attendance." },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const boxRef = useRef(null);

  useEffect(() => {
    if (boxRef.current) boxRef.current.scrollTop = boxRef.current.scrollHeight;
  }, [msgs, open]);

  const send = async () => {
    const text = input.trim();
    if (!text || loading) return;
    setMsgs((m) => [...m, { role: "user", text }]);
    setInput(""); setLoading(true);
    try {
      const { data } = await api.post("/ai/chat", { message: text });
      setMsgs((m) => [...m, { role: "bot", text: data.reply }]);
    } catch (e) {
      setMsgs((m) => [...m, { role: "bot", text: "AI service error. Please try again." }]);
    } finally { setLoading(false); }
  };

  return (
    <>
      <button data-testid="chatbot-toggle"
        onClick={() => setOpen(!open)}
        className="fixed bottom-24 right-6 z-[60] bg-primary text-white p-3.5 shadow-lg hover:bg-[#0353E9] transition-colors"
        title="Ask AttendAI">
        {open ? <X size={20} /> : <MessageSquare size={20} />}
      </button>
      {open && (
        <div className="fixed bottom-44 right-6 z-[60] w-[380px] max-w-[92vw] h-[500px] bg-card border border-border flex flex-col shadow-2xl fade-in" data-testid="chatbot-panel">
          <div className="px-4 py-3 bg-[#161616] text-white flex items-center gap-2">
            <Bot size={18} /> <div className="font-medium text-sm">AttendAI Assistant</div>
            <span className="ml-auto text-[10px] uppercase tracking-widest text-[#8d8d8d]">Gemini · Live</span>
          </div>
          <div ref={boxRef} className="flex-1 overflow-auto px-4 py-3 space-y-3 text-sm">
            {msgs.map((m, i) => (
              <div key={i} className={m.role === "user" ? "text-right" : ""}>
                <div className={`inline-block px-3 py-2 max-w-[90%] whitespace-pre-wrap ${
                  m.role === "user" ? "bg-primary text-white" : "bg-secondary text-foreground"
                }`}>{m.text}</div>
              </div>
            ))}
            {loading && <div className="text-muted-foreground flex items-center gap-2 text-xs"><Loader2 size={14} className="animate-spin" /> Thinking…</div>}
          </div>
          <div className="border-t border-border p-2 flex gap-2">
            <input data-testid="chatbot-input"
              value={input} onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && send()}
              placeholder="Who is absent today?" className="carbon-input" />
            <button data-testid="chatbot-send" className="carbon-btn" onClick={send} disabled={loading}>
              <Send size={16} />
            </button>
          </div>
        </div>
      )}
    </>
  );
}

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { Camera, Upload, Check, Trash2, ScanFace } from "lucide-react";

export default function FaceRegister() {
  const videoRef = useRef(null);
  const [stream, setStream] = useState(null);
  const [captures, setCaptures] = useState([]);
  const [status, setStatus] = useState(null);
  const [msg, setMsg] = useState("");

  const load = async () => {
    const { data } = await api.get("/face/status");
    setStatus(data);
  };
  useEffect(() => { load(); return () => stopCam(); }, []);

  const startCam = async () => {
    const s = await navigator.mediaDevices.getUserMedia({ video: { width: 480, height: 480 } });
    setStream(s);
    if (videoRef.current) videoRef.current.srcObject = s;
  };
  const stopCam = () => {
    if (stream) stream.getTracks().forEach(t => t.stop());
    setStream(null);
  };
  const snap = () => {
    const v = videoRef.current;
    if (!v) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext("2d").drawImage(v, 0, 0);
    setCaptures((cs) => [...cs, c.toDataURL("image/jpeg", 0.9)]);
  };
  const onFile = (e) => {
    const files = [...(e.target.files || [])];
    files.forEach((f) => {
      const r = new FileReader();
      r.onload = () => setCaptures((cs) => [...cs, r.result]);
      r.readAsDataURL(f);
    });
  };

  const submit = async () => {
    if (captures.length < 5) { setMsg(`Please capture at least 5 images (currently ${captures.length}).`); return; }
    setMsg("");
    try {
      const { data } = await api.post("/face/register", { images: captures, require_min: 5 });
      setMsg(`Registered ${data.added} new embeddings (total: ${data.count}). ${data.liveness_warnings ? `⚠︎ ${data.liveness_warnings} liveness warning(s).` : ""}`);
      setCaptures([]); stopCam(); load();
    } catch (e) {
      setMsg(e?.response?.data?.detail || "Failed to register face.");
    }
  };

  const reset = async () => {
    if (!window.confirm("Delete all your face data?")) return;
    await api.delete("/face/reset");
    setMsg("Face data cleared."); load();
  };

  return (
    <div className="space-y-6" data-testid="face-register-page">
      <div>
        <div className="label-caps">Student · Onboarding</div>
        <h1 className="text-3xl font-semibold tracking-tight flex items-center gap-2"><ScanFace size={22} /> Register your face</h1>
        <p className="text-muted-foreground text-sm mt-1">Capture 3–5 clear photos or upload existing images. Good lighting recommended.</p>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="carbon-card p-4">
          <div className="label-caps mb-2">Webcam capture</div>
          <div className="bg-black aspect-square relative">
            <video ref={videoRef} autoPlay muted playsInline className="w-full h-full object-cover" />
            {!stream && <div className="absolute inset-0 flex items-center justify-center text-white/50 label-caps">Camera off</div>}
          </div>
          <div className="mt-3 flex gap-2 flex-wrap">
            {!stream ? (
              <button className="carbon-btn" onClick={startCam} data-testid="start-camera-btn"><Camera size={16} /> Start camera</button>
            ) : (
              <>
                <button className="carbon-btn" onClick={snap} data-testid="capture-btn"><Camera size={16} /> Capture</button>
                <button className="carbon-btn-ghost" onClick={stopCam}>Stop</button>
              </>
            )}
            <label className="carbon-btn-ghost cursor-pointer">
              <Upload size={16} /> Upload
              <input type="file" accept="image/*" multiple hidden onChange={onFile} data-testid="upload-input" />
            </label>
          </div>
        </div>

        <div className="carbon-card p-4">
          <div className="label-caps mb-2">Preview ({captures.length} / min 5)</div>
          <div className="grid grid-cols-3 gap-2 min-h-[200px]">
            {captures.map((c, i) => (
              <div key={i} className="relative border border-border">
                <img src={c} alt="" className="w-full h-24 object-cover" />
                <button className="absolute top-1 right-1 bg-destructive text-white p-0.5"
                  onClick={() => setCaptures(cs => cs.filter((_, j) => j !== i))}>
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
            {captures.length === 0 && <div className="col-span-3 text-xs text-muted-foreground">No images yet.</div>}
          </div>
          <div className="mt-4 flex gap-2 items-center">
            <button className="carbon-btn" onClick={submit} disabled={!captures.length} data-testid="submit-face-btn">
              <Check size={16} /> Register faces
            </button>
            {status?.registered && (
              <button className="carbon-btn-ghost" onClick={reset} data-testid="reset-face-btn"><Trash2 size={16}/> Reset</button>
            )}
          </div>
          {msg && <div className="mt-3 text-sm border-l-2 border-primary pl-2" data-testid="face-msg">{msg}</div>}
          {status && (
            <div className="mt-3 text-xs text-muted-foreground">
              Current status: {status.registered ? `${status.count} embeddings on file.` : "Not registered."}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

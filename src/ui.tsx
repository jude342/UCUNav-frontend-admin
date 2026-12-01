import { createContext, useContext, useState, type FormEvent, type ReactNode } from "react";
import { api } from "./api";
import { ImagePlus, LoaderCircle, MapPin, X } from "lucide-react";

type ToastMessage = { id: number; kind: "success" | "error"; text: string };
type ToastContextValue = { showToast: (text: string, kind?: ToastMessage["kind"]) => void };
const ToastContext = createContext<ToastContextValue>({ showToast: () => undefined });

export function ToastProvider({ children }: { children: ReactNode }) {
  const [messages, setMessages] = useState<ToastMessage[]>([]);
  const showToast = (text: string, kind: ToastMessage["kind"] = "success") => {
    const id = Date.now() + Math.random();
    setMessages((current) => [...current, { id, kind, text }]);
    window.setTimeout(() => setMessages((current) => current.filter((item) => item.id !== id)), 3600);
  };
  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="toast-stack" aria-live="polite">
        {messages.map((item) => <div className={"toast toast-" + item.kind} key={item.id}>{item.text}</div>)}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() { return useContext(ToastContext); }

export function PageHeading({ eyebrow, title, description, action }: {
  eyebrow?: string; title: string; description?: string; action?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {description && <p className="page-description">{description}</p>}
      </div>
      {action && <div className="page-heading-action">{action}</div>}
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={"card " + className}>{children}</section>;
}

export function LoadingState({ message = "Loading..." }: { message?: string }) {
  return <div className="state-box"><LoaderCircle className="spin" size={22} /><span>{message}</span></div>;
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="error-state" role="alert">
      <div><strong>Could not load this page</strong><p>{message}</p></div>
      <button className="button button-danger-outline" onClick={onRetry}>Retry</button>
    </div>
  );
}

export function EmptyState({ title = "Nothing here yet", message }: { title?: string; message: string }) {
  return <div className="empty-state"><span className="empty-icon"><MapPin size={19} /></span><strong>{title}</strong><p>{message}</p></div>;
}

export function Modal({ title, children, onClose, wide = false }: {
  title: string; children: ReactNode; onClose: () => void; wide?: boolean;
}) {
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className={"modal " + (wide ? "modal-wide" : "")} role="dialog" aria-modal="true" aria-label={title}>
        <header className="modal-header"><h2>{title}</h2><button className="icon-button" onClick={onClose} aria-label="Close"><X size={18} /></button></header>
        {children}
      </section>
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}

export function ImageUrlField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function choose(event: FormEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setError("");
    if (file.size > 5 * 1024 * 1024) { setError("Choose an image no larger than 5 MB."); input.value = ""; return; }
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) { setError("Use a JPG, PNG, or WebP image."); input.value = ""; return; }
    setBusy(true);
    try {
      const result = await api.upload(file);
      onChange(result.url);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Upload failed. You can paste an image URL instead.");
    } finally {
      setBusy(false);
      input.value = "";
    }
  }
  return (
    <div className="image-field">
      <div className="image-field-row">
        <input value={value} onChange={(event) => onChange(event.target.value)} placeholder="Paste image URL (optional)" />
        <label className={"button button-secondary upload-button " + (busy ? "is-disabled" : "")}>
          {busy ? <LoaderCircle size={16} className="spin" /> : <ImagePlus size={16} />}
          {busy ? "Uploading" : "Upload"}
          <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={choose} hidden />
        </label>
      </div>
      {error && <small className="field-error">{error}</small>}
      {value && <img className="image-preview" src={value} alt="Selected upload preview" onError={(event) => { event.currentTarget.style.display = "none"; }} />}
    </div>
  );
}

export function MapPinEditor({ mapX, mapY, onChange }: { mapX: number | string | null; mapY: number | string | null; onChange: (x: number, y: number) => void }) {
  const x = mapX == null || mapX === "" ? null : Number(mapX);
  const y = mapY == null || mapY === "" ? null : Number(mapY);
  function place(event: React.MouseEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const nextX = Math.min(100, Math.max(0, ((event.clientX - bounds.left) / bounds.width) * 100));
    const nextY = Math.min(100, Math.max(0, ((event.clientY - bounds.top) / bounds.height) * 100));
    onChange(Number(nextX.toFixed(2)), Number(nextY.toFixed(2)));
  }
  return (
    <div className="pin-editor-wrap">
      <div className="pin-map" onClick={place} role="button" tabIndex={0} aria-label="Click map to place pin" onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          onChange(50, 50);
        }
      }}>
        <img src="/campus-map.png" alt="Campus map. Click to set map coordinates." />
        {x != null && y != null && Number.isFinite(x) && Number.isFinite(y) && <span className="map-pin" style={{ left: x + "%", top: y + "%" }}><MapPin size={23} fill="currentColor" /></span>}
      </div>
      <p className="pin-coordinates">{x == null || y == null ? "Click the map to place a pin" : "Pin: " + x.toFixed(2) + "%, " + y.toFixed(2) + "%"}</p>
    </div>
  );
}

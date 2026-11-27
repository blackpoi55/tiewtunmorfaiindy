"use client";
import clsx from "clsx";
import { Check, LoaderCircle, Minus, Plus, X } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { createPortal } from "react-dom";
import { formatBaht } from "@/lib/money";

export const cn = clsx;

/* ---------------- Button ---------------- */
type Variant = "primary" | "ghost" | "outline" | "danger" | "quiet";
type Size = "sm" | "md" | "lg";
const variants: Record<Variant, string> = {
  primary: "bg-brass text-ink-950 hover:bg-brass-hi shadow-[0_8px_24px_-12px_rgb(201_163_106/0.7)]",
  outline: "border border-line-strong text-cream hover:border-brass/60 hover:text-brass-hi bg-ink-900/40",
  ghost: "text-cream-2 hover:text-cream hover:bg-ink-800",
  danger: "bg-chili/90 text-cream hover:bg-chili",
  quiet: "bg-ink-800 text-cream hover:bg-ink-700",
};
const sizes: Record<Size, string> = {
  sm: "h-9 px-3.5 text-sm gap-1.5 rounded-xl",
  md: "h-11 px-5 text-[15px] gap-2 rounded-2xl",
  lg: "h-14 px-6 text-base gap-2.5 rounded-2xl",
};

export function Button({
  variant = "primary",
  size = "md",
  loading,
  className,
  children,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; loading?: boolean }) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={cn(
        "inline-flex select-none items-center justify-center font-medium whitespace-nowrap transition-all duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40",
        variants[variant],
        sizes[size],
        className,
      )}
    >
      {loading ? <LoaderCircle className="size-4 animate-spin" /> : null}
      {children}
    </button>
  );
}

export function IconButton({ className, label, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      aria-label={label}
      title={label}
      {...rest}
      className={cn(
        "inline-flex size-10 shrink-0 items-center justify-center rounded-full text-cream-2 transition hover:bg-ink-800 hover:text-cream active:scale-95 disabled:opacity-40",
        className,
      )}
    />
  );
}

/* ---------------- Inputs ---------------- */
const fieldBase =
  "w-full rounded-xl border border-line bg-ink-900 px-3.5 text-[15px] text-cream placeholder:text-muted outline-none transition focus:border-brass/70 focus:bg-ink-850";

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...rest} className={cn(fieldBase, "h-11", className)} />;
}
export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...rest} className={cn(fieldBase, "min-h-20 py-2.5", className)} />;
}
export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...rest} className={cn(fieldBase, "h-11 appearance-none bg-[length:12px] bg-[right_14px_center] bg-no-repeat pr-9", className)} style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 8'%3E%3Cpath d='M1 1l5 5 5-5' stroke='%23c9a36a' stroke-width='1.5' fill='none'/%3E%3C/svg%3E\")" }}>
      {children}
    </select>
  );
}

export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cn("block space-y-1.5", className)}>
      <span className="text-[13px] font-medium tracking-wide text-cream-2">{label}</span>
      {children}
      {hint ? <span className="block text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition disabled:opacity-40",
        checked ? "border-brass/60 bg-brass/25" : "border-line-strong bg-ink-800",
      )}
    >
      <span className={cn("absolute size-5 rounded-full transition-all", checked ? "left-6 bg-brass-hi" : "left-1 bg-cream-2/60")} />
    </button>
  );
}

export function Stepper({ value, onChange, min = 0, max = 99, size = "md" }: { value: number; onChange: (v: number) => void; min?: number; max?: number; size?: "sm" | "md" }) {
  const btn = size === "sm" ? "size-8" : "size-10";
  return (
    <div className="inline-flex items-center gap-1 rounded-full border border-line bg-ink-900 p-1">
      <button type="button" aria-label="ลด" disabled={value <= min} onClick={() => onChange(value - 1)} className={cn(btn, "grid place-items-center rounded-full text-cream-2 transition hover:bg-ink-800 disabled:opacity-30")}>
        <Minus className="size-4" />
      </button>
      <span className={cn("min-w-7 text-center font-semibold tabular-nums", size === "sm" ? "text-sm" : "text-base")}>{value}</span>
      <button type="button" aria-label="เพิ่ม" disabled={value >= max} onClick={() => onChange(value + 1)} className={cn(btn, "grid place-items-center rounded-full text-cream-2 transition hover:bg-ink-800 disabled:opacity-30")}>
        <Plus className="size-4" />
      </button>
    </div>
  );
}

export function Checkbox({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn("grid size-6 shrink-0 place-items-center rounded-lg border transition", checked ? "border-brass bg-brass text-ink-950" : "border-line-strong bg-ink-900")}
    >
      {checked ? <Check className="size-4" strokeWidth={3} /> : null}
    </button>
  );
}

/* ---------------- Display ---------------- */
export function Baht({ value, className, sign = true }: { value: number; className?: string; sign?: boolean }) {
  return (
    <span className={cn("tabular-nums", className)}>
      {sign ? <span className="mr-0.5 text-[0.8em] opacity-70">฿</span> : null}
      {formatBaht(value)}
    </span>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <LoaderCircle className={cn("size-5 animate-spin text-brass", className)} />;
}

export function FullLoader() {
  return (
    <div className="grid min-h-[60vh] place-items-center">
      <Spinner className="size-7" />
    </div>
  );
}

export function Pill({ tone = "neutral", children, className }: { tone?: "neutral" | "brass" | "jade" | "amber" | "chili"; children: ReactNode; className?: string }) {
  const tones = {
    neutral: "bg-ink-800 text-cream-2 border-line",
    brass: "bg-brass/12 text-brass-hi border-brass/30",
    jade: "bg-jade/12 text-jade border-jade/30",
    amber: "bg-amber/12 text-amber border-amber/30",
    chili: "bg-chili/15 text-[#f08a73] border-chili/40",
  } as const;
  return <span className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap", tones[tone], className)}>{children}</span>;
}

export function Empty({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      {icon ? <div className="grid size-14 place-items-center rounded-full border border-line bg-ink-900 text-brass">{icon}</div> : null}
      <p className="font-display text-lg text-cream">{title}</p>
      {children ? <div className="max-w-xs text-sm text-muted">{children}</div> : null}
    </div>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("rounded-3xl border border-line bg-ink-900/80", className)}>{children}</div>;
}

/* ---------------- Sheet / Modal ---------------- */
export function Sheet({
  open,
  onClose,
  children,
  title,
  wide,
  side,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  title?: ReactNode;
  wide?: boolean;
  /** "right" docks as a side panel on desktop */
  side?: "right";
}) {
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!mounted || !open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <div className="absolute inset-0 animate-fade bg-black/70 backdrop-blur-[2px]" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        className={cn(
          "relative flex max-h-[92dvh] w-full animate-rise flex-col overflow-hidden rounded-t-[28px] border border-line-strong bg-ink-900 shadow-2xl sm:rounded-[28px]",
          wide ? "sm:max-w-3xl" : "sm:max-w-lg",
          side === "right" && "sm:ml-auto sm:h-full sm:max-h-none sm:rounded-none sm:rounded-l-[28px]",
        )}
      >
        <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-ink-600 sm:hidden" />
        {title !== undefined ? (
          <div className="flex shrink-0 items-center gap-3 px-5 pt-3 pb-2 sm:pt-5">
            <div className="min-w-0 flex-1 font-display text-xl">{title}</div>
            <IconButton label="ปิด" onClick={onClose}>
              <X className="size-5" />
            </IconButton>
          </div>
        ) : null}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

/* ---------------- Confirm / Prompt dialogs ---------------- */
export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel = "ยืนยัน",
  tone = "primary",
  reasonLabel,
  noteLabel,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  body?: ReactNode;
  confirmLabel?: string;
  tone?: "primary" | "danger";
  reasonLabel?: string;
  noteLabel?: string;
  onConfirm: (v: { reason: string; note: string }) => Promise<void> | void;
  onClose: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <ConfirmBody body={body} confirmLabel={confirmLabel} tone={tone} reasonLabel={reasonLabel} noteLabel={noteLabel} onConfirm={onConfirm} onClose={onClose} />
    </Sheet>
  );
}

function ConfirmBody({
  body,
  confirmLabel,
  tone,
  reasonLabel,
  noteLabel,
  onConfirm,
  onClose,
}: {
  body?: ReactNode;
  confirmLabel: string;
  tone: "primary" | "danger";
  reasonLabel?: string;
  noteLabel?: string;
  onConfirm: (v: { reason: string; note: string }) => Promise<void> | void;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  return (
    <>
      <div className="space-y-4 px-5 pt-1 pb-6">
        {body ? <div className="text-[15px] text-cream-2">{body}</div> : null}
        {reasonLabel ? (
          <Field label={reasonLabel}>
            <Input autoFocus value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} />
          </Field>
        ) : null}
        {noteLabel ? (
          <Field label={noteLabel}>
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
          </Field>
        ) : null}
        <div className="flex gap-3 pt-1">
          <Button variant="outline" className="flex-1" onClick={onClose}>
            ยกเลิก
          </Button>
          <Button
            variant={tone === "danger" ? "danger" : "primary"}
            className="flex-1"
            loading={busy}
            disabled={!!reasonLabel && !reason.trim()}
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm({ reason: reason.trim(), note: note.trim() });
                onClose();
              } catch (e) {
                toast.error((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </>
  );
}

/* ---------------- Toasts ---------------- */
type Toast = { id: number; tone: "ok" | "error"; text: string };
const ToastCtx = createContext<{ ok: (t: string) => void; error: (t: string) => void } | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const seq = useRef(0);
  const push = useCallback((tone: Toast["tone"], text: string) => {
    const id = ++seq.current;
    setItems((x) => [...x.slice(-2), { id, tone, text }]);
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), tone === "error" ? 4500 : 2600);
  }, []);
  const api = useMemo(() => ({ ok: (t: string) => push("ok", t), error: (t: string) => push("error", t) }), [push]);
  return (
    <ToastCtx.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2 px-4">
        {items.map((t) => (
          <div
            key={t.id}
            className={cn(
              "flex max-w-md animate-rise items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm font-medium shadow-2xl backdrop-blur",
              t.tone === "ok" ? "border-jade/30 bg-ink-850/95 text-cream" : "border-chili/40 bg-[#2a1511]/95 text-[#f6b4a5]",
            )}
          >
            <span className={cn("size-2 shrink-0 rounded-full", t.tone === "ok" ? "bg-jade" : "bg-chili")} />
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function useToast() {
  const v = useContext(ToastCtx);
  if (!v) throw new Error("ToastProvider missing");
  return v;
}

/* ---------------- Segmented control ---------------- */
export function Segmented<T extends string>({ value, onChange, options, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; className?: string }) {
  const gid = useId();
  return (
    <div role="tablist" className={cn("inline-flex rounded-2xl border border-line bg-ink-900 p-1", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          id={`${gid}-${o.value}`}
          role="tab"
          type="button"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "flex-1 rounded-xl px-4 py-2 text-sm font-medium whitespace-nowrap transition",
            value === o.value ? "bg-ink-700 text-cream shadow-inner" : "text-muted hover:text-cream-2",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ---------------- time helpers for UI ---------------- */
export function timeAgo(iso: string, now = Date.now()) {
  const m = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));
  if (m < 1) return "เมื่อกี้";
  if (m < 60) return `${m} นาที`;
  const h = Math.floor(m / 60);
  return `${h} ชม. ${m % 60} น.`;
}
export function clock(iso: string) {
  return new Date(iso).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" });
}
export function dateTime(iso: string) {
  return new Date(iso).toLocaleString("th-TH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" });
}

export function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

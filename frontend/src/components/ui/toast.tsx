import { createContext, useContext, useState, useCallback, useEffect, useMemo, useRef, type ReactNode } from "react";
import { CheckCircle2, AlertTriangle, Info, X, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export type ToastVariant = "success" | "error" | "warning" | "info";

interface Toast {
  id: number;
  title: string;
  detail?: string;
  variant: ToastVariant;
  duration: number;
}

interface ShowToastOptions {
  detail?: string;
  variant?: ToastVariant;
  duration?: number;
}

interface ToastContextType {
  /** Primero qué pasó; el detalle es opcional. */
  show: (title: string, options?: ShowToastOptions) => void;
  success: (title: string, detail?: string) => void;
  error: (title: string, detail?: string) => void;
  warning: (title: string, detail?: string) => void;
  info: (title: string, detail?: string) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

let toastCounter = 0;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const show = useCallback(
    (title: string, options: ShowToastOptions = {}) => {
      const id = ++toastCounter;
      const variant = options.variant || "info";
      const duration = options.duration ?? (variant === "error" ? 6000 : 4000);
      setToasts((prev) => [
        ...prev,
        { id, title, detail: options.detail, variant, duration },
      ]);
    },
    []
  );

  const success = useCallback((title: string, detail?: string) => show(title, { variant: "success", detail }), [show]);
  const error = useCallback((title: string, detail?: string) => show(title, { variant: "error", detail }), [show]);
  const warning = useCallback((title: string, detail?: string) => show(title, { variant: "warning", detail }), [show]);
  const info = useCallback((title: string, detail?: string) => show(title, { variant: "info", detail }), [show]);

  const contextValue = useMemo(
    () => ({ show, success, error, warning, info }),
    [show, success, error, warning, info]
  );

  return (
    <ToastContext.Provider value={contextValue}>
      {children}
      <ToastViewport toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}

function ToastViewport({ toasts, onDismiss }: { toasts: Toast[]; onDismiss: (id: number) => void }) {
  return (
    <div className="toast-region fixed bottom-4 left-4 right-4 sm:left-auto sm:right-4 z-[100] flex flex-col gap-2 max-w-none sm:max-w-[400px] w-auto sm:w-full pointer-events-none">
      {toasts.map((t) => (
        <ToastItem key={t.id} toast={t} onDismiss={onDismiss} />
      ))}
    </div>
  );
}

const variantStyles: Record<ToastVariant, { icon: ReactNode; iconColor: string }> = {
  success: { icon: <CheckCircle2 size={20} aria-hidden />, iconColor: "text-success" },
  error: { icon: <AlertCircle size={20} aria-hidden />, iconColor: "text-destructive" },
  warning: { icon: <AlertTriangle size={20} aria-hidden />, iconColor: "text-warning" },
  info: { icon: <Info size={20} aria-hidden />, iconColor: "text-info" },
};

function ToastItem({ toast, onDismiss }: { toast: Toast; onDismiss: (id: number) => void }) {
  const styles = variantStyles[toast.variant];
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    timerRef.current = setTimeout(() => onDismiss(toast.id), toast.duration);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [toast.id, toast.duration, onDismiss]);

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-auto flex min-h-13 items-start gap-3 rounded-md border border-border bg-popover py-3 pl-4 pr-2 text-sm text-popover-foreground shadow-float [animation:toast-in_0.2s_ease-out]"
    >
      <div className={cn("shrink-0", styles.iconColor)}>{styles.icon}</div>
      <div className="min-w-0 flex-1">
        <p className="break-words font-semibold">{toast.title}</p>
        {toast.detail && <p className="break-words text-muted-foreground">{toast.detail}</p>}
      </div>
      <button
        onClick={() => onDismiss(toast.id)}
        className="-my-2 grid size-10 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
        aria-label="Cerrar notificación"
      >
        <X size={16} aria-hidden />
      </button>
    </div>
  );
}

export function useToast(): ToastContextType {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast debe usarse dentro de un <ToastProvider>");
  }
  return ctx;
}

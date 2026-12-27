import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Info, HelpCircle } from "lucide-react";

type ConfirmVariant = "danger" | "warning" | "info" | "default";

interface ConfirmOptions {
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: ConfirmVariant;
  icon?: ReactNode;
}

interface ConfirmContextType {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const ConfirmContext = createContext<ConfirmContextType | undefined>(undefined);

interface PendingConfirm extends ConfirmOptions {
  resolve: (value: boolean) => void;
}

export function ConfirmDialogProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<PendingConfirm | null>(null);

  const confirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setPending({ ...options, resolve });
    });
  }, []);

  const handleClose = (result: boolean) => {
    if (pending) {
      pending.resolve(result);
      setPending(null);
    }
  };

  return (
    <ConfirmContext.Provider value={{ confirm }}>
      {children}
      <Dialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open) handleClose(false);
        }}
      >
        <DialogContent className="sm:max-w-md">
          {pending && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2.5">
                  <VariantIcon variant={pending.variant || "default"} customIcon={pending.icon} />
                  <DialogTitle>
                    {pending.title}
                  </DialogTitle>
                </div>
                {pending.description && (
                  <DialogDescription>
                    {pending.description}
                  </DialogDescription>
                )}
              </DialogHeader>

              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => handleClose(false)}
                >
                  {pending.cancelLabel ?? "Volver"}
                </Button>
                <Button
                  onClick={() => handleClose(true)}
                  variant={pending.variant === "danger" ? "destructive" : "default"}
                >
                  {pending.confirmLabel ?? "Confirmar"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </ConfirmContext.Provider>
  );
}

function VariantIcon({ variant, customIcon }: { variant: ConfirmVariant; customIcon?: ReactNode }) {
  if (customIcon) {
    return <div className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-foreground">{customIcon}</div>;
  }

  switch (variant) {
    case "danger":
      return (
        <div className="grid size-9 shrink-0 place-items-center rounded-full bg-destructive-muted text-destructive">
          <AlertTriangle size={18} aria-hidden />
        </div>
      );
    case "warning":
      return (
        <div className="grid size-9 shrink-0 place-items-center rounded-full bg-warning-muted text-warning">
          <AlertTriangle size={18} aria-hidden />
        </div>
      );
    case "info":
      return (
        <div className="grid size-9 shrink-0 place-items-center rounded-full bg-info-muted text-info">
          <Info size={18} aria-hidden />
        </div>
      );
    default:
      return (
        <div className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-foreground">
          <HelpCircle size={18} aria-hidden />
        </div>
      );
  }
}

export function useConfirm(): ConfirmContextType["confirm"] {
  const ctx = useContext(ConfirmContext);
  if (!ctx) {
    throw new Error("useConfirm debe usarse dentro de un <ConfirmDialogProvider>");
  }
  return ctx.confirm;
}

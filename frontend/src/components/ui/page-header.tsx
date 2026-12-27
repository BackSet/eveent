import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { InfoHint } from "@/components/ui/info-hint";

export type PageHeaderHintProps = {
  side?: "top" | "bottom" | "left" | "right";
  maxWidth?: number;
  minWidth?: number;
  variant?: "info" | "help";
};

export type PageHeaderProps = {
  title: string;
  description?: string;
  hint?: ReactNode;
  hintProps?: PageHeaderHintProps;
  actions?: ReactNode;
  /** Oculta las acciones en el teléfono cuando la barra inferior ya las ofrece. */
  actionsDesdeTableta?: boolean;
  className?: string;
};

export function PageHeader({ title, description, hint, hintProps, actions, actionsDesdeTableta, className }: PageHeaderProps) {
  return (
    <header className={cn("flex flex-wrap items-end justify-between gap-x-6 gap-y-4", className)}>
      <div className="min-w-0 max-w-2xl">
        <h1 className="titulo-pagina">
          {title}
          {hint != null && (
            <span className="ml-2 inline-flex align-middle">
              <InfoHint
                side={hintProps?.side ?? "bottom"}
                maxWidth={hintProps?.maxWidth ?? 320}
                minWidth={hintProps?.minWidth}
                variant={hintProps?.variant}
              >
                {hint}
              </InfoHint>
            </span>
          )}
        </h1>
        {description && <p className="mt-1 text-muted-foreground">{description}</p>}
      </div>
      {actions && (
        <div className={cn("flex flex-wrap gap-2 max-sm:w-full max-sm:[&>*]:flex-1", actionsDesdeTableta && "max-md:hidden")}>
          {actions}
        </div>
      )}
    </header>
  );
}

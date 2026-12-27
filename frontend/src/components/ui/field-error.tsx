import { cn } from "@/lib/utils";

interface FieldErrorProps {
  id?: string;
  message?: string | null;
  className?: string;
}

export function FieldError({ id, message, className }: FieldErrorProps) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className={cn("mt-1.5 text-sm text-destructive", className)}>
      {message}
    </p>
  );
}

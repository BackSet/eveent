import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface CampoDineroProps extends Omit<React.ComponentProps<"input">, "value" | "onChange"> {
  value: string;
  onChange: (texto: string) => void;
}

/** Campo para escribir dólares. Se guarda como texto para poder teclear «4,» sin perder la coma. */
export function CampoDinero({ value, onChange, className, ...props }: CampoDineroProps) {
  return (
    <div className="relative w-36">
      <span aria-hidden className="marcador pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
        $
      </span>
      <Input
        inputMode="decimal"
        autoComplete="off"
        placeholder="0"
        value={value}
        onChange={(e) => /^\d{0,6}([.,]\d{0,2})?$/.test(e.target.value) && onChange(e.target.value)}
        className={cn("marcador pl-8", className)}
        {...props}
      />
    </div>
  );
}

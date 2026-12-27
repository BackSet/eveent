import { useId } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface BuscadorProps {
  /** Qué se busca; lo leen los lectores de pantalla. */
  label: string;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
}

/** Campo de búsqueda con lupa. */
export function Buscador({ label, placeholder, value, onChange, className }: BuscadorProps) {
  const id = useId();
  return (
    <div className={cn("relative w-full", className)} role="search">
      <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Input
        id={id}
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
        className="pl-10"
      />
    </div>
  );
}

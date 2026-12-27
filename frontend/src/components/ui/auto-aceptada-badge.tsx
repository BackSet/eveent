import { Badge } from "@/components/ui/badge";
import { Tooltip } from "@/components/ui/tooltip";
import { Zap } from "lucide-react";

export function AutoAceptadaBadge({ className }: { className?: string }) {
  return (
    <Tooltip content="Confirmada automáticamente según tu disponibilidad en perfil">
      <Badge
        variant="info" className={className}
      >
        <Zap aria-hidden />
        Automática
      </Badge>
    </Tooltip>
  );
}

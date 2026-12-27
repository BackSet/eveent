import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import api from "@/services/api";
import type { Cuentas, Grupo } from "@/types";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { getApiErrorMessage } from "@/lib/constants";
import { formatDinero } from "@/lib/dinero";

/** La caja del grupo de un vistazo. Si no lleva cuentas, solo quien organiza ve cómo empezar. */
export function CuentasGrupo({ grupo }: { grupo: Grupo }) {
  const toast = useToast();
  const navigate = useNavigate();
  const [cuentas, setCuentas] = useState<Cuentas | null>(null);
  const [activando, setActivando] = useState(false);

  useEffect(() => {
    let cancelado = false;
    setCuentas(null);
    if (grupo.cuentasActivas) {
      api.get<Cuentas>(`/api/grupos/${grupo.id}/cuentas`).then(({ data }) => !cancelado && setCuentas(data)).catch(() => {});
    }
    return () => {
      cancelado = true;
    };
  }, [grupo.id, grupo.cuentasActivas]);

  async function activar() {
    setActivando(true);
    try {
      await api.put<Cuentas>(`/api/grupos/${grupo.id}/cuentas`, { activas: true });
      navigate(`/mis-grupos/${grupo.id}/cuentas`);
    } catch (err) {
      toast.error("No se pudo activar", getApiErrorMessage(err));
      setActivando(false);
    }
  }

  if (!grupo.cuentasActivas) {
    if (!grupo.puedeGestionar) return null;
    return (
      <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3">
        <div className="min-w-0">
          <h3 className="font-semibold">Cuentas del grupo</h3>
          <p className="text-sm text-muted-foreground">Reparte el costo de la cancha y guarda lo que sobre en una caja.</p>
        </div>
        <Button variant="ghost" size="sm" className="shrink-0" disabled={activando} onClick={activar}>
          Llevar cuentas
        </Button>
      </div>
    );
  }

  return (
    <Link
      to={`/mis-grupos/${grupo.id}/cuentas`}
      className="flex min-h-16 items-center gap-3 rounded-lg border border-border bg-card px-4 py-3 hover:bg-accent"
    >
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">Cuentas del grupo</span>
        {cuentas?.saldo != null && (
          <span className="block text-sm text-muted-foreground">
            {formatDinero(cuentas.saldo)} en la caja
            {cuentas.puedeGestionar && !!cuentas.porCobrar && ` · ${formatDinero(cuentas.porCobrar)} por cobrar`}
          </span>
        )}
      </span>
      <ChevronRight size={18} aria-hidden className="shrink-0 text-muted-foreground" />
    </Link>
  );
}

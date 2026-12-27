import { useState, useEffect } from "react";
import api from "@/services/api";
import { getApiErrorMessage } from "@/lib/constants";
import { CampoTexto } from "@/components/crear/campos";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FormModal } from "@/components/ui/form-modal";
import { Input } from "@/components/ui/input";
import { MenuAcciones } from "@/components/ui/menu-acciones";
import { MasterDetailSkeleton } from "@/components/ui/page-skeletons";
import { DeporteIcon } from "@/components/ui/page-icon";
import { PageHeader } from "@/components/ui/page-header";
import { SelectorLateral } from "@/components/ui/selector-lateral";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import type { Deporte } from "@/types";
import { useToast } from "@/components/ui/toast";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { PresetChips } from "@/components/ui/preset-chips";
import { validateMinMax, validateRequiredTrim } from "@/lib/formValidation";

const DEPORTE_PRESETS = [
  { id: "f11", nombre: "Fútbol 11", min: 1, max: 11 },
  { id: "f5", nombre: "Futsal", min: 1, max: 5 },
  { id: "bb", nombre: "Básquetbol", min: 1, max: 5 },
  { id: "vb", nombre: "Vóleibol", min: 1, max: 6 },
];

interface Posicion {
  id: number;
  nombre: string;
  abreviatura: string | null;
  deporteId: number;
}

function detalleDeporte(d: Deporte): string {
  if (!d.esPorEquipos) return "Individual o parejas";
  const [min, max] = [d.minJugadoresPorBando ?? 1, d.maxJugadoresPorBando ?? 11];
  return min === max ? `${max} por equipo` : `De ${min} a ${max} por equipo`;
}

interface PosicionFormData {
  nombre: string;
  abreviatura: string;
}

export default function DeportesPage() {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [deportes, setDeportes] = useState<Deporte[]>([]);
  const [selectedDeporte, setSelectedDeporte] = useState<Deporte | null>(null);
  const [posiciones, setPosiciones] = useState<Posicion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [deporteDialogOpen, setDeporteDialogOpen] = useState(false);
  const [editingDeporte, setEditingDeporte] = useState<Deporte | null>(null);
  const [deporteForm, setDeporteForm] = useState({ nombre: "", esPorEquipos: true, minJugadoresPorBando: 1, maxJugadoresPorBando: 11 });
  const [deporteSaving, setDeporteSaving] = useState(false);
  const [deporteError, setDeporteError] = useState("");

  const [posicionDialogOpen, setPosicionDialogOpen] = useState(false);
  const [editingPosicion, setEditingPosicion] = useState<Posicion | null>(null);
  const [posicionForm, setPosicionForm] = useState<PosicionFormData>({ nombre: "", abreviatura: "" });
  const [posicionSaving, setPosicionSaving] = useState(false);
  const [posicionError, setPosicionError] = useState("");

  const canManage = hasPermission("gestionar_deportes");

  const fetchDeportes = async () => {
    try {
      const { data } = await api.get<Deporte[]>("/api/deportes");
      setDeportes(data);
      setSelectedDeporte((prev) => data.find((d) => d.id === prev?.id) ?? data[0] ?? null);
    } catch (err: unknown) {
      setError(getApiErrorMessage(err) || "Error al cargar deportes");
    } finally {
      setLoading(false);
    }
  };

  const fetchPosiciones = async (deporteId: number) => {
    try {
      const { data } = await api.get(`/api/deportes/${deporteId}/posiciones`);
      setPosiciones(data);
    } catch (err: unknown) {
      setError(getApiErrorMessage(err) || "Error al cargar posiciones");
    }
  };

  useEffect(() => {
    fetchDeportes();
  }, []);

  useEffect(() => {
    if (selectedDeporte) {
      fetchPosiciones(selectedDeporte.id);
    }
  }, [selectedDeporte]);

  const handleSaveDeporte = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const nameErr = validateRequiredTrim(deporteForm.nombre, "El nombre del deporte");
    const minMaxErr = validateMinMax(deporteForm.minJugadoresPorBando, deporteForm.maxJugadoresPorBando);
    if (nameErr || minMaxErr) {
      setDeporteError(nameErr || minMaxErr || "");
      return;
    }
    setDeporteSaving(true);
    setDeporteError("");
    try {
      if (editingDeporte) {
        await api.put(`/api/deportes/${editingDeporte.id}`, deporteForm);
        toast.success("Deporte guardado", deporteForm.nombre);
      } else {
        await api.post("/api/deportes", deporteForm);
        toast.success("Deporte añadido", deporteForm.nombre);
      }
      setDeporteDialogOpen(false);
      setEditingDeporte(null);
      setDeporteForm({ nombre: "", esPorEquipos: true, minJugadoresPorBando: 1, maxJugadoresPorBando: 11 });
      fetchDeportes();
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err) || "Error al guardar deporte";
      setDeporteError(msg);
    } finally {
      setDeporteSaving(false);
    }
  };

  const handleDeleteDeporte = async (deporte: Deporte) => {
    const ok = await confirm({
      title: `Eliminar ${deporte.nombre}`,
      description: "Se borran también sus posiciones. No podrás crear partidos de este deporte.",
      confirmLabel: "Eliminar deporte",
      variant: "danger",
    });
    if (!ok) return;
    try {
      await api.delete(`/api/deportes/${deporte.id}`);
      toast.success("Deporte eliminado", deporte.nombre);
      fetchDeportes();
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err) || "Error al eliminar deporte";
      toast.error("No se pudo eliminar", msg);
    }
  };

  const handleSavePosicion = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!selectedDeporte) return;
    const nameErr = validateRequiredTrim(posicionForm.nombre, "El nombre de la posición");
    if (nameErr) {
      setPosicionError(nameErr);
      return;
    }
    setPosicionSaving(true);
    setPosicionError("");
    try {
      if (editingPosicion) {
        await api.put(`/api/posiciones/${editingPosicion.id}`, {
          nombre: posicionForm.nombre,
          abreviatura: posicionForm.abreviatura,
        });
        toast.success("Posición guardada", posicionForm.nombre);
      } else {
        await api.post(`/api/deportes/${selectedDeporte.id}/posiciones`, {
          nombre: posicionForm.nombre,
          abreviatura: posicionForm.abreviatura,
        });
        toast.success("Posición añadida", posicionForm.nombre);
      }
      setPosicionDialogOpen(false);
      setEditingPosicion(null);
      setPosicionForm({ nombre: "", abreviatura: "" });
      fetchPosiciones(selectedDeporte.id);
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err) || "Error al guardar posición";
      setPosicionError(msg);
    } finally {
      setPosicionSaving(false);
    }
  };

  const handleDeletePosicion = async (pos: Posicion) => {
    if (!selectedDeporte) return;
    const ok = await confirm({
      title: `Eliminar ${pos.nombre}`,
      description: "Quienes la tenían elegida la pierden de su perfil.",
      confirmLabel: "Eliminar posición",
      variant: "danger",
    });
    if (!ok) return;
    try {
      await api.delete(`/api/posiciones/${pos.id}`);
      toast.success("Posición eliminada", pos.nombre);
      fetchPosiciones(selectedDeporte.id);
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err) || "Error al eliminar posición";
      toast.error("No se pudo eliminar", msg);
    }
  };

  const openDeporteDialog = (deporte?: Deporte) => {
    if (deporte) {
      setEditingDeporte(deporte);
      setDeporteForm({ nombre: deporte.nombre, esPorEquipos: deporte.esPorEquipos ?? true, minJugadoresPorBando: deporte.minJugadoresPorBando ?? 1, maxJugadoresPorBando: deporte.maxJugadoresPorBando ?? 11 });
    } else {
      setEditingDeporte(null);
      setDeporteForm({ nombre: "", esPorEquipos: true, minJugadoresPorBando: 1, maxJugadoresPorBando: 11 });
    }
    setDeporteError("");
    setDeporteDialogOpen(true);
  };

  const openPosicionDialog = (posicion?: Posicion) => {
    if (posicion) {
      setEditingPosicion(posicion);
      setPosicionForm({ nombre: posicion.nombre, abreviatura: posicion.abreviatura || "" });
    } else {
      setEditingPosicion(null);
      setPosicionForm({ nombre: "", abreviatura: "" });
    }
    setPosicionError("");
    setPosicionDialogOpen(true);
  };

  return (
    <div className="page-shell space-y-6">
      <PageHeader
        title="Deportes y posiciones"
        description="A qué se juega y de qué puede jugar cada quien."
        actions={
          canManage ? (
            <Button onClick={() => openDeporteDialog()}>
              <Plus aria-hidden /> Añadir deporte
            </Button>
          ) : undefined
        }
      />

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {loading ? (
        <MasterDetailSkeleton />
      ) : !selectedDeporte ? (
        !error && <EmptyState title="Todavía no hay deportes" description="Añade el primero para poder crear partidos." />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-6">
          <SelectorLateral
            label="Deportes"
            activoId={selectedDeporte.id}
            onSelect={(id) => setSelectedDeporte(deportes.find((d) => d.id === id) ?? null)}
            items={deportes.map((d) => ({
              id: d.id,
              titulo: d.nombre,
              detalle: detalleDeporte(d),
              icono: <DeporteIcon nombre={d.nombre} size={20} />,
            }))}
          />

          <section aria-labelledby="deporte-titulo" className="min-w-0 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 id="deporte-titulo" className="titulo-seccion">
                  {selectedDeporte.nombre}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">{detalleDeporte(selectedDeporte)}</p>
              </div>
              {canManage && (
                <div className="flex shrink-0 items-center gap-1">
                  <Button variant="outline" size="sm" onClick={() => openPosicionDialog()}>
                    <Plus aria-hidden /> Posición
                  </Button>
                  <MenuAcciones
                    label={`Opciones de ${selectedDeporte.nombre}`}
                    acciones={[
                      { label: "Editar deporte", icon: Pencil, onSelect: () => openDeporteDialog(selectedDeporte) },
                      { label: "Eliminar deporte", icon: Trash2, onSelect: () => handleDeleteDeporte(selectedDeporte), peligro: true },
                    ]}
                  />
                </div>
              )}
            </div>

            {posiciones.length === 0 ? (
              <EmptyState title="Sin posiciones" description="Añádelas para que cada jugador diga de qué juega." />
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {posiciones.map((pos) => (
                  <li key={pos.id} className="flex min-h-14 items-center gap-3 rounded-lg border border-border bg-card py-1 pl-4 pr-1">
                    <span className="marcador w-10 shrink-0 text-sm text-muted-foreground">{pos.abreviatura || "–"}</span>
                    <span className="min-w-0 flex-1 break-words font-semibold">{pos.nombre}</span>
                    {canManage && (
                      <MenuAcciones
                        label={`Opciones de ${pos.nombre}`}
                        acciones={[
                          { label: "Editar", icon: Pencil, onSelect: () => openPosicionDialog(pos) },
                          { label: "Eliminar", icon: Trash2, onSelect: () => handleDeletePosicion(pos), peligro: true },
                        ]}
                      />
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      <FormModal
        open={deporteDialogOpen}
        onOpenChange={setDeporteDialogOpen}
        title={editingDeporte ? "Editar deporte" : "Añadir deporte"}
        onSubmit={handleSaveDeporte}
        submitLabel={editingDeporte ? "Guardar" : "Añadir deporte"}
        loading={deporteSaving}
        disabled={!deporteForm.nombre.trim()}
        error={deporteError}
      >
        {!editingDeporte && (
          <PresetChips
            label="Deportes frecuentes"
            activeId={DEPORTE_PRESETS.find((p) => p.nombre === deporteForm.nombre)?.id}
            options={DEPORTE_PRESETS.map((p) => ({
              id: p.id,
              label: p.nombre,
              onClick: () =>
                setDeporteForm({ nombre: p.nombre, esPorEquipos: true, minJugadoresPorBando: p.min, maxJugadoresPorBando: p.max }),
            }))}
          />
        )}
        <CampoTexto id="deporte-nombre" label="Nombre">
          <Input
            id="deporte-nombre"
            value={deporteForm.nombre}
            onChange={(e) => setDeporteForm({ ...deporteForm, nombre: e.target.value })}
            required
          />
        </CampoTexto>
        <label className="flex cursor-pointer items-start gap-3 text-sm">
          <Checkbox
            checked={deporteForm.esPorEquipos}
            onCheckedChange={(v) => setDeporteForm({ ...deporteForm, esPorEquipos: v === true })}
          />
          <span>
            <span className="block font-semibold">Se juega por equipos</span>
            <span className="block text-muted-foreground">Podrás armar equipos parejos en cada partido.</span>
          </span>
        </label>
        {deporteForm.esPorEquipos && (
          <div className="space-y-1.5">
            <p className="text-sm font-semibold">Jugadores por equipo</p>
            <div className="grid grid-cols-2 gap-3">
              <CampoTexto id="minJugadores" label="Mínimo">
                <Input
                  id="minJugadores"
                  type="number"
                  inputMode="numeric"
                  min="1"
                  value={deporteForm.minJugadoresPorBando}
                  onChange={(e) => setDeporteForm({ ...deporteForm, minJugadoresPorBando: parseInt(e.target.value) || 1 })}
                />
              </CampoTexto>
              <CampoTexto id="maxJugadores" label="Máximo">
                <Input
                  id="maxJugadores"
                  type="number"
                  inputMode="numeric"
                  min="1"
                  value={deporteForm.maxJugadoresPorBando}
                  onChange={(e) => setDeporteForm({ ...deporteForm, maxJugadoresPorBando: parseInt(e.target.value) || 1 })}
                />
              </CampoTexto>
            </div>
          </div>
        )}
      </FormModal>

      <FormModal
        open={posicionDialogOpen}
        onOpenChange={setPosicionDialogOpen}
        title={editingPosicion ? "Editar posición" : `Añadir posición a ${selectedDeporte?.nombre ?? ""}`}
        onSubmit={handleSavePosicion}
        submitLabel={editingPosicion ? "Guardar" : "Añadir posición"}
        loading={posicionSaving}
        disabled={!posicionForm.nombre.trim()}
        error={posicionError}
      >
        <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-3">
          <CampoTexto id="pos-nombre" label="Nombre">
            <Input
              id="pos-nombre"
              placeholder="Portero"
              value={posicionForm.nombre}
              onChange={(e) => {
                const nombre = e.target.value;
                const sigla = (n: string) => n.trim().slice(0, 3).toUpperCase();
                // La sigla sigue al nombre mientras no se escriba una propia.
                const automatica = !posicionForm.abreviatura || posicionForm.abreviatura === sigla(posicionForm.nombre);
                setPosicionForm({ nombre, abreviatura: automatica ? sigla(nombre) : posicionForm.abreviatura });
              }}
              required
            />
          </CampoTexto>
          <CampoTexto id="pos-abreviatura" label="Sigla">
            <Input
              id="pos-abreviatura"
              placeholder="POR"
              maxLength={10}
              value={posicionForm.abreviatura}
              onChange={(e) => setPosicionForm({ ...posicionForm, abreviatura: e.target.value })}
            />
          </CampoTexto>
        </div>
      </FormModal>
    </div>
  );
}

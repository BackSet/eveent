import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Ban, Pencil, Plus, Trash2, Unlock, UserMinus, UserPlus } from "lucide-react";
import api from "@/services/api";
import type { Grupo, GrupoMiembro } from "@/types";
import { getApiErrorMessage } from "@/lib/constants";
import { formatDia } from "@/lib/formatDate";
import { validateRequiredTrim } from "@/lib/formValidation";
import { useAuth } from "@/hooks/useAuth";
import { FechasEspeciales } from "@/components/celebraciones/FechasEspeciales";
import { CuentasGrupo } from "@/components/cuentas/CuentasGrupo";
import { ReglasGrupo } from "@/components/reglas/ReglasGrupo";
import { SelectorJugadores } from "@/components/grupos/SelectorJugadores";
import { SolicitudesGrupoPanel } from "@/components/grupos/SolicitudesGrupoPanel";
import { SuspensionDialog } from "@/components/usuarios/SuspensionDialog";
import { VotacionesAbiertas } from "@/components/votacion/VotacionesAbiertas";
import { CampoTexto } from "@/components/crear/campos";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Buscador } from "@/components/ui/buscador";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { FormModal } from "@/components/ui/form-modal";
import { Input } from "@/components/ui/input";
import { MenuAcciones } from "@/components/ui/menu-acciones";
import { PageHeader } from "@/components/ui/page-header";
import { MasterDetailSkeleton } from "@/components/ui/page-skeletons";
import { PlayerIdentity } from "@/components/ui/player-identity";
import { SelectorLateral } from "@/components/ui/selector-lateral";
import { useToast } from "@/components/ui/toast";

const MIN_PARA_BUSCAR = 8;

const jugadores = (n: number) => (n === 1 ? "1 jugador" : `${n} jugadores`);
const suspendido = (m: GrupoMiembro) => !!m.fechaFinSuspension && new Date(m.fechaFinSuspension).getTime() > Date.now();

/** «Portero, Central» por orden de preferencia; con el deporte delante si juega a varios. */
function resumenPosiciones(m: GrupoMiembro): string {
  const porDeporte = new Map<string, string[]>();
  for (const p of [...(m.posiciones ?? [])].sort((a, b) => a.prioridad - b.prioridad)) {
    porDeporte.set(p.deporteNombre, [...(porDeporte.get(p.deporteNombre) ?? []), p.posicionNombre]);
  }
  return [...porDeporte].map(([deporte, pos]) => (porDeporte.size > 1 ? `${deporte}: ${pos.join(", ")}` : pos.join(", "))).join(". ");
}

/** Tus grupos y quién los forma. Quien los organiza los administra desde aquí mismo. */
export default function GruposPage() {
  const { hasPermission, user } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [grupos, setGrupos] = useState<Grupo[]>([]);
  const [params] = useSearchParams();
  const [grupoId, setGrupoId] = useState<number | undefined>(Number(params.get("grupo")) || undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [suspender, setSuspender] = useState<GrupoMiembro | null>(null);

  // Formulario: `editando` null = grupo nuevo.
  const [formAbierto, setFormAbierto] = useState(false);
  const [editando, setEditando] = useState<Grupo | null>(null);
  const [nombre, setNombre] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [miembroIds, setMiembroIds] = useState<number[]>([]);
  const [guardando, setGuardando] = useState(false);
  const [formError, setFormError] = useState("");

  const puedeCrear = hasPermission("crear_grupos");
  const puedeSuspender = hasPermission("suspender_jugadores");
  const grupo = grupos.find((g) => g.id === grupoId) ?? grupos[0];

  const cargar = useCallback(async () => {
    try {
      const { data } = await api.get<Grupo[]>("/api/grupos");
      setGrupos(data);
      setError("");
    } catch (err) {
      setError(getApiErrorMessage(err) || "No pudimos cargar tus grupos.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  function abrirForm(g: Grupo | null) {
    setEditando(g);
    setNombre(g?.nombre ?? "");
    setDescripcion(g?.descripcion ?? "");
    setMiembroIds(g?.miembroIds ?? []);
    setFormError("");
    setFormAbierto(true);
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    const nameErr = validateRequiredTrim(nombre, "El nombre del grupo");
    if (nameErr) {
      setFormError(nameErr);
      return;
    }
    setGuardando(true);
    setFormError("");
    try {
      const payload = { nombre, descripcion, miembroIds };
      const { data } = editando
        ? await api.put<Grupo>(`/api/grupos/${editando.id}`, payload)
        : await api.post<Grupo>("/api/grupos", payload);
      toast.success(editando ? "Grupo guardado" : "Grupo creado", nombre);
      setFormAbierto(false);
      await cargar();
      setGrupoId(data.id);
    } catch (err) {
      setFormError(getApiErrorMessage(err) || "No se guardó el grupo. Inténtalo otra vez.");
    } finally {
      setGuardando(false);
    }
  }

  /** Confirma, ejecuta y recarga; los fallos salen como aviso. */
  async function accion(opciones: Parameters<typeof confirm>[0], peticion: () => Promise<unknown>, listo: string) {
    if (!(await confirm(opciones))) return;
    try {
      await peticion();
      toast.success(listo);
      await cargar();
    } catch (err) {
      toast.error("No se pudo completar", getApiErrorMessage(err));
    }
  }

  const eliminar = (g: Grupo) =>
    accion(
      {
        title: `Eliminar ${g.nombre}`,
        description: "Los jugadores conservan su cuenta. Ya no podrás invitarlos juntos con este grupo.",
        confirmLabel: "Eliminar grupo",
        variant: "danger",
      },
      () => api.delete(`/api/grupos/${g.id}`),
      "Grupo eliminado"
    );

  const quitar = (g: Grupo, m: GrupoMiembro) =>
    accion(
      {
        title: `Quitar a ${m.nombre}`,
        description: `Deja de estar en ${g.nombre}. Conserva su cuenta.`,
        confirmLabel: "Quitar",
        variant: "warning",
      },
      () => api.delete(`/api/grupos/${g.id}/jugadores/${m.id}`),
      `${m.nombre} ya no está en el grupo`
    );

  const levantar = (m: GrupoMiembro) =>
    accion(
      {
        title: `Quitar la suspensión a ${m.nombre}`,
        description: "Podrá apuntarse a partidos desde ahora.",
        confirmLabel: "Quitar suspensión",
        variant: "info",
      },
      () => api.post(`/api/usuarios/${m.id}/levantar-suspension`),
      "Suspensión quitada"
    );

  const q = busqueda.trim().toLowerCase();
  const miembros = (grupo?.miembros ?? []).filter(
    (m) => !q || m.nombre.toLowerCase().includes(q) || (m.username ?? "").toLowerCase().includes(q)
  );

  return (
    <div className="page-shell space-y-6">
      <PageHeader
        title="Grupos"
        description="La gente con la que juegas. Invita a todo el grupo de una vez."
        actions={
          puedeCrear && grupos.length > 0 ? (
            <Button onClick={() => abrirForm(null)}>
              <Plus aria-hidden /> Crear grupo
            </Button>
          ) : undefined
        }
      />

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <SolicitudesGrupoPanel onResolved={cargar} />
      <VotacionesAbiertas />

      {loading ? (
        <MasterDetailSkeleton />
      ) : !grupo ? (
        !error && (
          <EmptyState
            title="Todavía no tienes grupos"
            description={
              puedeCrear
                ? "Junta a tu gente en un grupo y convócala con un toque."
                : "Cuando alguien te sume a su grupo, lo verás aquí."
            }
            action={
              puedeCrear ? (
                <Button onClick={() => abrirForm(null)}>
                  <Plus aria-hidden /> Crear grupo
                </Button>
              ) : undefined
            }
          />
        )
      ) : (
        <div className="grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-6">
          <SelectorLateral
            label="Tus grupos"
            activoId={grupo.id}
            onSelect={(id) => {
              setGrupoId(id);
              setBusqueda("");
            }}
            items={grupos.map((g) => ({ id: g.id, titulo: g.nombre, detalle: jugadores(g.miembros?.length ?? 0) }))}
          />

          <section aria-labelledby="grupo-titulo" className="min-w-0 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 id="grupo-titulo" className="titulo-seccion break-words">
                  {grupo.nombre}
                </h2>
                {grupo.descripcion && <p className="mt-1 break-words text-muted-foreground">{grupo.descripcion}</p>}
                <p className="mt-1 text-sm text-muted-foreground">
                  {grupo.creadoPorId === user?.id ? "Lo organizas tú." : `Organiza ${grupo.creadoPorNombre}.`}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {grupo.puedeEditar && (
                  <Button variant="outline" size="sm" onClick={() => abrirForm(grupo)}>
                    <UserPlus aria-hidden /> Añadir
                  </Button>
                )}
                <MenuAcciones
                  label={`Organizar ${grupo.nombre}`}
                  acciones={[
                    !!grupo.puedeEditar && { label: "Editar grupo", icon: Pencil, onSelect: () => abrirForm(grupo) },
                    !!grupo.puedeEliminar && { label: "Eliminar grupo", icon: Trash2, onSelect: () => eliminar(grupo), peligro: true },
                  ]}
                />
              </div>
            </div>

            <CuentasGrupo grupo={grupo} />
            <FechasEspeciales grupoId={grupo.id} />
            <ReglasGrupo grupo={grupo} />

            {(grupo.miembros?.length ?? 0) >= MIN_PARA_BUSCAR && (
              <Buscador label="Buscar en el grupo" placeholder="Nombre o usuario" value={busqueda} onChange={setBusqueda} className="sm:max-w-xs" />
            )}

            {miembros.length === 0 ? (
              <EmptyState
                title={q ? "Nadie con ese nombre" : "El grupo está vacío"}
                description={q ? undefined : "Añade jugadores para invitarlos a tus partidos."}
              />
            ) : (
              <ul className="divide-y divide-border rounded-lg border border-border bg-card">
                {miembros.map((m) => {
                  const posiciones = resumenPosiciones(m);
                  return (
                    <li key={m.id} className="flex min-h-16 items-center gap-3 py-2 pl-4 pr-2">
                      <div className="grid min-w-0 flex-1 gap-x-4 gap-y-1 sm:grid-cols-2 sm:items-center">
                        <PlayerIdentity nombre={m.nombre} username={m.username} variant="list" className="min-w-0" />
                        <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm text-muted-foreground max-sm:pl-12">
                          {m.rolGrupo && m.rolGrupo !== "JUGADOR" && <Badge variant="secondary">Organiza</Badge>}
                          {suspendido(m) && <Badge variant="warning">Suspensión hasta {formatDia(m.fechaFinSuspension)}</Badge>}
                          {posiciones && <span className="min-w-0 break-words">{posiciones}</span>}
                        </div>
                      </div>
                      <MenuAcciones
                        label={`Opciones de ${m.nombre}`}
                        acciones={[
                          puedeSuspender &&
                            m.id !== user?.id &&
                            (suspendido(m)
                              ? { label: "Quitar suspensión", icon: Unlock, onSelect: () => levantar(m) }
                              : { label: "Suspender", icon: Ban, onSelect: () => setSuspender(m) }),
                          !!grupo.puedeGestionar &&
                            m.id !== grupo.creadoPorId && {
                              label: "Quitar del grupo",
                              icon: UserMinus,
                              onSelect: () => quitar(grupo, m),
                              peligro: true,
                            },
                        ]}
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      )}

      <FormModal
        open={formAbierto}
        onOpenChange={setFormAbierto}
        title={editando ? "Editar grupo" : "Crear grupo"}
        onSubmit={guardar}
        submitLabel={editando ? "Guardar" : "Crear grupo"}
        loading={guardando}
        disabled={!nombre.trim()}
        error={formError}
      >
        <CampoTexto id="grupo-nombre" label="Nombre">
          <Input id="grupo-nombre" placeholder="Los del jueves" value={nombre} onChange={(e) => setNombre(e.target.value)} />
        </CampoTexto>
        <CampoTexto id="grupo-descripcion" label="Descripción" opcional>
          <Input
            id="grupo-descripcion"
            placeholder="Dónde y cuándo suelen jugar"
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
          />
        </CampoTexto>
        <div className="space-y-2">
          <p className="text-sm font-semibold">Jugadores{miembroIds.length > 0 && ` (${miembroIds.length})`}</p>
          <SelectorJugadores actuales={editando?.miembros} elegidos={miembroIds} onChange={setMiembroIds} />
        </div>
      </FormModal>

      <SuspensionDialog
        open={!!suspender}
        onOpenChange={(open) => !open && setSuspender(null)}
        userId={suspender?.id ?? null}
        userName={suspender?.nombre ?? ""}
        onSuccess={cargar}
      />
    </div>
  );
}

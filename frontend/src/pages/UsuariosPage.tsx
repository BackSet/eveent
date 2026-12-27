import { useState, useEffect, useCallback } from "react";
import api from "@/services/api";
import { getApiErrorMessage } from "@/lib/constants";
import { Ban, KeyRound, Plus, Shield, Unlock, UserCheck, UserX } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { formatDia } from "@/lib/formatDate";
import { validateEmail, validateRequiredTrim } from "@/lib/formValidation";
import { canManageUsuarios } from "@/lib/permissions";
import { CampoTexto } from "@/components/crear/campos";
import { ContrasenaTemporalDialog, type ContrasenaTemporal } from "@/components/usuarios/ContrasenaTemporalDialog";
import { SuspensionDialog } from "@/components/usuarios/SuspensionDialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Buscador } from "@/components/ui/buscador";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { FormModal } from "@/components/ui/form-modal";
import { Input } from "@/components/ui/input";
import { MenuAcciones } from "@/components/ui/menu-acciones";
import { PageHeader } from "@/components/ui/page-header";
import { InlineListSkeleton } from "@/components/ui/page-skeletons";
import { PlayerIdentity } from "@/components/ui/player-identity";
import { useToast } from "@/components/ui/toast";

interface Usuario {
  id: number;
  nombre: string;
  email: string;
  username?: string;
  roles: string[];
  activo: boolean;
  fechaCreacion: string;
  fechaFinSuspension?: string | null;
  motivoSuspension?: string | null;
}

interface Rol {
  id: number;
  nombre: string;
}

interface UsuarioFormData {
  nombre: string;
  email: string;
  roles: string[];
}

export default function UsuariosPage() {
  const { hasPermission, user } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [roles, setRoles] = useState<Rol[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busqueda, setBusqueda] = useState("");

  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [selectedUsuario, setSelectedUsuario] = useState<Usuario | null>(null);
  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const [formData, setFormData] = useState<UsuarioFormData>({ nombre: "", email: "", roles: ["Jugador"] });

  const [selectedUsuarioForSuspension, setSelectedUsuarioForSuspension] = useState<Usuario | null>(null);
  const [formError, setFormError] = useState("");
  const [contrasenaTemporal, setContrasenaTemporal] = useState<ContrasenaTemporal | null>(null);

  const isSuspended = (usuario: Usuario) => {
    if (!usuario.fechaFinSuspension) return false;
    return new Date(usuario.fechaFinSuspension).getTime() > Date.now();
  };

  const handleLevantarSuspension = async (usuario: Usuario) => {
    const ok = await confirm({
      title: `Quitar la suspensión a ${usuario.nombre}`,
      description: "Podrá apuntarse a partidos desde ahora.",
      confirmLabel: "Quitar suspensión",
      variant: "info",
    });
    if (!ok) return;
    setError("");
    try {
      await api.post(`/api/usuarios/${usuario.id}/levantar-suspension`);
      toast.success("Suspensión quitada", usuario.nombre);
      fetchData();
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err) || "Error al levantar la suspensión";
      toast.error("No se pudo completar", msg);
    }
  };

  const fetchData = useCallback(async () => {
    try {
      const [usersRes, rolesRes] = await Promise.all([
        api.get("/api/usuarios"),
        api.get("/api/usuarios/roles"),
      ]);
      setUsuarios(usersRes.data);
      setRoles(rolesRes.data);
    } catch (err: unknown) {
      setError(getApiErrorMessage(err) || "Error al cargar datos");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, []);

  const openEditDialog = (usuario: Usuario) => {
    setSelectedUsuario(usuario);
    setSelectedRoles([...usuario.roles]);
    setEditDialogOpen(true);
    setFormError("");
  };

  const openCreateDialog = () => {
    setFormData({ nombre: "", email: "", roles: ["Jugador"] });
    setCreateDialogOpen(true);
    setFormError("");
  };

  const handleSaveRoles = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUsuario) return;
    setFormError("");
    setSaving(true);
    try {
      await api.put("/api/usuarios/roles", {
        usuarioId: selectedUsuario.id,
        roles: selectedRoles,
      });
      toast.success("Roles guardados", selectedUsuario.nombre);
      setEditDialogOpen(false);
      fetchData();
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err) || "Error al actualizar roles";
      setFormError(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const nameErr = validateRequiredTrim(formData.nombre, "El nombre");
    const emailErr = validateEmail(formData.email);
    if (nameErr || emailErr) {
      setFormError(nameErr || emailErr || "");
      return;
    }
    if (formData.roles.length === 0) {
      setFormError("Selecciona al menos un rol.");
      return;
    }
    setFormError("");
    setSaving(true);
    try {
      const { data } = await api.post<{ contrasenaTemporal: string }>("/api/usuarios", {
        nombre: formData.nombre,
        email: formData.email,
        roles: formData.roles,
      });
      setCreateDialogOpen(false);
      setContrasenaTemporal({ nombre: formData.nombre, contrasena: data.contrasenaTemporal });
      fetchData();
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err) || "Error al crear usuario";
      setFormError(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleNuevaContrasena = async (usuario: Usuario) => {
    const ok = await confirm({
      title: `Nueva contraseña para ${usuario.nombre}`,
      description: "La que usa ahora dejará de servir.",
      confirmLabel: "Generar contraseña",
      variant: "info",
    });
    if (!ok) return;
    try {
      const { data } = await api.post<{ contrasenaTemporal: string }>(`/api/usuarios/${usuario.id}/contrasena-temporal`);
      setContrasenaTemporal({ nombre: usuario.nombre, contrasena: data.contrasenaTemporal });
    } catch (err: unknown) {
      toast.error("No se pudo completar", getApiErrorMessage(err) || "Error al generar la contraseña");
    }
  };

  /** La baja es lógica: la cuenta queda desactivada y su historial se conserva. */
  const handleDesactivar = async (usuario: Usuario) => {
    const ok = await confirm({
      title: `Desactivar a ${usuario.nombre}`,
      description: "No podrá entrar hasta que reactives la cuenta. Sus partidos se conservan.",
      confirmLabel: "Desactivar",
      variant: "danger",
    });
    if (ok) await handleToggleActivo(usuario);
  };

  const handleToggleActivo = async (usuario: Usuario) => {
    try {
      await api.patch(`/api/usuarios/${usuario.id}/toggle-activo`);
      toast.success(usuario.activo ? "Cuenta desactivada" : "Cuenta reactivada", usuario.nombre);
      fetchData();
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err) || "Error al actualizar estado";
      toast.error("No se pudo completar", msg);
    }
  };

  const canManage = canManageUsuarios(hasPermission);

  if (!hasPermission("ver_usuarios") && !canManage) {
    return (
      <Alert variant="destructive">
        <AlertDescription>No puedes ver esta página.</AlertDescription>
      </Alert>
    );
  }

  const puedeCrear = hasPermission("crear_usuarios") || canManage;
  const puedeDarBaja = hasPermission("dar_baja_usuarios") || canManage;
  const q = busqueda.trim().toLowerCase();
  const visibles = usuarios.filter(
    (u) =>
      !q || [u.nombre, u.email, u.username, ...u.roles].some((t) => t?.toLowerCase().includes(q))
  );

  return (
    <div className="page-shell space-y-6">
      <PageHeader
        title="Usuarios"
        actions={
          puedeCrear ? (
            <Button onClick={openCreateDialog}>
              <Plus aria-hidden /> Crear usuario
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
        <InlineListSkeleton rows={8} />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Buscador label="Buscar usuarios" placeholder="Nombre, correo o rol" value={busqueda} onChange={setBusqueda} className="sm:max-w-xs" />
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {visibles.length === 1 ? "1 usuario" : `${visibles.length} usuarios`}
            </p>
          </div>

          {visibles.length === 0 ? (
            <EmptyState title={q ? "Nadie con ese nombre" : "Todavía no hay usuarios"} />
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border bg-card">
              {visibles.map((u) => (
                <li key={u.id} className="flex min-h-16 items-center gap-3 py-2 pl-4 pr-2">
                  <div className="grid min-w-0 flex-1 gap-x-4 gap-y-1.5 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:items-center">
                    <PlayerIdentity
                      nombre={u.nombre}
                      detalle={u.email}
                      variant="list"
                      className={u.activo ? "min-w-0" : "min-w-0 opacity-60"}
                    />
                    <div className="flex flex-wrap gap-1.5 max-md:pl-12">
                      {!u.activo && <Badge variant="destructive">Desactivado</Badge>}
                      {isSuspended(u) && <Badge variant="warning">Suspensión hasta {formatDia(u.fechaFinSuspension)}</Badge>}
                      {u.roles.map((rol) => (
                        <Badge key={rol} variant="secondary">
                          {rol}
                        </Badge>
                      ))}
                    </div>
                  </div>
                  <MenuAcciones
                    label={`Opciones de ${u.nombre}`}
                    acciones={[
                      hasPermission("gestionar_roles") && { label: "Cambiar roles", icon: Shield, onSelect: () => openEditDialog(u) },
                      hasPermission("gestionar_roles") &&
                        u.id !== user?.id && { label: "Nueva contraseña", icon: KeyRound, onSelect: () => handleNuevaContrasena(u) },
                      hasPermission("suspender_jugadores") &&
                        u.id !== user?.id &&
                        (isSuspended(u)
                          ? { label: "Quitar suspensión", icon: Unlock, onSelect: () => handleLevantarSuspension(u) }
                          : { label: "Suspender", icon: Ban, onSelect: () => setSelectedUsuarioForSuspension(u) }),
                      puedeDarBaja &&
                        u.id !== user?.id &&
                        (u.activo
                          ? { label: "Desactivar cuenta", icon: UserX, onSelect: () => handleDesactivar(u), peligro: true }
                          : { label: "Reactivar cuenta", icon: UserCheck, onSelect: () => handleToggleActivo(u) }),
                    ]}
                  />
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <FormModal
        open={editDialogOpen}
        onOpenChange={setEditDialogOpen}
        title={`Roles de ${selectedUsuario?.nombre ?? ""}`}
        description="Los roles deciden qué puede hacer."
        onSubmit={handleSaveRoles}
        submitLabel="Guardar roles"
        loading={saving}
        disabled={selectedRoles.length === 0}
        error={formError}
      >
        <ListaRoles roles={roles} elegidos={selectedRoles} onChange={setSelectedRoles} />
      </FormModal>

      <FormModal
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
        title="Crear usuario"
        description="Al crearlo verás su contraseña temporal."
        onSubmit={handleCreateUser}
        submitLabel="Crear usuario"
        loading={saving}
        disabled={!formData.nombre.trim() || !formData.email.trim() || formData.roles.length === 0}
        error={formError}
      >
        <CampoTexto id="nombre" label="Nombre">
          <Input id="nombre" value={formData.nombre} onChange={(e) => setFormData({ ...formData, nombre: e.target.value })} required />
        </CampoTexto>
        <CampoTexto id="email" label="Correo">
          <Input
            id="email"
            type="email"
            value={formData.email}
            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            placeholder="ana@correo.com"
            required
          />
        </CampoTexto>
        <ListaRoles roles={roles} elegidos={formData.roles} onChange={(nuevos) => setFormData((p) => ({ ...p, roles: nuevos }))} />
      </FormModal>

      <ContrasenaTemporalDialog datos={contrasenaTemporal} onClose={() => setContrasenaTemporal(null)} />

      <SuspensionDialog
        open={!!selectedUsuarioForSuspension}
        onOpenChange={(open) => !open && setSelectedUsuarioForSuspension(null)}
        userId={selectedUsuarioForSuspension?.id ?? null}
        userName={selectedUsuarioForSuspension?.nombre ?? ""}
        onSuccess={fetchData}
      />
    </div>
  );
}

function ListaRoles({ roles, elegidos, onChange }: { roles: Rol[]; elegidos: string[]; onChange: (roles: string[]) => void }) {
  return (
    <fieldset className="space-y-1">
      <legend className="mb-1.5 text-sm font-semibold">Roles</legend>
      {roles.map((rol) => (
        <label key={rol.id} className="flex min-h-11 cursor-pointer items-center gap-3">
          <Checkbox
            checked={elegidos.includes(rol.nombre)}
            onCheckedChange={(v) => onChange(v === true ? [...elegidos, rol.nombre] : elegidos.filter((r) => r !== rol.nombre))}
          />
          {rol.nombre}
        </label>
      ))}
    </fieldset>
  );
}

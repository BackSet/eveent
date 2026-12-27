import { useState, useEffect, useCallback, useMemo } from "react";
import api from "@/services/api";
import { getApiErrorMessage } from "@/lib/constants";
import { logError } from "@/lib/utils";
import { getPermissionModuleId, PermissionModuleId, PERMISSION_MODULES } from "@/lib/iconography";
import { validateRequiredTrim } from "@/lib/formValidation";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { CampoTexto } from "@/components/crear/campos";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { FormModal } from "@/components/ui/form-modal";
import { Input } from "@/components/ui/input";
import { MenuAcciones } from "@/components/ui/menu-acciones";
import { PageHeader } from "@/components/ui/page-header";
import { RolesGridSkeleton } from "@/components/ui/page-skeletons";
import { useToast } from "@/components/ui/toast";

interface Permiso {
  id: number;
  clave: string;
  descripcion: string;
}

interface Rol {
  id: number;
  nombre: string;
  permisos: string[];
}

interface RolFormData {
  nombre: string;
  permisoIds: number[];
}

const PROTECTED_ROLES = ["SuperAdmin", "Organizador", "Jugador"];

export default function RolesPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const [roles, setRoles] = useState<Rol[]>([]);
  const [permisos, setPermisos] = useState<Permiso[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingRol, setEditingRol] = useState<Rol | null>(null);
  const [formData, setFormData] = useState<RolFormData>({ nombre: "", permisoIds: [] });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const groupedPermisos = useMemo(() => {
    const groups = new Map<PermissionModuleId, Permiso[]>();
    for (const id of Object.values(PermissionModuleId)) {
      groups.set(id, []);
    }
    permisos.forEach((p) => {
      const moduleId = getPermissionModuleId(p.clave);
      groups.get(moduleId)!.push(p);
    });
    return Array.from(groups.entries()).filter(([, items]) => items.length > 0);
  }, [permisos]);

  const fetchData = useCallback(async () => {
    try {
      const [rolesRes, permisosRes] = await Promise.all([
        api.get("/api/roles"),
        api.get("/api/roles/permisos"),
      ]);
      setRoles(rolesRes.data);
      setPermisos(permisosRes.data);
    } catch (err) {
      logError("Error al cargar datos", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, []);

  const openDialog = (rol?: Rol) => {
    if (rol) {
      setEditingRol(rol);
      setFormData({
        nombre: rol.nombre,
        permisoIds: rol.permisos
          .map(p => permisos.find(perm => perm.clave === p)?.id)
          .filter(Boolean) as number[],
      });
    } else {
      setEditingRol(null);
      setFormData({ nombre: "", permisoIds: [] });
    }
    setError("");
    setDialogOpen(true);
  };

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const nameErr = validateRequiredTrim(formData.nombre, "El nombre del rol");
    if (nameErr) {
      setError(nameErr);
      return;
    }
    setSaving(true);
    setError("");
    try {
      if (editingRol) {
        await api.put(`/api/roles/${editingRol.id}`, formData);
        toast.success("Rol guardado", formData.nombre);
      } else {
        await api.post("/api/roles", formData);
        toast.success("Rol creado", formData.nombre);
      }
      setDialogOpen(false);
      fetchData();
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err) || "Error al guardar rol";
      setError(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number, nombre: string) => {
    const ok = await confirm({
      title: `Eliminar el rol ${nombre}`,
      description: "Quienes lo tienen pierden sus permisos. No se puede recuperar.",
      confirmLabel: "Eliminar rol",
      variant: "danger",
    });
    if (!ok) return;
    try {
      await api.delete(`/api/roles/${id}`);
      toast.success("Rol eliminado", nombre);
      fetchData();
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err) || "Error al eliminar rol";
      toast.error("No se pudo eliminar", msg);
    }
  };

  const togglePermiso = (permisoId: number) => {
    setFormData(prev => ({
      ...prev,
      permisoIds: prev.permisoIds.includes(permisoId)
        ? prev.permisoIds.filter(id => id !== permisoId)
        : [...prev.permisoIds, permisoId],
    }));
  };

  return (
    <div className="page-shell space-y-6">
      <PageHeader
        title="Roles"
        description="Cada rol junta permisos. Lo asignas a una persona y puede hacer todo eso."
        actions={
          <Button onClick={() => openDialog()}>
            <Plus aria-hidden /> Crear rol
          </Button>
        }
      />

      {loading ? (
        <RolesGridSkeleton />
      ) : roles.length === 0 ? (
        <EmptyState title="Todavía no hay roles" description="Crea uno para dar los mismos permisos a varias personas." />
      ) : (
        <ul className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
          {roles.map((rol) => {
            const modulos = groupedPermisos
              .map(([id, items]) => ({ id, total: items.length, n: items.filter((p) => rol.permisos.includes(p.clave)).length }))
              .filter((m) => m.n > 0);
            const fijo = PROTECTED_ROLES.includes(rol.nombre);
            return (
              <li key={rol.id} className="rounded-lg border border-border bg-card p-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="titulo-seccion min-w-0 break-words">{rol.nombre}</h2>
                  <MenuAcciones
                    label={`Opciones de ${rol.nombre}`}
                    acciones={[
                      { label: "Editar permisos", icon: Pencil, onSelect: () => openDialog(rol) },
                      !fijo && { label: "Eliminar rol", icon: Trash2, onSelect: () => handleDelete(rol.id, rol.nombre), peligro: true },
                    ]}
                  />
                </div>
                {modulos.length === 0 ? (
                  <p className="mt-2 text-sm text-muted-foreground">Sin permisos.</p>
                ) : (
                  <ul className="mt-3 space-y-2 text-sm">
                    {modulos.map((m) => {
                      const { icon: Icon, label } = PERMISSION_MODULES[m.id];
                      return (
                        <li key={m.id} className="flex items-center gap-2">
                          <Icon size={18} className="shrink-0 text-muted-foreground" aria-hidden />
                          <span className="min-w-0 flex-1">{label}</span>
                          <span className="text-muted-foreground">{m.n === m.total ? "Todo" : `${m.n} de ${m.total}`}</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {fijo && <p className="mt-3 border-t border-border pt-3 text-sm text-muted-foreground">Viene con la app; no se puede eliminar.</p>}
              </li>
            );
          })}
        </ul>
      )}

      <FormModal
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title={editingRol ? `Editar ${editingRol.nombre}` : "Crear rol"}
        onSubmit={handleSave}
        submitLabel={editingRol ? "Guardar" : "Crear rol"}
        loading={saving}
        disabled={!formData.nombre.trim()}
        error={error}
      >
        {!(editingRol && PROTECTED_ROLES.includes(editingRol.nombre)) && (
          <CampoTexto id="rol-nombre" label="Nombre">
            <Input
              id="rol-nombre"
              value={formData.nombre}
              onChange={(e) => setFormData({ ...formData, nombre: e.target.value })}
              placeholder="Entrenador"
            />
          </CampoTexto>
        )}
        {groupedPermisos.map(([moduleId, items]) => {
          const ids = items.map((p) => p.id);
          const todos = ids.every((id) => formData.permisoIds.includes(id));
          return (
            <fieldset key={moduleId} className="border-t border-border pt-3">
              <legend className="sr-only">{PERMISSION_MODULES[moduleId].label}</legend>
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold" aria-hidden>
                  {PERMISSION_MODULES[moduleId].label}
                </p>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setFormData((prev) => {
                      const resto = prev.permisoIds.filter((id) => !ids.includes(id));
                      return { ...prev, permisoIds: todos ? resto : [...resto, ...ids] };
                    })
                  }
                >
                  {todos ? "Quitar todos" : "Marcar todos"}
                </Button>
              </div>
              {items.map((p) => (
                <label key={p.id} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm sm:min-h-9">
                  <Checkbox checked={formData.permisoIds.includes(p.id)} onCheckedChange={() => togglePermiso(p.id)} />
                  {p.descripcion || p.clave}
                </label>
              ))}
            </fieldset>
          );
        })}
      </FormModal>
    </div>
  );
}

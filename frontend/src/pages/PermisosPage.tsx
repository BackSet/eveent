import { useState, useEffect, useMemo } from "react";
import api from "@/services/api";
import { getApiErrorMessage } from "@/lib/constants";
import { logError } from "@/lib/utils";
import { getPermissionModuleId, PermissionModuleId, PERMISSION_MODULES } from "@/lib/iconography";
import { validateRequiredTrim } from "@/lib/formValidation";
import { useAuth } from "@/hooks/useAuth";
import { Pencil } from "lucide-react";
import { CampoTexto } from "@/components/crear/campos";
import { Buscador } from "@/components/ui/buscador";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FormModal } from "@/components/ui/form-modal";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { InlineListSkeleton } from "@/components/ui/page-skeletons";
import { useToast } from "@/components/ui/toast";

interface Permiso {
  id: number;
  clave: string;
  descripcion: string;
}

const MODULO_ORDER: PermissionModuleId[] = [
  PermissionModuleId.CONVOCATORIAS,
  PermissionModuleId.GRUPOS,
  PermissionModuleId.DEPORTES,
  PermissionModuleId.USUARIOS,
  PermissionModuleId.ROLES,
  PermissionModuleId.OTROS,
];

export default function PermisosPage() {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const canEdit = hasPermission("gestionar_roles");

  const [permisos, setPermisos] = useState<Permiso[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingPermiso, setEditingPermiso] = useState<Permiso | null>(null);
  const [descripcion, setDescripcion] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");

  const fetchPermisos = async () => {
    try {
      const { data } = await api.get("/api/roles/permisos");
      setPermisos(data);
    } catch (err) {
      logError("Error al cargar permisos", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPermisos();
  }, []);

  const openEditDialog = (permiso: Permiso) => {
    setEditingPermiso(permiso);
    setDescripcion(permiso.descripcion);
    setError("");
    setDialogOpen(true);
  };

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!editingPermiso) return;

    const descErr = validateRequiredTrim(descripcion, "El nombre");
    if (descErr) {
      setError(descErr);
      return;
    }
    setSaving(true);
    setError("");
    try {
      await api.put(`/api/permisos/${editingPermiso.id}`, { descripcion: descripcion.trim() });
      toast.success("Nombre guardado", descripcion.trim());
      setDialogOpen(false);
      fetchPermisos();
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err) || "No se pudo guardar el nombre del permiso.";
      setError(msg);
    } finally {
      setSaving(false);
    }
  };

  const filteredPermisos = useMemo(
    () =>
      permisos.filter(
        (permiso) =>
          permiso.clave.toLowerCase().includes(searchTerm.toLowerCase()) ||
          permiso.descripcion.toLowerCase().includes(searchTerm.toLowerCase())
      ),
    [permisos, searchTerm]
  );

  const groupedPermisos = useMemo(() => {
    const groups = new Map<PermissionModuleId, Permiso[]>();
    for (const id of MODULO_ORDER) {
      groups.set(id, []);
    }
    filteredPermisos.forEach((permiso) => {
      const moduleId = getPermissionModuleId(permiso.clave);
      groups.get(moduleId)!.push(permiso);
    });
    return groups;
  }, [filteredPermisos]);

  return (
    <div className="page-shell page-shell--narrow space-y-6">
      <PageHeader
        title="Permisos"
        description={canEdit ? "Lo que cada rol puede permitir. Aquí cambias solo cómo se llama." : "Lo que cada rol puede permitir."}
      />

      <Buscador label="Buscar permisos" placeholder="Nombre del permiso" value={searchTerm} onChange={setSearchTerm} className="sm:max-w-xs" />

      {loading ? (
        <InlineListSkeleton rows={8} />
      ) : filteredPermisos.length === 0 ? (
        <EmptyState title={searchTerm ? "Nada con ese nombre" : "No hay permisos cargados"} />
      ) : (
        MODULO_ORDER.map((moduleId) => {
          const items = groupedPermisos.get(moduleId) ?? [];
          if (items.length === 0) return null;
          const { icon: Icon, label } = PERMISSION_MODULES[moduleId];
          return (
            <section key={moduleId} aria-labelledby={`modulo-${moduleId}`} className="space-y-2">
              <h2 id={`modulo-${moduleId}`} className="flex items-center gap-2 font-semibold">
                <Icon size={18} className="text-muted-foreground" aria-hidden /> {label}
              </h2>
              <ul className="divide-y divide-border rounded-lg border border-border bg-card">
                {items.map((p) => (
                  <li key={p.id} className="flex min-h-14 items-center gap-3 py-2 pl-4 pr-2">
                    <div className="min-w-0 flex-1">
                      <p className="break-words">{p.descripcion}</p>
                      <p className="break-all font-mono text-xs text-muted-foreground">{p.clave}</p>
                    </div>
                    {canEdit && (
                      <Button variant="ghost" size="icon" aria-label={`Cambiar el nombre de ${p.descripcion}`} onClick={() => openEditDialog(p)}>
                        <Pencil aria-hidden />
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      )}

      <FormModal
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title="Cambiar nombre del permiso"
        description={editingPermiso?.clave}
        onSubmit={handleSave}
        loading={saving}
        disabled={!descripcion.trim()}
        error={error}
      >
        <CampoTexto id="descripcion" label="Nombre">
          <Input id="descripcion" value={descripcion} onChange={(e) => setDescripcion(e.target.value)} required />
        </CampoTexto>
      </FormModal>
    </div>
  );
}

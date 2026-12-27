import { Skeleton, SkeletonPage } from "@/components/ui/skeleton";

const veces = (n: number) => Array.from({ length: n }, (_, i) => i);

/** Filas de personas, permisos o posiciones. */
export function InlineListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="divide-y divide-border rounded-lg border border-border bg-card" aria-busy="true" aria-label="Cargando lista">
      {veces(rows).map((i) => (
        <div key={i} className="flex h-16 items-center gap-3 px-4">
          <Skeleton className="size-9 shrink-0 rounded-full" />
          <Skeleton className="h-4 w-full max-w-52" />
        </div>
      ))}
    </div>
  );
}

/** Selector a la izquierda y lista a la derecha (grupos, deportes). */
export function MasterDetailSkeleton() {
  return (
    <div className="grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-6">
      <div className="flex gap-2 overflow-hidden lg:flex-col">
        {veces(3).map((i) => (
          <Skeleton key={i} className="h-16 w-40 shrink-0 rounded-lg lg:w-full" />
        ))}
      </div>
      <div className="space-y-4">
        <Skeleton className="h-7 w-48" />
        <InlineListSkeleton rows={5} />
      </div>
    </div>
  );
}

export function PartidosSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" aria-hidden>
      {veces(count).map((i) => (
        <div key={i} className="space-y-4 rounded-lg border border-border bg-card p-4">
          <div className="flex gap-4">
            <Skeleton className="h-12 w-16" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-5 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          </div>
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-11 w-full" />
        </div>
      ))}
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <SkeletonPage label="Cargando tus partidos">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-72 w-full md:h-56" />
      <PartidosSkeleton count={3} />
    </SkeletonPage>
  );
}

export function ConvocatoriaDetailSkeleton() {
  return (
    <SkeletonPage label="Cargando el partido">
      <Skeleton className="h-72 w-full rounded-lg md:h-60" />
      <Skeleton className="h-11 w-full max-w-md" />
      <InlineListSkeleton rows={6} />
    </SkeletonPage>
  );
}

export function FormPageSkeleton() {
  return (
    <SkeletonPage label="Cargando formulario">
      <Skeleton className="h-8 w-56" />
      {veces(4).map((i) => (
        <div key={i} className="space-y-3">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-11 w-full" />
        </div>
      ))}
    </SkeletonPage>
  );
}

export function SimplePageSkeleton() {
  return (
    <SkeletonPage className="min-h-[50vh]" label="Cargando página">
      <Skeleton className="h-8 w-48" />
      <InlineListSkeleton rows={4} />
    </SkeletonPage>
  );
}

export function RolesGridSkeleton() {
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Cargando roles">
      {veces(3).map((i) => (
        <Skeleton key={i} className="h-56 rounded-lg" />
      ))}
    </div>
  );
}

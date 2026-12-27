import { cn } from "@/lib/utils";

export type PlayerIdentityVariant = "compact" | "lineup" | "card" | "list" | "profile" | "chip";

export interface PlayerIdentityProps {
  nombre?: string | null;
  username?: string | null;
  nombreExterno?: string | null;
  invitadoPorNombre?: string | null;
  /** Dato extra en la segunda línea: correo, posición… */
  detalle?: string | null;
  variant?: PlayerIdentityVariant;
  /** @deprecated Usa variant="compact" */
  size?: "sm" | "md";
  /** @deprecated Usa variant="profile" */
  layout?: "inline" | "stacked";
  className?: string;
}

interface ResolvedIdentity {
  username?: string;
  guestLabel?: string;
  fullName?: string;
  invitedBy?: string;
  fallbackLabel: string;
}

function resolveIdentity(props: PlayerIdentityProps): ResolvedIdentity {
  const { nombre, username, nombreExterno, invitadoPorNombre } = props;
  const cleanUsername = username?.trim().replace(/^@/, "");
  const cleanNombre = nombre?.trim();
  const cleanExterno = nombreExterno?.trim();
  const cleanInvitador = invitadoPorNombre?.trim();

  if (cleanUsername) {
    const fullName =
      cleanNombre && cleanNombre.toLowerCase() !== cleanUsername.toLowerCase()
        ? cleanNombre
        : cleanExterno && cleanExterno !== cleanUsername
          ? cleanExterno
          : undefined;

    return {
      username: cleanUsername,
      fullName,
      invitedBy: cleanInvitador || undefined,
      fallbackLabel: cleanNombre || cleanExterno || cleanUsername,
    };
  }

  if (cleanExterno) {
    return {
      guestLabel: cleanExterno,
      fullName:
        cleanNombre && cleanNombre.toLowerCase() !== cleanExterno.toLowerCase()
          ? cleanNombre
          : undefined,
      invitedBy: cleanInvitador || undefined,
      fallbackLabel: cleanExterno,
    };
  }

  if (cleanNombre) {
    return {
      fullName: cleanNombre,
      invitedBy: cleanInvitador || undefined,
      fallbackLabel: cleanNombre,
    };
  }

  return { fallbackLabel: "Sin identificar" };
}

function resolveVariant(props: PlayerIdentityProps): PlayerIdentityVariant {
  if (props.variant) return props.variant;
  if (props.layout === "stacked") return "profile";
  if (props.size === "md") return "lineup";
  return "compact";
}

function initials(label: string): string {
  const words = label.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return ((words[0]?.[0] ?? "?") + (words[1]?.[0] ?? "")).toUpperCase();
}

/** Círculo con iniciales; punteado si es un invitado sin cuenta. */
export function PlayerAvatar({
  nombre,
  username,
  invitado,
  className,
}: {
  nombre?: string | null;
  username?: string | null;
  invitado?: boolean;
  className?: string;
}) {
  return (
    <span className={cn("player-avatar", invitado && "player-avatar--invitado", className)} aria-hidden>
      {initials(nombre?.trim() || username?.trim() || "?")}
    </span>
  );
}

/** Quién es una persona: nombre primero; @usuario y quién la invitó, debajo. */
export function PlayerIdentity({ detalle, className, ...props }: PlayerIdentityProps) {
  const variant = resolveVariant(props);
  const data = resolveIdentity(props);
  const invitado = !!data.guestLabel;
  const name = data.fullName ?? data.guestLabel ?? data.fallbackLabel;
  const meta = [
    data.username && data.username !== name && `@${data.username}`,
    invitado && !data.invitedBy && "Invitado",
    data.invitedBy && `Invitado por ${data.invitedBy}`,
    detalle,
  ].filter(Boolean);

  return (
    <div className={cn("player-identity", `player-identity--${variant}`, className)}>
      <PlayerAvatar nombre={name} username={data.username} invitado={invitado} />
      <div className="player-identity-text">
        <span className="player-identity-name">{name}</span>
        {meta.length > 0 && <span className="player-identity-meta">{meta.join(" · ")}</span>}
      </div>
    </div>
  );
}

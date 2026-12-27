import { APP_NAME } from "@/lib/brand";

const siteUrl = (import.meta.env.VITE_SITE_URL || "http://localhost:5173").replace(/\/$/, "");

export const seoDefaults = {
  siteName: APP_NAME,
  description:
    import.meta.env.VITE_APP_DESCRIPTION ||
    "Convoca el partido, mira quién va y arma los equipos en un solo lugar.",
  siteUrl,
  imageUrl: `${siteUrl}/og-image.png`,
} as const;

export function buildPageTitle(pageTitle?: string): string {
  if (!pageTitle?.trim()) return `${seoDefaults.siteName} · Partidos sin perseguir a nadie`;
  return `${pageTitle.trim()} · ${seoDefaults.siteName}`;
}

export function buildCanonicalUrl(path = "/"): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${seoDefaults.siteUrl}${normalized}`;
}

function resolveApiBaseUrl(raw: string): string {
  const url = (raw || "").trim().replace(/\/$/, "");
  if (
    typeof window !== "undefined" &&
    window.location.protocol === "https:" &&
    url.startsWith("http://")
  ) {
    return url.replace(/^http:\/\//, "https://");
  }
  return url;
}

const baseURL = resolveApiBaseUrl(import.meta.env.VITE_API_URL || "");

let authToken: string | null = localStorage.getItem("token");
let onUnauthorized: (() => void) | null = null;

export function setOnUnauthorized(cb: () => void) {
  onUnauthorized = cb;
}

function isPublicAuthPath(url: string): boolean {
  const path = url.startsWith("http") ? new URL(url).pathname : url;
  return path.startsWith("/api/auth/");
}

function buildHeaders(url: string, extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...extra,
  };
  if (authToken && !isPublicAuthPath(url)) {
    headers["Authorization"] = `Bearer ${authToken}`;
  }
  return headers;
}

async function request<T = any>(
  method: string,
  url: string,
  body?: unknown,
  signal?: AbortSignal
): Promise<{ data: T }> {
  const fullUrl = url.startsWith("http") ? url : `${baseURL}${url}`;
  const res = await fetch(fullUrl, {
    method,
    headers: buildHeaders(fullUrl),
    body: body ? JSON.stringify(body) : undefined,
    signal,
  });

  // En login/registro un 401 significa credenciales inválidas, no sesión expirada.
  if (res.status === 401 && !isPublicAuthPath(fullUrl)) {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    onUnauthorized?.();
    throw new Error("Unauthorized");
  }

  if (!res.ok) {
    const errorBody = await res.json().catch(() => ({}));
    const err = new Error(
      errorBody.message || `HTTP ${res.status}`
    ) as Error & { response?: { status: number; data?: unknown } };
    err.response = { status: res.status, data: errorBody };
    throw err;
  }

  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  return { data };
}

const api = {
  get: <T = any>(url: string, signal?: AbortSignal) =>
    request<T>("GET", url, undefined, signal),
  post: <T = any>(url: string, body?: unknown) =>
    request<T>("POST", url, body),
  put: <T = any>(url: string, body?: unknown) =>
    request<T>("PUT", url, body),
  patch: <T = any>(url: string, body?: unknown) =>
    request<T>("PATCH", url, body),
  delete: <T = any>(url: string) => request<T>("DELETE", url),
  setToken: (token: string | null) => {
    authToken = token;
  },
  getToken: () => authToken,
};

export default api;

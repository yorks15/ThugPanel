const API_BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8080").replace(/\/+$/, "");
const CSRF_STORAGE_KEY = "thugpanel.csrf_token";
const LOCAL_ROLE_STORAGE_KEY = "thugpanel.local_dev_role";
export type LocalDevRole = "admin" | "client";

export function getLocalDevRole(): LocalDevRole | null {
  if (typeof window === "undefined") return null;
  const role = window.localStorage.getItem(LOCAL_ROLE_STORAGE_KEY);
  return role === "admin" || role === "client" ? role : null;
}

export function setLocalDevRole(role: LocalDevRole | null) {
  if (typeof window === "undefined") return;
  if (role) window.localStorage.setItem(LOCAL_ROLE_STORAGE_KEY, role);
  else window.localStorage.removeItem(LOCAL_ROLE_STORAGE_KEY);
}

type APIErrorBody = {
  code: string;
  message: string;
  fields?: Record<string, string>;
};

type APIEnvelope<T> = {
  success: boolean;
  data: T;
  error: APIErrorBody | null;
};

type AuthData = { csrf_token?: string };

export class APIError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly status: number,
    public readonly fields?: Record<string, string>,
  ) {
    super(message);
    this.name = "APIError";
  }
}

let refreshInFlight: Promise<boolean> | null = null;

function getCSRFToken(): string | null {
  if (typeof window === "undefined") return null;

  const saved = window.localStorage.getItem(CSRF_STORAGE_KEY);
  if (saved) return saved;

  // Fallback berguna saat lokal; di production cookie API mungkin beda host.
  const csrfCookie = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("csrf_token="));
  return csrfCookie ? decodeURIComponent(csrfCookie.slice("csrf_token=".length)) : null;
}

function saveCSRFToken(token: string | undefined) {
  if (typeof window === "undefined" || !token) return;
  window.localStorage.setItem(CSRF_STORAGE_KEY, token);
}

function clearCSRFToken() {
  if (typeof window !== "undefined") window.localStorage.removeItem(CSRF_STORAGE_KEY);
}

async function refreshSession(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = sendRequest<AuthData>("/api/auth/refresh", { method: "POST" }, false)
      .then(() => true)
      .catch(() => {
        clearCSRFToken();
        return false;
      })
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

async function sendRequest<T>(path: string, init: RequestInit, retryAuth: boolean): Promise<T> {
  const method = (init.method || "GET").toUpperCase();
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  const localRole = getLocalDevRole();
  if (localRole) headers.set("X-Local-Dev-Role", localRole);

  const hasBody = init.body !== undefined && init.body !== null;
  if (hasBody && !(typeof FormData !== "undefined" && init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
    const csrfToken = getCSRFToken();
    if (csrfToken) headers.set("X-CSRF-Token", csrfToken);
  }

  const response = await fetch(`${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`, {
    ...init,
    method,
    headers,
    credentials: init.credentials ?? "include",
  });

  const envelope = (await response.json().catch(() => null)) as APIEnvelope<T> | null;
  if (!response.ok || !envelope?.success) {
    const bodyError = envelope?.error;
    const error = new APIError(
      bodyError?.message || "Terjadi kesalahan saat menghubungi server",
      bodyError?.code || "HTTP_ERROR",
      response.status,
      bodyError?.fields,
    );

    const isAuthRoute = path.includes("/api/auth/login") || path.includes("/api/auth/refresh") || path.includes("/api/auth/logout");
    const canRefresh = error.code === "TOKEN_INVALID" || error.code === "UNAUTHENTICATED";
    if (retryAuth && !isAuthRoute && init.credentials !== "omit" && canRefresh && await refreshSession()) {
      return sendRequest<T>(path, init, false);
    }
    throw error;
  }

  if (path.includes("/api/auth/login") || path.includes("/api/auth/refresh")) {
    saveCSRFToken((envelope.data as AuthData | null)?.csrf_token);
  }
  if (path.includes("/api/auth/logout")) clearCSRFToken();

  return envelope.data;
}

/** Request ke API; default memakai cookie. Gunakan credentials: "omit" untuk POST publik. */
export function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  return sendRequest<T>(path, init, true);
}

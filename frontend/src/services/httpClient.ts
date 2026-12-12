import type { AuthSessionResponse, ErrorResponse } from "@/types/api.types";

export class HttpClientError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: ErrorResponse["details"];
  public readonly path?: string;

  constructor(payload: ErrorResponse) {
    super(payload.message);
    this.name = "HttpClientError";
    this.statusCode = payload.statusCode;
    this.code = payload.code;
    this.details = payload.details;
    this.path = payload.path;
  }
}

export type QueryParams = Record<string, string | number | boolean | undefined | null>;

export interface RequestOptions {
  query?: QueryParams;
  headers?: Record<string, string>;
  token?: string | null;
  signal?: AbortSignal;
  skipAuthRefresh?: boolean;
}

export const AUTH_TOKEN_STORAGE_KEY = "trentoviva_access_token";
export const REFRESH_TOKEN_STORAGE_KEY = "trentoviva_refresh_token";
export const AUTH_USER_STORAGE_KEY = "trentoviva_auth_user";

function getStoredToken(): string | null {
  try {
    return window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    return null;
  }
}

function getStoredRefreshToken(): string | null {
  try {
    return window.localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function clearStoredSession(): void {
  try {
    window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    window.localStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY);
    window.localStorage.removeItem(AUTH_USER_STORAGE_KEY);
  } catch {
    // Ignore storage quota / private mode restrictions
  }
}

export function resolveApiUrl(path: string, query?: QueryParams): string {
  const baseUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "";
  const fullPath = path.startsWith("http://") || path.startsWith("https://") ? path : `${baseUrl}${path}`;

  if (!query) {
    return fullPath;
  }

  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== "") {
      searchParams.set(key, String(value));
    }
  }

  const qs = searchParams.toString();
  return qs ? `${fullPath}?${qs}` : fullPath;
}

let inFlightRefresh: Promise<string | null> | null = null;

async function tryRefreshAccessToken(): Promise<string | null> {
  if (inFlightRefresh) {
    return inFlightRefresh;
  }

  const refreshToken = getStoredRefreshToken();
  if (!refreshToken) {
    return null;
  }

  inFlightRefresh = (async () => {
    try {
      const response = await fetch(resolveApiUrl("/api/v1/auth/refresh"), {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ refreshToken })
      });
      if (!response.ok) {
        clearStoredSession();
        return null;
      }
      const session = (await response.json()) as AuthSessionResponse;
      window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, session.accessToken);
      window.localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, session.refreshToken);
      window.localStorage.setItem(AUTH_USER_STORAGE_KEY, JSON.stringify(session.user));
      return session.accessToken;
    } catch {
      return null;
    } finally {
      inFlightRefresh = null;
    }
  })();

  return inFlightRefresh;
}

async function request<T>(
  method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
  path: string,
  body?: unknown,
  options: RequestOptions = {}
): Promise<T> {
  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
  const token = options.token !== undefined ? options.token : getStoredToken();
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(body !== undefined && !isFormData ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers ?? {})
  };

  let response: Response;
  try {
    response = await fetch(resolveApiUrl(path, options.query), {
      method,
      headers,
      ...(options.signal ? { signal: options.signal } : {}),
      ...(body !== undefined
        ? { body: isFormData ? (body as FormData) : JSON.stringify(body) }
        : {})
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    throw new HttpClientError({
      statusCode: 0,
      code: "NETWORK_ERROR",
      message: "Impossibile contattare il server Trento Viva. Verifica la connessione.",
      timestamp: new Date().toISOString(),
      path
    });
  }

  if (
    response.status === 401 &&
    !options.skipAuthRefresh &&
    !path.startsWith("/api/v1/auth/")
  ) {
    const refreshedToken = await tryRefreshAccessToken();
    if (refreshedToken) {
      return request<T>(method, path, body, {
        ...options,
        token: refreshedToken,
        skipAuthRefresh: true
      });
    }
  }

  if (response.status === 204) {
    return undefined as T;
  }

  let parsedBody: unknown = null;
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    parsedBody = await response.json();
  }

  if (!response.ok) {
    if (
      parsedBody &&
      typeof parsedBody === "object" &&
      "code" in parsedBody &&
      "message" in parsedBody
    ) {
      throw new HttpClientError(parsedBody as ErrorResponse);
    }

    throw new HttpClientError({
      statusCode: response.status,
      code: "HTTP_ERROR",
      message: `Errore HTTP ${response.status}`,
      timestamp: new Date().toISOString(),
      path
    });
  }

  return parsedBody as T;
}

async function downloadProtectedBlob(path: string, options: RequestOptions = {}): Promise<Blob> {
  const token = options.token !== undefined ? options.token : getStoredToken();
  const response = await fetch(resolveApiUrl(path, options.query), {
    method: "GET",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers ?? {})
    }
  });

  if (response.status === 401 && !options.skipAuthRefresh) {
    const refreshedToken = await tryRefreshAccessToken();
    if (refreshedToken) {
      return downloadProtectedBlob(path, {
        ...options,
        token: refreshedToken,
        skipAuthRefresh: true
      });
    }
  }

  if (!response.ok) {
    throw new HttpClientError({
      statusCode: response.status,
      code: "DOWNLOAD_ERROR",
      message: `Impossibile scaricare il documento (HTTP ${response.status})`,
      timestamp: new Date().toISOString(),
      path
    });
  }

  return response.blob();
}

export const httpClient = {
  get<T>(path: string, options?: RequestOptions): Promise<T> {
    return request<T>("GET", path, undefined, options);
  },
  post<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return request<T>("POST", path, body, options);
  },
  postFormData<T>(path: string, formData: FormData, options?: RequestOptions): Promise<T> {
    return request<T>("POST", path, formData, options);
  },
  patch<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return request<T>("PATCH", path, body, options);
  },
  put<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return request<T>("PUT", path, body, options);
  },
  delete<T>(path: string, options?: RequestOptions): Promise<T> {
    return request<T>("DELETE", path, undefined, options);
  },
  downloadBlob(path: string, options?: RequestOptions): Promise<Blob> {
    return downloadProtectedBlob(path, options);
  }
};

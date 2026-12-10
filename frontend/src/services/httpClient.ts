import type { ErrorResponse } from "@/types/api.types";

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
}

const AUTH_TOKEN_STORAGE_KEY = "trentoviva_access_token";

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

function buildUrl(path: string, query?: QueryParams): string {
  const baseUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "";
  const fullPath = `${baseUrl}${path}`;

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

async function request<T>(
  method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
  path: string,
  body?: unknown,
  options: RequestOptions = {}
): Promise<T> {
  const token = options.token !== undefined ? options.token : getStoredToken();
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers ?? {})
  };

  let response: Response;
  try {
    response = await fetch(buildUrl(path, options.query), {
      method,
      headers,
      ...(options.signal ? { signal: options.signal } : {}),
      ...(body !== undefined ? { body: JSON.stringify(body) } : {})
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

export const httpClient = {
  get<T>(path: string, options?: RequestOptions): Promise<T> {
    return request<T>("GET", path, undefined, options);
  },
  post<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return request<T>("POST", path, body, options);
  },
  patch<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return request<T>("PATCH", path, body, options);
  },
  put<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return request<T>("PUT", path, body, options);
  },
  delete<T>(path: string, options?: RequestOptions): Promise<T> {
    return request<T>("DELETE", path, undefined, options);
  }
};


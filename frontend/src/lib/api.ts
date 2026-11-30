/** Centralised API client. Every request goes through `request`, which attaches the token and normalises errors. */
import type {
  AnalysisDetail, AnalysisPage, HeadlineMetrics, HistoryQuery, ModelInformation, Overview, Performance, Report, SourceType, TokenResponse, User,
} from "./types";

const BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? "/api/v1";
const TOKEN_KEY = "pi.token";
export const UNAUTHORIZED_EVENT = "pi:unauthorized";

export class ApiError extends Error {
  constructor(message: string, public status: number, public code?: string) {
    super(message);
    this.name = "ApiError";
  }
}

export const tokenStore = {
  get: (): string | null => {
    try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
  },
  set: (t: string) => { try { localStorage.setItem(TOKEN_KEY, t); } catch { /* storage blocked: session lasts until reload */ } },
  clear: () => { try { localStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ } },
};

function parseError(status: number, body: unknown): ApiError {
  const detail = (body as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string") return new ApiError(detail, status);
  if (Array.isArray(detail)) {
    // FastAPI validation errors: [{loc, msg}]
    const msg = detail.map((d: { loc?: unknown[]; msg?: string }) => {
      const field = Array.isArray(d.loc) ? String(d.loc[d.loc.length - 1]).replace(/_/g, " ") : "";
      return `${field ? field.charAt(0).toUpperCase() + field.slice(1) + ": " : ""}${(d.msg ?? "Invalid value").replace(/^Value error, /, "")}`;
    }).join(" ");
    return new ApiError(msg, status, "validation");
  }
  if (detail && typeof detail === "object") {
    const d = detail as { code?: string; message?: string };
    return new ApiError(d.message ?? "Request failed.", status, d.code);
  }
  if (status === 429) return new ApiError("Too many requests. Try again shortly.", status);
  return new ApiError(status >= 500 ? "The server could not complete the request." : "Request failed.", status);
}

interface Options { method?: string; json?: unknown; form?: FormData; blob?: boolean; auth?: boolean }

async function request<T>(path: string, opts: Options = {}): Promise<T> {
  const headers: Record<string, string> = {};
  const token = tokenStore.get();
  if (token && opts.auth !== false) headers.Authorization = `Bearer ${token}`;
  if (opts.json !== undefined) headers["Content-Type"] = "application/json";
  let res: Response;
  try {
    res = await fetch(BASE + path, { method: opts.method ?? "GET", headers, body: opts.form ?? (opts.json !== undefined ? JSON.stringify(opts.json) : undefined) });
  } catch {
    throw new ApiError("Cannot reach the server. Check that the API is running.", 0, "network");
  }
  if (res.status === 401 && token && opts.auth !== false) {
    tokenStore.clear();
    window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
  }
  if (!res.ok) {
    let body: unknown = null;
    try { body = await res.json(); } catch { /* non-JSON error body */ }
    throw parseError(res.status, body);
  }
  if (opts.blob) return (await res.blob()) as T;
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

function qs(params: object): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
}

export const api = {
  register: (body: { email: string; full_name: string; password: string; organisation?: string; job_title?: string }) =>
    request<TokenResponse>("/auth/register", { method: "POST", json: body, auth: false }),
  login: (body: { email: string; password: string }) => request<TokenResponse>("/auth/login", { method: "POST", json: body, auth: false }),
  me: () => request<User>("/auth/me"),
  updateMe: (body: Partial<Pick<User, "full_name" | "organisation" | "job_title">>) => request<User>("/auth/me", { method: "PATCH", json: body }),
  changePassword: (body: { current_password: string; new_password: string }) => request<void>("/auth/password", { method: "POST", json: body }),

  analyseText: (text: string, source_type: SourceType) => request<AnalysisDetail>("/analysis/text", { method: "POST", json: { text, source_type } }),
  analyseMeme: (image: File, caption: string) => {
    const form = new FormData();
    form.append("image", image);
    form.append("caption", caption);
    return request<AnalysisDetail>("/analysis/meme", { method: "POST", form });
  },
  history: (query: HistoryQuery) => request<AnalysisPage>(`/analysis/history${qs(query)}`),
  analysis: (id: number) => request<AnalysisDetail>(`/analysis/${id}`),
  analysisImage: (id: number) => request<Blob>(`/analysis/${id}/image`, { blob: true }),
  deleteAnalysis: (id: number) => request<void>(`/analysis/${id}`, { method: "DELETE" }),

  performance: () => request<Performance>("/models/performance"),
  information: () => request<ModelInformation>("/models/information"),
  summary: () => request<{ metrics: HeadlineMetrics | null }>("/models/summary", { auth: false }),

  reports: () => request<Report[]>("/reports"),
  generateReport: (body: { kind: "investigation" | "evaluation"; analysis_id?: number }) => request<Report>("/reports/generate", { method: "POST", json: body }),
  downloadReport: (id: number) => request<Blob>(`/reports/${id}/download`, { blob: true }),
  deleteReport: (id: number) => request<void>(`/reports/${id}`, { method: "DELETE" }),

  overview: () => request<Overview>("/dashboard/overview"),
};

/** Save a blob the user asked for (report download). */
export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "Something went wrong.";
}

export type Building = {
  id: number;
  name: string;
  category: string | null;
  description: string | null;
  latitude: number | null;
  longitude: number | null;
  mapX: number | null;
  mapY: number | null;
  accessible: boolean;
  accessibilityNotes: string | null;
  imageUrl: string | null;
};

export type Facility = {
  id: number;
  buildingId: number | null;
  name: string;
  category: "office" | "laboratory" | "facility" | "other";
  description: string | null;
  locationNote: string | null;
  accessible: boolean;
  accessibilityNotes: string | null;
  imageUrl: string | null;
};

export type Waypoint = {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  mapX: number;
  mapY: number;
};

export type Pathway = {
  id: number;
  fromType: "building" | "facility" | "waypoint";
  fromId: number;
  toType: "building" | "facility" | "waypoint";
  toId: number;
  description: string;
  accessible: boolean;
  status: "open" | "restricted" | "closed";
};

export type Announcement = {
  id: number;
  title: string;
  description: string;
  eventDate: string | null;
  important: boolean;
};

export type FaqEntry = { id: number; question: string; answer: string };
export type SystemSetting = { settingKey: string; settingValue: string | null; updatedAt: string | null };

export type MapCalibration = {
  id: number;
  ref1Lat: number; ref1Lon: number; ref1MapX: number; ref1MapY: number;
  ref2Lat: number; ref2Lon: number; ref2MapX: number; ref2MapY: number;
  ref3Lat: number; ref3Lon: number; ref3MapX: number; ref3MapY: number;
  updatedAt: string | null;
};

export type DailyActivity = { date: string; logins: number; searches: number };
export type AdminStats = {
  usersByRole: Record<string, number>;
  buildings: number;
  facilities: number;
  waypoints: number;
  pathways: number;
  announcements: number;
  faqs: number;
  dailyActivity: DailyActivity[];
};

export type ActivityLog = {
  id: number;
  userName: string | null;
  userIdentifier: string | null;
  roleAtTime: string;
  action: string;
  targetType: string | null;
  targetId: number | null;
  details: string | null;
  createdAt: string | null;
};

export type AdminLogs = {
  items: ActivityLog[];
  page: number;
  totalPages: number;
  totalItems: number;
};

export type LoginResponse = {
  token: string;
  userId: number;
  fullName: string;
  identifier: string;
  role: string;
};

export const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:8080").replace(/\/+$/, "");
export const AUTH_EVENT = "ucunav:unauthorized";

const TOKEN_KEY = "ucunav_admin_token";
const NAME_KEY = "ucunav_admin_name";

export function getAdminToken(): string | null {
  return sessionStorage.getItem(TOKEN_KEY);
}

export function setAdminSession(token: string, name: string): void {
  sessionStorage.setItem(TOKEN_KEY, token);
  sessionStorage.setItem(NAME_KEY, name);
}

export function clearAdminSession(): void {
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(NAME_KEY);
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}, includeToken = true): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  const isForm = typeof FormData !== "undefined" && init.body instanceof FormData;
  if (init.body != null && !isForm && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (includeToken) {
    const token = getAdminToken();
    if (!token) {
      clearAdminSession();
      window.dispatchEvent(new Event(AUTH_EVENT));
      throw new ApiError("Your admin session is missing. Sign in again.", 401);
    }
    headers.set("Authorization", "Bearer " + token);
  }

  let response: Response;
  try {
    response = await fetch(API_URL + path, { ...init, headers });
  } catch {
    throw new ApiError("Could not reach the backend. Check VITE_API_URL and that the server is running.", 0);
  }

  if (response.status === 401 && includeToken) {
    clearAdminSession();
    window.dispatchEvent(new Event(AUTH_EVENT));
  }

  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try { payload = JSON.parse(text); }
    catch { payload = text; }
  }
  if (!response.ok) {
    const body = payload && typeof payload === "object" ? payload as Record<string, unknown> : {};
    const message = typeof body.message === "string" ? body.message
      : typeof body.detail === "string" ? body.detail
      : typeof payload === "string" ? payload
      : "The request could not be completed.";
    throw new ApiError(message, response.status);
  }
  return payload as T;
}

export const api = {
  get: <T,>(path: string) => request<T>(path),
  post: <T,>(path: string, body: unknown) => request<T>(path, { method: "POST", body: JSON.stringify(body) }),
  put: <T,>(path: string, body: unknown) => request<T>(path, { method: "PUT", body: JSON.stringify(body) }),
  delete: (path: string) => request<void>(path, { method: "DELETE" }),
  login: async (identifier: string, password: string) => {
    const result = await request<LoginResponse>("/api/auth/login", { method: "POST", body: JSON.stringify({ identifier, password }) }, false);
    if (typeof result?.token !== "string" || !result.token.trim()) {
      throw new ApiError("The backend login response did not include an authentication token.", 502);
    }
    setAdminSession(result.token, result.fullName || result.identifier || "Administrator");
    return result;
  },
  requestPasswordReset: (email: string) =>
    request<{ message: string }>("/api/auth/admin/forgot-password", { method: "POST", body: JSON.stringify({ email }) }, false),
  resetPassword: (email: string, code: string, newPassword: string) =>
    request<{ message: string }>("/api/auth/admin/reset-password", { method: "POST", body: JSON.stringify({ email, code, newPassword }) }, false),
  upload: async (file: File) => {
    const data = new FormData();
    data.append("file", file);
    return request<{ url: string }>("/api/admin/uploads", { method: "POST", body: data });
  },
};

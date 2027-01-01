import { createRemoteJWKSet, jwtVerify } from "jose";

export interface Environment {
  APP_ORIGIN?: string;
  FIREBASE_PROJECT_ID?: string;
  SUPABASE_URL?: string;
  SUPABASE_SECRET_KEY?: string;
  GMAIL_CLIENT_ID?: string;
  GMAIL_CLIENT_SECRET?: string;
  GMAIL_TOKEN_KEY?: string;
}

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const firebaseKeys = createRemoteJWKSet(
  new URL(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com",
  ),
);
const firebaseProject = "parcel-os-chuen666666";

export async function requireOwner(
  request: Request,
  env: Environment,
): Promise<string> {
  const bearer = request.headers
    .get("authorization")
    ?.match(/^Bearer (\S+)$/i)?.[1];
  if (!bearer || bearer.length > 8192)
    throw new ApiError(401, "請先使用 Google 登入。");
  const project = env.FIREBASE_PROJECT_ID || firebaseProject;
  try {
    const { payload } = await jwtVerify(bearer, firebaseKeys, {
      algorithms: ["RS256"],
      issuer: "https://securetoken.google.com/" + project,
      audience: project,
      requiredClaims: ["sub", "iat", "exp", "auth_time"],
    });
    const now = Math.floor(Date.now() / 1000);
    const provider = payload.firebase as
      { sign_in_provider?: string } | undefined;
    if (
      !payload.sub ||
      payload.sub.length > 128 ||
      typeof payload.iat !== "number" ||
      typeof payload.auth_time !== "number" ||
      payload.iat > now + 30 ||
      payload.auth_time > now + 30 ||
      provider?.sign_in_provider !== "google.com"
    ) {
      throw new Error("Invalid Firebase claims");
    }
    return payload.sub;
  } catch {
    throw new ApiError(401, "登入已失效，請重新登入。");
  }
}

export function cloudEnabled(env: Environment): boolean {
  return Boolean(env.SUPABASE_URL && env.SUPABASE_SECRET_KEY);
}

export function gmailEnabled(env: Environment): boolean {
  return Boolean(
    cloudEnabled(env) &&
    env.GMAIL_CLIENT_ID &&
    env.GMAIL_CLIENT_SECRET &&
    env.GMAIL_TOKEN_KEY,
  );
}

export function appOrigin(env: Environment): string {
  return new URL(env.APP_ORIGIN || "https://parcel.chuen666666.com").origin;
}

export async function database<T>(
  env: Environment,
  path: string,
  {
    query = {},
    body,
    method = "GET",
    prefer = "",
  }: {
    query?: Record<string, string>;
    body?: unknown;
    method?: string;
    prefer?: string;
  } = {},
): Promise<T> {
  if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY)
    throw new ApiError(503, "雲端儲存尚未設定。");
  const url = new URL("/rest/v1/" + path, env.SUPABASE_URL);
  url.search = new URLSearchParams(query).toString();
  const headers = new Headers({
    apikey: env.SUPABASE_SECRET_KEY,
    "content-type": "application/json",
  });
  if (env.SUPABASE_SECRET_KEY.startsWith("eyJ")) {
    headers.set("authorization", "Bearer " + env.SUPABASE_SECRET_KEY);
  }
  if (prefer) headers.set("prefer", prefer);
  const response = await fetch(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (response.status === 409)
    throw new ApiError(409, "資料已更新，請重新確認後再試。");
  if (!response.ok) throw new ApiError(502, "雲端資料庫暫時無法使用。");
  return (response.status === 204 ? undefined : await response.json()) as T;
}

export const eq = (value: string): string => "eq." + value;

export function json(body: unknown, status = 200): Response {
  return Response.json(body, {
    status,
    headers: { "cache-control": "no-store" },
  });
}

export async function readJson(
  request: Request,
): Promise<Record<string, unknown>> {
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    throw new ApiError(415, "請使用 JSON 傳送資料。");
  }
  const reader = request.body?.getReader();
  const decoder = new TextDecoder();
  let length = 0;
  let text = "";
  if (!reader) throw new ApiError(400, "請提供資料。");
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > 12_000) {
        await reader.cancel();
        throw new ApiError(413, "資料過長。");
      }
      text += decoder.decode(value, { stream: true });
    }
    const result = JSON.parse(text + decoder.decode());
    if (!result || Array.isArray(result) || typeof result !== "object")
      throw new Error("Invalid object");
    return result;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, "資料格式錯誤。");
  }
}

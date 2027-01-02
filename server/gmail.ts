import { Parser } from "htmlparser2";
import {
  ApiError,
  appOrigin,
  database,
  eq,
  gmailEnabled,
  type Environment,
} from "./platform.ts";

const gmailScope = "https://www.googleapis.com/auth/gmail.readonly";
const cookieName = "parcel_gmail_oauth";
const apiBase = "https://gmail.googleapis.com/gmail/v1/users/me/";
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const merchants = [
  ["momo.com.tw", "momo"],
  ["shopee.tw", "蝦皮購物"],
  ["pchome.com.tw", "PChome"],
  ["books.com.tw", "博客來"],
] as const;
const querySubjects =
  /訂單成立|訂單確認|訂購成功|出貨|已寄出|到貨|到店|到達門市|取[件貨]|配送|已送達/;
const marketing = /補貨|到貨通知訂閱|促銷|折價券|折扣碼|優惠券|購物節|新品上市/;

type Connection = {
  owner_id: string;
  connection_id: string;
  encrypted_refresh_token: string;
  history_id: string | null;
  status: "connected" | "reauthorize";
  lease_id: string;
};
type Part = {
  mimeType?: string;
  filename?: string;
  body?: { data?: string };
  parts?: Part[];
};
type Message = {
  id: string;
  internalDate?: string;
  payload?: Part & { headers?: { name: string; value: string }[] };
};
type History = {
  history?: { id: string; messagesAdded?: { message: { id: string } }[] }[];
  historyId: string;
  nextPageToken?: string;
};
type MessageList = { messages?: { id: string }[] };

function bytesToBase64(bytes: Uint8Array<ArrayBuffer>): string {
  return btoa(String.fromCharCode(...bytes));
}

function base64ToBytes(text: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(
    atob(text.replace(/-/g, "+").replace(/_/g, "/")),
    (c) => c.charCodeAt(0),
  );
}

function base64Url(text: string): string {
  return text.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function digest(text: string): Promise<string> {
  return bytesToBase64(
    new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(text))),
  );
}

async function tokenKey(env: Environment): Promise<CryptoKey> {
  const raw = base64ToBytes(env.GMAIL_TOKEN_KEY ?? "");
  if (raw.length !== 32) throw new ApiError(503, "Gmail 憑證保護尚未設定。");
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
}

async function encryptToken(
  env: Environment,
  owner: string,
  token: string,
): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode(owner) },
    await tokenKey(env),
    encoder.encode(token),
  );
  return bytesToBase64(iv) + "." + bytesToBase64(new Uint8Array(encrypted));
}

async function decryptToken(
  env: Environment,
  connection: Connection,
): Promise<string> {
  const [iv, value] = connection.encrypted_refresh_token.split(".");
  const bytes = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: base64ToBytes(iv),
      additionalData: encoder.encode(connection.owner_id),
    },
    await tokenKey(env),
    base64ToBytes(value),
  );
  return decoder.decode(bytes);
}

function redirectUri(env: Environment): string {
  return appOrigin(env) + "/api/gmail/callback";
}

function oauthCookie(env: Environment, state: string, age: number): string {
  return (
    cookieName +
    "=" +
    state +
    "; Path=/api/gmail/callback; HttpOnly; SameSite=Lax; Max-Age=" +
    age +
    (appOrigin(env).startsWith("https:") ? "; Secure" : "")
  );
}

export async function beginGmail(
  env: Environment,
  owner: string,
): Promise<{ url: string; cookie: string }> {
  if (!gmailEnabled(env)) throw new ApiError(503, "Gmail 授權尚未設定。");
  await tokenKey(env);
  const state = base64Url(
    bytesToBase64(crypto.getRandomValues(new Uint8Array(32))),
  );
  const verifier = base64Url(
    bytesToBase64(crypto.getRandomValues(new Uint8Array(32))),
  );
  const expiresAt = new Date(Date.now() + 600_000).toISOString();
  await database(env, "parcel_gmail_oauth_states", {
    method: "DELETE",
    query: {
      owner_id: eq(owner),
      expires_at: "lt." + new Date().toISOString(),
    },
  });
  await database(env, "parcel_gmail_oauth_states", {
    method: "POST",
    body: {
      owner_id: owner,
      digest: await digest(state),
      expires_at: expiresAt,
    },
  });
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: env.GMAIL_CLIENT_ID!,
    redirect_uri: redirectUri(env),
    response_type: "code",
    scope: gmailScope,
    access_type: "offline",
    prompt: "consent",
    state,
    code_challenge_method: "S256",
    code_challenge: base64Url(await digest(verifier)),
  }).toString();
  return {
    url: url.toString(),
    cookie: oauthCookie(env, state + "." + verifier, 600),
  };
}

class ConsentExpired extends Error {}

async function exchangeToken(
  env: Environment,
  fields: Record<string, string>,
): Promise<{ access_token: string; refresh_token?: string; scope?: string }> {
  if (!env.GMAIL_CLIENT_ID || !env.GMAIL_CLIENT_SECRET)
    throw new ApiError(503, "Gmail 授權尚未設定。");
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id: env.GMAIL_CLIENT_ID,
      client_secret: env.GMAIL_CLIENT_SECRET,
      ...fields,
    }),
  });
  const payload = (await response.json()) as {
    access_token?: string;
    refresh_token?: string;
    scope?: string;
    error?: string;
  };
  if (payload.error === "invalid_grant") throw new ConsentExpired();
  if (!response.ok || !payload.access_token)
    throw new ApiError(502, "Google 授權服務暫時無法使用。");
  return { ...payload, access_token: payload.access_token };
}

export async function finishGmail(
  request: Request,
  env: Environment,
): Promise<Response> {
  let outcome = "failed";
  const query = new URL(request.url).searchParams;
  const state = query.get("state") ?? "";
  const code = query.get("code");
  const cookie = request.headers
    .get("cookie")
    ?.split(";")
    .map((item) => item.trim())
    .find((item) => item.startsWith(cookieName + "="))
    ?.slice(cookieName.length + 1);
  const [cookieState, verifier] = cookie?.split(".") ?? [];
  try {
    if (
      !gmailEnabled(env) ||
      !/^[A-Za-z0-9_-]{43}$/.test(state) ||
      state !== cookieState ||
      !/^[A-Za-z0-9_-]{43}$/.test(verifier ?? "")
    )
      throw new Error("Invalid state");
    const [auth] = await database<{ owner_id: string }[]>(
      env,
      "parcel_gmail_oauth_states",
      {
        method: "DELETE",
        prefer: "return=representation",
        query: {
          digest: eq(await digest(state)),
          expires_at: "gt." + new Date().toISOString(),
          select: "owner_id",
        },
      },
    );
    if (!auth) throw new Error("Expired state");
    if (!code || code.length > 2048) {
      outcome = "cancelled";
    } else {
      const token = await exchangeToken(env, {
        grant_type: "authorization_code",
        code,
        code_verifier: verifier,
        redirect_uri: redirectUri(env),
      });
      if (token.refresh_token && token.scope?.split(" ").includes(gmailScope)) {
        await database(env, "rpc/parcel_set_gmail_connection", {
          method: "POST",
          body: {
            p_owner: auth.owner_id,
            p_token: await encryptToken(
              env,
              auth.owner_id,
              token.refresh_token,
            ),
          },
        });
        outcome = "connected";
      }
    }
  } catch {
    outcome = "failed";
  }
  return new Response(null, {
    status: 303,
    headers: {
      location: appOrigin(env) + "/parcels/?gmail=" + outcome,
      "set-cookie": oauthCookie(env, "", 0),
      "cache-control": "no-store",
    },
  });
}

async function connectionFor(
  env: Environment,
  owner: string,
): Promise<Connection | undefined> {
  const [connection] = await database<Connection[]>(
    env,
    "parcel_gmail_connections",
    {
      query: { owner_id: eq(owner), limit: "1" },
    },
  );
  return connection;
}

export async function gmailStatus(env: Environment, owner: string) {
  const [connection] = await database<
    { status: string; last_synced_at: string | null }[]
  >(env, "parcel_gmail_connections", {
    query: { owner_id: eq(owner), select: "status,last_synced_at", limit: "1" },
  });
  const review = await database<
    {
      message_id: string;
      merchant: string;
      name: string;
      order_number: string;
      tracking_number: string;
      carrier: string;
      suggested_state: string;
      received_at: string;
    }[]
  >(env, "parcel_gmail_review", {
    query: {
      owner_id: eq(owner),
      review_status: eq("pending"),
      order: "received_at.desc,message_id.desc",
      limit: "30",
      select:
        "message_id,merchant,name,order_number,tracking_number,carrier,suggested_state,received_at",
    },
  });
  return {
    status: connection?.status ?? "disconnected",
    lastSyncedAt: connection?.last_synced_at ?? null,
    review,
  };
}

export async function disconnectGmail(
  env: Environment,
  owner: string,
): Promise<void> {
  const connection = await connectionFor(env, owner);
  if (!connection) return;
  const result = await fetch("https://oauth2.googleapis.com/revoke", {
    method: "POST",
    body: new URLSearchParams({ token: await decryptToken(env, connection) }),
  });
  if (!result.ok && result.status !== 400)
    throw new ApiError(502, "Google 暫時無法撤銷 Gmail 授權。");
  await database(env, "parcel_gmail_connections", {
    method: "DELETE",
    query: { owner_id: eq(owner), connection_id: eq(connection.connection_id) },
  });
}

class GmailNotFound extends Error {}

async function gmailRequest<T>(
  accessToken: string,
  path: string,
  params = new URLSearchParams(),
): Promise<T> {
  const url = new URL(path, apiBase);
  url.search = params.toString();
  const response = await fetch(url, {
    headers: { authorization: "Bearer " + accessToken },
  });
  if (response.status === 404) throw new GmailNotFound();
  if (response.status === 401) throw new ConsentExpired();
  if (!response.ok) throw new ApiError(502, "Gmail 暫時無法同步，請稍後再試。");
  return (await response.json()) as T;
}

function findBody(part: Part | undefined, mimeType: string): string {
  if (!part || part.filename || part.mimeType === "message/rfc822") return "";
  if (part.mimeType === mimeType && part.body?.data)
    return decoder.decode(base64ToBytes(part.body.data));
  for (const child of part.parts ?? []) {
    const body = findBody(child, mimeType);
    if (body.trim()) return body;
  }
  return "";
}

function htmlNoticeText(html: string): string {
  const invisible = new Set(["head", "script", "style", "template"]);
  const blocks = new Set(["p", "div", "li", "tr", "table", "section"]);
  let skipped = 0;
  let result = "";
  const parser = new Parser({
    onopentag(name) {
      if (invisible.has(name)) skipped++;
      if (!skipped && (name === "br" || blocks.has(name))) result += "\n";
    },
    ontext(value) {
      if (!skipped) result += value.replace(/\s+/g, " ");
    },
    onclosetag(name) {
      if (invisible.has(name)) skipped--;
      if (!skipped && (name === "td" || name === "th")) result += " ";
      if (!skipped && blocks.has(name)) result += "\n";
    },
  });
  parser.end(html.slice(0, 250_000));
  return result;
}

export function gmailNoticeText(payload: Part | undefined): string {
  const plain = findBody(payload, "text/plain");
  return (
    plain.trim() ? plain : htmlNoticeText(findBody(payload, "text/html"))
  ).slice(0, 40_000);
}

function transactionMerchant(from: string, subject: string) {
  const domain = /@([a-z0-9.-]+)>?\s*$/i.exec(from)?.[1]?.toLowerCase();
  const merchant = merchants.find(
    ([name]) => domain === name || domain?.endsWith("." + name),
  )?.[1];
  return querySubjects.test(subject) && !marketing.test(subject)
    ? merchant
    : undefined;
}

export function classifyNotice(from: string, subject: string, body: string) {
  const merchant = transactionMerchant(from, subject);
  if (!merchant || !body) return undefined;
  const lines = body.normalize("NFKC");
  const orderNumber =
    /(?:訂單編號|訂單號碼|訂單號)(?:[ \t]*:[ \t]*|[ \t]+)([a-z0-9_-]{4,70})(?=[\s,。.)]|$)/i.exec(
      lines,
    )?.[1] ?? "";
  const trackingNumber =
    /(?:物流單號|託運單號|追蹤號碼|貨運單號)(?:[ \t]*:[ \t]*|[ \t]+)([a-z0-9_-]{4,70})(?=[\s,。.)]|$)/i.exec(
      lines,
    )?.[1] ?? "";
  if (!orderNumber && !trackingNumber) return undefined;
  const state = /已取[件貨]|取[件貨]完成|已簽收/.test(subject)
    ? "done"
    : /取[件貨]|到貨|到店|到達門市|送達.*門市/.test(subject)
      ? "pickup"
      : /已送達/.test(subject)
        ? "done"
        : /尚未出貨|未出貨|準備出貨|備貨/.test(subject)
          ? "preparing"
          : /出貨|已寄出|配送/.test(subject)
            ? "transit"
            : "preparing";
  const name =
    /(?:商品名稱|商品)[ \t]*:[ \t]*([^\r\n]{1,100})/.exec(lines)?.[1]?.trim() ??
    "";
  const carrier =
    /(?:物流公司|承運商|取件門市)[ \t]*:[ \t]*([^\r\n]{1,80})/
      .exec(lines)?.[1]
      ?.trim() ?? "";
  return {
    merchant,
    name,
    carrier,
    order_number: orderNumber,
    tracking_number: trackingNumber,
    suggested_state: state,
  };
}

async function collectMessage(
  env: Environment,
  connection: Connection,
  access: string,
  messageId: string,
): Promise<void> {
  if (!/^[a-z0-9_-]{1,80}$/i.test(messageId)) return;
  const path = "messages/" + encodeURIComponent(messageId);
  try {
    const metadataParams = new URLSearchParams(
      "format=metadata&metadataHeaders=From&metadataHeaders=Subject",
    );
    const metadata = await gmailRequest<Message>(access, path, metadataParams);
    const getHeader = (name: string) =>
      metadata.payload?.headers?.find(
        (header) => header.name.toLowerCase() === name,
      )?.value ?? "";
    const from = getHeader("from");
    const subject = getHeader("subject");
    if (!transactionMerchant(from, subject)) return;
    const message = await gmailRequest<Message>(
      access,
      path,
      new URLSearchParams({ format: "full" }),
    );
    const review = classifyNotice(
      from,
      subject,
      gmailNoticeText(message.payload),
    );
    const date = new Date(Number(message.internalDate));
    if (!review || !Number.isFinite(date.getTime())) return;
    await database(env, "parcel_gmail_review", {
      method: "POST",
      prefer: "resolution=ignore-duplicates",
      query: { on_conflict: "connection_id,message_id" },
      body: {
        ...review,
        owner_id: connection.owner_id,
        connection_id: connection.connection_id,
        message_id: messageId,
        received_at: date.toISOString(),
      },
    });
  } catch (error) {
    if (!(error instanceof GmailNotFound)) throw error;
  }
}

async function initialMessages(
  access: string,
): Promise<{ messageIds: string[]; historyId: string }> {
  const profile = await gmailRequest<{ historyId: string }>(access, "profile");
  const senders = merchants.map(([domain]) => "from:" + domain).join(" ");
  const q =
    "newer_than:14d {" +
    senders +
    "} {subject:訂單 subject:訂購 subject:出貨 subject:配送 subject:取件 subject:取貨 subject:到貨 subject:到店 subject:送達 subject:門市}";
  const messages = await gmailRequest<MessageList>(
    access,
    "messages",
    new URLSearchParams({ q, maxResults: "10" }),
  );
  return {
    messageIds: messages.messages?.map((message) => message.id) ?? [],
    historyId: profile.historyId,
  };
}

async function newMessages(
  access: string,
  cursor: string | null,
): Promise<{ messageIds: string[]; historyId: string }> {
  if (!cursor) return initialMessages(access);
  try {
    const history = await gmailRequest<History>(
      access,
      "history",
      new URLSearchParams({
        startHistoryId: cursor,
        historyTypes: "messageAdded",
        maxResults: "10",
      }),
    );
    const entries = history.history ?? [];
    return {
      messageIds: [
        ...new Set(
          entries.flatMap(
            (entry) =>
              entry.messagesAdded?.map(({ message }) => message.id) ?? [],
          ),
        ),
      ],
      historyId: history.nextPageToken
        ? (entries.at(-1)?.id ?? cursor)
        : history.historyId,
    };
  } catch (error) {
    if (error instanceof GmailNotFound) return initialMessages(access);
    throw error;
  }
}

export async function syncGmail(
  env: Environment,
  owner: string,
): Promise<void> {
  if (!gmailEnabled(env)) throw new ApiError(503, "Gmail 授權尚未設定。");
  const [connection] = await database<Connection[]>(
    env,
    "rpc/parcel_take_gmail_lease",
    {
      method: "POST",
      body: { p_owner: owner },
    },
  );
  if (!connection) throw new ApiError(409, "Gmail 正在同步，或需要重新授權。");
  const lease = {
    owner_id: eq(owner),
    connection_id: eq(connection.connection_id),
    lease_id: eq(connection.lease_id),
  };
  const outcome: Record<string, string | null> = {
    lease_id: null,
    lease_until: null,
  };
  try {
    const refresh = await decryptToken(env, connection);
    const token = await exchangeToken(env, {
      grant_type: "refresh_token",
      refresh_token: refresh,
    });
    const batch = await newMessages(token.access_token, connection.history_id);
    for (const messageId of batch.messageIds)
      await collectMessage(env, connection, token.access_token, messageId);
    outcome.history_id = batch.historyId;
    outcome.last_synced_at = new Date().toISOString();
  } catch (error) {
    if (!(error instanceof ConsentExpired)) throw error;
    outcome.status = "reauthorize";
  } finally {
    await database(env, "parcel_gmail_connections", {
      method: "PATCH",
      query: lease,
      body: outcome,
    });
  }
}

export async function syncDueAccounts(env: Environment): Promise<void> {
  if (!gmailEnabled(env)) return;
  const due = await database<{ owner_id: string }[]>(
    env,
    "parcel_gmail_connections",
    {
      query: {
        status: eq("connected"),
        select: "owner_id",
        order: "last_attempted_at.asc.nullsfirst",
        limit: "1",
      },
    },
  );
  await Promise.allSettled(due.map(({ owner_id }) => syncGmail(env, owner_id)));
}

import {
  beginGmail,
  disconnectGmail,
  finishGmail,
  gmailStatus,
  syncGmail,
} from "./gmail.ts";
import {
  deleteParcel,
  listParcels,
  matchParcels,
  readText,
  saveParcel,
} from "./parcels.ts";
import {
  ApiError,
  appOrigin,
  cloudEnabled,
  database,
  eq,
  gmailEnabled,
  json,
  readJson,
  requireOwner,
  type Environment,
} from "./platform.ts";

export async function handleApi(
  request: Request,
  env: Environment,
): Promise<Response> {
  const path = new URL(request.url).pathname;
  const method = request.method;
  try {
    if (path === "/api/status" && method === "GET") {
      return json({ cloud: cloudEnabled(env), gmail: gmailEnabled(env) });
    }
    if (path === "/api/gmail/callback" && method === "GET")
      return finishGmail(request, env);
    const origin = request.headers.get("origin");
    if (origin && origin !== appOrigin(env))
      throw new ApiError(403, "來源不符。");
    const owner = await requireOwner(request, env);
    if (path === "/api/parcels" && method === "GET")
      return json(await listParcels(env, owner));
    if (path === "/api/parcels/match" && method === "POST")
      return json(await matchParcels(env, owner, await readJson(request)));
    if (path === "/api/parcels" && method === "PUT") {
      await saveParcel(env, owner, await readJson(request));
      return json({ ok: true });
    }
    if (path === "/api/parcels" && method === "DELETE") {
      await deleteParcel(env, owner, await readJson(request));
      return json({ ok: true });
    }
    if (path === "/api/gmail" && method === "GET")
      return json(await gmailStatus(env, owner));
    if (path === "/api/gmail/connect" && method === "POST") {
      const { url, cookie } = await beginGmail(env, owner);
      const response = json({ url });
      response.headers.set("set-cookie", cookie);
      return response;
    }
    if (path === "/api/gmail/sync" && method === "POST") {
      await syncGmail(env, owner);
      return json(await gmailStatus(env, owner));
    }
    if (path === "/api/gmail/review" && method === "PATCH") {
      const id = readText(await readJson(request), "messageId", 80, true);
      if (!/^[a-z0-9_-]+$/i.test(id))
        throw new ApiError(400, "通知識別碼格式錯誤。");
      await database(env, "parcel_gmail_review", {
        method: "PATCH",
        query: {
          owner_id: eq(owner),
          message_id: eq(id),
          review_status: eq("pending"),
        },
        body: { review_status: "handled" },
      });
      return json({ ok: true });
    }
    if (path === "/api/gmail" && method === "DELETE") {
      await disconnectGmail(env, owner);
      return json({ ok: true });
    }
    return json({ error: "找不到此功能。" }, 404);
  } catch (error) {
    if (error instanceof ApiError)
      return json({ error: error.message }, error.status);
    return json({ error: "服務暫時無法使用，請稍後再試。" }, 500);
  }
}

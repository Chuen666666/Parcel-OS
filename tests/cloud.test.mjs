import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { classifyNotice } from "../server/gmail.ts";
import { handleApi } from "../server/api.ts";

test("Gmail identifies structured transactions and excludes restock mail", () => {
  const example =
    "商品名稱：測試收納袋\n訂單編號：TEST-123\n託運單號：TRACK-456";
  assert.equal(
    classifyNotice("service@momo.com.tw", "出貨通知", example)?.tracking_number,
    "TRACK-456",
  );
  assert.equal(
    classifyNotice("service@momo.com.tw", "新品補貨到店", example),
    undefined,
  );
  assert.equal(
    classifyNotice("service@not-momo.com.tw", "出貨通知", example),
    undefined,
  );
  assert.equal(
    classifyNotice("service@momo.com.tw", "到店通知", "歡迎取件"),
    undefined,
  );
});

test("unconfigured setup remains local and private API routes require Firebase identity", async () => {
  const status = await handleApi(
    new Request("https://parcel.chuen666666.com/api/status"),
    {},
  );
  assert.deepEqual(await status.json(), { cloud: false, gmail: false });
  const parcels = await handleApi(
    new Request("https://parcel.chuen666666.com/api/parcels"),
    {},
  );
  assert.equal(parcels.status, 401);
  const callback = await handleApi(
    new Request(
      "https://parcel.chuen666666.com/api/gmail/callback?code=synthetic",
    ),
    {},
  );
  assert.equal(callback.status, 303);
  assert.equal(
    callback.headers.get("location"),
    "https://parcel.chuen666666.com/parcels/?gmail=failed",
  );
});

test("migration isolates accounts, preserves split shipments, and rejects stale writes and duplicate Gmail reviews", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      "create role anon; create role authenticated; create role service_role bypassrls;",
    );
    await db.exec(
      await readFile(
        new URL(
          "../supabase/migrations/20270101152512_parcel_cloud.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    const first = "00000000-0000-4000-8000-000000000001";
    const second = "00000000-0000-4000-8000-000000000002";
    const save = (owner, id, revision = null, message = null) =>
      db.query(
        "select public.parcel_save_package($1,$2,'測試商品','momo','TEST-123','', '', 'transit','manual','cod',$3,$4)",
        [owner, id, revision, message],
      );
    await save("owner-a", first);
    await save("owner-a", second);
    await save("owner-b", first);
    assert.equal(
      (
        await db.query(
          "select * from public.parcel_orders where owner_id = 'owner-a'",
        )
      ).rows.length,
      1,
    );
    assert.equal(
      (
        await db.query(
          "select * from public.parcel_packages where owner_id = 'owner-a'",
        )
      ).rows.length,
      2,
    );
    assert.equal(
      (
        await db.query(
          "select * from public.parcel_packages where owner_id = 'owner-b'",
        )
      ).rows.length,
      1,
    );
    await assert.rejects(
      save("owner-a", first),
      (error) => error.code === "PT409",
    );
    await db.exec("set role authenticated");
    await assert.rejects(
      db.query("select * from public.parcel_packages"),
      (error) => error.code === "42501",
    );
    await db.exec("reset role");
    await db.query(
      "select public.parcel_set_gmail_connection('owner-a', 'fixture')",
    );
    await db.exec(`
      insert into public.parcel_gmail_review (
        owner_id, connection_id, message_id, merchant, order_number, tracking_number, name, carrier, suggested_state, received_at
      )
      select owner_id, connection_id, 'gmail-test', 'momo', 'TEST-123', '', '測試商品', '', 'pickup', now()
      from public.parcel_gmail_connections where owner_id = 'owner-a';
    `);
    await assert.rejects(
      save("owner-b", second, null, "gmail-test"),
      (error) => error.code === "PT409",
    );
    await save(
      "owner-a",
      "00000000-0000-4000-8000-000000000003",
      null,
      "gmail-test",
    );
    await assert.rejects(
      save(
        "owner-a",
        "00000000-0000-4000-8000-000000000004",
        null,
        "gmail-test",
      ),
      (error) => error.code === "PT409",
    );
    const connection =
      "select * from public.parcel_take_gmail_lease('owner-a')";
    assert.equal((await db.query(connection)).rows.length, 1);
    assert.equal((await db.query(connection)).rows.length, 0);
  } finally {
    await db.close();
  }
});

import { readdir, readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { classifyNotice, gmailNoticeText } from "../server/gmail.ts";
import { handleApi } from "../server/api.ts";
import {
  matchNotice,
  normalizeScreenshotText,
  noticeValues,
  parseNotice,
} from "../site/notices.js";

async function migrate(db) {
  await db.exec(
    "create role anon; create role authenticated; create role service_role bypassrls;",
  );
  const directory = new URL("../supabase/migrations/", import.meta.url);
  for (const file of (await readdir(directory))
    .filter((name) => name.endsWith(".sql"))
    .sort())
    await db.exec(await readFile(new URL(file, directory), "utf8"));
}

test("pasted order and shipping messages resolve to the same package", () => {
  const order = parseNotice(
    "momo 訂購成功！訂單編號：ＴＥＳＴ-１２３\n商品名稱：旅行收納袋\n已付款",
  );
  const shipment = parseNotice(
    "momo 訂單編號 TEST-123 已出貨，物流單號：BOX-987。",
  );
  assert.equal(order.state, "preparing");
  assert.equal(order.orderNumber, "TEST-123");
  assert.equal(shipment.state, "transit");
  assert.equal(shipment.trackingNumber, "BOX-987");
  const packageRecord = { ...noticeValues(order), id: "sample" };
  assert.deepEqual(matchNotice([packageRecord], shipment), [packageRecord]);
  const updated = noticeValues(shipment, packageRecord);
  assert.equal(updated.name, "旅行收納袋");
  assert.equal(updated.payment, "已付款");
  assert.equal(noticeValues(order, updated).state, "transit");
  assert.deepEqual(
    matchNotice([updated], { ...shipment, trackingNumber: "BOX-654" }),
    [],
  );
  assert.equal(parseNotice("博客來新品到貨，限時優惠").state, undefined);
  assert.equal(
    parseNotice("momo 訂單編號 TEST-123 尚未出貨").state,
    "preparing",
  );
  assert.equal(parseNotice("蝦皮購物包裹已送達取件門市").state, "pickup");
});

test("screenshot text keeps order and tracking identifiers usable for matching", () => {
  const recognized =
    "momo 訂 單 編 號：DEMO - 123\n已 出 貨，物 流 單 號：BOX _ 987";
  const notice = parseNotice(normalizeScreenshotText(recognized));
  assert.equal(notice.merchant, "momo");
  assert.equal(notice.orderNumber, "DEMO-123");
  assert.equal(notice.trackingNumber, "BOX_987");
  assert.equal(notice.state, "transit");
});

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

test("HTML-only Gmail notices keep table labels and distinguish pickup from delivery", () => {
  const encode = (text) => Buffer.from(text).toString("base64url");
  const html = {
    mimeType: "text/html",
    body: {
      data: encode(`<html><head><title>測試郵件</title></head><body>
        <style>物流單號：WRONG-000</style>
        <table><tr><td>訂單編號</td><td>TEST-123</td></tr>
        <tr><td>物流單號：</td><td>BOX-987</td></tr>
        <tr><td>商品名稱：</td><td>A &amp; B</td></tr></table>
        <script>物流單號：WRONG-001</script></body></html>`),
    },
  };
  const notice = gmailNoticeText({
    mimeType: "multipart/mixed",
    parts: [
      {
        mimeType: "text/plain",
        filename: "attachment.txt",
        body: { data: encode("物流單號：WRONG-002") },
      },
      { mimeType: "multipart/alternative", parts: [html] },
    ],
  });
  assert.doesNotMatch(notice, /WRONG|測試郵件/);
  assert.deepEqual(
    classifyNotice("service@momo.com.tw", "已送達取貨門市", notice),
    {
      merchant: "momo",
      name: "A & B",
      carrier: "",
      order_number: "TEST-123",
      tracking_number: "BOX-987",
      suggested_state: "pickup",
    },
  );
  assert.equal(
    gmailNoticeText({
      mimeType: "multipart/alternative",
      parts: [
        html,
        { mimeType: "text/plain", body: { data: encode("原始文字") } },
      ],
    }),
    "原始文字",
  );
  assert.equal(
    classifyNotice("service@momo.com.tw", "已送達", notice)?.suggested_state,
    "done",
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
    await migrate(db);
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

test("cloud notice commits preserve shipments, progress, and owner scope", async () => {
  const db = new PGlite();
  try {
    await migrate(db);
    const first = "00000000-0000-4000-8000-000000000001";
    const split = "00000000-0000-4000-8000-000000000002";
    const duplicate = "00000000-0000-4000-8000-000000000003";
    const save = (
      owner,
      id,
      state,
      tracking = "",
      revision = null,
      payment = "unknown",
    ) =>
      db.query(
        "select public.parcel_import_notice($1,$2,'測試商品','momo','TEST-123',$3,'黑貓',$4,'paste',$5,$6,null)",
        [owner, id, tracking, state, payment, revision],
      );
    const match = (owner, order, tracking, carrier = "黑貓") =>
      db.query(
        "select id, state, updated_at::text as revision from public.parcel_notice_matches($1,'momo',$2,$3,$4) order by id",
        [owner, order, tracking, carrier],
      );
    await save("owner-a", first, "preparing", "", null, "paid");
    const [original] = (await match("owner-a", "TEST-123", "BOX-987")).rows;
    assert.equal(original.id, first);
    assert.equal(
      (await match("owner-b", "TEST-123", "BOX-987")).rows.length,
      0,
    );
    await assert.rejects(
      save("owner-a", duplicate, "transit", "BOX-987"),
      (error) => error.code === "PT409",
    );
    await save("owner-a", original.id, "transit", "BOX-987", original.revision);
    const [updated] = (await match("owner-a", "TEST-123", "BOX-987")).rows;
    assert.equal(updated.id, first);
    assert.equal(updated.state, "transit");
    await assert.rejects(
      save("owner-a", first, "pickup", "BOX-987", original.revision),
      (error) => error.code === "PT409",
    );
    await save("owner-a", first, "preparing", "BOX-987", updated.revision);
    assert.equal(
      (await match("owner-a", "", "BOX-987")).rows[0].state,
      "transit",
    );
    assert.equal(
      (await match("owner-a", "", "BOX-987", "其他承運商")).rows.length,
      0,
    );
    assert.deepEqual(
      (
        await db.query(
          "select state, evidence from public.parcel_events order by id",
        )
      ).rows,
      [
        { state: "preparing", evidence: "paste" },
        { state: "transit", evidence: "paste" },
      ],
    );
    assert.equal(
      (await db.query("select state from public.parcel_payments")).rows[0]
        .state,
      "paid",
    );
    await save("owner-a", split, "transit", "BOX-654");
    assert.deepEqual(
      (await match("owner-a", "TEST-123", "")).rows.map(({ id }) => id),
      [first, split],
    );
    assert.deepEqual(
      (await match("owner-a", "TEST-123", "BOX-654")).rows.map(({ id }) => id),
      [split],
    );
    assert.equal(
      (await db.query("select id from public.parcel_orders")).rows.length,
      1,
    );
    await db.exec("set role authenticated");
    await assert.rejects(
      match("owner-a", "TEST-123", ""),
      (error) => error.code === "42501",
    );
  } finally {
    await db.close();
  }
});

test("reviewing successive Gmail notices updates one parcel with Gmail evidence", async () => {
  const db = new PGlite();
  try {
    await migrate(db);
    const owner = "gmail-fixture-owner";
    const parcelId = "00000000-0000-4000-8000-000000000001";
    await db.query("select public.parcel_set_gmail_connection($1, 'fixture')", [
      owner,
    ]);
    let revision = null;
    for (const [id, subject, tracking] of [
      ["order", "訂購成功", ""],
      ["ship", "出貨通知", "BOX-987"],
      ["pickup", "已送達取貨門市", "BOX-987"],
      ["late-order", "訂單確認", ""],
    ]) {
      const notice = classifyNotice(
        "service@momo.com.tw",
        subject,
        `訂單編號：TEST-123\n商品名稱：測試商品\n物流單號：${tracking}\n物流公司：黑貓`,
      );
      assert.ok(notice);
      await db.query(
        `insert into public.parcel_gmail_review
          (owner_id, connection_id, message_id, merchant, name, carrier, order_number, tracking_number, suggested_state, received_at)
         select owner_id, connection_id, $2, $3, $4, $5, $6, $7, $8, now()
         from public.parcel_gmail_connections where owner_id = $1`,
        [
          owner,
          id,
          notice.merchant,
          notice.name,
          notice.carrier,
          notice.order_number,
          notice.tracking_number,
          notice.suggested_state,
        ],
      );
      const match = await db.query(
        "select id, tracking_number from public.parcel_notice_matches($1,$2,$3,$4,$5)",
        [
          owner,
          notice.merchant,
          notice.order_number,
          notice.tracking_number,
          notice.carrier,
        ],
      );
      assert.deepEqual(
        match.rows.map(({ id }) => id),
        revision ? [parcelId] : [],
      );
      const apply = () =>
        db.query(
          "select public.parcel_import_notice($1,$2,$3,$4,$5,$6,$7,$8,'manual','unknown',$9,$10)",
          [
            owner,
            parcelId,
            notice.name,
            notice.merchant,
            notice.order_number,
            tracking || match.rows[0]?.tracking_number || "",
            notice.carrier,
            notice.suggested_state,
            revision,
            id,
          ],
        );
      await apply();
      const [saved] = (
        await db.query(
          "select updated_at::text as revision from public.parcel_packages",
        )
      ).rows;
      revision = saved.revision;
      await assert.rejects(apply(), (error) => error.code === "PT409");
    }
    assert.deepEqual(
      (
        await db.query(
          "select id, state, tracking_number from public.parcel_packages",
        )
      ).rows,
      [{ id: parcelId, state: "pickup", tracking_number: "BOX-987" }],
    );
    assert.deepEqual(
      (
        await db.query(
          "select state, evidence from public.parcel_events order by id",
        )
      ).rows,
      ["preparing", "transit", "pickup"].map((state) => ({
        state,
        evidence: "gmail",
      })),
    );
  } finally {
    await db.close();
  }
});

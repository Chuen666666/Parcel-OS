import { ApiError, database, eq, type Environment } from "./platform.ts";

export const states = {
  preparing: "處理中",
  transit: "配送中",
  pickup: "待取件",
  done: "已完成",
};
const sources: Record<string, string> = {
  manual: "手動新增",
  paste: "文字匯入",
  gmail: "Gmail 通知",
};
type State = keyof typeof states;
type PackageRow = {
  id: string;
  name: string;
  carrier: string;
  tracking_number: string;
  state: State;
  source: string;
  updated_at: string;
  parcel_orders: { merchant: string; order_number: string };
  parcel_payments: { method: string; state: string } | null;
  parcel_events: {
    id: number;
    state: State;
    evidence: string;
    happened_at: string;
  }[];
};

export async function listParcels(env: Environment, owner: string) {
  const rows = await database<PackageRow[]>(env, "parcel_packages", {
    query: parcelQuery(owner),
  });
  return rows.map(toParcel);
}

function parcelQuery(owner: string, filters: Record<string, string> = {}) {
  return {
    owner_id: eq(owner),
    select:
      "id,name,carrier,tracking_number,state,source,updated_at,parcel_orders(merchant,order_number),parcel_payments(method,state),parcel_events(id,state,evidence,happened_at)",
    order: "updated_at.desc,id.desc",
    "parcel_events.order": "id.desc",
    "parcel_events.limit": "30",
    limit: "300",
    ...filters,
  };
}

function toParcel(row: PackageRow) {
  return {
    id: row.id,
    name: row.name,
    merchant: row.parcel_orders.merchant,
    orderNumber: row.parcel_orders.order_number,
    trackingNumber: row.tracking_number,
    carrier: row.carrier,
    payment:
      row.parcel_payments?.state === "paid"
        ? "已付款"
        : row.parcel_payments?.method === "cod"
          ? "貨到付款"
          : "未確認",
    state: row.state,
    source: sources[row.source],
    updatedAt: row.updated_at,
    events: row.parcel_events.map((event) => [
      states[event.state],
      event.evidence === "manual" ? "手動記錄" : sources[event.evidence],
      event.happened_at,
    ]),
  };
}

export function readText(
  data: Record<string, unknown>,
  field: string,
  max: number,
  required = false,
): string {
  const value = data[field];
  if (value === undefined && !required) return "";
  if (
    typeof value !== "string" ||
    value.length > max ||
    (required && !value.trim()) ||
    value.includes("\0")
  ) {
    throw new ApiError(400, "請確認欄位格式與長度。");
  }
  return value.trim();
}

function packageId(data: Record<string, unknown>): string {
  const id = readText(data, "id", 36, true);
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) {
    throw new ApiError(400, "包裹識別碼格式錯誤。");
  }
  return id;
}

function revision(data: Record<string, unknown>): string | null {
  const value = readText(data, "updatedAt", 40);
  if (!value) return null;
  if (
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(
      value,
    ) ||
    !Number.isFinite(Date.parse(value))
  ) {
    throw new ApiError(400, "包裹版本格式錯誤。");
  }
  return value;
}

export async function saveParcel(
  env: Environment,
  owner: string,
  data: Record<string, unknown>,
): Promise<void> {
  const state = readText(data, "state", 10, true);
  const payment = readText(data, "payment", 8, true);
  if (
    !Object.hasOwn(states, state) ||
    !["未確認", "已付款", "貨到付款"].includes(payment)
  ) {
    throw new ApiError(400, "請確認包裹及付款狀態。");
  }
  const messageId = readText(data, "reviewMessageId", 80);
  if (messageId && !/^[a-z0-9_-]+$/i.test(messageId))
    throw new ApiError(400, "通知識別碼格式錯誤。");
  const operation =
    data.noticeImport === true ? "parcel_import_notice" : "parcel_save_package";
  await database(env, "rpc/" + operation, {
    method: "POST",
    body: {
      p_owner: owner,
      p_id: packageId(data),
      p_name: readText(data, "name", 100, true),
      p_merchant: readText(data, "merchant", 60, true),
      p_order_number: readText(data, "orderNumber", 70),
      p_tracking_number: readText(data, "trackingNumber", 70),
      p_carrier: readText(data, "carrier", 80),
      p_state: state,
      p_source: data.source === "文字匯入" ? "paste" : "manual",
      p_payment:
        payment === "已付款"
          ? "paid"
          : payment === "貨到付款"
            ? "cod"
            : "unknown",
      p_if_modified_at: revision(data),
      p_review_message_id: messageId || null,
    },
  });
}

export async function matchParcels(
  env: Environment,
  owner: string,
  data: Record<string, unknown>,
) {
  const matches = await database<{ id: string }[]>(
    env,
    "rpc/parcel_notice_matches",
    {
      method: "POST",
      query: { select: "id", limit: "100" },
      body: {
        p_owner: owner,
        p_merchant: readText(data, "merchant", 60),
        p_order_number: readText(data, "orderNumber", 70),
        p_tracking_number: readText(data, "trackingNumber", 70),
        p_carrier: readText(data, "carrier", 80),
      },
    },
  );
  if (!matches.length) return [];

  const rows = await database<PackageRow[]>(env, "parcel_packages", {
    query: parcelQuery(owner, {
      id: "in.(" + matches.map(({ id }) => id).join(",") + ")",
    }),
  });
  return rows.map(toParcel);
}

export async function deleteParcel(
  env: Environment,
  owner: string,
  data: Record<string, unknown>,
): Promise<void> {
  const updatedAt = revision(data);
  if (!updatedAt) throw new ApiError(400, "請重新讀取包裹。");
  await database(env, "rpc/parcel_delete_package", {
    method: "POST",
    body: {
      p_owner: owner,
      p_id: packageId(data),
      p_if_modified_at: updatedAt,
    },
  });
}

"use server";

import type { Receipt } from "../../server/order-status.ts";
import { prodDeps } from "../../server/prod-deps.ts";
import { receiptEmailHtml } from "../../server/receipt-email.ts";

/** Emails the receipt for a real order. Lines and total come from the database by status token, never from the client. */
// shortcut: no per-order send limit; each email needs a real placed order, add a sent_at column if abused.
export async function sendReceiptAction(input: {
  to: string;
  statusToken: string;
  splitWays: number;
  weeklySpecials: boolean;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const to = String(input.to ?? "").trim();
  if (to.length > 200 || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(to)) return { ok: false, error: "invalid" };
  if (!/^[0-9a-f]{32}$/.test(String(input.statusToken))) return { ok: false, error: "not_found" };
  const splitWays = [1, 2, 3, 4].includes(input.splitWays) ? input.splitWays : 1;

  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, error: "not_configured" };

  const [row] = await prodDeps().db.asService<{ s: { publicRef: string; createdAt: string; paidAt: string | null; totalCents: number; tipCents: number; items: Receipt["items"] | null } | null }>(
    "select get_order_status($1) s", [input.statusToken]);
  const order = row?.s;
  if (!order) return { ok: false, error: "not_found" };
  const [place] = await prodDeps().db.asService<{ restaurant: string; table: string; vatCents: number }>(
    `select r.name as restaurant, t.label as "table", o.vat_cents as "vatCents"
     from orders o join restaurants r on r.id = o.restaurant_id join tables t on t.id = o.table_id where o.status_token = $1`, [input.statusToken]);

  // One receipt per order, so a placed order can't be used to spam an inbox.
  const [claim] = await prodDeps().db.asService<{ ok: boolean }>("select claim_receipt($1) ok", [input.statusToken]);
  if (!claim?.ok) return { ok: false, error: "already_sent" };

  const receipt: Receipt = { publicRef: order.publicRef, createdAt: order.createdAt, paidAt: order.paidAt, subtotalCents: order.totalCents,
    tipCents: order.tipCents ?? 0, vatCents: place?.vatCents ?? 0, splitWays, items: order.items ?? [] };
  const restaurant = place?.restaurant ?? "Sora";
  const html = receiptEmailHtml(receipt, restaurant, place?.table ?? "", Boolean(input.weeklySpecials));

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.RECEIPT_FROM || "Sora <receipts@sora.restaurant>",
      to: [to],
      subject: `Your receipt from ${restaurant} · ${order.publicRef}`,
      html,
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    console.error("receipt email failed", res.status, text.slice(0, 500));
    // Let the guest try again: the claim only stands for an email that actually went out.
    await prodDeps().db.asService("update orders set receipt_sent_at = null where status_token = $1", [input.statusToken]).catch(() => {});
    return { ok: false, error: "send_failed" };
  }
  return { ok: true };
}

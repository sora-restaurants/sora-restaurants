import { describe, expect, it } from "vitest";
import { freshDb } from "../../../../supabase/tests/db.ts";
import { DEMO, PRIMAVERA } from "../../../../supabase/tests/fixtures.ts";
import { receiptEmailHtml } from "./receipt-email.ts";
import { submitOrder } from "./submit-order.ts";
import { testDeps } from "./test-deps.ts";

const receipt = { publicRef: "1AE2D3", createdAt: "2026-11-29T12:32:00Z", paidAt: "2026-11-29T12:40:00Z", subtotalCents: 8500, tipCents: 850,
  vatCents: 1109, splitWays: 2, items: [{ name: "Fish <& chips>", quantity: 1, unitPriceCents: 8500, notes: "No salt" }] };

describe("receipt email", () => {
  it("shows the restaurant, lines, tip, total, VAT and split, with names escaped", () => {
    const html = receiptEmailHtml(receipt, "The Corner Bistro", "Table 1", false);
    expect(html).toContain("The Corner Bistro");
    expect(html).toContain("Table 1 · Order 1AE2D3");
    expect(html).toContain("Fish &lt;&amp; chips&gt;");
    expect(html).toContain("No salt");
    expect(html).toContain("R 93,50"); // 85 + 8,50 tip
    expect(html).toContain("R 11,09");
    expect(html).toContain("about R 46,75 each");
    expect(html).not.toContain("display:flex"); // Gmail drops flexbox, which jammed labels into values
  });

  it("the send action's restaurant and table lookup matches the schema", async () => {
    const db = await freshDb();
    const res = await submitOrder({ qrToken: "demo-table-4-token", idempotencyKey: "k-email-0001", items: [{ menuItemId: PRIMAVERA, quantity: 1 }] }, testDeps(db));
    if (!res.ok) throw new Error("order failed");
    const { rows } = await db.query<{ restaurant: string; table: string }>(
      `select r.name as restaurant, t.label as "table", o.vat_cents as "vatCents"
       from orders o join restaurants r on r.id = o.restaurant_id join tables t on t.id = o.table_id where o.status_token = $1`, [res.statusToken]);
    const name = (await db.query<{ name: string }>(`select name from restaurants where id = $1`, [DEMO])).rows[0].name;
    expect(rows[0]).toMatchObject({ restaurant: name, table: "Table 4" });
  });
});

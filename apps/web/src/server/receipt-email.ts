import { formatRand } from "../lib/money.ts";
import type { Receipt } from "./order-status.ts";

const esc = (v: unknown) => String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[c]!);
const when = (iso: string) => new Date(iso).toLocaleString("en-ZA", { timeZone: "Africa/Johannesburg", dateStyle: "medium", timeStyle: "short" });

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const INK = "#1c1917";
const MUTED = "#78716c";
const LINE = "#e7e5e4";

// Email clients ignore flexbox and most CSS, so the layout is tables with inline styles.
const row = (label: string, value: string, style = "") =>
  `<tr><td style="padding:4px 0;color:${MUTED};font-size:15px;${style}">${label}</td><td align="right" style="padding:4px 0;font-size:15px;white-space:nowrap;${style}">${value}</td></tr>`;

/** The guest's receipt email: the same lines, tip, VAT and split as the receipt screen. */
export function receiptEmailHtml(r: Receipt, restaurant: string, table: string, weeklySpecials: boolean): string {
  const total = r.subtotalCents + r.tipCents;
  const items = r.items.map((i) => `
    <tr>
      <td style="padding:12px 0;border-bottom:1px solid ${LINE};font-size:15px;vertical-align:top">
        <span style="color:${MUTED}">${i.quantity}×</span>&nbsp; ${esc(i.name)}
        ${i.notes ? `<div style="margin-top:2px;color:${MUTED};font-size:13px">${esc(i.notes)}</div>` : ""}
      </td>
      <td align="right" style="padding:12px 0;border-bottom:1px solid ${LINE};font-size:15px;white-space:nowrap;vertical-align:top">${formatRand(i.unitPriceCents * i.quantity)}</td>
    </tr>`).join("");

  return `<!doctype html>
<html><body style="margin:0;padding:0;background:#f5f5f4">
<div style="display:none;max-height:0;overflow:hidden">Your receipt from ${esc(restaurant)}: ${formatRand(total)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f4;font-family:${FONT};color:${INK}">
  <tr><td align="center" style="padding:32px 16px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:16px;border:1px solid ${LINE}">
      <tr><td style="padding:32px 32px 8px">
        <p style="margin:0;font-size:12px;font-weight:700;letter-spacing:.2em;text-transform:uppercase;color:${MUTED}">${esc(restaurant)}</p>
        <h1 style="margin:10px 0 0;font-size:28px;line-height:1.2;font-weight:700">Thank you for dining with us</h1>
        <p style="margin:10px 0 0;font-size:14px;color:${MUTED}">${esc(table)} · Order ${esc(r.publicRef)} · ${esc(when(r.paidAt ?? r.createdAt))}</p>
      </td></tr>
      <tr><td style="padding:16px 32px 0">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${items}</table>
      </td></tr>
      <tr><td style="padding:16px 32px 0">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          ${row("Subtotal", formatRand(r.subtotalCents))}
          ${r.tipCents ? row("Tip", formatRand(r.tipCents)) : ""}
          <tr><td colspan="2" style="padding:8px 0 0;border-top:1px solid ${LINE};font-size:0;line-height:0">&nbsp;</td></tr>
          ${row("Total", formatRand(total), `color:${INK};font-size:20px;font-weight:700`)}
          ${r.vatCents ? row("Includes VAT (15%)", formatRand(r.vatCents), "font-size:13px") : ""}
          ${r.splitWays > 1 ? row(`Split ${r.splitWays} ways`, `about ${formatRand(Math.round(total / r.splitWays))} each`, "font-size:13px") : ""}
        </table>
      </td></tr>
      <tr><td style="padding:24px 32px 32px">
        <p style="margin:0;padding:12px 16px;background:#f5f5f4;border-radius:10px;font-size:14px;text-align:center">${r.paidAt ? "Paid in full. We hope to see you again soon." : "We hope to see you again soon."}</p>
        ${weeklySpecials ? `<p style="margin:12px 0 0;font-size:13px;color:${MUTED};text-align:center">You'll also get our weekly specials.</p>` : ""}
      </td></tr>
    </table>
    <p style="margin:16px 0 0;font-size:12px;color:${MUTED}">Sent by SORA for ${esc(restaurant)}</p>
  </td></tr>
</table>
</body></html>`;
}

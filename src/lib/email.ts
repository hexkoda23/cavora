import "server-only";
import { siteUrl } from "./site";

/**
 * Three ways to send, first match wins:
 * GMAIL_USER + GMAIL_APP_PASSWORD, SMTP_URL (+ EMAIL_FROM), or RESEND_API_KEY + EMAIL_FROM.
 */
const env = (k: string) => process.env[k]?.trim() || "";
const gmail = () => !!(env("GMAIL_USER") && env("GMAIL_APP_PASSWORD"));
export const emailReady = () => gmail() || !!(env("EMAIL_FROM") && (env("SMTP_URL") || env("RESEND_API_KEY")));

export type Extras = {
  /** The large line above the title, such as "6 days to go". */
  big?: string;
  rows?: [string, string][];
  /** A quieter second link under the button. */
  link?: { path: string; label: string; note?: string };
  foot?: string;
};
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function render(subject: string, text: string, path: string, button: string, x: Extras) {
  const url = siteUrl(), rows = x.rows ?? [];
  return {
    text: [x.big, text, rows.map(([k, v]) => `${k}: ${v}`).join("\n"), `${button}: ${url}${path}`, x.link && `${x.link.label}: ${url}${x.link.path}`, x.link?.note, x.foot].filter(Boolean).join("\n\n"),
    html: `<!doctype html><html lang="en"><body style="margin:0"><div style="background:#f9ccd4;padding:40px 16px;font-family:Poppins,Helvetica,Arial,sans-serif;color:#281317"><div style="max-width:480px;margin:auto;background:#fff5f6;border-radius:24px;padding:36px 30px"><div style="font-size:20px;letter-spacing:.14em;color:#b26476">CAVORA</div>${
      x.big ? `<div style="margin:26px 0 0;padding:24px 16px;border-radius:20px;background:#281317;color:#f9ccd4;text-align:center;font-size:40px;line-height:1.1;letter-spacing:-.03em">${esc(x.big)}</div>` : ""
    }<h1 style="font-size:24px;line-height:1.25;font-weight:600;margin:26px 0 10px">${esc(subject)}</h1><p style="font-size:16px;line-height:1.6;margin:0 0 22px">${esc(text)}</p>${
      rows.length ? `<table role="presentation" width="100%" style="border-collapse:collapse;margin:0 0 26px;font-size:15px">${rows.map(([k, v]) => `<tr><td style="padding:10px 12px 10px 0;border-top:1px solid #f0c3cc;color:#7a4a55;vertical-align:top">${esc(k)}</td><td style="padding:10px 0;border-top:1px solid #f0c3cc;text-align:right;font-weight:600">${esc(v)}</td></tr>`).join("")}</table>` : ""
    }<a href="${url}${path}" style="background:#281317;color:#f9ccd4;text-decoration:none;padding:14px 24px;border-radius:99px;display:inline-block">${esc(button)}</a>${
      x.link ? `<p style="font-size:15px;line-height:1.6;margin:24px 0 0"><a href="${url}${x.link.path}" style="color:#8f4457">${esc(x.link.label)}</a>${x.link.note ? `<br><span style="font-size:13px;color:#7a4a55">${esc(x.link.note)}</span>` : ""}</p>` : ""
    }${x.foot ? `<p style="font-size:13px;line-height:1.5;color:#7a4a55;margin:24px 0 0">${esc(x.foot)}</p>` : ""}</div></div></body></html>`,
  };
}

async function transport() {
  const { createTransport } = await import("nodemailer"), wait = { connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 12000 };
  return gmail()
    ? createTransport({ service: "gmail", auth: { user: env("GMAIL_USER"), pass: env("GMAIL_APP_PASSWORD").replace(/\s/g, "") }, ...wait })
    : createTransport({ url: env("SMTP_URL"), ...wait });
}
export async function sendEmail(to: string, subject: string, text: string, path = "/account", button = "Open Cavora", extras: Extras = {}) {
  if (!emailReady()) return "not_connected";
  const mail = { from: env("EMAIL_FROM") || `Cavora <${env("GMAIL_USER")}>`, to, subject, ...render(subject, text, path, button, extras) };
  try {
    if (gmail() || env("SMTP_URL")) {
      const t = await transport();
      try { await t.sendMail(mail); } finally { t.close(); }
      return "sent";
    }
    const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "Content-Type": "application/json" }, body: JSON.stringify(mail), signal: AbortSignal.timeout(8000) });
    if (!r.ok) console.error("Email was not accepted:", r.status, await r.text());
    return r.ok ? "sent" : "failed";
  } catch (e) {
    console.error("Email failed:", e instanceof Error ? e.message : e);
    return "failed";
  }
}

// A tiny mail server that keeps what it is sent, so tests can read emails without sending any.
import { createServer } from "node:net";
const plain = (s) => Buffer.from(s.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))), "latin1").toString("utf8");
const word = (s) => s.replace(/\r?\n\s+/g, " ").replace(/\?=\s+=\?/g, "?==?").replace(/=\?UTF-8\?([QB])\?(.*?)\?=/gi, (_, k, v) => (k.toUpperCase() === "B" ? Buffer.from(v, "base64").toString("utf8") : plain(v.replaceAll("_", " "))));
export function mailbox(port = 2525) {
  const mail = [], server = createServer((c) => {
    let data = false, buf = "", to = "";
    c.on("error", () => {}); c.write("220 test\r\n");
    c.on("data", (d) => {
      buf += d.toString("latin1");
      for (;;) {
        if (data) { const i = buf.indexOf("\r\n.\r\n"); if (i < 0) return; const raw = buf.slice(0, i); buf = buf.slice(i + 5); data = false; mail.push({ to, subject: word(/^Subject: ((?:.|\r\n\s)*?)\r\n(?!\s)/im.exec(raw)?.[1] ?? ""), text: raw.split(/\r\n--/).filter((p) => /Content-Type: text\//i.test(p)).map((p) => { const b = p.slice(p.indexOf("\r\n\r\n") + 4); return /Transfer-Encoding: base64/i.test(p) ? Buffer.from(b, "base64").toString("utf8") : plain(b); }).join("\n") }); c.write("250 kept\r\n"); continue; }
        const i = buf.indexOf("\r\n"); if (i < 0) return; const line = buf.slice(0, i); buf = buf.slice(i + 2);
        if (/^RCPT TO:/i.test(line)) to = /<(.*?)>/.exec(line)[1];
        if (/^DATA/i.test(line)) { data = true; c.write("354 go\r\n"); } else if (/^QUIT/i.test(line)) c.end("221 bye\r\n"); else c.write("250 ok\r\n");
      }
    });
  });
  server.listen(port, "127.0.0.1"); server.unref();
  return { mail, close: () => server.close() };
}

// Creates .env.local with a private studio login the first time you run it.
import { existsSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
if (existsSync(".env.local")) {
  console.log(".env.local already exists, leaving it alone.");
} else {
  writeFileSync(
    ".env.local",
    [
      "ADMIN_EMAIL=studio@cavora.test",
      `ADMIN_PASSWORD=${randomBytes(9).toString("base64url")}`,
      `CRON_SECRET=${randomBytes(24).toString("hex")}`,
      "SITE_URL=http://localhost:4144",
      "",
    ].join("\n"),
  );
  console.log("Created .env.local. Your studio login is inside it.");
}

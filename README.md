# Cavora

Booking site for Cavora: a live lash designer, online booking, client accounts, reminders, an eye scan with lash try-on, and an admin area.

## Run it

    npm install
    npm run setup     # once: creates .env.local with a private admin login
    npm run dev       # http://localhost:4144

Data is kept in `.data/`. Delete that folder to start fresh. Sign in with the `ADMIN_EMAIL` and `ADMIN_PASSWORD` from `.env.local` to reach the admin area at `/admin`.

## Put it live on Vercel

1. `npx vercel login`, then `npx vercel link` in this folder.
2. In the Vercel project, open Storage and add a Postgres database (Neon). It sets `DATABASE_URL` for you.
3. Under Settings, Environment Variables, add `ADMIN_EMAIL`, a strong new `ADMIN_PASSWORD`, `CRON_SECRET` (any long random string) and `SITE_URL`.
4. For email, add `GMAIL_USER` and `GMAIL_APP_PASSWORD` (an app password from myaccount.google.com/apppasswords, not your normal password). Gmail allows about 500 emails a day. With your own domain you can use resend.com instead: `RESEND_API_KEY` and `EMAIL_FROM`.
5. `npx vercel --prod`, or push to the `main` branch once the project is connected to GitHub.

The site runs in Frankfurt (`regions` in `vercel.json`). Create the database in the same region, because every page asks it several questions.

Tables, the starting menu and the admin login are created on the first visit.

## Reminders

- Booking, moving and cancelling email the client and the studio (the admin login address) straight away.
- Every second day before a visit (when 2, 4, 6… days are left) the client gets a countdown email. Clients can turn reminders off in their account.
- Client emails carry a private link that cancels that one visit without signing in, until changes close. Opening the link only shows the visit; a button cancels it.
- A daily job (`vercel.json`, 07:00 Lagos) sends the countdowns, reminds every client booked for that day or the next, and invites clients back when an infill is due.
- While the studio dashboard or a client account is open, due reminders also go out every minute or so. The two-hour reminder depends on this, because Vercel's free plan allows one scheduled run a day. On a paid plan, change the schedule to `*/15 * * * *`.
- The calendar file has its own alarms, one day and two hours before.

## Change the website

Sign in and open `/admin`, then the Website tab. Every change saves as a draft and shows in the preview beside it. Visitors see it when you press Publish. Services and prices are in the Menu tab; hours, contact details and the discount are in Hours and details. Uploaded photos are kept in the database.

## Eye scan

It runs in the visitor's browser with Google's MediaPipe face mapping. No picture is sent anywhere. The engine is copied into `public/scan` by `npm run dev` and `npm run build`; the 3.6 MB face model is downloaded from Google the first time someone scans. Browsers only open a camera on `localhost` or `https`, so a phone on your Wi-Fi can use a photo but not the camera until the site is live.

## Test it

    npm run build
    $env:CAVORA_DATA=".data/test"; $env:SMTP_URL="smtp://127.0.0.1:2525"; $env:EMAIL_FROM="Cavora <test@example.test>"; npx next start -p 4145
    node --env-file=.env.local tests/e2e.mjs http://localhost:4145

# Ranch Tycoon v2

A private list of ranches, kept up to date from Land.com emails and by Claude.
Next.js on Vercel, with Supabase for accounts and data. The original Replit app is
untouched in the rest of this repo.

**This repo is public. Do not commit real emails, saved property lists or keys.**

## How it works

- `gmail/` is a Google Apps Script. It runs hourly in your own Google account, finds
  Land.com emails and posts only those to `/api/ingest`. The app has no Gmail access.
- `lib/landEmail.ts` reads the emails. It decodes tracking links and never opens them.
- `/mcp` is the Claude connector. Claude signs in through Supabase and can list, add,
  update and remove ranches, and record parcel facts with a source and an estimate flag.
- Row level security in `supabase/migrations` keeps each account's data separate.

## Set up

1. **Supabase:** create a project and run the file in `supabase/migrations`. Then:
   - Authentication > URL Configuration: set the site URL to the app's address, and
     allow `https://YOUR-APP/auth/callback**` as a redirect.
   - Authentication > OAuth Server: turn it on, set the authorization path to
     `/oauth/consent`, and allow dynamic client registration.
   - JWT signing keys: use an asymmetric key (ES256).
   - After creating your account, turn off new sign-ups if the app is only for you.
2. **Vercel:** import this repo with **Root Directory** set to `v2`. Add the variables in
   `.env.example`. Previews build from any branch; set the production branch in Git settings.
3. **Gmail:** create a project at script.google.com with the two files in `gmail/`. In Project
   Settings, add the script properties `APP_URL` and `EMAIL_KEY` (made in the app's Settings
   page). Run `setup` once and approve access.
4. **Claude:** add `https://YOUR-APP/mcp` as a custom connector and log in.

Google asks for read access to Gmail as a whole because it offers nothing narrower. The
script's search limits what it reads, and it is short enough to check in `gmail/Code.gs`.

## Run it

    npm install && npm test && npm run dev

## Not built yet

- Automatic lookups: elevation, wells, parcel boundary, public land. Each should fail on
  its own without blocking the others.
- Uploading map screenshots in the form. For now, send them to Claude, which can record
  what it reads as estimates.
- Rechecking saved listings: emails miss some price and status changes. Read Land.com's
  terms before automating this.
- The 3D view.

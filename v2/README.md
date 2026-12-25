# Ranch Tycoon v2

A rebuild in progress. The original Replit app is untouched in the rest of this repo.

## Built

`src/landEmail.ts` reads two kinds of Land.com email: "Property saved" and the weekly
"Favorite Property Alert". It returns one record per property, with price and status history.
It makes no network calls. Tracking links are decoded, never opened.

It checks the sender's address, but an address can be forged. Whatever receives the
mail must also verify DKIM before passing a message in.

    npm install && npm test

## Not built yet

- Receiving email, database, accounts, and the app itself
- Listing page reader (map point, current price and status)
- Lookups: elevation, wells, parcel boundary, public land. Each should fail on its own
  without blocking the others.
- Map screenshot fallback when no parcel data exists, with results marked as estimates

## Known from real data

- Many rural addresses have no house number, so start lookups from a map point.
- Emails miss some price and status changes, so saved listings need rechecking.

This repo is public. Do not commit real emails, saved property lists or API keys.

# Pixel Wall · جدار البكسل

A shared 32×32 pixel canvas in the spirit of r/place. Visitors join instantly with no account, pick a color, paint one cell, then wait 5 seconds. Everyone sees the board update in real time, along with a live "N people drawing now" counter.

Available in **Arabic, English and French** (العربية · English · Français), with full right-to-left support for Arabic.

Built with **Vite (vanilla JS)** and **Supabase**: Anonymous Sign-ins, Postgres + RLS, an RPC function, and Realtime (Postgres Changes + Presence).

## How it works

| Piece | What it does |
| --- | --- |
| `public.pixels` | One row per painted cell (`x`, `y`, `color`, `updated_by`, `updated_at`). Anyone can read it; nobody can write to it directly (RLS, no insert/update policy). |
| `public.cooldowns` | Last placement time per user. Not readable or writable from the API. |
| `public.place_pixel(px, py, pcolor)` | `security definer` RPC, the only way to paint. It needs a signed-in user and enforces the 5 s cooldown atomically (`insert … on conflict … do update … where last_placed_at <= now() - 5s`), so spamming or parallel requests can't bypass it. |
| Realtime channel `pixel-wall` | `postgres_changes` on `pixels` repaints cells live. Presence (keyed by user id, so several tabs count as one person) powers the online counter. |

Everything is in a single migration: [`supabase/migrations/`](supabase/migrations).

## Languages

The UI comes in Arabic, English and French, with an AR / EN / FR switcher in the header.

- **Default language:** the saved choice if there is one, otherwise the browser language (`ar*` → Arabic, `fr*` → French, anything else → English). The choice is saved in `localStorage`; if storage is blocked, the app still works.
- **Switching without a reload:** switching updates `<html lang>` and `dir` (`rtl` for Arabic, `ltr` otherwise) and re-renders the text instantly. The board, the Realtime connection and a running cooldown keep going.
- **Plurals:** the online counter uses `Intl.PluralRules`, so every language gets correct forms. For example, Arabic has six: شخص واحد / شخصان / 3 أشخاص / 11 شخصًا… and French reads "1 personne / 2 personnes".

All strings live in [`src/i18n.js`](src/i18n.js). To add a string, add the key to all three dictionaries and use `t('key', { params })` in code, or `data-i18n="key"` / `data-i18n-attr="aria-label:key"` in HTML. To add a language, add a dictionary plus an entry in `LANGS`.

## Local setup

Requirements: Node 20+, Docker.

```bash
npm install
npx supabase start            # starts the local stack and applies the migration
cp .env.example .env.local    # then paste API URL + publishable key from:
npx supabase status
npm run dev
```

Anonymous sign-ins are enabled in `supabase/config.jsonc` (`auth.enable_anonymous_sign_ins`).

### Backend test

```bash
npm run test:db
```

This signs in anonymously against the local stack and checks that:
- the first `place_pixel` succeeds
- an immediate second call fails with `cooldown`
- a direct insert is rejected by RLS
- non-signed-in callers can't use the RPC
- 5 parallel calls produce exactly 1 success

### Test on a phone (same Wi-Fi)

1. Find your PC's LAN IP: `ip -4 addr` (e.g. `192.168.1.20`).
2. In `.env.local`, set `VITE_SUPABASE_URL=http://192.168.1.20:54321`.
3. Run `npm run dev -- --host` and open `http://192.168.1.20:5173` on the phone.

If it doesn't load, your firewall may be blocking ports 5173/54321.

## Deploy

1. Create a Supabase Cloud project, then `npx supabase link` and `npx supabase db push`.
2. In the dashboard, enable **Anonymous sign-ins** (Authentication → Sign In / Providers). For live demos, raise the anonymous sign-in rate limit (default 30/hour per IP; a whole room on one Wi-Fi shares an IP).
3. Import this repo in Vercel (framework preset: Vite) and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from the cloud project.

Only the **publishable** key goes in the frontend. Never put the secret/service key in a `VITE_` variable.

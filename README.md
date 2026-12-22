# LetEmCook

A mobile-first personal recipe cookbook prototype built with Next.js, TypeScript, and the App Router.

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Use `npm run build` to create a production build and `npm start` to run it.

## Prototype notes

- Recipes are stored in a Supabase `recipes` table and loaded on page start; favorites, edits, copies, and new recipes persist to Supabase. If Supabase is unreachable, the built-in sample recipes are shown as a fallback.
- Recipe creation supports website/video links, pasted text, a local photo, and manual entry. HTTPS links are read server-side for published schema.org Recipe data and page metadata; extracted details open as an editable draft. Pages without structured recipe data need manual ingredient and step entry. Video transcripts are not extracted.
- The link-import endpoint accepts public HTTPS hosts only, follows a limited number of redirects, pins DNS lookups to public addresses, and applies request-size and timeout limits.
- No authentication, cloud photo upload, AI extraction, or database service is connected.
- Recipes are private to the personal cookbook in this prototype. The shared view shows explicitly attributed examples; adding one makes an editable copy and leaves the original unchanged.
- Metric/imperial display converts common mass and volume units, scales supported fractions and quantities in method text, and leaves unrecognized units unchanged. Original recipe amounts are not overwritten.
- The interface can be switched between English, Dutch, and Spanish for the current page session. Imported recipe titles, ingredients, and instructions stay in their source language rather than being silently translated.
- Servings, favorites, ingredient and step check-offs, and recipe editing/reordering are included as local UI.
- The web app manifest and service worker provide an installable app shell. Recipe and account data are not persisted or synchronized.

The first hosted version is intended for Vercel. Supabase Auth, Postgres, and private photo storage are future integrations; do not treat this demo as an authenticated or secure multi-user service.

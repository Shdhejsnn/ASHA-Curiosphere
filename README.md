# ASHA Awaaz

A voice-first web app for India's ASHA health workers. She opens the same form she fills today, presses one button and speaks in her own language; each detail drops into the right field, she checks it and presses **Submit**.

Built for the Scaler x Wispr Flow hackathon, "India Runs on Voice" (healthcare track).

## Status

Phase 1 (digital forms) of 7 is done:

- 14 forms copied field by field from official national formats (household folder, CBAC, HBNC, HBYC, pregnancy registration, ANC, delivery, immunisation, eligible couple, child feeding, malaria M-1, TB support, death notification, village meeting), in English and Hindi
- Each form is one definition file in `src/forms/defs`; the screen is drawn from it, and Phase 2's voice filling will use the same definitions
- Each person's page lists only the forms that apply (CBAC for 30+, HBNC for newborns, and so on) and suggests the next visit
- Submit checks required fields and ranges, saves to Supabase and updates the register (pregnancy registered, delivery adds the babies, death closes the record)
- `npm test` runs 77 checks on the form definitions, CBAC scoring, ages and dates

Next: Phase 2, speak and the fields fill.

## Run it locally

1. Install Node.js 20 or newer.
2. Copy `.env.example` to `.env` and fill in the Gemini key and Supabase URL and publishable key. Never commit `.env`.
3. Create the database tables: connect the Supabase project to this GitHub repo so it applies `supabase/migrations`, or run those SQL files in order in the Supabase SQL editor.
4. `npm install`, then `npm run dev`, and open http://localhost:3000.

On a phone on the same Wi-Fi, open `http://<your-computer-ip>:3000`.

## Demo logins (made-up people)

| User | Role | PIN |
| --- | --- | --- |
| Sunita Devi | ASHA | 1111 |
| Kavita Sharma | ANM | 2222 |
| Dr. Rakesh Verma | Medical Officer | 3333 |
| Meera Yadav | ASHA Facilitator | 4444 |

These PINs and the open database policies are for the demo only, with synthetic data. Real authentication and per-user access rules come before any real data.

## Project layout

- `src/app` - pages (login, home) and API routes (server-side Gemini calls)
- `src/lib` - Supabase client, Gemini helper, shared types
- `supabase/migrations` - database schema and the demo village
- `scripts/generate-demo-seed.mjs` - regenerates the demo village migration

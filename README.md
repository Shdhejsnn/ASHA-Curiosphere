# ASHA Awaaz

A voice-first web app for India's ASHA health workers. She opens the same form she fills today, presses one button and speaks in her own language; each detail drops into the right field, she checks it and presses **Submit**.

Built for the Scaler x Wispr Flow hackathon, "India Runs on Voice" (healthcare track).

## Status

Phase 6 (polish and demo), the last of the 7 build phases (0-6), is done:

- **New design.** Deep teal and saffron with an indigo-violet gradient reserved for everything you speak to; rounded cards, icons (lucide), skeleton loading, a greeting header, and a bottom navigation bar for the ASHA (Today, Houses, Earnings, Offline). Design tokens are in `src/app/globals.css`; shared pieces in `src/components/ui`.
- **One language at a time:** English by default; the globe button on every screen switches the whole app (labels, forms, messages and spoken prompts) to Hindi and back, remembered on the device (`src/lib/i18n.tsx`).
- **UX rules followed:** touch targets of at least 48 px; status always shown with an icon and words, never colour alone; visible focus rings; animations off for people who ask for reduced motion; required-field progress on every form.
- **Big round mic** with a pulsing ring and live level bars; voice-filled fields shown green (heard clearly), yellow with a one-tap "Correct" (please check) or red (required and empty).
- **Say which form:** on a person's page, say "सात दिन वाला नवजात विज़िट" or "दूसरी एएनसी" and that form and visit open (online via Gemini, offline via the on-phone model; matching rules in `src/forms/pick.ts`).
- **Demo kit:** `docs/DEMO.md` (2-minute script, checklist, fallbacks); `npm run demo:reset` (dry run) or `npm run demo:reset -- --yes` puts the demo village back to the start; clean backup recordings in `test-audio/synthetic/` (regenerate with `npm run voice-eval`), including `demo-red.wav` for the stage visit.

Phase 5 (offline):

- **Works with no network.** The village (households, people, forms, alerts, incentives) is kept on the phone and refreshed whenever online. Every save goes into an outbox on the phone and is sent in order as soon as there is network; nothing is lost offline. Pages and build files are kept by a service worker (`public/sw.js`, production builds only).
- Danger rules, red alerts, the Today list and incentives all work offline, because they run on the phone.
- **Hindi speech without network:** AI4Bharat IndicConformer Hindi (int8, 140 MB, CC-BY-4.0, [ngiftsun/indicconformer-hi-int8-sherpa](https://huggingface.co/ngiftsun/indicconformer-hi-int8-sherpa)) runs in the browser with ONNX Runtime Web in a web worker. The audio features are re-implemented in TypeScript and checked against kaldi-native-fbank. Downloaded once from **Offline settings**.
- Offline, voice is matched to fields by fixed rules (Hindi number words, हाँ/नहीं, the form's Hindi labels); every value is shown yellow for the ASHA to check. One question at a time (number or yes/no) is the most reliable offline path.
- Page addresses use the query string (`/member?id=...`) so each page is one file the phone can keep.

To try it: `npm run build && npm start`, log in once with network, download Hindi speech in Offline settings, then turn the network off.

Phase 4 (supervisor screens):

- ANM, ASHA Facilitator, CHO and Medical Officer log in to `/supervisor`, each with their own tabs: **Alerts**, **Check forms**, **High risk**, **Claims**, **Export** (CHO: NCD, TB and malaria; MO: red, escalated and deaths)
- Alerts arrive live (Supabase Realtime, polling every 30 s as a backup) with a sound, a browser notification and a banner; supervisors acknowledge, call the ASHA and record the outcome. A red alert unacknowledged for 30 minutes is escalated to the MO
- Form checking: each form shown read-only with which fields came from voice, the words heard and the transcript; Verify or Return with a note. Returned forms appear on the ASHA's Today list
- Claims: verify or reject each incentive line; the ASHA sees what was verified
- Export: any form for any month as a CSV spreadsheet (Hindi-safe for Excel)

Phase 3 (what happens after Submit):

- Danger-sign rules (`src/rules/danger.ts`) run on every submitted form: fixed checks, no AI. Thresholds come from the forms themselves where printed (HBNC: newborn temperature, weight, sepsis signs, mother's pads and fever; CBAC: score above 4, any Part B symptom) and from the BRD drafts otherwise. **Draft: a clinician must verify them before any real use.**
- A red result opens a full-screen alert, spoken in Hindi, with reasons, what to do, a 108 call button and the referral decision (referred, already at facility, or family refused with a reason). Amber marks the person as high-risk.
- Today's due list on the home screen, worked out live from birth dates, pregnancies and past forms (`src/rules/due.ts`): newborn visit days, ANC, delivery due, HBYC months, vaccines from the National Immunization Schedule, TB doses, Antara, CBAC. A **Briefing** button reads it aloud in Hindi.
- Incentives logged per submission at the national NHM 2025-26 rates (`src/rules/incentives.ts`, with Annexure I references); **My incentives** shows the month's total.
- `npm test` runs 132 checks, including rule boundaries (BP 139/89 green, 140/90 amber, 160/110 red; Hb 6.9 red, 7.0 amber).

Phase 2 (speak and the fields fill):

- Big **Speak** button on every form. She talks in any Indian language; the app records 16 kHz WAV in the browser, Gemini transcribes it, and the words are matched only against the open form's fields
- Gemini must answer in a strict JSON shape built from the form (valid field ids, types and options only); every value is checked again for range, option and date, and anything nobody actually said is dropped or marked unsure
- Filled fields turn green, unsure ones yellow (with a "Correct" button), required empty ones red; Submit waits until yellow ones are checked
- The app then asks out loud, in Hindi, for each missing or unsure field (Answer or Skip), and can read the filled values back
- Each submission stores which fields came from voice, the words heard and the transcript, for supervisor review
- Model racing: if one Gemini model is busy or slow, the next starts; a better model gets a short grace period over a lighter one
- `npm run voice-eval` speaks 9 test visits (Hindi, Hinglish, one Marathi) through the real pipeline and scores every field

Phase 1 (digital forms): 14 official forms in `src/forms/defs`, person pages that list only the forms that apply, Submit that keeps the register in step.

Next: hosting (e.g. Vercel, with HTTPS so phones allow the mic) and rehearsals with real voices.

## Run it locally

1. Install Node.js 20 or newer.
2. Copy `.env.example` to `.env` and fill in the Gemini key and Supabase URL and publishable key. Never commit `.env`.
3. Create the database tables: connect the Supabase project to this GitHub repo so it applies `supabase/migrations`, or run those SQL files in order in the Supabase SQL editor.
4. `npm install`, then `npm run dev`, and open http://localhost:3000.

### On a phone

Browsers only allow the microphone on secure pages. Two ways:

- Easiest: run `npm run dev:phone`. On the phone, open Chrome, go to `chrome://flags/#unsafely-treat-insecure-origin-as-secure`, add `http://<your-computer-ip>:3000`, enable it and relaunch Chrome. Then open that address.
- Or run `npm run dev:https` and open `https://<your-computer-ip>:3000`, accepting the certificate warning once.

### Voice test with your own recordings

Put recordings in `test-audio/` (git-ignored) and list them in `test-audio/cases.json`:
`[{ "id": "01", "file": "01-household.wav", "form": "F1", "expect": { "head_name": "Ramesh Yadav" } }]`, then run `npm run voice-eval` while the app is running (set `BASE` if not on port 3000). WAV works everywhere; check other formats with one file first.

Gemini free keys have a per-minute request limit. One visit uses 2-4 requests; the evaluation uses about 20 per run.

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

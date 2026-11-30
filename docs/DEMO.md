# ASHA Awaaz: stage demo

Two minutes, two screens: a **phone** (or a laptop window at phone size) as the ASHA, and a **laptop** as the ANM's dashboard.

## Before you go on stage (15 minutes)

1. `node --env-file=.env scripts/demo-reset.mjs --yes` puts the village back to the start.
2. `npm run build && npm start` (production mode; offline only works in this mode).
3. Phone: open the app, log in as **Sunita Devi** (PIN 1111). Go to **Offline** and check "Downloaded and ready" for Hindi speech. If not, download it on Wi-Fi now.
4. Laptop: log in as **Kavita Sharma** (ANM, PIN 2222). Click **Allow alerts**.
5. Do one silent test: Offline tab, **Test**, say "एक सौ साठ बाई एक सौ दस".
6. Check the Gemini quota is not used up. The free tier runs out after about 10 voice fills; turn on billing for the demo day.
7. Phone volume up, screen brightness up, do-not-disturb on.

**Backup if the mic or room noise fails:** play `test-audio/synthetic/demo-red.wav` from a second device next to the phone mic. It says exactly the visit below.

## The script

| Time | Say | Do |
|---|---|---|
| 0:00 | "India has 10 lakh ASHA workers. Every home visit is written twice, on paper and in an app, and danger signs still get missed. More than half of maternal deaths in one UP study happened at home or on the way." | Phone on the **Today** screen. |
| 0:20 | "This is Sunita, an ASHA in Rampur. Her day is already planned: urgent visits first. She can even listen to it." | Tap **Briefing · सुनें** for 3 seconds, then stop. |
| 0:30 | "She opens the same government ANC form she uses today, and just speaks." | Tap **Sunita Yadav** (ANC), then the **mic**. |
| 0:35 | Speak in Hindi: **"सुनीता का बीपी एक सौ साठ बाई एक सौ दस है। एचबी साढ़े आठ है। दो दिन से तेज़ सिर दर्द है और धुंधला दिख रहा है। पैरों में सूजन है। आयरन की तीस गोलियाँ दीं। बच्चे की हलचल ठीक है।"** | Tap stop. |
| 0:55 | "Every number lands in the right box. Green means heard clearly; yellow means please check. Anything missing, it asks for in Hindi." | Point at the green fields and the question card. Tap **Skip** or answer. |
| 1:10 | "She presses Submit. The danger rules are fixed medical rules, not AI, so they are predictable." | Tap **Submit**. The red **DANGER** screen speaks. |
| 1:20 | "And at the same moment…" | Turn to the laptop: the red alert has arrived on the ANM's dashboard. |
| 1:30 | "She records the referral. Her incentive is logged automatically." | Phone: **Referred now**, **Save**. |
| 1:40 | "No network in the village? Watch." | Phone: airplane mode on. Open another form, speak, it still fills (yellow) and saves on the phone. Airplane off: it sends itself. |
| 1:55 | "ASHA Awaaz: she speaks, the register writes itself, and no danger sign gets missed." | |

## Other things to show if asked

- **Say which form:** on a person's page, tap **Say which form** and say "सात दिन वाला नवजात विज़िट" or "दूसरी एएनसी".
- **Read back:** after a voice fill, **Read back · सुनें** reads the values aloud for checking.
- **Supervisor checks:** ANM's **Check forms** tab: verify or return a form with a note; the ASHA sees it on her Today list.
- **Earnings:** the ASHA's Earnings tab, with NHM 2025-26 national rates.
- **All 14 forms** are the official national formats; each form page links to its source.

## If something goes wrong

| Problem | Fix |
|---|---|
| "All Gemini models failed or are busy" | Quota or overload. Turn on airplane mode: the on-phone Hindi model takes over. |
| Alert does not appear on the laptop | It refreshes every 30 seconds at most; reload the page. |
| Old data on screen after a reset | Log out and in again on that device. |
| Mic does nothing | Browser mic permission: use `npm run dev:https` for a phone on the same Wi-Fi, or `localhost` on the laptop. |

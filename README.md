# Life Planner

A phone-friendly planner for two: Health, Study, Travel, Food and Finance. Everything is editable in the app, and it is hosted free on GitHub Pages.

Live site: `https://<your-github-username>.github.io/life-planner/`

## How it works

- **No login, no server.** The planner opens straight away and saves your data in your own phone's browser (local storage). Your planner data is never sent to a server in readable form (live sync, if you turn it on, sends it encrypted). Outside requests: the Figtree and Instrument Serif fonts from Google Fonts, and, only when you use the Travel map, map pictures from OpenStreetMap and the lookups listed under *Travel* below.
- **Hosting:** this repo is deployed to GitHub Pages by `.github/workflows/deploy.yml` on every push to `main`. The workflow runs the tests first and only deploys if they pass.
- **Privacy:** this repo contains code only — no names, amounts or tokens.
- **Sharing:** *Settings → Share with your partner* makes a **view-only** copy: a link (or a file) with a snapshot of your planner inside it. The snapshot sits after the `#` in the link, which browsers never send to any server. Anyone who opens the link can look but not change anything, with no login. Anyone who has the link can read it, so send it privately, and send a new link whenever you want fresh progress to show.

## Getting started

Your plan is already published with the site, **locked with a passphrase** (`public/preload.enc.json`). Without the passphrase it is just scrambled data, so it is safe in this public repo.

1. Open the site on your phone. It asks for the passphrase once.
2. Tap **Make this my planner** (or **Just look (read-only)** on your partner's phone). Everything — routines, bills, payoffs, targets — is already there. Then just pick who you are.
3. Back up now and then: *Settings → Download backup*. Your own ticks and edits live only on that phone; clearing browser data or losing the phone loses them unless you have a backup (the app reminds you every two weeks). **On an iPhone, also add the site to your Home Screen** (Share → Add to Home Screen): otherwise Safari can clear a site's saved data after about a week of not using it, and private tabs don't keep it at all.
4. To show your partner your latest progress: *Settings → Share view-only link* (or *Download view-only file*) and send it privately.

Her phone remembers what it was given, so she can reopen the site any time (use the 👤 chip to look as either person). *Remove this copy* in the banner clears it. Links carry a lot of data and are often long; if one gets cut off in a chat app, send the file instead.

### Updating the published plan

The published plan is a snapshot: it has the routines, bills and targets, not anyone's ticks. To change it, download a backup from the app and make a new locked file:

```bash
node --experimental-strip-types scripts/make-preload.mjs <snapshot.json>   # prints a new passphrase, or set PRELOAD_PASSPHRASE
```

Then commit `public/preload.enc.json`. (The plain snapshot must never be committed.)

## Developing

```bash
npm install
npm run dev     # local preview
npm test        # unit and component tests
npm run build   # typecheck + production build
```

## Using it

- **Today:** progress rings, today's checklist, a money snapshot, anything still due this week/month, and a weekly wins recap. Tap the circle to tick; routines with a time rule (bedtime, wake-up) ask for the time and mark a miss if it breaks the rule. Habits you each do are ticked separately; "Shared" items count when either of you ticks. The 👤 chip switches who you're ticking for. Confetti when a bucket hits 100%. A week strip (tap a day to open the calendar), an **Up next** card with your next events, a **Coming up** card counting down to the next trip or flight, a headline like “3 of 7 done today” with your longest daily streak, and a floating **+** to add an expense, event or shopping item in two taps.
- **Calendar:** a month grid that starts at the plan's first day (26 Oct 2026) and has **no end and no limit** in either direction (jump to any month or year). Dots show events and weekday-specific routines, past days are shaded by how much got done, and tapping a day shows its routines (tick today's), events and nights in. Planned trips (every day of a dated trip) and flights (the days they leave and return) show too, with links into Travel; a trip with only a month is listed above the grid. Add your own events, optionally repeating weekly, every 2 weeks, monthly or yearly with no end date; there is also an **Agenda** list of what is coming up.
- **Health:** a monthly scorecard (ticks versus what was expected), an activity log (run, walk, calisthenics, swim, weights) with a week summary, sleep rhythm (on-time bedtimes and wake-ups, average times), the every-2-weeks night in (ideas, votes, rotating host, a log of past nights), and the spiritual routines with a rotating Bible-study lead. Monthly appointments show when they're next due.
- **Food:** the shopping rhythm with next-due dates, a shared shopping list grouped by store, the groceries budget against receipts logged in Finance, and date nights this month. A **Log a grocery receipt** card: type just the total, or snap/choose a photo of the receipt (kept on that phone only, not in backups or shared copies). It counts as a Groceries expense, so the groceries budget and Finance update too. The farmers market is a monthly Tuesday trip, shown on each Tuesday until ticked that month.
- **Study:** Sunday milestones for the coming week (with carry-over of unfinished ones), a four-week completion history, and trivia: claim a topic, your partner writes questions, then play; scores by person and topic.
- **Travel:** places with drive hours (6 hours or less = monthly, farther = every 3 months), notes and estimated cost, a trip-rhythm card (last trip, next due, where to go next), and a plan of trips.
- **Finance details:** a monthly bill can be ended ("Paid off: stop after this month"): earlier months keep it, later months leave it out. Payoffs that were cleared are not listed again in later months. Grocery receipts use up the food bill instead of adding to it. Bank files where purchases are positive can be imported with the "Purchases are positive" box.
- **Navigation on a phone:** the bottom bar shows Today, Calendar, Health, **More** (Study, Travel, Food), Finance and Settings. On a laptop everything sits in the left sidebar.
- **Offline:** a small service worker (public/sw.js) keeps a copy of the app so it opens with no signal. The page itself is always fetched fresh when online, so a new version is never held back. If a phone ever shows an old version, close and reopen the app once.
  - **Map and search.** A map (OpenStreetMap pictures, drag and zoom, no account) shows places you have **been**, are **going** to or **wish** to visit, your **starting point**, and **flights** as arcs. Search a city, address or landmark; it suggests matches as you type and shows the drive time by road (and a Google Maps link to compare) and the flight time estimate from your starting point. Set the starting point with *Use my location* or by typing a city. A place with no pin shows *Find on map*: search for it, or tap the map where it is. *Locate them* looks up several places at once (one at a time, only when you press it, and only clear single matches are saved).
  - **Where the lookups go.** Search text and map position go to Photon (photon.komoot.io) and, as a fallback, Nominatim (nominatim.openstreetmap.org), both OpenStreetMap services; the driving route goes to the public OSRM server (router.project-osrm.org, no live traffic, so it can differ from Google by some minutes). Nothing else from the planner is sent. Flight time is an estimate of gate-to-gate time, not a timetable.
  - **Optional Google search.** *Settings → Google Maps search*: paste your own Google Maps key (Places API (New), restricted to this site) and search uses Google instead, which finds businesses and small venues. The key is kept in your planner data (and syncs, encrypted), is **left out of view-only links**, and is included in backup files, so treat a backup as private.
  - **Trips.** Plan a trip with a month, or add exact **start and end dates**. Tap a trip for its page: dates, a **budget** (gas for the drive, flights logged for that trip, other costs you add, with a total), a shared **packing list**, and **where we are staying** with notes and confirmation numbers. **Today** shows the next trip or flight ("Austin in 41 days"), and the **Calendar** marks trip days and flight days. A trip is linked to a flight when it is for the same place and the flight leaves inside the trip (or in its month, for month-only trips).
  - **Gas.** *Settings → Gas for trips*: miles per gallon and price per gallon (25 mpg and $3.00 are placeholder guesses until you set them). Each place and trip shows a round-trip gas estimate with where the miles came from: road distance (saved from the route), estimated from the map, or a rough guess from the typed drive hours. Always shown with a "~".
  - **Journal.** A visited place has a **Journal**: a note (syncs with the planner) and up to 6 photos. Photos are shrunk and kept only on the phone that took them: they are not synced, not in backups and not in view-only copies, and are removed when the place is deleted or the phone is erased.
- **Finance:** eight sections. *Overview:* income, spending, net and savings tiles, a spending-by-category donut, a checklist of transfers to make (deposit, tax, tithe, savings, payoffs), a could-cancel / already-cancelled savings tracker, debt payoff progress and insights. *Transactions:* a searchable, sortable ledger with extra-spending budget, manual expenses and **bank CSV import** (auto-categorised, duplicates skipped). *Month vs Month:* income vs spend bars, net per month and a per-category trend. *Budget:* budget vs actual by category with status labels. *Bills:* tick off paid bills, mark subscriptions as could-cancel / cancelled, manage payoffs. *Savings* and *Plan* (eight-month forecast). *Insights:* big picture, category callouts, trends and wins. On Overview, click a slice of the spending donut (or its row) to dim the others and see that category's bills and spending on the right; click again to restore.

  **Amounts mirror real life.** Ticking a bill pays its full amount; tap the amount next to a ticked bill (✎ on a one-time payoff) to change what you really paid, e.g. $95 of a $120 bill. It then shows "$25 to go" and counts as part-paid. The same ✎ appears on every Transactions row (logged spending can also change its date and note), on savings entries, and on a ticked transfer ("Sent $8,000 of $10,000"). The spending donut shows paid money in colour and a faded "still to pay" part for each category, with "Paid X of Y planned" underneath; the Bills progress bar, payoff card, net, savings and the month-end report all follow the amounts you enter. Months with imported bank lines trust the bank and show no "still to pay". Several payments on one bill are not tracked: one amount per bill per month.

  **Changing the plan from Budget.** In *Budget*, edit a category's number (say Housing $1,700 to $1,900) and the bills in that category become that total (shared in proportion if there are several), so the plan, "Left after bills", forecast, charts, budget and report all use it with no second edit. Earlier months keep what was really paid: before a bill's amount changes, each payment from a previous month that followed the bill is pinned to its old amount, while this month's ticked bills follow the new amount, even one that was saved with its own amount (a rent ticked at $1,700 becomes $1,730 when you set the budget to what you really paid). Retyping a category's current number in Budget re-syncs this month's ticked bills to it, which repairs a payment left behind at an old amount. A category with no bills (dining, beauty and so on) keeps your number as a plain limit. In the paid-amount box on a ticked bill, typing a different amount offers *Also make Rent $1,900 from now on*, and editing a bill in its own form protects earlier payments the same way.
  **Adding a bill for one month, and editing planned amounts.** On *Bills*, *Add a bill for this month* saves a one-off bill (name, amount, category, optionally already paid) that counts in that month's plan, donut, budget and report and nowhere else; it is listed under *Added for {month}*, can be ticked, edited and deleted, and stays out of the payoff progress. Tap the pencil beside any monthly bill's amount to change what it is planned to cost: *Just this month* saves a one-month amount (`bill_months`) and leaves the bill and other months alone (typing the bill's own amount again removes it), while *This month and every month after* changes the bill like a Budget edit does (earlier months keep what was paid). The forecast and the month on screen use the one-month amounts; month-to-month trend views use the bill's own amount.
  **Paid every two weeks (Pay tab).** Set the amount that goes into the joint account every two weeks and the date of one real payday (settings `pay_amount`, `pay_anchor`); every payday is worked out from there. Tick each payday once the money shows in the account (the amount is kept as it was when ticked, so a later schedule change does not rewrite it); change one payday's amount or the day it really landed, skip one that does not come, or add an extra deposit (`paychecks`). A month's income is the paydays that fall in it, so a three-payday month shows the extra paycheck and the plan, left after bills, savings and forecast use it. Until a schedule is saved, the old monthly income is used. The month-by-month trend views still use the month on screen's income.
- **Settings:** names, colors, targets (savings, extra-spending budget, 2-week cycle start), sharing, backup and restore, a **Starter plan** loader (adds the preloaded routines, bills and payoffs that are missing, never overwriting anything), an **Appearance** switch (match phone / light / dark), an optional **App PIN** that re-locks the app when you leave it (choose how long you can be away: immediately, 1, 5 or 15 minutes, or only when the app is closed), **Log out** (forget who is using the phone; data stays) and **Erase this phone**.

## Look and layout

The app has a light and a dark palette (Settings → Appearance), quiet flat cards, and a wide-screen layout: on a laptop the bottom bar becomes a left sidebar and cards flow into two or three columns. Phones keep the single-column layout.

## The look and colour themes

There is one look, made with the unslop skill by Damir Sokolovsky (CC BY 4.0): quiet warm-grey paper surfaces, one accent colour (navy by default, seven other themes in Settings), no glass, glow or gradients, one set of line icons instead of emoji, Figtree text with Instrument Serif headings, and sentence-case labels. The progress ring is the one rich element. There is no game layer (no levels, XP, mascot, badges, weekly boss or cheers): Today shows plain progress rings, the checklist, Up next and a momentum chart.

Settings → Appearance has the light/dark choice, a **Background** picker (Off by default, floating flowers or swimming fish) and a **Colour** picker with eight themes: Navy (default), Teal, Ocean, Rose, Plum, Forest, Sunset and Slate. The hero card, the heading underline and the partner colour follow the chosen theme. Choices are saved on each device (`lp.accent`, `lp.ambient`). The stylesheet's contrast tests check every theme against AA (4.5:1) in light and dark.

Touch screens on phones use plain card fills instead of blur, and reduced-transparency, reduced-motion and print settings are respected.

Settings → Appearance → **Background** picks an optional picture behind the page, per device (`lp.ambient`): off (default), floating flowers, or swimming fish over gently flowing water lines. It is decorative only (hidden from screen readers, never takes a tap, hidden when printing, still for people who ask for less motion).

## Month-end report

Open it from the card on Today (first week of a month) or from Settings. Pick any finished month since the plan began, or the current month "so far". It is worked out from what is already saved, so nothing about it is stored except your focus goals.

It covers: a scorecard (ticks per person against last month, completion, best streak, spending against last month), every routine ticked against what was expected (weakest first), health (workouts, bedtime and wake-up on time), study (milestones; trivia is all-time because answers carry no date), travel, food (groceries against the groceries bill, nights in), finance (income, spending, savings against the target, bills, payoffs, categories against budget and the biggest changes), the calendar, then **Wins** and **Improve next month**.

Improvement lines appear for: a routine under 60%, a category more than 10% over budget, any unpaid monthly bill, savings under the target, bedtime or wake-up on time under 70% of logged days, weeks with no workout, study milestones under half done and planned trips not done (at most 7). Wins: routines at 90% or more, every bill paid, savings at target, a category more than 10% under budget, a cleared payoff, a streak of 7 days or more, and (Anime) a boss beaten (at most 5). While a month is still going, rules that need a whole month do not judge.

Write up to three goals for next month at the bottom (saved and synced as a setting); next month's report opens by listing them with a tick box each. Get the report out with **Print or save as PDF**, **Copy as text** or **Download as file** (Markdown).

## Live sync (optional)

Two phones (or a phone and a laptop) can share one planner, so what either of you adds shows up on the other within seconds. There are no logins: you pair once with a code.

**One-time setup (already done for this project):** create a free Supabase project, then run `docs/supabase/setup.sql` once in its SQL Editor. The project URL and *publishable* key live in `src/lib/syncConfig.ts` (they are public by design; never put a service_role/secret key in the code).

**Pairing:** on the first phone open *Settings → Live sync → Start sharing* and keep the code it shows. On the other phone open *Settings → Live sync → Join with a code* and enter it. Joining replaces that phone's data with the shared planner (a backup file is downloaded first), so use a phone you have not used yet. Then pick who you are on that phone.

**How it works:** every row is encrypted on the phone with a key derived from the code before it is uploaded; the database only holds scrambled text and can only be reached through three small functions. If you both change the same item, the most recent change wins. Deletes are shared too. Each phone keeps working offline and catches up when it is back online. A small chip in the page header shows *Synced just now*, *Offline* or *Sync problem*; *Settings → Live sync → Test connection* checks the link.

**Good to know:** keep the code private (anyone with it can read and change the planner) and keep a copy: if you lose every phone and the code, the synced copy cannot be decrypted. Use one window of the app at a time. Receipt and journal photos, the light/dark and Anime/Classic choices and "who am I" stay on each phone; the PIN is shared by all paired devices. Importing a backup on a synced phone replaces the shared planner on every phone. A phone that is still on an older version of the app does not understand lists added in a newer one; when it updates it fetches everything again once, so nothing is lost. The free Supabase plan pauses an idle project after about a week; a weekly GitHub job (`.github/workflows/keepalive.yml`) pings it, and the planner keeps working locally if it is ever paused.

**One PIN for every device.** When a phone is sharing, the app PIN (Settings, App PIN) is stored in the shared, encrypted settings, so every paired device uses the same PIN: set or change it once and it applies everywhere after the next sync. A new device needs the pairing code **and** the PIN to join (a wrong PIN changes nothing on it). A phone that already had its own PIN shares it when it starts sharing (if the household has none); joining a household that has a PIN uses the household's. If you forget the PIN, set a new one in Settings on any device that is still logged in. The PIN is a lock on the door, not a second layer of encryption: the pairing code is still what unlocks the data.
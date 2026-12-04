# Progress and handoff notes

Where the build is, what's been decided, and what's waiting. Read this with
`CLAUDE.md` (the brief) at the start of a new session.

_Last updated: 4 Dec 2026 (arrive and leave: dropped events)._

## Build order status (CLAUDE.md §6)

| Step                                     | Status                                                                             |
| ---------------------------------------- | ---------------------------------------------------------------------------------- |
| 1. Scaffold                              | ✅ Done. Web build checked in Chromium (phone + desktop sizes)                     |
| 2. Data model + calculations + store     | ✅ Done. Checked against the owner's spreadsheet totals (locally, not committed)   |
| 3. Week view + day editor + clock in/out | ✅ Done. Web checked in Chromium (phone list, desktop table, dark mode)            |
| 4. Summaries, All weeks, Settings        | ✅ Done. Holidays and pay settings added; web checked in Chromium                  |
| 5. Charts                                | ✅ Done. Web checked in Chromium (phone, desktop, dark mode)                       |
| 6. Backup/restore + CSV                  | ✅ Done. Web checked in Chromium; owner's HTML data imported locally, totals match |
| 7. Clock-out reminder                    | ✅ Done. Web checked in Chromium; Android reminder needs a phone                   |
| 8. Pay calculator                        | ✅ Done. Web checked in Chromium                                                   |
| 8a. Arrive and leave (geofencing)        | ✅ Done. Test build 2 has it; owner trying it on a phone                           |
| 9. Polish, accessibility, device testing | In progress. Web accessibility audit done; phone testing with the owner            |

## Owner decisions (don't re-ask)

- **Name:** Punch'd (3 Nov 2026; was Clocked). Internal IDs stay "clocked"
  (see CLAUDE.md §4) so the installed app updates in place.
- **Logo:** the owner's artwork, gold brass knuckles smashing an alarm
  clock (2 Nov 2026).
- **Starting point:** the owner's time card HTML page (Excel formulas
  carried over exactly, see CLAUDE.md §3.2).
- **Platforms and process:** same as Luna Beats: Android APK via GitHub
  Actions, web app on GitHub Pages, iPhone uses the web app.
- **GitHub Pages** is set to deploy from GitHub Actions (done by the owner).
- **New in v1:** clock-out reminder (§3.8) and pay calculator (§3.9).
- **The owner's HTML data:** Restore reads the HTML page's data file and
  backup file, so the owner can import their own history on their device.
  It is never bundled or committed; the app starts empty for everyone.
- **Times:** give all times to the owner in US Eastern time.
- **Company holidays** (§3.10): the owner's 2026 list became repeating
  rules and the standard list; counted automatically.
- **Arrive and leave** (§3.11, added before step 9): ask first; ignore
  absences of 5 minutes or less; ask about a break on return after longer;
  a circle per location; ask whether a drive between places counts as time
  worked.
- **Pay rates:** overtime None / 1.5× / custom; each time off type Not
  paid / Regular / 1.5× (§3.9). Estimates show from step 8.

## Defaults I chose (owner can change)

- Light theme by default (match system), blue accent like the HTML page.
- System font (no web fonts to download).
- App ID `com.clocked.app` (Android package and iOS bundle ID). This can't
  change once the app is on the Play Store, so confirm it before launch.
- Overtime default: over 40 hours a week at 1.5×; only worked hours count
  toward overtime; Unpaid time off pays nothing.
- Clock-out reminder on by default, at the min clock-out time.
- Week view switches to the full table at 1180 px wide and up (narrower, it
  would need sideways scrolling).
- **Year to date** covers the calendar year of today; a week belongs to the
  year its Monday is in (the spreadsheet kept one sheet per year).
- A day with a start but no end yet counts no shift time (only remote, time
  off and minus the break), same as the spreadsheet.
- **Overnight shifts** (owner asked for this): an end before the start is
  the next morning; the shift counts on the day it started. Just after
  midnight, "Clock out" closes last night's open shift.
- **Shift in progress:** the break isn't subtracted until there's an end
  time, so a day never shows a negative total (formula review).
- Default locations are generic (Main office, Remote, Client site, Vendor,
  Other); time off types are PTO, Floating, Company Holiday, Unpaid.
- Holidays count from the first day anything was logged, so they never
  add weeks from before you started using the app.
- Clocking in on a holiday keeps its 8 hours of holiday time off (change it
  in the day editor if it doesn't apply).
- **Charts:** the range resets to This week each time the app opens. Ranges
  over 14 days hide weekend days with nothing logged (like the HTML page).
  The week chart always shows whole weeks (Mon–Sun) for every week the
  range touches; the range summary counts only the dates picked.
- **Restore replaces** what's on the device (after asking), like the HTML
  page's restore; it doesn't merge. From the HTML page's files only the
  settings that page had are taken; holidays and pay stay as they are.
- **CSV** includes company holidays counted automatically, so its totals
  match the app; min clock out in the CSV leaves out the usual break.
- **Reminder permission:** asked on the Week screen the first time you clock
  in with the reminder on, with a short explanation. "Not now" turns the
  reminder off (Settings can turn it back on). If a min clock out is
  already past when it's set, no notification is scheduled.
- **Web reminder:** a banner on the Week screen once the reminder time
  passes while still clocked in, plus a browser notification if allowed.
- **Notification icon:** Android needs a plain white silhouette, so it's a
  simple alarm clock rather than the artwork.
- **Pay:** overtime is the hours past the weekly threshold in the order they
  were worked, so it lands on the last days of the week. Time off with no
  type, or a type not in the list, is paid at the regular rate. Amounts are
  in dollars. A shift still in progress counts no pay yet.
- **Arrive and leave:** off by default. Circles default to 150 m. Saying
  yes to "Clock out?" and then coming back offers to undo the clock out.
  "Count as worked" for a drive sets Travel = Yes. Questions older than 18
  hours are dropped. Circles go in backups; the pending questions don't.
- "Long shift" warning above 16 hours; "still clocked in" warning for a
  shift with no end from before yesterday.

## Formula review (2 Nov 2026)

The owner approved suggestions 1–4 and 6 and declined 5 (weekend days
counting as days worked). All are built; see CLAUDE.md §3.2 and §3.4.

## Step 9 so far

- `docs/android-testing.md`: the phone checklist (Android test build and
  iPhone web app), including a walk-through for arrive and leave.
- Automated browser audit (phone and computer widths, light and dark): every
  control has a name, text contrast meets WCAG AA, no sideways scrolling.
- Fixed: switches can be toggled by tapping anywhere on their row (the
  switch alone was 40×20 px); ‹ › buttons are now at least 48 px wide;
  keyboard focus shows a blue ring on the web (it was invisible); the
  computer table's min clock out reads its day and "met" / "short" to
  screen readers.
- Chart columns on a phone are as wide as the screen allows (40 px for a
  week), and the computer table keeps 40 px fields like the HTML page.

## No questions on arriving or leaving for a break (4 Dec 2026, phone test)

- On build 28 the owner got no "Clock in?" on arriving and nothing on
  leaving for a break (location on, app closed both times); no card in the
  app either when they opened it.
- The geofence code hadn't changed since 2 Dec. Two engine bugs could
  each make Android's dropped events lose questions:
  - An exit was ignored unless the arrival had been seen. A dropped
    arrival (then clocking in by hand) meant no break question all day.
    Now leaving the shift's clock-in place (or its Location) counts.
  - A place whose exit Android never sent stayed "inside" for good, and
    every later departure looked like being inside an overlapping circle.
    Now only circles that really overlap count.
- Not explained yet: why the arrival itself gave no question. Asked the
  owner whether they'd clocked in by hand, whether notifications and
  battery settings changed after updating, and whether an activity log
  of arrive-and-leave events (on the phone only) would be OK to add for
  the next test.

## Bills on the card (3 Dec 2026, owner request)

- The owner asked whether a recurring bill paid on the card would be
  counted twice (once as a bill, once in the card statement). It was.
- Each bill's **Paid from** now has **On my card** (`Bill.card`, never
  with `from`). It's counted only for days after the last statement
  purchase (all of them with no statement), and taken out of the expected
  spending for those days (spread over the categories, never below 0).
  The statement line says how much is in the spending ("on your card:
  $X in your spending below").
- Backups keep `card: true`; anything else isn't on the card.

## Money accounts and the whole year (2 Dec 2026, owner request)

- Savings accounts are now **Money accounts** (still `finance.savings`):
  each paycheck is split between them ($, % or **the rest**, `deposits`
  in `money.ts`). Only accounts switched to **Savings or investment**
  (`saved`) come off left over, so a paycheck sent to a bills account and
  the bills paid from it no longer count twice.
- **Card purchases paid from** an account (`finance.cardFrom`): purchases
  since the balance day come off its balance (`cardPaid`); bills paid from
  it are `billsPaid`.
- The owner's card statements start Dec 2025 but the Money tab started at
  their first logged day (September). Owner chose: the pay summary's gross,
  spread evenly from 1 January to its date, pays the days before the first
  logged day (`summaryGrossBetween`, `Money.summaryGross`), in `yearMoney`
  and `accountsNow`.

## Bills paid from savings (2 Dec 2026, owner request)

- The owner pays bills from a savings account. Each bill (Settings →
  Finance and bills) now has **Paid from**: Not from savings, or a savings
  account (`Bill.from`, read by `readBills`). `accountsNow` takes those
  bills off the account's estimated balance since its balance day (`paid`),
  shown on the Savings screen and the Money tab's Savings card; the
  statement marks the bill "paid from …". Left over is unchanged.
- Removing an account clears `from` on its bills. Partner bills don't get
  the choice.

## Pay rate history (2 Dec 2026, owner request)

- The owner's rate changed twice this year. Settings → Pay now has
  **Earlier pay rates** (`earlierRates`: a rate paid up to and including
  a day); `rateOn` in `pay.ts` gives each day its rate, so the week
  footer, All weeks, charts and the Money tab pay each day at the rate it
  was worked. The Money tab's gross line lists the rates in the period.
- Importing pay statements works the changes out from the Pay Rate column
  (each old rate ends the day before the new rate's Period Start, else
  its pay date) and "Save and fill in my settings" puts them in the list
  (`mergeEarlierRates` keeps older ones).

## Pay statements import and Settings chips (2 Dec 2026, owner request)

- **Import pay statements (CSV)** on the pay summary screen: a row per
  paycheck (`timecard/payStatements.ts`); the latest year is added up and
  saved, net pay is checked against the totals, and the latest pay rate
  (`paySummary.rate`) is the hourly rate "Save and fill in my settings"
  uses, since the owner's rate changed twice this year. The owner's own
  paychecks were made into such a CSV for them, outside the repo.
- **Settings chips:** picking App (the shortest group) stretched the
  sideways chip row to fill the spare height, so the chips grew tall.
  The row no longer grows (`flexGrow: 0`). Checked in Chromium.

## Expected spending, pay summary and 401(k) match (2 Dec 2026, owner request)

- **Expected spending:** the owner didn't want "left over" to look better
  than it is until the next statement arrives. For days after the last
  statement purchase, each category's average over the last whole months
  the statements cover (up to 6) is counted for those days
  (`expectedSpending`, `expectedBetween` in `money.ts`), shown as
  "expected" on the Money tab and replaced when the statement is imported.
- **Pay summary** (`pay-summary` screen, `finance.paySummary`): the owner
  typed-in year-to-date totals; "Save and fill in my settings" sets the
  hourly rate, tax %s, before-tax 401(k) % and match
  (`financeFromSummary`). The Year view shows the real totals.
- **Company 401(k) match** (`finance.match`, `matchUnit`; optional, owner
  request): shown under "Not counted above" with what goes into the
  401(k) in all; never part of take-home.
- The owner's own year (card statements and pay summary) was put into a
  private spreadsheet and statement CSV for them, outside the repo.

## Gas split and categories (2 Dec 2026, owner request)

- **Gas:** the card's Gas purchases are the total when imported (else the
  estimate from miles); "Gas for work driving" shows the daily commute and
  work drives from the miles, MPG and gas price, and the rest of the card
  gas as personal. Owner said work gas is deductible; told them commuting
  usually isn't and the app says to ask a tax preparer rather than calling
  it deductible.
- **Categories:** Amazon and Subscriptions added. Merchant words in the
  description first (Amazon, subscriptions, gas stations), then the
  statement's category matched to ours, else kept as the statement names
  it and added to `spendingCategories` (editable on the Spending screen).
- Built to Capital One's CSV layout (Transaction Date, Posted Date, Card
  No., Description, Category, Debit, Credit), tested with made-up rows.
  Owner offered their Sep/Oct statements; if used, only locally to check
  the reader, never committed.
- Waiting on the owner: bills paid by card (phone, internet, insurance)
  count twice (Bills and spending). Suggested a way to leave a category out
  of spending.

## Money tab, savings and spending (2 Dec 2026, owner request)

The owner found the Money tab's boxes confusing and couldn't tell what was
counted. Asked for clearer data, savings accounts with part of each
paycheck going to them, and whether a credit card could be linked.

- **Card linking:** told the owner it would need a bank-link service (paid
  account, server, card data leaving the phone). Owner chose **both** a CSV
  statement import and adding purchases by hand.
- **Savings split:** owner chose **$ or % per paycheck** (% of take-home).
- **Money tab:** Month / Year with ‹ ›; "Where your pay went" lists every
  line from gross to left over; empty parts say "not set up" with a link;
  reimbursement shown as not counted; take-home per paycheck and per hour;
  savings balances; spending; chart (now with saved and spending); Months
  table (take-home, saved, left over), tap a month to open it.
- New: `timecard/spending.ts`, `store/spending.ts`, `spending/actions.ts`,
  `app/savings.tsx`, `app/spending.tsx`, `components/MoneyStatement.tsx`;
  `finance.savings`; backups carry `spending` (older backups keep the
  device's purchases on restore).
- Defaults I chose: categories Groceries, Dining, Gas, Shopping,
  Entertainment, Health, Travel, Home, Other; savings deposits spread
  evenly over days, no interest. Card gas purchases and the driving gas
  estimate can both count; the owner may want to turn one off.
- Statement reading was tested with made-up files in the common layouts
  (purchases negative, purchases positive, debit/credit columns). Needs a
  try with the owner's real card file.

## Reminders, calendar, day editor and Settings (2 Dec 2026, owner request)

- **Reminders and planned time off** (§3.15): work task reminders, and time
  off filled into empty work days and reminded the work day before at 3 PM
  (owner's choice). "Coming up" on the Week screen; list and editor screens.
- **Calendar both ways** (owner's choice: through the phone's calendar, no
  account; Android only): add from upcoming events, and add reminders and
  time off to a chosen calendar. New dependency `expo-calendar` (README).
  Needs a phone test: an all-day event's dates, and that the Google or
  Outlook calendar shows Punch'd's events after a sync.
- **Day editor** (owner: "finicky"): picking a time off type fills the rest
  of the day; Full day / Half day; the comment saves as you type (it was
  lost if you went back while typing). Grouped into Shift, Time off,
  Comment, Where.
- **Settings:** the 14 jump links became one row of group chips (All, Work,
  Reminders, Money, App) with group headings. **Charts:** the range row
  scrolls sideways and the From/To dates show only for Custom, so the chart
  starts near the top. **Money:** card notes leave out $0 parts.
- Defaults I chose (owner can change): task with no time reminded at 8 AM;
  time off reminded at 3 PM the work day before; calendar events 30 minutes
  for a task with a time; "Coming up" covers 7 days.

## Salary cap and code review fixes (2 Dec 2026)

- **Salary option** (owner request): Settings → Pay → "Salary: pay up to N
  hours a day". Pays hours worked up to the required hours each day; paid
  time off counts toward them. Hours over the cap show as "over the daily
  cap (not paid)" in the pay breakdown. Off by default.
- A full code review found these, now fixed and tested:
  - **Left open overnight after leaving:** the next morning's arrival asked
    "Were you on a break?" (a 15-hour break) instead of "Clock in?". The
    16-hour rule now applies there too, and the old "Clock out?" card goes
    away after that.
  - A replaced "Clock in?" notification stayed and did nothing when tapped;
    it's now taken back.
  - Every app start re-asked "Clock in?" while at a place (Android re-sends
    "arrived" when the circles are registered). Ignored the same day now.
  - A place removed from Locations while inside it hid every later
    departure. Turning arrive and leave off now forgets where you are and
    takes back its questions; the cards hide while it's off.
  - A GPS blip back at a place lost the "Clock out?" notification.
  - A break from arrive and leave could store a minute different from its
    logged time (so removing it left a minute behind).
  - The clock-out reminder counted yesterday's forgotten shift as open.
  - The Friday 6 PM summary only moved on to next week when the app was
    opened; now every start (including headless ones) does it. A tap that
    started the app can't open the email twice.
  - Restoring an HTML-page file no longer resets the theme; a holiday rule
    for a "5th" week is no longer accepted (it showed "undefined").
  - The CSV's Drives column shows route miles, not only typed ones.

## Missed clock out swallowed the next arrival (2 Dec 2026, phone test)

- On build 17 the owner arrived at 7:53 AM (Android reported it: location
  last used 7:53) but got no "Clock in?", and no card in the app.
- Likely cause: yesterday had a start time and no end. `clockOutDate`
  treated any open shift from yesterday as an overnight shift still going,
  with no time limit, so the arrival counted as "already working".
- Fix: yesterday's open shift only counts while it started less than 16
  hours ago (`LONG_SHIFT_HOURS`). Used by arrive and leave and the clock
  buttons. Tests added (the engine one fails on the old code).
- Still to confirm with the owner: whether yesterday really had no clock
  out, and if so why "Clock out?" didn't come (installing the update
  during the shift may be part of it).

## Weekly summary email (1 Dec 2026, owner request)

- Owner's choices: one tap to send (the email app opens filled in; no
  server or paid email service), ready when they clock out on Friday or at
  6 PM Friday.
- Settings → Weekly summary email: on/off, address, "Email this week's
  summary". New settings `weeklySummaryEnabled`, `weeklySummaryEmail`
  (in backups).
- `timecard/weekSummary.ts` builds the text from the time card when it's
  sent (with counted holidays), so it's always current.
  `notifications/summaryPlan.ts`: 6 PM this Friday, or next Friday once
  it's come or they clocked out Friday. `summaryWatch.ts` (started from
  `index.ts`) notices a Friday clock out from any path, including
  "Clock out?" answered with the app closed, shows the notification and
  moves the 6 PM one to next week. Tapping it opens Settings and the email.
- New dependency `expo-mail-composer` (Expo SDK 58 version; web uses
  `mailto:`). Needs a new APK.
- Not tried on a phone yet: the Friday notification and opening Gmail (or
  the phone's email app) from it.

## Next-morning fix and a readable export (5 Nov 2026, owner request)

- Phone test: arriving at work this morning asked "Were you on a break?"
  (undo yesterday's clock out) instead of "Clock in?". The trip that
  started when they left yesterday was still open overnight. Now, after a
  clock out, coming back only counts as a return the same day; the next
  day it's "Clock in?". Test added (fails on the old code).
- Days record where arrive and leave clocked you in and out
  (`clockInPlace`, `clockOutPlace`), and backups keep them. Blank when done
  by hand. The undo of a clock out clears the place.
- CSV export redone for Excel (owner: no need to match the HTML page):
  Date, Day, Clock in, Arrived at, Clock out, Left from, Break (min), Break
  times, Remote, Time off, Time off type, Hours worked, Min clock out,
  Travel, Drives, Location, Comment; a Total row and a blank line after
  each week.

## Tech debt phase 1 (5 Nov 2026, owner request)

From the tech debt review (the rest is planned for when features touch
the code, and before any Play Store release):

- `check.yml`: `npm run check` on every push to `main` and every pull
  request. Builds stay manual.
- Saved settings now get defaults for fields added inside `finance`,
  `driving` and `partner` (`withDefaults`), so a new field can't come
  back missing after an update. A test makes sure every new object setting
  is put in a group. Kept simple on purpose: it fills in what's missing and
  doesn't re-check what's there, so loading can never throw away saved
  data.
- Expo SDK 58 patch updates (expo 58.0.23 and its modules). The
  datetimepicker stays at the version Expo pins.
- Later (when touched): week table and settings section tests, the
  `useReminder` lint exception, a plural helper, splitting big files.
  Before Play Store: own signing key with the app ID decision; the Expo
  SDK upgrade with major updates.

## Share places (4 Nov 2026, owner request)

- Settings → Arrive and leave → **Share places** saves
  `punchd-places-YYYY-MM-DD.json`: format `punchd-places`, only the places
  that are set (names, circles, outlines). No hours, pay or other settings.
- **Import places** reads one, says what's new / the same / set differently,
  then adds new places (and Locations), keeping the person's own versions
  unless they choose "Add and replace mine". Logged days and other settings
  are untouched. Names match the phone's Locations in any letter case.
- Restore points a places file to Import places instead of failing
  vaguely. Logic in `src/backup/places.ts`, tested; UI `PlacesShare.tsx`.

## Docs (4 Nov 2026, owner request)

- `docs/user-guide.md`: how to install and use every feature, for the
  owner and anyone they share the app with. Keep it in step with the UI's
  wording when features change.
- `docs/architecture.md`: layers, data, main flows (with Mermaid
  diagrams), build and release, decisions, where to change things.
- README links both.

## Break times (4 Nov 2026, owner request)

- Phone test: a break with the app closed was caught and logged.
- Each day can list its break times (`Entry.breaks`, `src/timecard/breaks.ts`):
  the day editor adds and removes them (adding adds the length to Break),
  the Week list shows "Break 11:30 AM – 11:54 AM", and arrive and leave's
  break answers log the time away as a break time.
- Settings → Usual break starts at (default 12:00 PM), shown once a usual
  break is set. New break times start filled in with it, and "Log + usual
  break" logs the usual break at that time. In backups; the CSV keeps the
  HTML page's columns (break minutes only).

## Code review follow-ups (4 Nov 2026)

- Daily commute now counts on each day with a start time instead of 5 days
  a week (owner approved), so vacation and remote days don't add gas.
- Money's Months table shows miles including the commute, and its screen
  reader label says "left over with {name}" when a partner is included.
- Pay schedule choices live in `settings.ts` (`PAY_SCHEDULES`), shared by
  Finance and Partner; Settings footer reads "Punch'd · Revision N · …".

## Revision number (4 Nov 2026, owner request)

- The Week screen shows "Revision N" under the name; the bottom of Settings
  shows the details (Android test build, build date, commit).
- N is the number of commits on main (`git rev-list --count HEAD`), set by
  both GitHub workflows as `EXPO_PUBLIC_*` variables (`src/revision.ts`).
  The Android app and web app built from the same code show the same N.
  Builds made elsewhere show "Revision dev".

## Arrive and leave with the app closed (4 Nov 2026, owner report)

- The owner left work twice with the app closed (location "all the time",
  battery unrestricted) and got no "Clock out?" or break question.
- Cause: the background task was defined from the root layout. When
  Android wakes a closed app for a geofence, no screen loads, so the task
  wasn't found and the event was dropped. It only worked while the app was
  still in memory.
- Fix: a new entry file, `index.ts` (package.json `main`), defines the task
  first, then starts Expo Router. A test checks the entry defines it.
- Phone test, 4 Nov 2026 (revision 24, test build 12): with the app
  closed, arriving at work brought "Clock in?" at the right time and
  answering it logged the clock in. Break and leaving checks still to come.

## Punch'd, partner and commute (3 Nov 2026, owner request)

- **Renamed Punch'd** everywhere people see it: app and home screen name,
  web title and manifest, screen text, backup and CSV file names
  (`punchd-backup-….json`, `punchd-….csv`), APK name (`punchd-preview-N`).
  Kept "clocked" inside (package `com.clocked.app`, storage keys, task and
  notification IDs, backup format), so the new build installs over the old
  one with data kept, and old backups still restore.
- **Settings → Spouse or partner**: take-home per paycheck, pay schedule and
  bills, with an "Include in Money" switch. Money adds their take-home and
  bills to "left over" (label "Left over with {name}"), shows their
  take-home as its own card and in each month's breakdown.
- **Daily commute** in Settings → Driving: miles to work and back, counted
  5 days a week for gas (not reimbursement). Money's miles card shows it.
- Bills editing moved to `BillsEditor`, shared by yours and the partner's.

## Managing places (3 Nov 2026, owner request)

- The owner couldn't find how to add or remove locations (Settings → Lists
  only removes by tapping a name, with no hint). Arrive and leave → Your
  places now has **Add a place** at the bottom and **Delete place** (with
  a confirm) on each card; both change the Locations list too. Lists now
  says "Tap a name to remove it".
- The owner's own place names stay on their phone; the app's starting list
  is unchanged.

## Dollar taxes and place outlines (3 Nov 2026, owner request)

- Each tax can be % of pay, $ per paycheck or $ per month, like the
  deductions. Switching between a % and dollars resets that tax to 0.
  Dollar taxes are spread by month the same way as fixed deductions.
- Arrive and leave didn't notice the owner arriving at work: the site is
  bigger than the circle. A place can now have an **outline** of corners
  pasted from Google Maps (or added by standing at each one); Android
  watches the smallest circle covering it plus 30 m. **Check where I am**
  shows whether the phone is inside each place.
- Also fixed: the circles weren't registered again after a phone restart
  (Android forgets them). They're now registered each time the app starts.
- Not done (needs the owner's OK): a map inside the app to draw on. It
  would need a Google Cloud account with billing and a Maps API key.
  Checking the exact outline (not just its circle) would need location
  tracking while near the site, which costs battery.

## Finance, bills and driving (3 Nov 2026, owner request)

Owner's choices: taxes as percentages; three levels (gross → take-home →
left over after bills); miles entered once per route; miles, gas and
reimbursement. See CLAUDE.md §3.12–3.13.

- New Money tab (5th tab), Settings → Finance and bills, Settings →
  Driving, and Drives in the day editor.
- Arrive and leave records a drive when its question is answered "Count as
  worked" or "Log as break".
- Decisions made along the way (change any if they're wrong):
  - Social Security + Medicare starts at 7.65%; the Social Security wage
    cap isn't applied.
  - Fixed deductions and bills are spread evenly by month; the current and
    first month count only their share of days.
  - Gas comes off "left over"; reimbursement is shown but not added to pay.
  - Money headline numbers are whole dollars; the per-month breakdown keeps
    cents.
  - The CSV export is unchanged (the time card page's columns). A separate
    mileage log export could be added if wanted.

## UI clean-up (2 Nov 2026)

Same treatment as the owner's Rep & Ration site:

- Week: ‹ › arrows either side of the dates; "Back to this week" only when
  away from it. A shift in progress shows its hours so far on the right
  (and in the computer table) with time left and min clock out on one line,
  not a 0.00 total beside a separate "so far" line.
- Day editor: "Hours so far" card while clocked in; break, remote and time
  off share one row.
- Settings: "Jump to" links at the top, a blue accent beside each section
  title, and the reminder and arrive-and-leave sections moved up next to
  Work day.
- Empty states: a card with an icon and a "Go to Week" button on Summary,
  and a note on Charts when a range has nothing logged.
- Web: date, time and list fields use the app's font (they were serif);
  hover outlines on day and week rows and buttons; a compact reminder
  banner. The computer table's columns share the width so nothing is cut
  off, and it now starts at 1180 px (narrower windows get the list).
- Sentence case for the computer table headers.

## First phone test (2 Nov 2026, test build 2)

The owner tried a break with arrive and leave. Break times were right.
Found and fixed:

- "Clock out?" kept coming back after answering "On a break". Likely cause:
  near a circle's edge the phone briefly thought they were back, then
  "left" again, starting a new trip. Now a return counts only after 3
  minutes back; leaving sooner carries on the same trip with its answers.
  Also: an answer tapped while the app was still loading its data could be
  undone by that load (fixed), and answering an out-of-date notification
  now clears it.
- Owner request: "Were you on a break?" can add the time away on top of the
  usual break ("Log + usual break"), shown when a usual break is set and no
  break is logged yet. "Log break" still replaces the usual break.
- Not tried yet: driving to another place, and a trip of 5 minutes or less.
- Test build 3: the owner went through `docs/android-testing.md` sections 2,
  3 and 5 (everyday use, reminder, backup) with no problems reported. The
  arrive-and-leave walk-through (section 4) is next, over a normal day.

## Waiting on the owner

- Try test build 3: a break again (no repeat "Clock out?"), the "Log +
  usual break" answer, a drive to another place, and a trip under 5
  minutes. And the web app on an iPhone. See `docs/android-testing.md`.
- Confirm the app ID `com.clocked.app` before any Play Store release (kept
  after the rename to Punch'd so updates install over the old app).

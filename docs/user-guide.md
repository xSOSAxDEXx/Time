# Punch'd user guide

Punch'd is a personal time card. You log when you start and stop, your
breaks, remote work and time off. It tells you how many hours you've worked,
the earliest time you can leave and still make your hours (**min clock
out**), and how your week is going. It can also estimate your pay and what's
left after bills.

Everything stays on your phone or in your browser. There's no account and
nothing is sent anywhere.

**Contents**

1. [Get the app](#1-get-the-app)
2. [Set it up (10 minutes, once)](#2-set-it-up-10-minutes-once)
3. [Every day](#3-every-day)
4. [Breaks](#4-breaks)
5. [Arrive and leave (Android)](#5-arrive-and-leave-android)
6. [Summary and Charts](#6-summary-and-charts)
7. [Money](#7-money)
8. [Backups and spreadsheets](#8-backups-and-spreadsheets)
9. [When something isn't right](#9-when-something-isnt-right)

---

## 1. Get the app

### Android phone

1. On the phone, open https://github.com/xSOSAxDEXx/Time/releases.
2. Pick the newest **Android test build**. Under **Assets**, tap
   `punchd-preview-N.apk`.
3. Open the download. If asked, allow installs from your browser or Files
   app. If Play Protect warns about an unknown app, tap **More details →
   Install anyway** (test builds don't come from the Play Store).
4. **Open Punch'd once** after every install, so it can set up arrive and
   leave again.

A newer build installs over the old one and keeps everything you've logged.

### iPhone, or a computer

Use the web app: https://xsosaxdexx.github.io/Time/

- **iPhone:** open it in **Safari**, tap **Share → Add to Home Screen →
  Add**, then open Punch'd from the Home Screen. It works offline.
- **Computer:** open it in any browser. On a wide screen the week shows as
  a full table you can edit in place.

The web app saves your time card **in that browser only**. Clearing the
browser's data deletes it, so back up regularly (see
[section 8](#8-backups-and-spreadsheets)). Arrive and leave isn't available
on the web.

### Which version am I on?

The Week screen shows **Revision N** under the Punch'd name. The number goes
up with every change, and the Android app and the web app built from the
same code show the same number. The bottom of Settings has the details,
e.g. "Punch'd · Revision 26 · Android test build 13 · built 2026-11-04".

If the web app shows an older revision than you expect, close it and open
it again: the first visit after an update can still show the old copy.

---

## 2. Set it up (10 minutes, once)

Open **Settings**. Everything is optional except what you want to use. The
row at the top (**All**, **Work**, **Reminders**, **Money**, **App**) shows
just one group of settings at a time.

| Section                    | What to set                                                                                                                                                                                                                                                                                                                                                |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **About you**              | Name, badge number and primary location (shown on the Week screen).                                                                                                                                                                                                                                                                                        |
| **Work day**               | **Required hours per day** (8 unless yours differs). **Usual break** in minutes, and **Usual break starts at** (12:00 PM unless changed).                                                                                                                                                                                                                  |
| **Lists**                  | Your **Locations** and **time off types** (PTO, Floating, ...). Tap a name to remove it; type a new one to add it.                                                                                                                                                                                                                                         |
| **Company holidays**       | Your company's holidays. They repeat every year, so you set them once.                                                                                                                                                                                                                                                                                     |
| **Pay**                    | Your **hourly rate now**, **Earlier pay rates** (after a raise: the old rate and the last day you were paid it, so earlier weeks are estimated at what you made then), overtime rule, and how each time off type is paid. **Salary: pay up to 8 hours a day** stops paying past your required hours each day. Leave the rate blank to hide pay everywhere. |
| **Clock-out reminder**     | On by default: a notification when you reach min clock out, optionally a few minutes early.                                                                                                                                                                                                                                                                |
| **Reminders and calendar** | Your reminders and planned time off, and (Android) the calendar to add them to. See [Reminders and time off](#reminders-and-time-off).                                                                                                                                                                                                                     |
| **Arrive and leave**       | Android only. See [section 5](#5-arrive-and-leave-android).                                                                                                                                                                                                                                                                                                |
| **Finance and bills**      | Taxes, paycheck deductions and bills, for the Money tab. See [section 7](#7-money).                                                                                                                                                                                                                                                                        |
| **Spouse or partner**      | Their take-home pay and bills, if you want "left over" for the two of you.                                                                                                                                                                                                                                                                                 |
| **Driving**                | MPG, gas price, mileage reimbursement rate, daily commute, and miles between places.                                                                                                                                                                                                                                                                       |
| **Backup and export**      | Back up, restore, and export a spreadsheet.                                                                                                                                                                                                                                                                                                                |

---

## 3. Every day

### The Week screen

- **Clock in now** sets today's start time; **Clock out now** sets the end.
  If a time is already set, it asks before replacing it.
- Each day shows its times, its total hours, and **min clock out**: green
  with ✓ once you've met it, amber ("Short") if you left before it.
- While you're clocked in, today shows **hours so far** and **time left**.
- Any break times show under the day, e.g. "Break 11:30 AM – 11:54 AM".
- Use **‹** and **›** for other weeks, or pick a date. The footer shows the
  week's hours, days worked and average (and estimated pay, with a rate set).

### Editing a day

Tap a day to open it. It's in four parts: **Shift** (start, end, break,
remote, break times), **Time off**, **Comment** and **Where** (location,
travel, drives). Use **‹** and **›** at the top to move day by day.

- **Time off:** tap a type (PTO, Floating, ...) and the rest of the day is
  filled in: a full day if nothing else is logged, or what's left after a
  short shift. **Full day** and **Half day** change the hours in one tap, or
  type them under **Hours off**. Tap the type again to remove the time off.
- **Comment:** saves as you type. You don't need to tap anywhere else first.

- **Overnight shifts:** an end time earlier than the start counts as the
  next morning. The shift counts on the day it started.
- **Company holidays** count as a full day of time off by themselves. If you
  worked that day, log it normally; to leave a holiday out this one time,
  tap **Don't count it this time**.
- A **⚠** line points out something odd (like time off hours with no type).
  It never stops you saving.

### How the numbers work

These match the original spreadsheet exactly:

- **Total** = (end − start) + remote + time off − break.
- **Min clock out** = start + required hours − time off − remote + break.
  While you're clocked in with no break logged yet, your usual break is
  added; the day says "Includes your usual 30 min break (12:00 PM –
  12:30 PM)".
- **Days worked** counts Monday–Friday days with any hours. A **full week**
  is 5 days; the yearly averages use full weeks only.

### Clock-out reminder

When you clock in, Punch'd schedules a notification for your min clock out
("You've hit your 8 hours"). It moves if you change your start, break,
remote or time off, and it's cancelled when you clock out. On Android it
works with the app closed. On the web it only works while the page is
open, and also shows as a banner on the Week screen.

### Reminders and time off

Tap **Add a reminder or time off** at the bottom of the Week screen (or
Settings → Reminders and calendar).

- **Work task:** a training, a deadline, a badge renewal. Pick the day and,
  if you like, a time. The reminder comes at that time, or at 8 AM with no
  time.
- **Time off:** pick the type, the first and last day, and the hours a day
  (your required hours unless you change it). Punch'd fills it into your
  time card on each work day (not weekends or company holidays), and reminds
  you the work day before at 3 PM. Days that already have something logged
  are left as they are. Removing it takes the time off back off.
- What's coming up in the next week shows at the top of the Week screen.
  Tap one to change or remove it.
- **Your Google or Outlook calendar (Android):** Punch'd uses the calendars
  on your phone, so any Google or Outlook account signed in on the phone
  works. There's nothing to sign in to in Punch'd.
  - **Add from my calendar** lists the next 60 days of events. Tap
    **Remind me** or **Time off** on one, check it, and Save.
  - To add your reminders and time off to a calendar, pick it in Settings →
    Reminders and calendar. Each reminder then has **Add to my calendar**.
- **Web and iPhone:** reminders show on the Week screen while the app is
  open (a closed page can't notify), and there's no calendar link.

### Weekly summary email

Settings → **Weekly summary email**. Turn on **Weekly summary on Fridays**
and type the address under **Send it to** (yours, or a manager's). Each
Friday when you clock out, or at 6 PM if you haven't, a notification says
**Your week's summary is ready**. Tap it: your email app opens with the
summary filled in. Check it and tap Send. Nothing is sent without you.

The summary lists the week's hours, days worked, time off and miles, then
each day: where, when, how long, breaks (with their times), drives and
your comment. **Email this week's summary** sends it any time. On the web
there's no Friday notification, so use that button.

---

## 4. Breaks

A day has a **Break (min)** total, used in every calculation, and can also
list **Break times**: when each break actually was.

- In a day, under **Break times**, set **Break start** and **Break end**,
  then tap **Add break**. Its minutes are added to the Break total.
  **Remove** takes them off again.
- A new break starts filled in with your usual break (e.g. 12:00 –
  12:30 PM), so for a normal lunch you only adjust what's different.
- Arrive and leave logs breaks with their times automatically when you say
  yes to "Were you on a break?".
- You can still type a Break total in minutes without times, e.g. for older
  days.

---

## 5. Arrive and leave (Android)

Punch'd can notice when you arrive at or leave work and **ask** whether to
clock in, clock out or log a break. It never logs anything without your
answer.

### Turn it on

1. Settings → **Arrive and leave** → turn on **Ask when I arrive and
   leave**.
2. Allow location **"Allow all the time"** and allow notifications. If
   Punch'd shows a ⚠ about "while using the app", tap **Open phone
   settings** and change it.
3. In the phone's settings, set Punch'd's **battery use to Unrestricted**
   (Settings → Apps → Punch'd → Battery). Samsung and some other phones
   otherwise hold the alerts back.

### Add your places

Under **Your places**, each location has a card. Add more with **Add a
place** at the bottom (type the name, tap **Add**); remove one with **Delete place** (days already logged
keep its name).

Give each place a fence, one of two ways:

- **A circle:** stand at the place and tap **Set to where I am now**, then
  pick a size (100–500 m; 150 m or more is more reliable).
- **An outline, for a big site:** tap **Outline**. In Google Maps, press and
  hold each corner of the site to drop a pin, tap the numbers at the top
  (like `40.71234, -74.00123`) to copy them, and paste them in. Go round the
  edge in order. Several corners can be pasted at once, and a Google Maps
  link works too. Or stand at each corner and tap **Add a corner where I
  am**.

Android can only watch circles, so for an outline Punch'd watches the
smallest circle that covers it, plus 30 m. The preview shows your outline
and that dashed circle, so a mistyped corner stands out.

**Check where I am** tells you, right now, whether you're inside each place.

### Share places with coworkers

At the bottom of Arrive and leave:

- **Share places** makes a file (`punchd-places-…json`) with just your
  places and their outlines: no hours, pay or other settings. Send it
  however you like (text, email, Drive).
- **Import places** adds the places from a coworker's file. It tells you
  what's new before adding anything. New places join your Locations list;
  if you've already set one differently, choose **Add new, keep mine** or
  **Add and replace mine**. Your logged days and settings stay as they
  are. Then turn on **Ask when I arrive and leave** if it isn't on.

Don't use **Restore** for a places file: Restore replaces everything.

### What it asks

| What happened                                    | Question                                                                                           |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| Arrived, nothing logged today                    | **Clock in?** at the time you arrived                                                              |
| Left while clocked in, gone over 5 minutes       | **Clock out?** at the time you left, or **On a break**                                             |
| Back at the same place after more than 5 minutes | **Were you on a break?** Logs the time away (with its times), or "I was working"                   |
| Arrived at a different place                     | **Log the drive as time worked?** or log it as a break; the drive is recorded for miles either way |
| Away 5 minutes or less                           | Nothing                                                                                            |

With a usual break set and no break logged yet, "Were you on a break?" has
a third answer, e.g. **Log 20 min + usual 30 min**, which logs the time away
_and_ your usual break at its usual time.

Questions come as notifications with answer buttons and as cards on the
Week screen; answering either one clears both. If you said yes to "Clock
out?" and come back, it offers to undo the clock out.

### Good to know

- **Forgot to clock out?** The next morning still asks "Clock in?". Fix
  the missing time in that day (tap it on the Week screen).
- **After installing an update or restarting the phone, open Punch'd once.**
  That registers your places with Android again.
- Android can take a few minutes to notice you arriving or leaving.
- A break that doesn't take you outside the dashed circle can't be noticed
  (a walk around the parking lot, for example). Add it in the day instead.
- Your location stays on the phone. Only your places' fences are saved
  (and included in backups); no location history is kept.

---

## 6. Summary and Charts

- **Summary:** your average hours per week and per day this year (full
  weeks only), the average without paid time off, this week against your
  target, today's min clock out, and hours logged this year. **All weeks**
  lists every week; tap one to open it.
- **Charts:** hours per day (on site, remote and time off) and hours per
  week, each with a dashed line at your target. Pick a range from the row
  at the top (slide it for more: this week, last 4 weeks, this month, ...);
  **Custom** lets you pick the from and to dates. Tap or hover a column for
  its breakdown.

---

## 7. Money

Needs an hourly rate (Settings → Pay). Every figure is an **estimate** from
your hours and the rates you enter: not a pay stub and not tax advice.

### What to enter (Settings)

- **Finance and bills**
  - **Pay summary from work** (optional): tap **Enter pay summary** and
    copy the year-to-date totals from your pay summary or latest pay stub
    (gross pay, regular pay and hours, each tax, your 401(k), other
    deductions, and the company match). **Save and fill in my settings**
    works out your hourly rate, tax %s, 401(k) % and match and fills them
    in; **Just save it** keeps the totals without changing anything else.
    Or tap **Import pay statements (CSV)**: a spreadsheet saved as CSV
    with a row per paycheck (Pay Date and Gross Pay, plus any of Pay Rate,
    Regular Pay, Regular Hours, Federal Tax, State Tax, Local Tax, Social
    Security, Medicare, 401(k), Other Pre-Tax, After-Tax, Company Match and
    Net Pay). The latest year's paychecks are added up and saved, it checks
    the net pay adds up, and the latest pay rate becomes your hourly rate
    (with each raise in the file added to **Earlier pay rates**)
    when you tap **Save and fill in my settings**. Import it again after
    each payday to bring it up to date.
  - **How often you're paid.**
  - **Taxes** from a recent pay stub: federal, state, local, and Social
    Security + Medicare (7.65% filled in). Each can be a **% of pay**, **$
    per paycheck** or **$ per month**.
  - **Paycheck deductions** (401(k), health, dental, HSA, ...): % or
    dollars, before or after tax.
  - **Company 401(k) match** (optional): % of pay, $ per paycheck or $ per
    month. Leave it at 0 if there's none.
  - **Bills** (rent, car, phone, ...): weekly, monthly or yearly. Each
    bill has **Paid from**: **Not from an account**, **On my card**, or one
    of your money accounts. From an account, that account's balance goes
    down by the bill, as your real account does; it still comes off what's
    left over each month. **On my card** is for bills your card statements
    already have: they're counted from the statements, so the bill itself
    only counts for days after the last statement (and comes out of the
    expected spending for those days), never twice. The Money tab says how
    much of it is in your spending.
- **Spouse or partner:** their take-home pay per paycheck, how often
  they're paid, and their bills. Turn on **Include in Money** to add them;
  turn it off to see just yours (what you entered is kept). Add a shared
  bill in only one of the two lists, or it's counted twice.
- **Driving:** MPG and gas price; a reimbursement rate if your employer
  pays mileage; your **daily commute** (miles to work and back); and the
  miles between places you drive between for work (**routes**).
- **Accounts and spending** (Settings, or the Money tab's **Edit** and
  **Add or import** buttons):
  - **Money accounts:** checking, bills, savings or investment. Each
    account's balance and the day you checked it, and what goes in from
    each paycheck: **$ per paycheck**, **% of take-home** or **The rest**
    (like a direct deposit split: say $100 to checking and the rest to a
    bills account). Changing a balance sets its day to today. Moving pay
    into an account isn't spending, so it doesn't come off what's left
    over, unless you switch on **Savings or investment** for that account.
  - **Card purchases paid from:** pick the account you pay your card from,
    and your card purchases (refunds taken off) come off its balance.
    Bills can be paid from an account too (**Paid from** on each bill).
    Each balance is estimated from the one you entered: plus what your pay
    put in, minus the bills and card paid from it since.
  - **Spending:** purchases outside your bills. **Import a statement
    (CSV)**: on your card or bank's website, download your transactions as
    CSV ("Spreadsheet", "Excel" or "CSV"), save it to Files or Drive, then
    choose it. Card payments are left out, refunds come off, and loading
    the same statement twice adds nothing twice. Or **Add a purchase** by
    hand (amount, what, day, category). Tap a purchase to change its
    category or remove it. Nothing is linked to your card; nothing leaves
    the device.
  - **Categories:** Amazon, subscriptions (Netflix, Spotify, Apple,
    Prime…) and gas stations are spotted from the description. Other
    purchases take the statement's own category; new ones from a statement
    are added to the list. Add your own or remove ones you don't use under
    **Categories** on the Spending screen.

### What the Money tab shows

Pick **Month** or **Year** and step with ‹ ›. **Where your pay went**
lists every amount, line by line:

- **Gross pay** (hours paid × your rate), then **Taxes** and **Paycheck
  deductions**, each itemised, to **Take-home pay** (with about how much a
  paycheck and per hour paid).
- With a pay summary entered, days of its year before the first day you
  logged hours are paid from it (its gross pay spread evenly from 1
  January), so a whole year of card statements counts against your pay.
- Then what comes out of take-home: **Into savings and investments**
  (accounts switched to Savings or investment),
  **Bills** (each one, your partner's marked with their name, and the
  account it's paid from), **Gas**
  and **Other spending** (by category).
- **Gas** is what your card statements show for gas when you've imported
  any, otherwise an estimate from your miles. **Gas for work driving**
  breaks out your **Daily commute** and logged **Work drives** (from your
  miles, MPG and gas price), and the **Rest of your card gas** (personal
  driving). The year view gives the totals for tax time; what you can
  deduct depends on your job (driving to your regular workplace usually
  doesn't count), so ask a tax preparer.
- **Left over** = take-home (+ your partner's) − savings − bills (+ theirs)
  − gas − spending. Red when it's below zero.
- **Expected spending:** your card statements only run to their closing
  day, so for the days after the last statement, each category (gas
  included) counts what you usually spend: your average over your last
  months of statements (up to 6), for that many days. It's marked
  "expected" ("$120.00 so far + $80.00 expected"), and a note under the
  statement says how much. Import the next statement and it's replaced
  with what you really spent.
- Anything not set up says so, with a link to set it up, so nothing is
  counted out of sight. **Company 401(k) match** (with what goes into your
  401(k) in all) and **Mileage reimbursement** are shown under "Not counted
  above": neither is part of your paycheck. So is what goes into each
  account that isn't savings (**Into Checking**, ...): that's where your
  take-home goes, and the bills and spending above are paid from it.
- **Year** view, with a pay summary entered for that year: **Your pay
  summary** shows the real totals from work (gross, taxes, deductions,
  take-home, and what went into your 401(k)), next to the estimate from
  your hours.
- The bar at the top shows what share each part is.

Below that: **Savings** (each account's estimated balance today: the
balance you entered plus what the pay logged since would have put in),
**Spending**, a chart of each month of the year, and a **Months** table
(take-home, saved, left over); tap a month to see it.

Fixed amounts (bills, dollar taxes and deductions, $ per paycheck savings)
are spread evenly over the year. A month only partly counted (the current
one, or the month you started in) says how many days count and gets that
share.

---

## 8. Backups and spreadsheets

Settings → **Backup and export**.

- **Back up** saves one file, `punchd-backup-YYYY-MM-DD.json`, with every
  day and every setting (places, money settings and break times included).
  On the phone it opens the share sheet: save it to Drive, email it to
  yourself, or similar. On the web it downloads.
- **Restore** opens a backup, tells you what's in it, and asks before
  replacing what's on the device. It also reads older `clocked-backup`
  files and the original time card page's files.
- **Export spreadsheet (CSV)** opens in Excel. Each day has its clock in
  and clock out times, where you **arrived at** and **left from** (when
  arrive and leave clocked you in or out), the break in minutes and each
  break's times (11:30 AM – 11:54 AM), remote and time off hours, hours
  worked, drives, location and comment. Each week ends with a **Total**
  row.

Back up before uninstalling, before switching phones, and every so often on
the web.

---

## 9. When something isn't right

| Problem                                                      | Try this                                                                                                                                                                                             |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No "Clock in?" or "Clock out?" with the app closed           | Check location is **Allow all the time** and battery use is **Unrestricted**. Open Punch'd once after any update or restart. Use **Check where I am** to see whether the phone thinks you're inside. |
| It didn't notice a short break                               | You probably didn't leave the dashed circle. Add the break in the day.                                                                                                                               |
| A notification answer didn't change anything                 | The question may have been out of date (already answered, or the day changed). Check the day and edit it by hand.                                                                                    |
| Pay or Money is hidden                                       | Set an hourly rate in Settings → Pay.                                                                                                                                                                |
| A card statement won't import                                | Download it from the card's website as CSV (not PDF). It needs a date column and an amount (or debit and credit) column.                                                                             |
| Money's gas is missing                                       | Set both MPG and gas price in Settings → Driving.                                                                                                                                                    |
| A drive shows "without miles"                                | Add the route's miles in Settings → Driving, or type the miles in the day.                                                                                                                           |
| The web app shows an old revision                            | Close it and open it again.                                                                                                                                                                          |
| Android says the update "conflicts with an existing package" | Back up, uninstall the old app, install the new one, then restore.                                                                                                                                   |

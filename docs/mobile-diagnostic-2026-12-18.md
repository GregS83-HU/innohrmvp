# HRInno on mobile — diagnostic (2026-12-18)

## Status

Step 1 fixes (the five P1 screens, 16 px form fields on phones, tighter page padding on phones) were made on 2026-12-18 on branch `fix/mobile-step1-2026-12-18`. The automated phone-width check was added the same day (`npm run test:mobile`, Playwright): it opens the public pages and 15 signed-in pages at 375 px and fails if any visible content runs past the screen edge. Its first run caught a regression from the padding change (Home was 16 px too wide on each side), fixed before release.

## Verdict

HRInno already works on a phone better than expected. Every screen checked fits the width, the header turns into a phone menu, and the daily employee actions (clock in, see leave balance, check goals) work at phone size.

What is missing is not a separate app. HRInno is a desktop product that shrinks onto a phone. It needs to feel designed for one. The plan below does that in three steps, with no native app:

1. Fix the screens that break (a few days).
2. Add a phone-first layout for the daily actions: bottom tab bar, slimmer header, "Add to home screen" (about 1–2 weeks).
3. Give the recruitment board a phone view and polish the rest.

## How it was checked

- Production demo (app.hrinno.hu/jobs/demo), signed in as the demo Manager, at iPhone size (375 × 812).
- 17 screens loaded. On each, I measured whether the page scrolls sideways, what is cut off and how tall it gets, and took screenshots.
- A code scan of every screen and modal: layout rules for small screens, form field font sizes, hover-only controls, app icon setup.

**Not checked:**
- Real iPhone and Android devices: everything above was an emulated phone screen.
- Forms inside pop-up windows (the browser pane closed during testing). These were reviewed in the code only.
- What a candidate sees: the public job page, applying, CV upload.
- The marketing site and the signup page.

## What already works

| Screen | Result at phone size |
|---|---|
| Home (module tiles) | Fits. Tiles stack in one column. |
| Time clock (employee) | Fits. Big "Munkakezdés" button, clock and weekly hours are all visible without scrolling. This is the best phone screen in the app. |
| Absences | Fits. Balance cards stack. |
| Team time clock (manager) | Fits. Status cards stack. |
| My performance | Fits. |
| Job positions list | Fits. |
| Position analytics | Fits. |
| Support tickets | Fits. |
| Subscription | Fits, but very long (3,500 px, more than four screens). |
| Phone menu (☰) | Works. Opens a full-width menu with language, positions, wellbeing check, HR tools, sign-out. |

Every page also tells phones its real width, so nothing renders as a tiny desktop page.

## Problems found

### P1 — Broken at phone size (a user sees something wrong)

| # | Screen | Problem |
|---|---|---|
| 1 | **Team performance** | The page is 486 px wide on a 375 px screen, so it scrolls sideways. The "Saját céljaim" link next to the title is cut off. The third tab ("Jóváhagyásra vár") is off-screen. |
| 2 | **Wellbeing dashboard (HR)** | The page is 518 px wide. The "30 nap" period picker and the "Frissítés" button sit beside the title and push past the edge. |
| 3 | **Company users** | The page is 425 px wide. The role badge ("Menedzser") on each user card is cut off. (The phone cards already show the "edit manager" pencil; only the desktop table hides it until mouse hover, which affects touch tablets.) |
| 4 | **Recruitment board (pipeline)** | The board is 1,840 px wide: six columns, about six screens of sideways scrolling. Dragging cards works on touch (long-press), but you can see only one column at a time. The page also tells users to "hold Ctrl/Cmd" to select several cards, which a phone can't do. The icon overlaps the job title. |
| 5 | **Medical certificates (HR list)** | A 1,100 px table inside a 279 px box. It scrolls sideways inside the card, so most columns are hidden and there is no hint that more exists. |

Items 1–3 have the same cause: a page header with buttons placed *beside* the title, with no rule to stack them on small screens. Fixing that one pattern fixes all three, and probably other pages not yet visited.

### P2 — Works, but feels like a desktop site

| # | Problem | Why it matters |
|---|---|---|
| 6 | **The header takes about 18% of the screen**: 146 px plus the demo banner, and it stays pinned while scrolling. The "Growth" plan badge wraps onto its own line under the logo. With the menu open, the header is 421 px. | Less room for content on every screen. |
| 7 | **Double padding wastes width**: the whole app gets 32 px padding on each side, then each card adds its own. Content ends up about 280–300 px wide on a 375 px phone. | Titles wrap onto 2–3 lines ("Távollétek / kezelése", "Csapat / teljesítmény"), and buttons wrap ("Munkakezdés / és -befejezés"). |
| 8 | **Main tools are two taps deep**: menu → "HR eszközök" (collapsed) → tool. There is no quick way to jump between Clock-in, Absences and Goals. | The phone's main jobs (clock in, request leave, approve) should be one tap away. |
| 9 | **17 form fields use 14 px text.** On iPhone, tapping a field with text under 16 px zooms the whole page in, and the user must pinch back out. | Hits the leave request, user creation and ticket forms. |
| 10 | **No "Add to home screen" setup.** There is no app manifest or home-screen icon, so the site saves as a generic bookmark and opens with the browser's address bar. | An installed icon that opens full screen is what makes a web app feel like an app, with no app store. |
| 11 | **Very long pages**: absence calendar 4,975 px (12 months stacked), subscription 3,500 px, positions 3,057 px. | Lots of scrolling; on a phone the calendar should open on the current month. |
| 12 | The **Home page logo is shown twice** (in the header and again above the greeting). | Wastes the first screen. |

### P3 — Polish

- A few controls rely on hover tooltips (24 `title=` tooltips in the code). Phones don't show them.
- The login window has no height limit or scroll. On a small phone held sideways, its bottom may be unreachable. Not verified on a device.
- Charts (Recharts) on the analytics and wellbeing pages haven't been checked at phone width with real data. The demo has no data in them.

## Recommended plan

### Who uses HRInno on a phone

The plan follows who actually opens HRInno on a phone, in this order:

1. **Employees:** clock in and out, request leave, photograph and upload a sick note, the wellbeing check, look at their goals. They may never open a computer, so these must be excellent on a phone.
2. **Managers:** approve leave, timesheets and goals, see who is working today. Short visits, often on the move.
3. **Candidates:** open a job ad from a phone and apply with their CV. Most job seekers browse on their phones. This flow was not tested and should be next.
4. **HR admins and recruiters:** set-up, users, the recruitment board, analytics. Mostly at a desk. On a phone, "usable" is enough.

### Step 1 — Fix what breaks (about 2–3 days)

- A shared page-header layout: title on top, action buttons stacked or wrapped beneath on phones. Applying it fixes Team performance, Wellbeing dashboard and Company users, and protects new pages.
- Tabs that scroll sideways (or wrap) instead of spilling off-screen.
- Medical certificates list: show each certificate as a card on phones instead of the wide table.
- Users page: keep the role badge inside the card; show the edit pencil always on touch screens.
- Recruitment board: remove the Ctrl/Cmd hint on phones and fix the icon overlap.
- Set form fields to 16 px on phones to stop the iPhone zoom.
- An automated phone-size check in the test suite: every main page must fit 375 px. This stops new screens from breaking it again.

### Step 2 — A real phone layout for daily use (about 1–2 weeks)

This is the "specific version on mobile" without building an app:

- **A bottom tab bar on phones**, like a native app, with the four or five actions for that person's role. For example, an employee gets Home · Munkakezdés · Távollét · Céljaim · Menü; a manager gets an "Approvals" tab with a badge count. Desktop stays as it is.
- **A slim header on phones**: logo icon only, plan badge moved into the menu, notifications kept. That gives back about 70 px on every screen.
- **Tighter page padding on phones** (16 px instead of 32 px, and no double padding inside cards).
- **"Add to home screen" (a PWA)**: app name, HRInno icon, splash colour, opens full screen without the address bar. Optional later: push notifications for approvals.
- **A phone home screen** that leads with the next action ("You haven't clocked in yet", "2 leave requests to approve") instead of the 12 module tiles.

### Step 3 — Manager and recruiter views (about 1 week)

- **Recruitment board on phones:** one stage at a time, with stage tabs or a dropdown at the top. Moving a candidate becomes a "Move to…" button instead of a drag.
- **Absence calendar:** open on the current month, with next/previous month, instead of all 12 stacked.
- **Approval screens** (leave, timesheets, goals): one card per request with large Approve / Reject buttons.
- Check the charts at phone width with real data.

### Step 0 — Before Step 1, test what wasn't covered

Most important is the candidate flow: the public job page, applying and CV upload on a phone. Also the marketing site, signup, and each pop-up form on a real iPhone and Android device.

## Business angle (for the product brief, once delivered)

- "Works on any phone, no app to install" is a strong selling point for small Hungarian companies whose shop-floor, retail or field staff have no computer. It suits time clock, leave and sick notes especially.
- An installable home-screen app (Step 2) gives most of the value of a native app without App Store or Google Play costs and review delays.
- Until Step 1 ships, avoid claiming full mobile support in marketing. The manager and HR screens listed above still break on a phone.

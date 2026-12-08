# Priority List Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the /book reservation form with a short pre-opening priority-list sign-up (opening summer 2027), and change site-wide booking wording to match.

**Architecture:** The existing enquiry function gains a "lead" payload kind, stored in the same KV index and forwarded to the same Apps Script webhook (legacy fields filled so the existing email template still reads). A new `PriorityListPage` is routed at /book while a `RESERVATIONS_OPEN = false` constant parks the old `BookingPage`. Copy lives in a new `priority` i18n section in all four locales.

**Tech Stack:** React 18 + TypeScript + Vite 5, Cloudflare Pages Functions + KV, vitest (node env), PostHog.

**Spec:** `docs/superpowers/specs/2026-12-08-priority-list-design.md`

## Global Constraints

- Opening wording everywhere: **summer 2027**. No wording that implies a stay can be booked now or that an offer follows.
- No prices anywhere (SHOW_PRICING stays false).
- Brand voice (CLAUDE.md): sensory, short; no clichés; never "best", "unique", "exclusive", "luxury" as a claim; no alcohol; no emoji.
- Every new or changed key must exist in en, tr, de, ar (the `t()` helper has no fallback; a missing key renders the raw key).
- Analytics events carry no name, email or phone.
- Local test runs: rollup's native binary is blocked by Windows Application Control on this machine; `node_modules/rollup/dist` was locally patched to the wasm build (not committed). If `npx vitest run` fails with ERR_DLOPEN_FAILED again, re-apply that patch, do not change package.json.
- Do not commit the pre-existing uncommitted changes in `package.json` / `package-lock.json`.

## Review Focus

1. Phone left empty: sign-up must succeed (phone is optional) → server test `accepts a lead without phone`.
2. Guests sent as a string ("4") or out of range (0, 15): server rejects non-integers outside 1..14 with `invalid-guests` → server test.
3. A legacy reservation payload (no `kind`) still validates exactly as before, so turning `RESERVATIONS_OPEN` back on works → server test `legacy enquiry path unchanged`.
4. Arabic (RTL) and Turkish strings present for every `priority.*` key, with the same `{{placeholders}}` as English → i18n test.
5. Admin list containing both old enquiries and new leads renders without crashing (leads have no villa/dates) → handled in Task 4 by branching on `kind`, checked manually on preview.

---

### Task 1: Server accepts leads

**Files:**
- Modify: `functions/api/enquiry.ts`
- Test: `functions/api/enquiry.test.ts` (create)

**Interfaces:**
- Produces (exported from `functions/api/enquiry.ts`):
  - `type Season = "spring" | "summer" | "autumn" | "winter" | "flexible"`
  - `type Lead = { kind: "lead"; reference: string; name: string; email: string; phone: string; season: Season; guests: number; note: string; locale: "en" | "tr" | "de" | "ar"; createdAt: string }`
  - `validateLead(body: unknown): { ok: true; value: Omit<Lead, "reference" | "createdAt" | "kind"> } | { ok: false; error: string }`
  - `toNotification(lead: Lead): Record<string, unknown>`: payload for the Apps Script `enquiry` field.
- POST body with `kind: "lead"` → validate, store `{...value, kind: "lead", reference, createdAt}` under `enquiry:<ref>` + index (same as today), forward `toNotification(lead)`, respond `{ ok: true, reference }`. Honeypot check stays first for both kinds.

- [ ] **Step 1: Write the failing tests** in `functions/api/enquiry.test.ts`:
  - `accepts a complete lead`: `validateLead({kind:"lead",name:"Ayşe Kaya",email:"a@b.co",phone:"+90 555 111 22 33",season:"summer",guests:4,note:"hi",locale:"tr"})` → `ok: true`, `value.guests === 4`, `value.season === "summer"`, `value.locale === "tr"`.
  - `accepts a lead without phone`: same without `phone` → `ok: true`, `value.phone === ""`.
  - `rejects bad fields` (table): name `"A"` → `name-required`; email `"x@"` → `email-invalid`; phone `"123"` → `phone-invalid`; season `"monsoon"` → `invalid-season`; guests `0`, `15`, `2.5`, `"4"` → `invalid-guests`.
  - `normalises`: unknown locale `"fr"` → `"en"`; note of 1500 chars → length 1000; name with surrounding spaces is trimmed.
  - `notification keeps legacy fields`: `toNotification(lead)` has `kind:"lead"`, `villa:"Priority list"`, `checkIn:"summer"`, `checkOut:""`, `nights:0`, `guests:"4 guests"`, plus name, email, phone, note, reference, locale.
  - `legacy enquiry path unchanged`: POST handler with a valid old payload (villa `ALYA`, ISO dates, name, email, phone) via a fake `env` (in-memory KV object with get/put/delete) returns 200 and `reference` matching `/^VRD-/`; a lead POST with the same fake env returns 200 and the stored JSON has `kind:"lead"`.
- [ ] **Step 2: Run** `npx vitest run functions/api/enquiry.test.ts` → FAIL (`validateLead` not exported).
- [ ] **Step 3: Implement** `validateLead`, `toNotification`, and the `kind === "lead"` branch in `onRequestPost`. Rules: name trimmed 2..120; email `EMAIL_RE`, max 200; phone trimmed, optional, if non-empty 5..60; season in the five values; guests `Number.isInteger` and 1..14; note trimmed, max 1000; locale in en/tr/de/ar else en. Leave the legacy branch byte-for-byte unchanged.
- [ ] **Step 4: Run** `npx vitest run` → all pass (old 42 + new).
- [ ] **Step 5: Commit** `git add functions/api/enquiry.ts functions/api/enquiry.test.ts && git commit -m "Enquiry API: accept priority-list leads"`

### Task 2: Copy in four languages

**Files:**
- Modify: `src/i18n/en.json`, `tr.json`, `de.json`, `ar.json`
- Test: `src/i18n/priority.test.ts` (create)

**Interfaces:**
- Produces keys (all four locales): `priority.badge, heroTitle, heroSub, howTitle, step1, step2, step3, formTitle, nameLabel, namePh, emailLabel, emailPh, phoneLabel, phonePh, seasonLabel, seasonSpring, seasonSummer, seasonAutumn, seasonWinter, seasonFlexible, guestsLabel, guestsOption, guestsHint, noteLabel, privacyLine, cta, ctaSending, errRequired, errSubmit, successEyebrow, successTitle, successBody, successRefLabel`.
- Changes values of: `nav.booking, home.ctaReserve, home.closingCta, home.closingTitle, meta.bookingTitle, meta.bookingDesc, privacy.dataBody, terms.bookBody`.

English values (source; TR/DE/AR translate the meaning in the brand voice, TR natural "Ön kayıt" for priority list):

| key | en |
|---|---|
| nav.booking | Priority List |
| home.ctaReserve, home.closingCta | Join the Priority List |
| home.closingTitle | The land is waking. |
| priority.badge | Opening summer 2027 |
| priority.heroTitle | Be among the first |
| priority.heroSub | VERDE Ulaşlı is still being built. We open in summer 2027, and reservations are not open yet. |
| priority.howTitle | How it works |
| priority.step1 / 2 / 3 | Tell us who you are and when you would like to come. / Before reservations open to the public, we write to you first. / You choose your dates before anyone else. |
| priority.seasonSpring…Flexible | Spring · Uyanış / Summer · Altın Saat / Autumn · Hasat / Winter · Sığınak / Flexible |
| priority.guestsOption | {{n}} guests (n = 1 uses "1 guest" via a `guestsOne` key) |
| priority.guestsHint | ALYA sleeps 8 and ZEHRA 6. Larger groups can take both villas. |
| priority.phoneLabel | WhatsApp or phone (optional) |
| priority.noteLabel | Anything we should know? (optional) |
| priority.privacyLine | We use these details only to tell you about our opening and your dates. No newsletters. |
| priority.cta / ctaSending | Join the list / Sending… |
| priority.errRequired / errSubmit | Please add your name and a valid email. / Something went wrong. Please try again in a moment. |
| priority.successEyebrow / Title / Body | You are on the list / Thank you / We will write to you before reservations open to the public. |
| meta.bookingTitle | Priority List — VERDE ULASLI |
| meta.bookingDesc | VERDE Ulaşlı opens in summer 2027. Join the priority list for first access to dates at two private villas in Ulaşlı, Kocaeli. |
| privacy.dataBody | first sentence becomes: Priority list sign-ups (name, email, optional phone, preferred season, number of guests, note) are stored by us on our hosting provider and sent to our inbox, used only to contact you about our opening and dates, and deleted on request. Rest unchanged. |
| terms.bookBody | Joining the priority list is not a reservation. A stay is confirmed only after written agreement and receipt of the deposit by bank transfer. |

(Add `priority.guestsOne` = "1 guest" to the key list.)

- [ ] **Step 1: Write the failing test** `src/i18n/priority.test.ts`:
  - `every priority key exists in all locales`: for each key in `en.priority`, each of tr/de/ar has a non-empty string.
  - `placeholders match`: the set of `{{x}}` tokens per `priority.*` key equals English's.
  - `opening date shown`: `priority.badge` and `priority.heroSub` contain `2027` in every locale.
  - `no booking promise in EN`: `nav.booking`, `home.ctaReserve`, `home.closingCta` don't match `/reserv|book/i`; no `en` string under `home`, `priority`, `meta` contains `24 hours` or `The land is ready`.
- [ ] **Step 2: Run** `npx vitest run src/i18n/priority.test.ts` → FAIL.
- [ ] **Step 3: Add/change the strings** in all four files (keep JSON key order: append the `priority` section after `booking`).
- [ ] **Step 4: Run** `npx vitest run` → all pass.
- [ ] **Step 5: Commit** `git add src/i18n && git commit -m "Copy: priority list wording in four languages"`

### Task 3: Priority list page, routing and prerender

**Files:**
- Create: `src/PriorityListPage.tsx`, `src/styles/PriorityListPage.css`
- Modify: `src/App.tsx` (route `/book`), `src/analytics.ts` (add `track`), `scripts/routes.mjs` (/book entry)
- Test: existing `scripts/routes.test.mjs` (key resolution) + build

**Interfaces:**
- Consumes: Task 1 POST contract; Task 2 keys.
- Produces: `export function track(event: string, props?: Record<string, string | number>): void` in `src/analytics.ts` (no-op unless PostHog loaded and consent not `rejected`; passes props through `sanitizeProperties`). `const RESERVATIONS_OPEN = false` in `src/App.tsx`; `/book` renders `RESERVATIONS_OPEN ? <BookingPage /> : <PriorityListPage />`.

- [ ] **Step 1: Point `/book` in `scripts/routes.mjs` at the new copy:** heading `priority.heroTitle`, lead `priority.heroSub`, blocks: `{h: "priority.howTitle", lines: ["priority.step1","priority.step2","priority.step3"]}` (use whichever block shape the file already supports for plain lines; `footer.contact` block uses `lines`), villas block kept (`home.alyaName`/`booking.alyaTag`, `home.zehraName`/`booking.zehraTag`) with `h: "home.villasTitle"`, contact block unchanged. Drop the `booking.s4Inc*` block.
- [ ] **Step 2: Run** `npx vitest run scripts` → PASS (keys resolve in all locales).
- [ ] **Step 3: Build `PriorityListPage`** reusing BookingPage's hero/section/field/button classes (`bk-hero`, `bk__section`, `bk-field`, `bk-cta bk-cta--primary bk-cta--wide`, `bk-warn`, `bk-success*`, `bk-honeypot`) and `TopNav`, `Footer`, `usePageMeta` as BookingPage does. Order: hero (badge, title, sub) → how it works (3 numbered steps) → form (name, email, phone, season as a radio group of 5 pill buttons defaulting to `flexible`, guests `<select>` 1..14 default 2 + hint, note textarea max 1000, honeypot, privacy line, submit) → success state (eyebrow, title, body, reference). Client check: name ≥ 2 chars and email regex, else show `priority.errRequired`. POST `{kind:"lead", name, email, phone, season, guests, note, locale, company: honeypot}`. On success `track("priority_list_signup", { season, guests })` and scroll to top. New CSS only for the steps list and season pills, using the palette variables already in `base.css`. RTL: no hard-coded left/right margins (use logical properties).
- [ ] **Step 4: Wire the route and `track`** as in Interfaces.
- [ ] **Step 5: Verify** `npx tsc --noEmit -p .` → no errors; `npx vite build && node scripts/prerender.mjs` → succeeds and `dist/book/index.html` contains "2027".
- [ ] **Step 6: Commit** `git add src/PriorityListPage.tsx src/styles/PriorityListPage.css src/App.tsx src/analytics.ts scripts/routes.mjs && git commit -m "Book page becomes the pre-opening priority list"`

### Task 4: Admin shows leads

**Files:**
- Modify: `src/AdminPage.tsx` (Enquiry type ~line 41, card render ~lines 348-370)

**Interfaces:**
- Consumes: stored lead shape from Task 1.

- [ ] **Step 1: Extend the admin `Enquiry` type** with optional `kind?: "lead"`, `season?: string`, `locale?: string`, and `guests: string | number`.
- [ ] **Step 2: Branch the card render:** `kind === "lead"` → small "Priority list" label, rows Season, Guests, Email, Phone (only if non-empty), Language; otherwise the current villa/dates rows unchanged. Tab subtitle: "Priority list sign-ups and booking enquiries from the website."
- [ ] **Step 3: Verify** `npx tsc --noEmit -p .` → no errors.
- [ ] **Step 4: Commit** `git add src/AdminPage.tsx && git commit -m "Admin: show priority-list leads"`

### Task 5: Preview, review, go live

- [ ] **Step 1:** Work happens on branch `priority-list`. `gh auth switch --user dirvass`, `git push -u origin priority-list` → Cloudflare builds a preview deployment; get its URL from the GitHub commit status or Cloudflare.
- [ ] **Step 2: Check the preview** in EN, TR, AR (RTL) and DE, desktop and mobile width: hero says summer 2027; form submits without phone; error shows for missing email; nav/footer/home buttons read "Priority List"; no raw `priority.` keys visible.
- [ ] **Step 3:** Send Ahmed the preview link and the EN copy for review. Wait for OK.
- [ ] **Step 4:** Merge to `main` (fast-forward), push → production deploy.
- [ ] **Step 5:** One test sign-up on production, name "TEST Claude", email the Verde inbox. Confirm: success screen shows a `VRD-` reference; notification email arrives in the Verde inbox (if not: report that the email step is not working, leads are still stored in admin). Ask Ahmed to delete the test entry in /admin (needs the admin password).

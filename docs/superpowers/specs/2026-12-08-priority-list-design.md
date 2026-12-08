# Priority list instead of booking form (pre-opening)

Date: 8 Dec 2026. Status: approved by Ahmed, 8 Dec 2026. Opening: summer 2027.

## Why

The villas are under construction and we do not take reservations yet (our own guest
replies say so). The site still invites people to "Reserve Your Stay", shows a booking
calendar, and promises "an offer within 24 hours". Very few visitors reach /book and
the form has had no submissions; the one real request came by email instead.

Goal (Ahmed, 8 Dec): **collect leads and manage expectations.** The form must be simple.

## Goals

- Every visitor understands, before typing anything, that VERDE is not open yet and when
  it opens.
- Signing up takes under a minute: few fields, no calendar.
- Each sign-up lands where Ahmed already looks (admin Enquiries tab + email notification)
  and is counted so we can see weekly sign-ups.

## Non-goals

- Taking real bookings, availability, prices, payments.
- Newsletters or a mailing tool (Mailchimp etc.). The list is for the opening notice only.
- Redesigning other pages beyond their booking buttons.

## Anti-goals (failure even if it works)

- Any wording that implies a stay can be booked or an offer will follow soon.
- A form long enough that people give up.
- Prices shown anywhere (SHOW_PRICING stays false).

## Approaches considered

1. **Reuse the existing enquiry pipeline with a "lead" shape (picked).** Same storage,
   same admin tab, same email notification. Least new moving parts.
2. Separate lead endpoint and a new admin tab. Cleaner split, but more to build and two
   places to check.
3. Third-party form (Google Forms / Mailchimp). Fast, but off-brand, another account,
   and leads leave our own records.

## Design

**Page (/book, same URL so existing links and Google keep working)**
- Hero: badge "Priority list", title along the lines of "Be among our first guests",
  sub line stating plainly: under construction, opening **summer 2027**,
  reservations not open yet.
- Short "how it works" (3 lines): join the list → we write to you before reservations
  open to the public → you get first choice of dates.
- Form fields:
  - Name (required)
  - Email (required)
  - WhatsApp / phone (optional, with country code)
  - Preferred season: Uyanış (Spring), Altın Saat (Summer), Hasat (Autumn),
    Sığınak (Winter), Flexible (required, one choice, default Flexible)
  - Number of guests: 1 to 14, default 2 (14 = both villas)
  - Note (optional, short)
- One line under the button: we only use these details to tell you about the opening
  and dates. No newsletters.
- Removed from the page: villa choice, calendar, extras (chef, quad, transfers), live
  availability.

**Thank-you state**
"You're on the list." + "We'll write to you before reservations open to the public."
Keeps the reference code. No "24 hours", no "offer".

**Buttons and wording elsewhere** (EN, TR, AR, DE)
- "Reserve Your Stay", "Explore & Reserve", "Begin Your Stay", nav "Book" → priority-list
  wording ("Join the priority list" / short nav label).
- Home closing title "The land is ready." and booking hero "The land is ready. The fire
  is waiting." are untrue today → replace with pre-opening lines in the brand voice
  (Claude's call; Ahmed reviews the copy).
- Booking page title/description for Google updated to match.
- Privacy page line about enquiries updated to describe the priority list.

**Data and notification**
- Server accepts a lead (name, email, optional phone, season, guests, note) without villa
  or dates. Stored in the same place as enquiries, marked as a lead.
- Admin Enquiries tab shows leads with season and guests instead of villa and dates.
- Email notification via the existing Apps Script webhook. Its source is not in this repo,
  so lead details are also packed into fields it already prints (Claude's call), and one
  test sign-up after deploy confirms the email arrives (then deleted in admin).

**Counting**
- One analytics event per successful sign-up (season and guest count only, no name,
  email or phone). Weekly sign-ups readable in PostHog.

## Left to the builder

- Exact copy in each language (brand voice rules in CLAUDE.md; no clichés, no
  "best/unique/exclusive").
- Layout and styling, reusing the current booking page look.
- Whether the old booking-calendar code is deleted or parked behind a flag (Claude's call:
  park behind a flag, so real bookings can return at opening).

## Decided

- Opening wording: summer 2027 (Ahmed, 8 Dec 2026).

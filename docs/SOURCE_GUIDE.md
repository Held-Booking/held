# Held Source Code Guide

A file by file reference for **bookheld.app** (Held). Written for a frontend developer who is new to this codebase. Read this before you edit, update, or extend anything.

---

## How to use this guide

1. **Find the area you want to change** using the table of contents or the directory index below.
2. **Read the file entry** to learn what that file is responsible for and what it connects to.
3. **Follow the “Common edit recipes”** section at the end for frequent tasks (social links, emails, pricing, booking rules, and so on).

**Live social URLs:** edit `src/lib/constants.ts` → `SOCIAL`. Empty strings stay hidden on the site and in emails. LinkedIn and Instagram are live; add X or YouTube URLs when ready.

**Emails:** all branded mail goes through `src/lib/email.ts` (`heldEmail`) and `src/lib/mail.ts` (`sendMail`). The footer includes company details plus every configured social profile. Email copy avoids the hyphen character by convention.

---

## Table of contents

1. [How Held is built (novice primer)](#1-how-held-is-built-novice-primer)
2. [Project root files](#2-project-root-files)
3. [src/proxy.ts](#3-srcproxyts)
4. [src/app — pages, layouts, and API routes](#4-srcapp--pages-layouts-and-api-routes)
5. [src/components](#5-srccomponents)
6. [src/lib](#6-srclib)
7. [supabase/migrations](#7-supabasemigrations)
8. [public/ and brand/](#8-public-and-brand)
9. [Key flows](#9-key-flows)
10. [Common edit recipes](#10-common-edit-recipes)

---

## 1. How Held is built (novice primer)

### What Held is

Held is a **booking SaaS** for professionals (photographers, consultants, and similar trades). Each professional gets a public page at `/book/[slug]`. Clients pick a service, choose a time, pay a deposit, and receive confirmations. Professionals manage everything from `/dashboard`.

### Tech stack

| Layer | Technology |
|-------|------------|
| Framework | **Next.js 16** (App Router, React 19) |
| Styling | **Tailwind CSS 4** + `src/app/globals.css` |
| Database & auth | **Supabase** (Postgres + Auth) |
| Client payments | **Paystack** (NG, GH, KE, ZA, CI) |
| Subscriptions | **Paystack** + legacy **Stripe** webhook |
| Email | **Resend** via `src/lib/mail.ts` |
| Hosting | **Vercel** (typical) |

### Folder mental model

```
held/
├── src/
│   ├── app/          → Routes: each folder = a URL or API endpoint
│   ├── components/   → Reusable UI (React components)
│   ├── lib/          → Business logic, helpers, integrations (no UI)
│   └── proxy.ts      → Middleware: security, rate limits, session refresh
├── supabase/migrations/ → SQL schema changes (run in order)
├── public/           → Static files served as-is
└── brand/            → Marketing assets (NOT required at runtime)
```

### App Router basics (in this project)

- **`page.tsx`** = a page users visit in the browser.
- **`layout.tsx`** = wrapper shared by child pages (header, shell).
- **`route.ts`** = API endpoint (returns JSON, not HTML).
- **`actions.ts`** = Server Actions (functions the browser calls from forms).
- **`loading.tsx`** = loading UI while a page fetches data.

Dynamic segments use brackets: `/book/[slug]` means `slug` comes from the URL.

### Client vs server

- Files with **`"use client"`** at the top run in the browser (interactivity, hooks).
- Files **without** it are **Server Components** by default: they run on the server, can read secrets, and talk to Supabase directly.
- **`src/lib/`** is mostly server-side utilities imported by pages, API routes, or actions.

---

## 2. Project root files

| File | Purpose |
|------|---------|
| `package.json` | npm scripts (`dev`, `build`, `start`, `lint`, `audit:deps`) and dependencies. |
| `next.config.ts` | Redirects (www canonical), security headers, noindex on private routes. |
| `postcss.config.mjs` | PostCSS setup for Tailwind. |
| `tsconfig.json` | TypeScript paths (`@/` → `src/`). |
| `eslint.config.mjs` | ESLint rules for Next.js. |
| `.env.example` | Template for required environment variables. |
| `.env.local` | Your local secrets (never commit). |
| `AGENTS.md` / `CLAUDE.md` | Agent rules pointing at Next.js docs in `node_modules`. |
| `.github/dependabot.yml` | Automated dependency update PRs. |

---

## 3. src/proxy.ts

**Type:** Middleware (runs on every matching request before the page/API).

**Purpose:**

- Force **HTTPS** in production.
- **Rate limit** public API routes per IP.
- Block API requests from disallowed **CORS** origins.
- Attach **security headers** to responses.
- **Refresh Supabase auth cookies** so dashboard sessions stay valid.
- Redirect unauthenticated users away from `/dashboard` (and similar guards).

**When you edit:** security policy, which paths are protected, or rate limit behavior.

---

## 4. src/app — pages, layouts, and API routes

### Global app shell

| File | Type | Purpose |
|------|------|---------|
| `layout.tsx` | Layout | Root HTML shell: fonts, metadata, theme, site chrome wrapper. |
| `globals.css` | Styles | Design tokens (colors, typography), Tailwind layers, global utilities. |
| `page.tsx` | Page | Marketing homepage. |
| `not-found.tsx` | Page | Custom 404 page. |
| `manifest.ts` | Metadata | Web app manifest (PWA name, icons). |
| `robots.ts` | Metadata | `robots.txt` rules (what crawlers may index). |
| `sitemap.ts` | Metadata | XML sitemap for public marketing URLs. |
| `opengraph-image.tsx` | OG image | Dynamic Open Graph image for social sharing. |
| `opengraph-image.alt.txt` | Text | Alt text for OG image. |
| `twitter-image.tsx` | OG image | Twitter card image generator. |
| `twitter-image.alt.txt` | Text | Alt text for Twitter image. |
| `apple-icon.png` | Static asset | Apple touch icon for iOS home screen. |
| `icon.png` | Static asset | Default app icon used by Next.js metadata. |
| `favicon.ico` | Static asset | Browser tab favicon. |

### Marketing and legal pages

| File | Purpose |
|------|---------|
| `about/page.tsx` | Company story and registration details. |
| `pricing/page.tsx` | Free and Pro plan pricing cards. |
| `how-it-works/page.tsx` | Product explainer for prospects. |
| `help/page.tsx` | Help and support content. |
| `contact/page.tsx` | Contact information. |
| `privacy/page.tsx` | Privacy policy. |
| `terms/page.tsx` | Terms of service. |
| `security/page.tsx` | Security practices; links to OAuth demo. |
| `oauth-demo/page.tsx` | Public page showing Google Calendar OAuth recording. |
| `certificate/page.tsx` | Legacy URL: redirects to `/about`. |

### Auth and account

| File | Purpose |
|------|---------|
| `login/page.tsx` | Sign in page. |
| `login/verify/page.tsx` | MFA or email verification step after login. |
| `signup/page.tsx` | Create account. |
| `forgot-password/page.tsx` | Request password reset email. |
| `onboarding/page.tsx` | First-time setup after signup (name, slug, country). |
| `auth/actions.ts` | Server Actions: sign in/up, password reset, profile updates. Sends reset emails via `heldEmail`. |
| `auth/mfa-actions.ts` | Server Actions for MFA enrollment and verification. |
| `auth/callback/route.ts` | OAuth callback handler (Google sign-in). |
| `auth/reset/route.ts` | Handles Supabase password recovery token from email link. |
| `auth/update-password/page.tsx` | Form to set a new password after reset. |

### Client booking (public)

| File | Purpose |
|------|---------|
| `book/[slug]/page.tsx` | **Main booking page** for a professional. Loads services, calendar, checkout. |
| `book/[slug]/success/page.tsx` | Post-payment confirmation screen. |
| `book/[slug]/manage/[token]/page.tsx` | Client self-service: cancel, reschedule, pay balance. |

### Client portal

| File | Purpose |
|------|---------|
| `me/page.tsx` | Client portal login (email magic link). |
| `me/s/[token]/route.ts` | Sets portal session cookie from email link, redirects to bookings list. |

### Dashboard (professional)

| File | Purpose |
|------|---------|
| `dashboard/layout.tsx` | Dashboard shell: sidebar, auth check, theme. |
| `dashboard/loading.tsx` | Loading state for dashboard pages. |
| `dashboard/page.tsx` | Dashboard home: stats, setup prompts. |
| `dashboard/actions.ts` | **Large Server Actions file**: services, hours, bookings, billing, terms, scheduling rules, manual booking, exports, and more. |
| `dashboard/bookings/page.tsx` | Bookings board and pro actions. |
| `dashboard/services/page.tsx` | Package (service) editor. |
| `dashboard/availability/page.tsx` | Legacy URL: redirects to `/dashboard/settings?panel=hours`. |
| `dashboard/settings/page.tsx` | Settings hub (account, bank, security, terms). |
| `dashboard/billing/page.tsx` | Subscription and plan management. |
| `dashboard/billing/success/page.tsx` | Return page after successful subscription payment. |
| `dashboard/storefront/page.tsx` | Public page customization (photos, blocks, bio). |

### Theme and i18n

| File | Purpose |
|------|---------|
| `theme/actions.ts` | Server Action to persist light/dark theme preference. |
| `i18n/actions.ts` | Server Action to change UI language. |

### SEO and AI discovery

| File | Purpose |
|------|---------|
| `llms.txt/route.ts` | Serves `llms.txt` for AI crawlers (site map in prose). |
| `llms-full.txt/route.ts` | Extended LLM-oriented site description. |
| `.well-known/security.txt/route.ts` | `security.txt` contact for security researchers. |

### API routes (`src/app/api/`)

| File | Purpose |
|------|---------|
| `availability/route.ts` | **GET** open time slots for a vendor on a date. Enforces scheduling rules. |
| `banks/route.ts` | **GET** Paystack bank list for payout setup (by country). |
| `booking/manage/route.ts` | **POST** client cancel or reschedule via manage token. |
| `booking/next/route.ts` | **GET** next occurrence in a recurring series. |
| `certificate/route.ts` | **GET** returns 404 (legacy placeholder). |
| `checkout/route.ts` | **POST** creates a booking hold and starts deposit checkout. |
| `checkout/pay/route.ts` | **POST** initiates Paystack payment for a hold. |
| `checkout/balance/route.ts` | **POST** pay remaining balance on a booking. |
| `checkout/hold/[bookingId]/extend/route.ts` | **POST** extends temporary slot hold timer. |
| `checkout/hold/[bookingId]/release/route.ts` | **POST** releases an abandoned hold. |
| `client-quote/route.ts` | **GET** FX conversion quote for client-facing prices. |
| `cron/reminders/route.ts` | **GET/POST** cron endpoint: runs reminder, follow-up, balance, winback, trial emails. |
| `google/start/route.ts` | Starts Google Calendar OAuth for dashboard connect. |
| `google/callback/route.ts` | Completes Google Calendar OAuth; stores tokens. |
| `portal/login/route.ts` | **POST** sends client portal magic link email. |
| `portal/logout/route.ts` | **POST** clears client portal session. |
| `series/preview/route.ts` | **POST** preview dates for a recurring booking series. |
| `webhooks/paystack/route.ts` | **POST** Paystack webhook: deposits, subscriptions, transfers. |
| `webhooks/stripe/route.ts` | **POST** Legacy Stripe webhook handler. |
| `zoom/start/route.ts` | Starts Zoom OAuth for meeting links. |
| `zoom/callback/route.ts` | Completes Zoom OAuth; stores Zoom tokens. |

---

## 5. src/components

Components are grouped by feature. Unless noted, assume **client components** if they use hooks or browser APIs.

### `components/auth/`

| File | Purpose |
|------|---------|
| `AuthForm.tsx` | Sign in and sign up form UI. |
| `AuthLinkCatch.tsx` | Handles auth deep links and error states on login. |
| `ForgotPasswordForm.tsx` | Email form for password reset. |
| `MfaVerifyForm.tsx` | Enter TOTP code during MFA login. |
| `OnboardingForm.tsx` | First-run profile setup form. |
| `SignOutButton.tsx` | Sign out control for dashboard header. |
| `UpdatePasswordForm.tsx` | New password form after recovery link. |

### `components/booking/`

| File | Purpose |
|------|---------|
| `BookingSurface.tsx` | **Core booking UI**: service pick, calendar, intake fields, checkout. |
| `BookBar.tsx` | Sticky bottom bar on booking page (price, continue). |
| `ConfirmRefresh.tsx` | Refreshes booking state after payment return. |
| `HoldTimer.tsx` | Countdown while a slot hold is active. |
| `ManageSurface.tsx` | Client manage page: view booking, cancel, reschedule, pay rest. |
| `PayRestButton.tsx` | Button to pay remaining balance. |
| `StorefrontBlocks.tsx` | Renders customizable blocks on the public booking page. |

### `components/brand/`

| File | Purpose |
|------|---------|
| `BrandWordmark.tsx` | Held logo text mark. |
| `FaviconSpread.tsx` | Marketing display of favicon variants. |
| `NationFlags.tsx` | Country flag icons for supported payout regions. |
| `ProductIcons.tsx` | Product feature icons for marketing. |
| `SocialLinks.tsx` | **Social icon row**; uses `visibleSocials()` from constants. |
| `ToolMarks.tsx` | Small tool/integration logos. |
| `TradeMarks.tsx` | Profession/trade icons for marketing sections. |

### `components/dashboard/`

| File | Purpose |
|------|---------|
| `BillingPanel.tsx` | Free/Pro plan selection and Paystack subscription UI. |
| `BlockEditor.tsx` | Edit storefront content blocks. |
| `BookingsBoard.tsx` | Table/board of upcoming and past bookings. |
| `CategoryEditor.tsx` | Service category labels and ordering. |
| `CopyDraft.tsx` | Copy-to-clipboard snippets for sharing booking link. |
| `CopyLink.tsx` | Copy public page URL button. |
| `DashDialog.tsx` | Modal dialog wrapper for dashboard. |
| `DashPageHeader.tsx` | Page title and actions bar in dashboard. |
| `DashRightRail.tsx` | Right sidebar tips and links on dashboard home. |
| `DashThemeSwitch.tsx` | Light/dark theme toggle. |
| `DashboardShell.tsx` | Sidebar navigation and dashboard layout chrome. |
| `ExportCsv.tsx` | Export bookings to CSV. |
| `HomeStats.tsx` | Charts and KPIs on dashboard home. |
| `HoursEditor.tsx` | Weekly availability hours editor. |
| `IntakeFieldsEditor.tsx` | Custom questions clients answer when booking. |
| `ManualBooking.tsx` | Pro creates a booking manually from dashboard. |
| `PackageDraft.tsx` | Draft state helper for new packages. |
| `PackageEditor.tsx` | Create/edit services: price, deposit, duration, templates. |
| `PasswordSettings.tsx` | Change password in settings. |
| `PayoutSettings.tsx` | Bank account and payout country setup. |
| `ProBookingActions.tsx` | Mark complete, no-show, cancel from bookings board. |
| `ReviewAsk.tsx` | Prompt professional to submit a Held review. |
| `ReviewPrompt.tsx` | In-app review submission UI. |
| `SecuritySettings.tsx` | MFA and security options. |
| `SettingsHub.tsx` | Settings panel router (URL `?panel=` deep links). |
| `SetupNotice.tsx` | Banner when setup steps are incomplete. |
| `ShareBar.tsx` | Social/share actions for public page. |
| `StorefrontEditor.tsx` | Edit public page appearance and content. |
| `TermsSettings.tsx` | Booking terms and policies text for clients. |

### `components/fx/`

| File | Purpose |
|------|---------|
| `Atmosphere.tsx` | Animated background gradients for marketing. |
| `Reveal.tsx` | Scroll-reveal animation wrapper. |

### `components/i18n/`

| File | Purpose |
|------|---------|
| `LanguageSwitcher.tsx` | Dropdown to change UI language; calls i18n actions. |

### `components/legal/`

| File | Purpose |
|------|---------|
| `CompanyStamp.tsx` | Legal entity block (name, RC, address) on legal pages. |

### `components/marketing/`

| File | Purpose |
|------|---------|
| `FeatureAccordion.tsx` | Expandable feature list on homepage. |
| `GoogleSignup.tsx` | Google OAuth sign-up button on marketing pages. |
| `HeroDemo.tsx` | Interactive demo embed in hero. |
| `HeroStage.tsx` | Homepage hero section layout. |
| `HomeFaq.tsx` | FAQ accordion on homepage. |
| `LegalPage.tsx` | Shared layout wrapper for legal/marketing text pages. |
| `PricingCards.tsx` | Free vs Pro pricing comparison. |
| `ProfessionsMarquee.tsx` | Scrolling list of supported professions. |
| `SiteChrome.tsx` | Wraps marketing pages with header + footer. |
| `SiteFooter.tsx` | Site footer with links and **SocialLinks**. |
| `SiteHeader.tsx` | Top navigation for marketing and auth pages. |
| `SplitStory.tsx` | Two-column story section on homepage. |
| `ToolsStrip.tsx` | Integration logos strip (Zoom, Google, Paystack). |
| `TradeGrid.tsx` | Grid of trades/professions Held serves. |
| `VoiceOfHeld.tsx` | Testimonial or voice section. |
| `WorksMarquee.tsx` | Scrolling “how it works” or works gallery. |

### `components/portal/`

| File | Purpose |
|------|---------|
| `PortalLogin.tsx` | Email form to request portal link. |
| `PortalSurface.tsx` | Lists all bookings for a client email session. |

### `components/seo/`

| File | Purpose |
|------|---------|
| `Breadcrumbs.tsx` | Structured breadcrumb navigation UI. |
| `JsonLd.tsx` | Injects JSON-LD schema for SEO. |

### `components/ui/`

| File | Purpose |
|------|---------|
| `ButtonLink.tsx` | Styled link that looks like a button. |

---

## 6. src/lib

Business logic and integrations. **No React UI** here (except types used by components).

### Core brand and config

| File | Purpose |
|------|---------|
| `constants.ts` | **Brand name, pricing, contact, SOCIAL URLs**, demo slug. `visibleSocials()` filters empty links. |
| `utils.ts` | `cn()` class merge, `formatMoney()`, shared small helpers. |
| `origin.ts` | Build absolute URLs (`publicAppUrl`, `originFromRequest`). |
| `page-url.ts` | Helpers for public booking page URLs. |
| `seo.ts` | Metadata builders for pages. |
| `llms-txt.ts` | Content for `/llms.txt` routes. |

### Email and notifications

| File | Purpose |
|------|---------|
| `email.ts` | **`heldEmail()`** HTML template, `trialWarningMail()`, **`emailFooterText()`** with social links. |
| `mail.ts` | **`sendMail()`** via Resend; appends footer to plain text. |
| `notify.ts` | **`notifyBooking()`** after deposit: client + vendor email and WhatsApp. |
| `remind.ts` | Cron jobs: upcoming reminders, follow-ups, balance due, winbacks, trial notices. |
| `account-mail.ts` | Security emails when password, bank, or WhatsApp changes. |
| `whatsapp.ts` | Build `wa.me` links with encoded message text. |
| `whatsapp-cloud.ts` | Send WhatsApp via Cloud API when configured. |

### Auth and security

| File | Purpose |
|------|---------|
| `auth-origin.ts` | Supabase cookie domain options for www vs apex. |
| `finish-auth.ts` | Complete auth flows after OAuth redirect. |
| `mfa.ts` | MFA enrollment and verification helpers. |
| `security/headers.ts` | CSP and security header constants. |
| `security/cors.ts` | Allowed origins for API CORS checks. |
| `security/rate-limit.ts` | In-memory rate limiting for API and auth. |
| `security/sanitize.ts` | Input sanitization (`sanitizeEmail`, `escapeIlike`, etc.). |
| `security/action-guard.ts` | Guards for server actions (auth + rate limit). |

### Supabase

| File | Purpose |
|------|---------|
| `supabase/config.ts` | Feature flags: is Supabase, Resend, Paystack, Stripe configured. |
| `supabase/client.ts` | Browser Supabase client. |
| `supabase/server.ts` | Server Supabase client (cookies). |
| `supabase/admin.ts` | Service-role admin client (webhooks, cron, notify). |
| `supabase/vendor.ts` | Load current vendor profile in dashboard. |
| `supabase/errors.ts` | Map Supabase errors to user messages. |

### Booking, scheduling, and calendar

| File | Purpose |
|------|---------|
| `vendor-page.ts` | Load public booking page data (services, hours, storefront). |
| `availability.ts` | Compute available slots from hours, busy windows, existing bookings. |
| `slots.ts` | Slot generation helpers. |
| `schedule.ts` | Weekday labels, time ↔ minutes conversion, time pickers. |
| `scheduling-rules.ts` | **Pro tools rules**: booking window, same-day, travel buffer. Used server-side. |
| `timezone.ts` | Timezone-aware date math (zoned parts, calendar days). |
| `when.ts` | **`formatWhen()`** human-readable date/time for emails and UI. |
| `hold.ts` | Temporary slot holds during checkout. |
| `intake.ts` | Parse and validate custom intake field answers. |
| `terms.ts` | Booking terms text load/save helpers. |
| `booking-pro.ts` | Pro-side booking operations (cancel, reschedule logic). |
| `series.ts` | Recurring booking series creation and expansion. |
| `series-kind.ts` | Series type constants. |
| `calendar.ts` | iCal or calendar export helpers. |
| `meeting.ts` | Meeting URL generation orchestration. |
| `meeting-kind.ts` | Meeting provider types (Zoom, Google Meet, etc.). |

### Payments and plans

| File | Purpose |
|------|---------|
| `gateways.ts` | **Payout countries**, currency list, Paystack country set. |
| `money.ts` | Deposit amount calculations from price and percent. |
| `paystack.ts` | Paystack API client helpers. |
| `paystack-confirm.ts` | Verify Paystack transaction status. |
| `checkout-paystack.ts` | Checkout session creation for client deposits. |
| `payment-fulfill.ts` | Fulfill booking after successful client payment. |
| `plan.ts` | **`effectivePlanTier()`**, **`calculateHeldFeeCents()`**, **`planHasPro()`** / **`planHasGrowth()`**, **`planHasMail()`**, fee %. |
| `held-fee.ts` | Sync Held platform fee % to Paystack subaccount `percentage_charge`. |
| `plan-fulfill.ts` | Subscription fulfillment, review ask email. |
| `stripe.ts` | Legacy Stripe helpers. |
| `stripe-fulfill.ts` | Legacy Stripe subscription fulfillment. |
| `region.ts` | Region/country normalization. |
| `fx.ts` | Foreign exchange display for client prices. |

### Integrations

| File | Purpose |
|------|---------|
| `google-calendar.ts` | Google Calendar sync and free/busy. |
| `zoom.ts` | Zoom OAuth and meeting creation. |
| `oauth-demo.ts` | Config for public OAuth demo video page. |

### Dashboard and storefront

| File | Purpose |
|------|---------|
| `dashboard-stats.ts` | Aggregate booking stats for dashboard charts and ranges. |
| `dashboard-rail.ts` | Sidebar link definitions for dashboard. |
| `storefront.ts` | Storefront blocks schema and persistence. |
| `page-photo.ts` | Profile/cover photo upload helpers. |
| `package-templates.ts` | Starter templates when creating a new service. |
| `package-draft.ts` | Default draft for new package form. |
| `copy-draft.ts` | WhatsApp/social copy snippets for professionals. |
| `client-packages.ts` | Client-facing package list shaping. |
| `client-anchor.ts` | Scroll/hash anchors on booking page. |
| `slug.ts` | Validate and normalize public URL slugs. |
| `phone.ts` | Phone number formatting and validation. |

### Portal and reviews

| File | Purpose |
|------|---------|
| `portal.ts` | Client portal tokens, session, `emailHasBookings()`. |
| `reviews.ts` | Held review submission for dashboard. |
| `review-public.ts` | Public display of approved reviews. |

### Theme and i18n

| File | Purpose |
|------|---------|
| `theme.ts` | Theme token definitions. |
| `theme-server.ts` | Read/write theme cookie on server. |
| `i18n/config.ts` | Supported locales list. |
| `i18n/index.ts` | Client i18n hook and message loader. |
| `i18n/server.ts` | Server-side locale detection. |
| `i18n/messages.ts` | Translation strings for all locales. |

### Marketing visuals

| File | Purpose |
|------|---------|
| `week-mark.ts` | Animation constants for week progress dots in hero. |

---

## 7. supabase/migrations

SQL files applied **in numeric order** to evolve the database. Each file is a schema change.

| File | Purpose |
|------|---------|
| `001_init.sql` | Core tables: profiles, services, bookings, hours. |
| `002_busy_windows.sql` | Blocked time ranges on calendar. |
| `003_hold_expiry.sql` | Checkout hold expiration. |
| `004_payout_region.sql` | Payout region fields on profiles. |
| `005_payout_bank.sql` | Bank account details for Paystack transfers. |
| `006_plan.sql` | Subscription plan status and expiry. |
| `007_notify.sql` | `notified_at` on bookings for idempotent emails. |
| `008_open_packages.sql` | Package visibility flags. |
| `009_ops.sql` | Operational columns (status timestamps, etc.). |
| `010_manage_pay.sql` | Client manage token and balance payment fields. |
| `011_reviews.sql` | Held reviews table. |
| `012_hold_until.sql` | Hold deadline column refinements. |
| `013_client_packages.sql` | Client-specific package offerings. |
| `014_categories.sql` | Service categories. |
| `015_storefront.sql` | Storefront blocks and page customization. |
| `016_intake.sql` | Custom intake fields on services/bookings. |
| `017_portal.sql` | Client portal tokens table. |
| `018_automations.sql` | Reminder/follow-up sent timestamps. |
| `019_meetings.sql` | Zoom/meeting URL fields on bookings. |
| `020_recurring.sql` | Recurring series (`series_id`). |
| `021_plan_tier.sql` | Starter vs Growth tier column. |
| `022_apple_calendar.sql` | Apple calendar related fields (if used). |
| `023_trial_notice.sql` | Trial midpoint email sent flag. |
| `024_hold_token.sql` | Hold token for checkout race safety. |
| `025_mfa_recovery.sql` | MFA recovery codes storage. |
| `026_pro_tools.sql` | **`booking_terms`, `travel_buffer_min`, `booking_window_days`, `same_day_booking`**. |

**Rule:** never edit an old migration in production. Add `027_*.sql` for new columns.

---

## 8. public/ and brand/

### `public/` (served at site root)

Runtime static assets: favicons, OG fallbacks, `oauth-demo.mp4`, etc. Required for the live app.

### `brand/` (NOT required to run)

Marketing and marketplace assets: LinkedIn images, Zoom submission PNGs, Google Business photos, render scripts. Safe to keep in the repo for your team; **the app does not import these at build time**.

---

## 9. Key flows

### A. Client books an appointment

```
/book/[slug] (BookingSurface)
  → GET /api/availability (slots)
  → POST /api/checkout (create hold + booking row)
  → POST /api/checkout/pay (Paystack)
  → Paystack webhook → payment-fulfill → notifyBooking (email + WhatsApp)
  → /book/[slug]/success
```

### B. Professional signs up

```
/signup → auth/actions → Supabase Auth
  → /onboarding (slug, display name, country)
  → /dashboard (setup notices guide bank, services, hours)
```

### C. Subscription billing

```
/dashboard/billing → Paystack checkout
  → /api/webhooks/paystack → plan-fulfill
  → plan.ts gates features (Pro = reminders, portal, winbacks, 0% Held fee; Free = 5% Held fee)
```

### D. Emails (all paths)

```
heldEmail({ subject, preview, heading, intro, ... })
  → HTML includes emailFooterHtml() with visibleSocials()
sendMail({ to, subject, text, html })
  → text += emailFooterText()
  → Resend API
```

**Call sites:** `notify.ts`, `remind.ts`, `account-mail.ts`, `plan-fulfill.ts`, `auth/actions.ts`, `api/portal/login/route.ts`.

### E. Cron automations

Vercel cron hits **`/api/cron/reminders`** → `runBookingAutomations()` in `remind.ts`.

---

## 10. Common edit recipes

### Add a social network URL

1. Open `src/lib/constants.ts`.
2. Set the URL in `SOCIAL` (e.g. `instagram: "https://..."`).
3. No other change needed. `SocialLinks`, `SiteFooter`, and all emails update automatically.

### Change email design or footer

Edit `src/lib/email.ts`. All transactional mail uses `heldEmail`.

### Change email copy for booking confirmation

Edit `src/lib/notify.ts` (`notifyBooking`).

### Change reminder or trial emails

Edit `src/lib/remind.ts` or `trialWarningMail` in `email.ts`.

### Change pricing on marketing and billing

Edit `PRICE` and `HELD_PLATFORM_FEE_PERCENT` in `src/lib/constants.ts` / `src/lib/plan.ts`. Fee enforcement is Paystack `percentage_charge` via `held-fee.ts`. Snapshot columns: `payments.held_fee_cents`, `payments.held_fee_percent`.

### Add a scheduling rule

1. Migration for new column (if needed).
2. Extend `src/lib/scheduling-rules.ts`.
3. Wire into `availability/route.ts`, `checkout/route.ts`, and related APIs.

### Add a dashboard settings panel

1. Component in `src/components/dashboard/`.
2. Register in `SettingsHub.tsx`.
3. Server Action in `dashboard/actions.ts`.

### Add a new public page

Create `src/app/your-path/page.tsx`. Add to `sitemap.ts` if it should be indexed.

### Add a new API endpoint

Create `src/app/api/your-path/route.ts`. Export `GET`, `POST`, etc. Rate limits apply via `proxy.ts`.

---

## Files removed as unused (runtime cleanup)

| File | Reason |
|------|--------|
| `src/types/index.ts` | Duplicate unused types; nothing imported it. |

---

## Quick reference: environment variables

See `.env.example`. Critical groups:

- **Supabase:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- **Resend:** `RESEND_API_KEY`, `RESEND_FROM`
- **Paystack:** `PAYSTACK_SECRET_KEY`, `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY`
- **Cron:** `CRON_SECRET` for `/api/cron/reminders`
- **App URL:** `NEXT_PUBLIC_APP_URL` for emails and redirects

---

*Last updated: September 2026. Regenerate this guide when you add major new directories or rename core flows.*

---

## Appendix: complete file index (227 files under `src/`)

Every path below is documented in the sections above. Use this checklist when auditing the repo.

<details>
<summary>Click to expand full file list</summary>

```
src/proxy.ts
src/app/.well-known/security.txt/route.ts
src/app/about/page.tsx
src/app/api/availability/route.ts
src/app/api/banks/route.ts
src/app/api/booking/manage/route.ts
src/app/api/booking/next/route.ts
src/app/api/certificate/route.ts
src/app/api/checkout/balance/route.ts
src/app/api/checkout/hold/[bookingId]/extend/route.ts
src/app/api/checkout/hold/[bookingId]/release/route.ts
src/app/api/checkout/pay/route.ts
src/app/api/checkout/route.ts
src/app/api/client-quote/route.ts
src/app/api/cron/reminders/route.ts
src/app/api/google/callback/route.ts
src/app/api/google/start/route.ts
src/app/api/portal/login/route.ts
src/app/api/portal/logout/route.ts
src/app/api/series/preview/route.ts
src/app/api/webhooks/paystack/route.ts
src/app/api/webhooks/stripe/route.ts
src/app/api/zoom/callback/route.ts
src/app/api/zoom/start/route.ts
src/app/apple-icon.png
src/app/auth/actions.ts
src/app/auth/callback/route.ts
src/app/auth/mfa-actions.ts
src/app/auth/reset/route.ts
src/app/auth/update-password/page.tsx
src/app/book/[slug]/manage/[token]/page.tsx
src/app/book/[slug]/page.tsx
src/app/book/[slug]/success/page.tsx
src/app/certificate/page.tsx
src/app/contact/page.tsx
src/app/dashboard/actions.ts
src/app/dashboard/availability/page.tsx
src/app/dashboard/billing/page.tsx
src/app/dashboard/billing/success/page.tsx
src/app/dashboard/bookings/page.tsx
src/app/dashboard/layout.tsx
src/app/dashboard/loading.tsx
src/app/dashboard/page.tsx
src/app/dashboard/services/page.tsx
src/app/dashboard/settings/page.tsx
src/app/dashboard/storefront/page.tsx
src/app/favicon.ico
src/app/forgot-password/page.tsx
src/app/globals.css
src/app/help/page.tsx
src/app/how-it-works/page.tsx
src/app/i18n/actions.ts
src/app/icon.png
src/app/layout.tsx
src/app/llms.txt/route.ts
src/app/llms-full.txt/route.ts
src/app/login/page.tsx
src/app/login/verify/page.tsx
src/app/manifest.ts
src/app/me/page.tsx
src/app/me/s/[token]/route.ts
src/app/not-found.tsx
src/app/oauth-demo/page.tsx
src/app/onboarding/page.tsx
src/app/opengraph-image.alt.txt
src/app/opengraph-image.tsx
src/app/page.tsx
src/app/pricing/page.tsx
src/app/privacy/page.tsx
src/app/robots.ts
src/app/security/page.tsx
src/app/signup/page.tsx
src/app/sitemap.ts
src/app/terms/page.tsx
src/app/theme/actions.ts
src/app/twitter-image.alt.txt
src/app/twitter-image.tsx
(+ all 75 files under src/components/ and all 79 files under src/lib/ as listed in sections 5 and 6)
```

</details>

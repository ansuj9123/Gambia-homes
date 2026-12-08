# Gambia Homes (working name)

A verified property marketplace for The Gambia, built for Gambians abroad and at home.
This is the first slice of the MVP described in the blueprint.

## Run it locally

Needs Node.js 20.10 or newer.

```bash
npm install
cp .env.example .env      # local dev settings
npm run db:reset          # create the SQLite database, sample listings and a local admin account
npm run places:import     # download nearby schools, clinics, markets etc. from OpenStreetMap (about a minute)
npm run dev               # http://localhost:3000
```

Set your own `AUTH_SECRET` in `.env` (`npx auth secret` generates one).

Admin area: http://localhost:3000/admin. Sign in with the `ADMIN_EMAIL` / `ADMIN_PASSWORD` account from `.env` (created by the seed). Change both before deploying anywhere.

To change the admin password: sign in and use **Account → Change password**, or edit `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `.env` and run `npm run admin:password` (keeps all other data; also restores access if you're locked out).

## Card payments (Stripe)

Verification reports are paid by card through Stripe Checkout. Payments are off until keys are set.

1. Create a Stripe account and copy the **test** secret key (`sk_test_...`) into `STRIPE_SECRET_KEY` in `.env`.
   The app refuses live keys outside production.
2. Install the [Stripe CLI](https://docs.stripe.com/stripe-cli) and run
   `stripe listen --forward-to localhost:3000/api/stripe/webhook`. Put the `whsec_...` it prints in `STRIPE_WEBHOOK_SECRET`.
3. Restart `npm run dev`, order a report on any listing, and pay with Stripe's test card `4242 4242 4242 4242`
   (any future date, any CVC).

How it works: the order creates a `Payment` row and a Checkout Session. When Stripe confirms payment (webhook, or the
success page as a fallback), the payment is marked `PAID` and the order moves to `IN_PROGRESS`. Refunds made in the Stripe
Dashboard are recorded as `REFUNDED` through the webhook. Unpaid orders can be paid later from the account page.

`npm run test:webhook` sends signed fake events to the running dev server and checks the results, without a Stripe account
(set any `whsec_` value in `STRIPE_WEBHOOK_SECRET` first).

## Wave and Afrimoney

Ordering a verification report now goes to **Choose how to pay** (`/pay/<order>`), which offers whichever methods are set up: **Card** (Stripe, in pounds), **Wave** and **Afrimoney** (in dalasi at the site's rate, e.g. £199 = D18,905). Only the order's owner, or someone with the private link from ordering, can open it. **Pay now** in Account goes there too.

- **Wave** (`WAVE_API_KEY`): we create a Wave checkout session and send the customer to Wave's page. A payment counts only after our server fetches the session from Wave and sees `succeeded` with the exact amount, currency and our reference; the return page (`/payments/wave`) and the webhook (`/api/wave/webhook`, needs `WAVE_WEBHOOK_SECRET`, signature checked per Wave's docs) only trigger that check. Wave requires https return addresses, so test it through `npm run tunnel` or on the live site. Wave's docs only show West African francs (XOF); confirm with Wave Business that your wallet accepts **GMD** (`WAVE_CURRENCY`).
- **Afrimoney** (`AFRIMONEY_MERCHANT_NUMBER`): Africell has no public website API, so the customer pays the merchant number with the order reference and enters the transaction ID. Admins get an email and see **Confirm received / Not found** under Admin → Verification orders after checking the Afrimoney account; the buyer is emailed either way. A transaction ID can't be used twice.

Code: `src/lib/mobile-money.ts`, `src/app/payment-actions.ts`, `src/app/pay/[orderId]/page.tsx`.

## Sign in with Google, Facebook or Apple

Register and Sign in show **Sign up / Continue with Google, Facebook, Apple**. Live, a button shows only when its keys are in `.env`; in development all three show, greyed out with a note until their keys are added. The first social sign-in creates the account (no password needed).

| Service | Where to get keys | `.env` | Redirect URL to register |
| --- | --- | --- | --- |
| Google | console.cloud.google.com → APIs & Services → Credentials → OAuth client ID (Web application) | `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | `<site>/api/auth/callback/google` |
| Facebook | developers.facebook.com → Create app → Facebook Login → Settings | `AUTH_FACEBOOK_ID` (App ID), `AUTH_FACEBOOK_SECRET` (App secret) | `<site>/api/auth/callback/facebook` |
| Apple | developer.apple.com (paid account) → Services ID with Sign in with Apple | `AUTH_APPLE_ID`, `AUTH_APPLE_SECRET` | `<site>/api/auth/callback/apple` |

Locally `<site>` is `http://localhost:3000` (Apple needs https, so use the tunnel or the live site). Restart `npm run dev` after adding keys. Facebook apps must be switched to Live mode (with a privacy policy URL) before people outside your developer team can use them.

**Same email, existing account:** Google and Apple only give out verified addresses, so they sign into an existing account with that email. If that account's email had never been confirmed, its password is removed at that moment (whoever set it may not own the address) and the person can set a new one with "Forgot password". Facebook doesn't promise verified addresses, so a Facebook email that matches an existing account is refused with a message to sign in the usual way. Failed social sign-ins come back to `/signin` with a plain message.

## Phone sign-in codes (WhatsApp / SMS)

Without keys, development shows the code on screen and production says it can't send one. To send real codes, fill in one or both sets of keys in `.env` (see `.env.example`), then restart:

- **Twilio**: SMS (`TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_SMS_FROM`) and optionally WhatsApp (`TWILIO_WHATSAPP_FROM` plus an approved authentication template's `TWILIO_WHATSAPP_CONTENT_SID`). Check that Twilio can deliver to +220 and set up a sender ID for The Gambia.
- **Meta WhatsApp Cloud API**: `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, and an approved **authentication** template (`WHATSAPP_TEMPLATE`) whose body and copy-code button take the code.

When both channels exist, the sign-in page asks "WhatsApp or text message"; if the chosen one fails, the other is tried. Each send is recorded in Admin → Messages sent as "Sign-in code (not stored)", never with the code. Limits: one code a minute and 5 an hour per number, 10 an hour per device, and optional `SMS_ALLOWED_COUNTRIES` to block expensive SMS routes.

## Saved-search alerts

`npm run alerts:send` emails each person about **new listings** (the first time a listing goes live) and **price cuts** that match their saved searches since their last alert, at the frequency they chose per search (as soon as possible, daily or weekly). Emails only go to **confirmed** addresses; other searches wait until the person confirms. Everyone gets one email covering all their due searches, with a one-click "stop alerts for this search" link (`/alerts/unsubscribe`). WhatsApp alerts are recorded until WhatsApp messaging is connected. `npm run alerts:send -- --dry-run` shows what would be sent.

Emails go out through `SMTP_URL`; without it they're recorded in Admin → Messages sent. Run the job on a schedule, every 15 to 60 minutes:

- **This computer (Windows):** Task Scheduler → Create Basic Task → Daily, repeat every 30 minutes → Start a program: `cmd`, arguments `/c cd /d C:\dev\gambia-homes && npm run alerts:send`.
- **Hosting:** set `CRON_SECRET` and have the host's scheduler (Vercel Cron, Azure, GitHub Actions, cron-job.org) call `GET /api/cron/alerts` with `Authorization: Bearer <CRON_SECRET>`. It returns a JSON summary; add `?dryRun=1` to test.

## Forgotten passwords

"Forgot password?" on the sign-in form emails a link to `/reset-password` (`src/lib/password-reset.ts`). The form gives the same answer whether or not the email has an account. Links work once, for an hour, and only a hash of the token is stored; Admin → Messages sent shows "[reset link hidden]" instead of the link. At most 3 links an hour per account and 10 per device. Setting a new password signs the account out everywhere else (`passwordChangedAt`, checked in the jwt callback) and emails a "password changed" notice. Without `SMTP_URL`, development shows the link on screen (this computer or the local network only, and never for admin accounts: use `npm run admin:password`); production just records the email.

## Email verification

Signing up with an email sends a confirmation link (`src/lib/email-verification.ts`). Until it's confirmed, the account page shows a notice with a "Send a new link" button; afterwards it shows "✓ Verified". Signing in isn't blocked. Links last 24 hours, stop working if the account's email changes, and need a button press so email scanners can't confirm them. Resetting a password by email, or using a matching Google/Apple account, also verifies the address.

**In production, set `NEXT_PUBLIC_SITE_URL` to the real web address.** Links in emails and payment returns always use it there, never the address in the request, which a visitor could fake.

## Sharing a shortlist with family

On **Saved**, a signed-in buyer can click **Share with family** to get a private link (`/shortlist/<code>`) to copy or send on WhatsApp. Anyone with it sees the saved homes and can tap 👍 or 👎 and leave a short note under their name, with no account; each person's choice is remembered in their browser (`gh_family` cookie), so they can change it later. Their votes and notes show under each home on the buyer's Saved page ("What your family think"). **Make a new link** stops the old one working; **Stop sharing** turns it off (the notes are kept). Pages are hidden from search engines; notes are limited to 60 an hour per device. Code: `src/lib/shortlist.ts`, `src/app/shortlist-actions.ts`, `src/components/FamilyFeedback.tsx`.

## Assisted purchase (lawyer / escrow)

Homes for sale show **Buy with Gambia Homes**, which opens `/buy/<slug>`. A signed-in buyer requests help; this creates a case at `/purchases/<id>`, which the buyer, the assigned partner lawyer and admins can open (others get a 404). Gambia Homes never holds the money: it goes to the lawyer's client account or a licensed escrow.

Stages: requested → admin assigns a partner lawyer (Admin → **Purchases**) → lawyer records the agreed price → uploads the signed sale agreement → enters the client-account details → **an admin who didn't enter them confirms them after phoning the lawyer** → the buyer sees them and reports paying → lawyer confirms the money arrived → uploads the registered transfer deed → **the buyer approves** → lawyer records the release and the case completes. The server enforces the order and who may do each step. Changing confirmed bank details hides them again and emails the buyer a warning; account numbers are never put in emails. Documents (PDF or photo) are private to the case and can't be deleted; every step goes on a timeline. Lawyers see their cases under **Work**; buyers under **Account → Your purchases**. Admins can cancel with a reason. Code: `src/lib/purchases.ts`, `src/app/purchase-actions.ts`, `src/app/purchases/[id]/page.tsx`.

**Before real purchases:** sign agreements with partner lawyers (client accounts) or a licensed escrow, decide the service fee (not collected online yet), and have a Gambian lawyer review the wording.

## Featured listings and the Pro plan

Agents buy these under Agent portal → **Promote**. Prices are in `AGENT_PRODUCTS` in `src/lib/constants.ts` (placeholders: change them there):

| What | Price | What it does |
| --- | --- | --- |
| Featured, 7 days | £8 (D760) | The listing shows first in "Recommended" search results and on area pages, appears on the home page, and has a Featured badge |
| Featured, 30 days | £25 (D2,375) | The same, for 30 days |
| Pro, 1 month | £20 (D1,900) | Pro badge on listing pages and the agent's profile; their listings rank above free agents' listings (after featured ones); 2 free 7-day features |
| Pro, 12 months | £200 (D19,000) | The same, with 24 free features |

Buying works like verification reports: an `AgentOrder` is created and the agent goes to `/pay/<id>` to pay by card (Stripe), Wave, or Afrimoney (an admin confirms it in Admin → **Agent plans**). Payment applies the order straight away (`markPaymentPaid` → `fulfilAgentOrder` in `src/lib/agent-plans.ts`) and the agent gets an email and WhatsApp message. Everything is prepaid with no automatic renewal, so mobile money works the same as cards. Buying again while active adds to the end date. Features and plans that have ended are switched off automatically (checked at most once a minute when search, area or home pages load, and by `npm run alerts:send` / `/api/cron/alerts`), and unused free features end with the plan. The scheduled job also reminds Pro agents 5 days before their plan ends. Listings featured by an admin (the Featured tick box) have no end date and can't be bought over.

Every agent sees **views, saves and leads** per listing (Listings and Promote). A view is counted when a listing page is opened, except by the agent, admins and obvious bots. Admin → **Agent plans** shows Pro agents, orders and money taken this month.

## Agent profiles and reviews

Every agent has a public page at `/agents/<slug>` (slug made from the agency or name, created on first use), linked from the agent box on listing pages. It shows the ID-verified badge, average rating, live listings, number sold or let, and the agent's bio, areas and languages (edited under Agent portal → **Profile and reviews**). Only a signed-in user who enquired, booked a viewing or bought through that agent on Gambia Homes can review them (one review each, 1–5 stars, at least 20 characters, editable); the review shows the basis ("Verified enquiry", "Verified viewing", "Verified purchase"). Agents can reply once, publicly, and are emailed about new reviews. Admin → **Reviews** hides or restores a review with a reason. Pages carry `RealEstateAgent` structured data with the rating; agents with only sample listings are noindex, and agents with real live listings are in the sitemap. Code: `src/lib/agents.ts`, `src/app/agent-profile-actions.ts`, `src/app/agents/[slug]/page.tsx`.

## Estates sold plot by plot

A developer (any agent) adds an estate under Agent portal → **Estates → Add an estate**: name, area, GPS point, title, services, facilities and payment plan. Plots are ordinary land listings linked to the estate (`Property.estateId` and `plotNumber`), so each plot has its own page, price history, enquiries, viewings and verification orders. Plots can be added in two ways. **Quick add** creates numbered plots without boundaries; draw each boundary later with the map tool. **Import the layout plan** takes the surveyor's GeoJSON in WGS84, one polygon per plot, with the plot number in `plot`, `plot_no`, `number` or `name` and optionally `price` and `sqm`. An imported plot is refused if it's more than 5 km from the estate, larger than 5 ha, or has more than 60 corners.

The developer's dashboard at `/agent/estates/<id>` shows:
- plot, available, reserved and sold counts, sold value and still-to-sell value
- a satellite plot map coloured by status
- the plot table, where each plot can be reserved for a buyer (it goes back on sale by itself after the date), released, marked sold (agreed price and buyer), un-sold, repriced, withdrawn or relisted
- a sales activity log

Buyer names and phone numbers are only shown to the developer and admins.

New estates wait in Admin → **Estates** until an admin approves them with a trust level. Approving puts every plot on sale with that trust level. Plots added to a live estate later wait for "Approve N new plots". Admins can also reject an estate or take it down.

The public page `/estates/<slug>` shows the plot map, with available plots linking to their listing, plus a table of available plots, the estate's services and a WhatsApp button. `/estates` lists every live estate, and the home page shows "Estates selling plots now". In search, area pages, the home page's featured grid and agent profiles, an estate's plots appear as one "Estate" card ("N of M plots available") instead of a card per plot. Expired reservations are released by the same once-a-minute check that ends paid features, and by the scheduled job.

The sample data has one estate, *Tujereng Palm Gardens (sample)*: 20 plots, 3 sold and 2 reserved. To add it to an existing database without resetting it, run `npx tsx prisma/seed.ts --estate-only`.

Code: `src/lib/estates.ts`, `src/app/estate-actions.ts`, `src/components/EstateForms.tsx`, `src/app/agent/estates/`, `src/app/estates/`.

## Rentals: tenants, rent and repairs

Landlords (any account with an agent profile) manage rentals under Agent portal → **Rentals**. A tenancy is a unit (optionally linked to one of their listings, which can be marked let), a tenant (name, WhatsApp number), rent, how often it's paid (monthly, every 3 or 6 months, yearly), a start date, lease end and deposit.

**How rent works:**
- Rent is charged automatically. The first charge is due on the start date, then one every period on the same day; 31 Jan monthly gives 28/29 Feb, then 31 Mar.
- Charges are created up to a week ahead whenever a rentals page or the tenant link loads, and by the scheduled job. Once charged, an amount never changes. A rent increase applies from the next charge.
- The landlord records each payment received (cash, Wave, Afrimoney, QMoney, bank, other). Each one gets a receipt number and a printable receipt, and the tenant can be sent the receipt on WhatsApp.
- The balance is rent charged so far minus payments. Payments pay off the oldest rent first, and money paid ahead gives "Paid until <date>".
- "Rent already paid so far" on a new tenancy records an opening payment, for tenancies that started before they were added.
- Ending a tenancy stops rent from the move-out day and records what happened to the deposit.

**Tenant link:** each tenancy has a private link, `/tenant/<token>`, which works without an account and is noindex with no referrer. It shows the tenant:
- what they owe or have paid ahead, and the next rent due
- their statement and receipts
- their repairs

From it they can report a repair, which sends the landlord a WhatsApp message and an email. The landlord sends the link with the WhatsApp button, and **Make a new link** stops the old one working. Links are never stored in the message log.

**Repairs:** each repair has a status (Reported, Being fixed, Fixed, Cancelled), priority, cost, who's doing it, and a note to the tenant. The tenant is told on WhatsApp when the status or note changes. Repair costs add up per tenancy.

**Reminders:** `npm run alerts:send` and `/api/cron/alerts` send each tenant a "rent due" WhatsApp 3 days before each due date. When rent is 3 days overdue they send an "overdue" message to the tenant and to the landlord, once per charge. Without a WhatsApp provider these are only recorded in Admin → Messages sent.

**Not included yet:** tenants paying rent online through the site, and repair photos.

**Sample data:** three tenancies for the Kombo Realty agent (`3000001`): one paid up, one behind with an urgent repair, and one paid a year ahead. `npx tsx prisma/seed.ts --rentals-only` resets just these.

Code: `src/lib/rentals.ts`, `src/lib/rental-constants.ts`, `src/app/rental-actions.ts`, `src/components/RentalForms.tsx`, `src/components/RentalsTab.tsx`, `src/app/agent/rentals/`, `src/app/tenant/`.

## Open it on your phone

- **Same Wi-Fi:** put your computer's Wi-Fi address in `DEV_ORIGINS` in `.env`, run `npm run dev:lan`, and open `http://<that address>:3000` on the phone. Windows must treat the Wi-Fi as a Private network.
- **From anywhere (mobile data, other people):** keep `npm run dev` running and, in a second terminal, run `npm run tunnel`.
  It prints a temporary `https://….trycloudflare.com` address that works on any phone. Stop it with Ctrl+C.
  The address changes each time and only works while your computer is on. Anyone with the link can open the site,
  so change the admin password first. Development sign-in codes are never shown on screen through the tunnel.

## What works now

| Area | Features |
| --- | --- |
| Search | Buy/rent, type, region and area, price in GBP/USD/EUR/GMD, bedrooms, plot size, minimum trust level, sorting, list or map view (OpenStreetMap) |
| Listing page | Price in chosen currency plus dalasi, key facts, trust badge and checklist of verification steps, map, WhatsApp click-to-chat, message, video-viewing request, verification report order, scam report |
| Diaspora | Prices default to GBP and remember the visitor's currency; "Buying from abroad" guide; scam warning signs |
| Local users | Dalasi pricing, rentals, student rooms, short lets |
| Listers | "List a property" form with optional GPS from the phone; submissions go to review |
| Operations | `/admin`: approve or reject listings, set trust level 0–4, feature listings, track verification orders, read enquiries and scam reports |
| Accounts | Sign up and sign in with email and password, or with a 6-digit code sent to a phone (any country; Gambian numbers can skip +220). Google, Facebook and Apple buttons appear on Register and Sign in when their keys are in `.env` (see "Sign in with Google, Facebook or Apple"). |
| Account page | Verification reports and their status, saved properties, saved searches with email/WhatsApp alert choices, messages sent, profile, change password |
| Saved | Signed in: saved to the account on every device. Signed out: saved on the device, then moved into the account at sign-in |
| Payments | Stripe Checkout for verification reports (GBP; any card currency), pay-later from the account page, payment status in admin, refunds recorded |
| Photos | Upload on the listing form, in admin and in the agent portal; reorder and choose a cover; gallery on listing pages. Photos are shrunk in the browser, then resized to WebP on the server with all metadata (including GPS) removed. Stored in `storage/` locally |
| Agent portal | `/agent`: listings with status, views, saves and lead counts, **Promote** (featured listings and the Pro plan), edit details and photos, mark as sold/let or withdraw, leads inbox with WhatsApp/email reply and New/Contacted/Closed status. Agents get access by signing in with a code to the phone number on their listings, or by listing while signed in |
| Notifications | New enquiry → alert to the agent (email + WhatsApp) and a receipt to the buyer. All messages appear in Admin → Messages sent. Emails send when `SMTP_URL` is set; WhatsApp is recorded only until the WhatsApp Business Platform is connected |
| Verification workflow | Admin → Team gives field agent, lawyer and surveyor roles. Admin opens a case from a paid order, assigns the team and a due date. Partners see their cases under **Work**, record findings for their stage (registry, site visit, GPS survey) and upload photos/PDFs (stored privately in `storage/evidence`, photos keep their GPS data as proof). Admin publishes: a PDF report is generated from the findings, stored privately, the buyer gets a download link (account page or private emailed link), and the listing's trust level can be raised |
| Neighbourhood | Listing pages show road access, electricity and water (set by the lister on the listing forms; changes to a live listing go to review) and nearby schools, clinics, pharmacies, markets, mosques/churches, banks, police and beaches with straight-line distances. Places come from OpenStreetMap: `npm run places:import` downloads every school, clinic, market, beach etc. in The Gambia (about 1,400, from a public Overpass server; `OVERPASS_URL` adds a preferred server) into the `Place` table, which listing pages read locally. Re-run it monthly to pick up new mapping; it refuses to replace the data with a much smaller download unless you add `--force`, and `-- --file saved.json` imports a saved Overpass response. Until the first import, places are looked up live and cached for 30 days (`NearbyCache`). The section loads after the page (streamed) and shows a short message if places can't be loaded. `npm run db:reset` empties the table, so import again afterwards |
| Price guides and history | Each listing has an "Is the price fair?" section comparing its asking price (per sqm for land) with similar live or sold listings: the same area if there are at least 3, else the region, else the country, preferring the same number of bedrooms. It shows below / in line (within 15%) / above typical, the median and the middle half of prices. Prices more than 4× above or below the median are ignored as typos. Price history (`PriceEvent`) is recorded when a listing is created, when its price or rent period changes (no review needed), and when it is sold, withdrawn or relisted by the agent or admin. `/prices` (in the header and sitemap) shows typical land per sqm, homes for sale and monthly rents by region and area, plus recent price reductions; area pages link to it. Listings from before this feature show a single "Listed" row. Sample history: `npx tsx --env-file=.env prisma/seed.ts --price-history-only` |
| Investment calculator | Every house, apartment, compound and commercial listing for sale has a rental yield and return calculator, pre-filled with the asking price and the typical monthly rent (and short-let nightly rate) for similar homes nearby from live rentals, falling back to the region or country. Users can switch between long-term and short let and change buying costs, furnishing or building (optionally adding to value), empty months, occupancy, management, upkeep, other costs, tax, borrowing, growth, years held and selling costs. It shows gross and net yield, year-1 cash flow, cash-on-cash return, payback, value and total profit on sale, the yearly return (IRR) and a year-by-year table, in the chosen currency. Plot listings link to `/calculator?price=…`, which starts the building cost so plot plus build is about a typical home. The maths is in `src/lib/investment.ts` |
| Viewing bookings | The listing's **Book viewing** tab lets buyers pick a live video call (WhatsApp) or in-person viewing slot from the agent's hours for the next 14 days (at least 12 hours ahead). Times show in the buyer's detected time zone (changeable) with Banjul time beside each slot; The Gambia is GMT all year, so times are stored in UTC. Booking re-checks the slot on the server so two buyers can't take the same one, creates a lead (`Enquiry` kind `VIEWING_BOOKED`) and a `Viewing`, alerts the agent in Banjul time and emails the buyer both times plus a calendar link (`/api/viewings/[id]/ics?token=…`). Agents set days, hours and 30/60-minute slots, and confirm, cancel or mark viewings done under Agent portal → **Viewings**; buyers are emailed on confirm or cancel and see their viewings in Account. With bookings off or no free slots, the tab falls back to a viewing request |
| Plot boundaries | Listing pages show the plot outline on satellite imagery (solid = surveyed by Gambia Homes, dashed = drawn by the lister or team), the area in sqm compared with the listed size, and corner GPS points. Agents and admins draw boundaries in the editor (tap the map, type GPS points, or stand on each corner); sense checks reject boundaries far from the listing or over 5 km². Publishing a verification report can copy the surveyed boundary to the listing, after which only admins can change it. Satellite photos: Esri World Imagery (free; check its terms for commercial use before launch), plus a second **Satellite (Mapbox)** choice when `NEXT_PUBLIC_MAPBOX_TOKEN` is set (free key at mapbox.com), so people can pick whichever is sharper where they look. Photo detail varies by place and can be blurry in rural areas; every listing also links to **Google Maps (satellite)** at the plot |
| Area pages and SEO | Clean pages such as `/land-for-sale/brikama`, `/houses-for-rent/kololi`, `/property-for-sale/west-coast` and `/land-for-sale/the-gambia` (11 categories × every area, region and the whole country), with data-driven intros, price stats, listings, internal links and structured data. `/sitemap.xml` and `/robots.txt` are generated; filtered search results and sample listings are marked noindex. Once live, submit the sitemap in Google Search Console |
| Share previews | Every listing and area page has a 1200×630 preview card (`/og/property/<slug>`, `/og/area/<category>/<place>`) with the photo, price and trust badge, used by WhatsApp, Facebook, X and LinkedIn |
| Draw a search area | **✏️ Draw an area** on the search page: tap the map to mark corners, then Finish. Results are limited to listings inside the shape (box filter in the database, exact polygon check in `src/lib/geo.ts`). The area lives in the URL (`?poly=lat,lng;…`), so it works with filters, saved searches and shared links. Move to PostGIS for this at scale |
| Compare | **+ Compare** on cards and listing pages (up to 4, remembered on the device), a bottom bar, and `/compare` with a side-by-side table that highlights the best value per row. The link (`/compare?ids=…`) can be copied or shared on WhatsApp |
| Roles | `USER`, `AGENT`, `ADMIN`; only admins can open `/admin` |

All listings, agents and phone numbers in the seed data are fictional.

## Project layout

```
prisma/schema.prisma      data model (User, Account, OtpCode, SavedProperty, SavedSearch, Agent, Property, ...)
src/auth.ts               Auth.js config: password, phone code, Google, Facebook, Apple
src/lib/otp.ts            phone sign-in codes (rate-limited, hashed, 10-minute expiry)
src/lib/sms.ts            sends codes by WhatsApp or SMS (Twilio or Meta WhatsApp Cloud API)
src/lib/alerts.ts         saved-search alerts (matching, digest email, unsubscribe links)
src/lib/photos.ts         photo processing (sharp), ordering and cover
src/lib/storage.ts        file storage (local disk; swap for cloud storage)
src/lib/notify.ts         email/WhatsApp notifications and the message outbox
src/app/agent/            agent portal
src/app/work/             partner work portal (field agents, lawyers, surveyors)
src/lib/verification.ts   case access rules and evidence storage
src/lib/report-pdf.ts     PDF report generator (pdf-lib)
prisma/seed.ts            sample data
src/app/                  pages and server actions (actions.ts)
src/components/           UI components
src/lib/constants.ts      regions, areas, trust levels, currencies, report prices
src/lib/search.ts         search filters -> database query
```

## Not built yet (next steps)

1. Add SMS/WhatsApp keys for sign-in codes (see below). Also set `AUTH_URL` (or `AUTH_TRUST_HOST=true`) in production, or Auth.js refuses sign-in with "UntrustedHost".
2. Send saved-search alerts by email and WhatsApp; password reset and email verification.
3. Move photo storage to cloud storage (S3, Azure Blob or R2) for production: replace the three functions in `src/lib/storage.ts`. Video uploads.
4. Wave/Afrimoney mobile money for local payments; Stripe for featured listings and agent plans.
5. Connect the WhatsApp Business Platform (needs Meta business verification and approved message templates) in `src/lib/notify.ts`.
6. Featured listings and agent plans are built (G10); they take real money once Stripe, Wave or Afrimoney accounts are added.
7. Move to PostgreSQL + PostGIS; deploy to Azure or AWS behind a CDN.
8. Duplicate-photo and duplicate-phone detection.

## Notes

- Currency rates in `src/lib/constants.ts` are approximate placeholders; use a live rate feed before taking payments.
- Tailwind is pinned to 4.1.13 because newer versions need Node 20.19+.
- Keep the project outside OneDrive/Dropbox folders (e.g. `C:\dev\gambia-homes`). Syncing tools lock and corrupt the `.next` build folder while the dev server runs. If pages ever fail with "ENOENT" or "Internal Server Error", stop the server, delete `.next`, and start again.
- `npm install` runs `prisma generate` automatically (the `postinstall` script), so the database client is always up to date.

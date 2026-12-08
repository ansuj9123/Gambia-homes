# Gambia Homes — user story backlog

Last updated: 29 November 2026 (viewing bookings added; production build checked)

**Status key:** ✅ Done · 🔲 To do · ⏳ Blocked (waiting on an account or decision outside the code)

**Roles:** Diaspora buyer (lives abroad) · Local user (lives in The Gambia) · Agent (agent, developer or owner listing property) · Admin (Gambia Homes staff) · Field team (field agents, partner lawyers and surveyors)

**Summary:** 107 stories · 71 done · 25 to do · 11 blocked

---

## 1. Finding property

| ID | User story | Status |
|---|---|---|
| S1 | As a buyer, I want to search by buy/rent, property type, region and area, so that I only see relevant property. | ✅ |
| S2 | As a buyer, I want to filter by price, bedrooms, plot size and minimum trust level, so that I can narrow down quickly. | ✅ |
| S3 | As a diaspora buyer, I want to see prices in pounds, dollars or euros (with dalasi alongside), so that I understand the cost without converting. | ✅ |
| S4 | As a local user, I want to see prices in dalasi and have that remembered, so that I don't switch every visit. | ✅ |
| S5 | As a buyer, I want to switch between a list and a map of results, so that I can see where properties are. | ✅ |
| S6 | As a buyer, I want to sort by recommended, most verified, price or newest, so that the best options come first. | ✅ |
| S7 | As a buyer, I want popular areas and featured verified listings on the home page, so that I can start browsing easily. | ✅ |
| S8 | As a local user, I want to find rentals, student rooms and short lets, so that the site is useful beyond buying. | ✅ |
| S9 | As a buyer, I want to draw a search area on the map, so that I can search an exact neighbourhood. | ✅ (draw, undo, redraw, clear; works with filters, saved searches and shared links) |
| S10 | As a buyer, I want to compare properties side by side, so that I can decide between a shortlist. | ✅ (up to 4, best values highlighted, shareable link) |
| S11 | As a buyer, I want area pages (e.g. "Land for sale in Brikama") to show up on Google, so that I can find the site by searching. | ✅ (area pages, sitemap, robots.txt, structured data; appears on Google once the site is live) |

## 2. Listing pages and trust

| ID | User story | Status |
|---|---|---|
| L1 | As a buyer, I want to see the price, key facts, description and location map of a property, so that I can judge it. | ✅ |
| L2 | As a buyer, I want a photo gallery with a cover photo, so that I can see the property properly. | ✅ |
| L3 | As a buyer, I want a trust badge (levels 0–4) and a checklist of which checks were done, so that I know what's been verified. | ✅ |
| L4 | As a buyer, I want clear warnings about deposits and scams, so that I protect my money. | ✅ |
| L5 | As a buyer, I want to see more listings in the same area, so that I can find alternatives. | ✅ |
| L6 | As a buyer, I want a "Buying from abroad" guide, so that I understand the safe buying steps. | ✅ |
| L7 | As a buyer, I want a link preview when I share a listing on WhatsApp or Facebook, so that family can see it at a glance. | ✅ (preview cards with photo, price and trust badge) |
| L8 | As a buyer, I want plot boundaries drawn on a satellite map, so that I can see exactly what I'm buying. | ✅ (lister, team or surveyed boundaries; satellite view; size check) |
| L9 | As a buyer, I want nearby schools, clinics, markets, beaches and road/power/water information, so that I understand the neighbourhood. | ✅ (road/power/water from the lister; nearby places from OpenStreetMap, imported into the database with `npm run places:import`: 1,433 places on 28 Nov 2026) |
| L10 | As a buyer, I want area price guides and price history, so that I know if the price is fair. | ✅ ("Is the price fair?" on every listing, price history, /prices guide by region and area, recent reductions; based on asking prices) |
| L11 | As an investor, I want a rental yield and return calculator, so that I can assess an investment. | ✅ (built into every house, apartment, compound and commercial listing for sale, plus /calculator; long-term or short let, costs, loan, growth, yearly return) |

## 3. Contacting agents

| ID | User story | Status |
|---|---|---|
| C1 | As a buyer, I want to chat with the agent on WhatsApp with one tap, so that I can ask questions straight away. | ✅ |
| C2 | As a buyer, I want to send a message through the site, so that the agent has my details. | ✅ |
| C3 | As a diaspora buyer, I want to request a live video viewing, so that I can see a property from abroad. | ✅ |
| C4 | As a buyer, I want to report a suspicious listing, so that scams are removed. | ✅ |
| C5 | As a buyer, I want an email receipt after I send an enquiry, so that I know it was sent. | ⏳ Built; sends once an email provider is connected |
| C6 | As a buyer, I want to book a viewing slot that shows my time zone and Banjul time, so that viewings are easy to arrange. | ✅ ("Book viewing" tab: video or in person, times in your zone and Banjul time, agent hours, confirm/cancel, calendar file; emails send once a provider is connected) |

## 4. Accounts and saving

| ID | User story | Status |
|---|---|---|
| A1 | As a diaspora buyer, I want to sign up and sign in with email and password, so that I have an account. | ✅ (**Register** and **Sign in** links in the header) |
| A2 | As a local user, I want to sign in with a code sent to my phone, so that I don't need a password. | ✅ (codes show on screen in development) |
| A3 | As a user, I want to save properties to my account on every device, so that I can come back to them. | ✅ |
| A4 | As a visitor, I want properties I saved before signing in to move into my account, so that I don't lose them. | ✅ |
| A5 | As a user, I want to save a search and choose email or WhatsApp alerts, so that I hear about new matches. | ✅ (saving and choices) |
| A6 | As a user, I want an account page with my reports, saved items, searches, messages and profile, so that everything is in one place. | ✅ |
| A7 | As a user, I want to change my password, so that I can keep my account secure. | ✅ |
| A8 | As a user, I want my enquiry and report forms pre-filled, so that I type less. | ✅ |
| A9 | As a user, I want to receive phone sign-in codes by SMS or WhatsApp, so that phone sign-in works on the live site. | ⏳ Built; sends once Twilio or WhatsApp Cloud API keys are added (WhatsApp or SMS choice, automatic fallback, fraud limits) |
| A10 | As a user, I want saved-search alerts actually sent, so that I don't miss new listings. | ⏳ Built (new listings and price cuts, instant/daily/weekly, one email per person, unsubscribe link, `npm run alerts:send` or /api/cron/alerts); emails arrive once an email provider is connected and the job is scheduled |
| A11 | As a user, I want to reset a forgotten password by email, so that I can get back into my account. | ⏳ Built ("Forgot password?" link, single-use 1-hour links, other devices signed out, "password changed" email); emails arrive once an email provider is connected |
| A12 | As a user, I want to verify my email address, so that the platform knows it's really mine. | ⏳ Built (confirmation link on sign-up, "✓ Verified" in the account, resend button); emails arrive once an email provider is connected |
| A13 | As a user, I want to sign in with Google or Apple, so that signing up is faster. | ⏳ Built (Google, Facebook and Apple buttons on Register and Sign in); needs their keys |
| A14 | As a diaspora buyer, I want to share a shortlist with family, so that we can decide together. | ✅ (private link from Saved, sent by WhatsApp or copied; family vote 👍/👎 and leave notes without an account; you see them on Saved; new link or stop sharing any time. Comparisons and shortlists share by WhatsApp, Facebook, email, copy link, and on phones the share menu for Instagram, TikTok and other apps) |

## 5. Verification reports and payments

| ID | User story | Status |
|---|---|---|
| V1 | As a buyer, I want to order a basic (£199) or full (£449) verification report on any listing, so that I know a property is genuine before I pay. | ✅ |
| V2 | As a diaspora buyer, I want to pay by card through Stripe, so that I can pay securely from abroad. | ✅ (built and tested; needs Stripe keys for a real test payment) |
| V3 | As a buyer, I want to pay later from my account if I cancel at checkout, so that I don't have to order again. | ✅ |
| V4 | As a buyer, I want to see my report status (awaiting payment, in progress, ready), so that I know where things stand. | ✅ |
| V5 | As an admin, I want payments recorded automatically, including refunds, so that our records match Stripe. | ✅ |
| V6 | As an admin, I want to assign a verification case to a field agent, lawyer and surveyor, so that checks get done. | ✅ |
| V7 | As a field agent, I want to upload site photos, video and GPS boundary points from my phone, so that the site visit is recorded. | ✅ (GPS points are recorded in the survey stage) |
| V8 | As a lawyer, I want to upload my registry search findings, so that the report includes the legal check. | ✅ |
| V9 | As an admin, I want to publish the finished report (PDF) privately to the buyer, so that only they can see it. | ✅ (generated automatically from the findings) |
| V10 | As a buyer, I want to download my report from my account and get a "report ready" email, so that I can act on it. | ✅ (email sends once a provider is connected; guests get a private link) |
| V11 | As a buyer, I want an assisted purchase service with payment held by a lawyer or escrow, so that my money is safe until the transfer completes. | ✅ ("Buy with Gambia Homes" on listings: lawyer-run stages, bank details shown only after a second check and never emailed, release only after the transfer is registered and the buyer approves, private documents, full timeline. Before real money flows: signed agreements with partner lawyers/escrow; fees are agreed offline for now) |
| V12 | As a local user, I want to pay with Wave or Afrimoney, so that I can pay without a card. | ⏳ Built ("Choose how to pay": Wave checkout confirmed directly with Wave, Afrimoney pay-and-confirm checked by admins); needs a Wave Business account (and confirmation it takes dalasi) and an Afrimoney merchant number |

## 6. Agents

| ID | User story | Status |
|---|---|---|
| G1 | As an agent or owner, I want to submit a listing with details, photos and GPS location, so that buyers can find my property. | ✅ |
| G2 | As an agent, I want my portal to open when I sign in with the phone number on my listings, so that I don't need a separate invite. | ✅ |
| G3 | As an agent, I want a dashboard of my listings, their status, trust level and leads, so that I can manage my business. | ✅ |
| G4 | As an agent, I want to upload, reorder and delete photos and choose a cover, so that my listings look their best. | ✅ |
| G5 | As an agent, I want to edit price and details, so that listings stay accurate (price changes go live at once; other changes go back to review). | ✅ |
| G6 | As an agent, I want to mark a listing as sold/let, withdraw it, or relist it, so that buyers only see available property. | ✅ |
| G7 | As an agent, I want a leads inbox with WhatsApp and email reply buttons and New/Contacted/Closed status, so that I follow up every buyer. | ✅ |
| G8 | As an agent, I want an email and WhatsApp alert for each new lead, so that I reply quickly. | ⏳ Built; email needs a provider, WhatsApp needs Meta Business verification |
| G9 | As an agent, I want a public profile page with my listings and reviews, so that buyers trust me. | ✅ (profile at /agents/<name>; only buyers who enquired, booked a viewing or bought can review; agent replies once; admin can hide) |
| G10 | As an agent, I want to pay for featured listings or a subscription plan, so that my listings get more views. | ✅ (Agent portal → Promote: feature a listing for 7 or 30 days, or a prepaid Pro plan for 1 or 12 months; pay by card, Wave or Afrimoney; listing views shown. Real payments need Stripe/Wave/Afrimoney accounts) |
| G11 | As a developer, I want an estate page with a plot map and sales tracking, so that I can sell a whole estate. | ✅ (Agent portal → Estates: add an estate, quick-add plots or import the surveyor's GeoJSON layout, satellite plot map coloured available/reserved/sold, reserve/sell/reprice plots with a private buyer log and sales stats; admin approves the estate; public `/estates/<slug>` page; plots shown as one estate card in search) |
| G12 | As a landlord, I want to manage tenants, rent and repairs, so that I can run my rentals (property management). | ✅ (Agent portal → Rentals: tenancies with automatic rent charges, payments with receipt numbers and printable receipts, arrears and "paid until", repairs with status and cost; tenant's private link to see their statement and report repairs; WhatsApp rent-due/overdue reminders and receipts via the scheduled job. WhatsApp delivery needs a provider; online rent payment not yet) |

## 7. Admin and operations

| ID | User story | Status |
|---|---|---|
| D1 | As an admin, I want to approve or reject new listings, so that only genuine listings go live. | ✅ |
| D2 | As an admin, I want to set a listing's trust level and feature it, so that verified listings stand out. | ✅ |
| D3 | As an admin, I want to manage listing photos, so that I can fix poor or missing photos. | ✅ |
| D4 | As an admin, I want to see verification orders with payment status, so that I can start checks once paid. | ✅ |
| D5 | As an admin, I want to see enquiries and scam reports, so that I can follow up and remove scams. | ✅ |
| D6 | As an admin, I want to see every email and WhatsApp message the platform sends, so that I can check what customers received. | ✅ |
| D7 | As an admin, I want admin access limited to admin accounts, so that the operations area is protected. | ✅ |
| D8 | As an admin, I want to reset the admin password from the terminal without losing data, so that I'm never locked out. | ✅ |
| D9 | As an admin, I want to create or edit a listing on behalf of an agent, so that I can help agents who aren't online. | 🔲 |
| D10 | As an admin, I want to link an agent profile to an account by email, so that agents without the original phone number can get access. | 🔲 |
| D11 | As an admin, I want to manage users and roles, so that I can add staff and block abusers. | 🔲 (partly done: Admin → Team sets field agent, lawyer and surveyor roles) |
| D12 | As an admin, I want duplicate photos and phone numbers flagged, so that the same plot can't be listed by different people. | 🔲 |
| D13 | As an admin, I want a log of admin actions, so that we can see who changed what. | 🔲 |

## 8. Platform, security and launch

| ID | User story | Status |
|---|---|---|
| P1 | As the founder, I want to open the site on my phone over Wi-Fi, so that I can test it on a real device. | ✅ |
| P2 | As the founder, I want a temporary public link (Cloudflare Tunnel), so that I can show the site to anyone, anywhere. | ✅ |
| P3 | As the business, I want development sign-in codes hidden on public links, so that nobody can sign in as an agent. | ✅ |
| P4 | As the business, I want photos stripped of GPS and other metadata, so that people's locations aren't exposed. | ✅ |
| P5 | As the founder, I want the code in git and backed up to a private GitHub repository, so that work is never lost. | ✅ |
| P6 | As the business, I want a domain name, so that the site has a permanent address. | ⏳ Choose and register |
| P7 | As the business, I want the site hosted with PostgreSQL, cloud photo storage and daily backups, so that it's reliable for real customers. | 🔲 |
| P8 | As the business, I want terms of service, a privacy policy and a cookie notice, so that we meet UK/EU (GDPR) and Gambian requirements. | 🔲 Needs a lawyer's review |
| P9 | As the business, I want limits on repeated sign-in attempts and security headers, so that accounts are protected from attacks. | 🔲 |
| P10 | As the business, I want automated tests that run on every change, so that new work doesn't break existing features. | 🔲 |
| P11 | As a user, I want Android and iPhone apps, so that I can use the platform like any other app. | 🔲 |
| P12 | As a user, I want the site in French and Wolof, so that more people can use it. | 🔲 |

## 9. More countries (Senegal, Morocco, Zanzibar, Saudi Arabia)

Plan: launch The Gambia first, build "country as data" now, then add Senegal, Morocco, Zanzibar, and Saudi Arabia only with a local partner. A country opens only once its legal and verification partners are signed.

| ID | Story | Status |
|---|---|---|
| M1 | As the business, I want countries, regions, areas, currencies and map centres stored as data, so that adding a country doesn't need code changes. | 🔲 |
| M2 | As a buyer, I want to choose a country and see only its listings, search and area pages (e.g. /senegal/land-for-sale/dakar), so that the site fits where I'm buying. | 🔲 |
| M3 | As a buyer, I want prices in West African francs, dirhams, shillings and riyals with daily exchange rates, so that prices are accurate in my currency. | 🔲 |
| M4 | As a French-speaking user, I want the whole site in French, so that I can use it comfortably. | 🔲 |
| M5 | As an Arabic-speaking user, I want the site in Arabic with right-to-left layout, so that it reads naturally. | 🔲 |
| M6 | As a Swahili-speaking user, I want the site in Swahili, so that it's easy to use in Tanzania. | 🔲 |
| M7 | As an admin, I want lawyers, surveyors and field agents linked to a country, so that cases go to partners who work there. | 🔲 |
| M8 | As a buyer in Senegal, I want to pay with Wave or Orange Money in West African francs, so that I can pay the local way. | 🔲 |
| M9 | As a buyer, I want trust levels and report wording that match each country's land system, so that "verified" means the right thing locally. | 🔲 |
| M10 | As a buyer, I want nearby places and price guides for every country, so that the neighbourhood and price information works everywhere. | 🔲 |
| M11 | As the business, I want an umbrella brand and domain for all countries, so that one name works in Dakar as well as Banjul. | ⏳ Needs a brand decision |
| M12 | As the business, I want each country checked by a local lawyer (ownership rules, platform licensing, data protection) before it opens, so that we operate legally. | ⏳ Needs local lawyers |

## Later (version 3)

| ID | User story | Status |
|---|---|---|
| X1 | As a buyer, I want property recommendations based on what I view and save, so that I find matches faster. | 🔲 |
| X2 | As a buyer, I want an estimated value for a property, so that I can negotiate. | 🔲 |
| X3 | As a user, I want a WhatsApp assistant that answers questions and searches listings, so that I get help any time. | 🔲 |
| X4 | As a bank or developer, I want to buy market data reports, so that I can plan investments. | 🔲 |

---

**Suggested next:** go live (P6 domain, P7 hosting, P8 legal pages, P9 security), plus A11 password reset once an email provider is chosen.

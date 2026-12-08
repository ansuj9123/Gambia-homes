# Gambia Homes — manual test guide

Work through each part in order. Tick a box when the result matches **Expect**. If something doesn't match, write down the part and step number, what you did, and what you saw (a screenshot helps).

About 60–90 minutes for everything. Parts 1–5 take about 20 minutes if you want a quick check first.

---

## Part 0 — Get ready

- [ ] **0.1** In VS Code's terminal, in the `gambia-homes` folder, run `npm run dev`. Wait for "Ready".
- [ ] **0.2** Open http://localhost:3000 in your browser.
  **Expect:** the home page with "Buy property at home safely, from anywhere."
- [ ] **0.3** Find any 2–3 photos on your computer or phone (screenshots are fine). You'll upload them as listing photos and evidence.
- [ ] **0.4** You'll act as several different people. Use a **normal window** for one person and a **private/incognito window** (Ctrl+Shift+N in Chrome/Edge) for another, so you stay signed in as two people at once. Close the private window to sign that person out completely.

**Accounts you'll create while testing** (any made-up emails work; they're only stored on your computer):

| Who | How they sign in | Used in |
|---|---|---|
| Diaspora buyer | Email, e.g. `buyer1@example.com` | Parts 2–4, 9 |
| Local user | Phone code, e.g. `7001234` | Part 5 |
| New agent | Phone code, e.g. `7005555` | Parts 6–7 |
| Sample agent | Phone code with `3000001` (Kombo Realty, from the sample data) | Part 8 |
| Lawyer, field agent, surveyor | Email, e.g. `lawyer1@example.com` | Part 9 |
| Admin | Your admin email and password | Parts 6, 7, 9 |

Phone sign-in codes appear on screen in a yellow box, because no SMS provider is connected yet.

---

## Part 1 — Browsing as a visitor (signed out)

- [ ] **1.1** On the home page, check the currency box at the top right says **GBP**.
  **Expect:** featured listings show prices in £.
- [ ] **1.2** Change the currency to **GMD**, then reload the page.
  **Expect:** prices show in dalasi (D), and GMD stays selected after the reload. Switch back to GBP.
- [ ] **1.3** In the big search box choose **Buy**, area **Brikama**, type **Land / plot**, then **Search**.
  **Expect:** a results page titled "Land / plot for sale in Brikama" with matching plots.
- [ ] **1.4** Click **Clear**. In the filters, set **Max** price to **8000** (GBP) and type **Land / plot**, then **Search**.
  **Expect:** about 5 plots, all under £8,000.
- [ ] **1.5** Set **Verification** to "Site verified or better" and search.
  **Expect:** only listings with a green "Site verified" or "Fully verified" badge.
- [ ] **1.6** Click **Map** at the top right of the results.
  **Expect:** a map of The Gambia with dots. Click a dot: a popup shows the price and a "View property" link.
- [ ] **1.7** Open any listing.
  **Expect:** the price in £ with dalasi next to it, key facts, description, a "Verification checks" list with ticks for the checks done, a map, and agent details.
- [ ] **1.8** Click **Chat on WhatsApp**.
  **Expect:** WhatsApp (web or app) opens with a ready-written message that includes the listing link. Don't send it; the sample numbers aren't real.
- [ ] **1.9** Click **Buying from abroad** in the top menu.
  **Expect:** the 7 steps, report prices (£199 / £449) and scam warning signs.
- [ ] **1.10** On a listing, click the ♡ on its photo, then open **Saved** in the top menu.
  **Expect:** the listing is there, with a note that it's "saved on this device only".

## Part 2 — Diaspora buyer account

- [ ] **2.1** Click **Sign in**, then **Create an account**. On the **Email** tab, try the password `short`.
  **Expect:** a message asking for at least 8 characters.
- [ ] **2.2** Create the account properly: name, `buyer1@example.com`, a password, country "United Kingdom".
  **Expect:** you land on your Account page ("Hello, …"). The header shows your initial.
- [ ] **2.3** Open **Saved**.
  **Expect:** the listing you saved in step 1.10 has moved into your account ("Saved to your account, on every device").
- [ ] **2.4** On Account, scroll to **Profile**, change your country, click **Save profile**.
  **Expect:** "Profile saved."
- [ ] **2.5** In **Change password**, enter a wrong current password and a new one twice.
  **Expect:** "Your current password is wrong." Then do it properly; expect "Password changed."
- [ ] **2.6** Click **Sign out**, then sign in again with the **new** password.
  **Expect:** you're back on your account. The old password no longer works.

## Part 3 — Saving searches

- [ ] **3.1** Signed in as the buyer, search for land under £8,000 (as in step 1.4), then click **Save search**.
  **Expect:** "✓ Saved. Manage alerts".
- [ ] **3.2** Go to **Account → Saved searches**.
  **Expect:** "Land / plot for sale in The Gambia · up to £8,000". Untick Email, tick WhatsApp, click **Update**; the choice is kept. Click the search name; it reopens the same results.
- [ ] **3.3** Click **Delete** on the saved search.
  **Expect:** it disappears.

## Part 4 — Contacting an agent

- [ ] **4.1** Still signed in as the buyer, open the listing **"Corner plot in Tanji with sea breeze"**.
  **Expect:** on the right, the **Message** tab already has your name and email filled in.
- [ ] **4.2** Add a phone number (e.g. `+44 7700 900123`) and click **Send message**.
  **Expect:** "Message sent. The agent will reply by email or WhatsApp."
- [ ] **4.3** Open the **Video viewing** tab, fill it in and send.
  **Expect:** "Request sent…"
- [ ] **4.4** Open the **Report** tab, type a reason (e.g. "Test report, please ignore"), click **Report listing**.
  **Expect:** "Thank you. Our team will review this listing within 24 hours."
- [ ] **4.5** Go to **Account → Your messages and viewing requests**.
  **Expect:** both requests are listed.

## Part 5 — Local user with phone sign-in

Use a **private window** for this part.

- [ ] **5.1** Go to **Sign in → Phone / WhatsApp**. Type `123`, click **Send code**.
  **Expect:** a message asking for a valid number with country code.
- [ ] **5.2** Type `7001234` (a Gambian number without +220) and click **Send code**.
  **Expect:** "We sent a 6-digit code to +220 ••• 234" and a yellow box showing the code.
- [ ] **5.3** Type a wrong code, e.g. `000000`, and click **Verify and continue**.
  **Expect:** "That code is wrong or has expired."
- [ ] **5.4** Type the real code and your name, and continue.
  **Expect:** you're signed in and on the Account page, showing `+2207001234`.
- [ ] **5.5** Click **Send code** again straight away on another sign-in attempt (sign out first).
  **Expect:** "Please wait a minute before asking for another code."
- [ ] **5.6** Switch the currency to **GMD** and open **Rent** in the menu.
  **Expect:** rentals priced in dalasi per month or per night, including the student room in Brikama.

Close the private window when done.

## Part 6 — Listing a property (new agent)

Use a **private window** for this part.

- [ ] **6.1** Sign in by phone with `7005555` and a name.
- [ ] **6.2** Click **List a property**.
  **Expect:** your name and phone are already filled in at the bottom.
- [ ] **6.3** Fill in: For **Sale**, type **Land / plot**, a title (8+ characters), a description (20+ characters), area **Gunjur**, a price in dalasi (e.g. `500000`), plot size `500`.
- [ ] **6.4** Under **Photos**, click **Add photos** and choose 2–3 photos.
  **Expect:** thumbnails appear; the first is marked **Cover**. Use **→** to move one, then **Make cover** on another. Remove one with **✕**.
- [ ] **6.5** Click **Submit for review**.
  **Expect:** "Thank you. Your listing is under review…"
- [ ] **6.6** Look at the header.
  **Expect:** a new **Agent portal** link. Click it.
  **Expect:** your new listing shows as **In review**, with your photo count.
- [ ] **6.7** Search for the listing on the public site.
  **Expect:** it does **not** appear yet (it's waiting for review).

Keep this private window open for Part 7.

## Part 7 — Admin review, then the agent portal

In your **normal window**, sign out of the buyer account and sign in as **admin**.

- [ ] **7.1** Click **Admin** in the header.
  **Expect:** the **Pending listings** tab shows the new Gunjur listing with a red counter.
- [ ] **7.2** Click **Photos & details** on that listing.
  **Expect:** the photos you uploaded, in the order you set. Upload one more photo here.
- [ ] **7.3** Set status **LIVE**, trust level **1 · Lister verified**, tick **Featured**, click **Save**.
- [ ] **7.4** Open the public listing (search Gunjur, or **View public page**).
  **Expect:** the photo gallery with arrows and thumbnails, a "Lister ID" badge, and the "Featured" tag on its card.
- [ ] **7.5** Back in the **private window** (the new agent), open **Agent portal**.
  **Expect:** the listing now shows **Live**.
- [ ] **7.6** Click **Edit**. Change only the **price**, click **Save changes**.
  **Expect:** "Saved." It stays live.
- [ ] **7.7** Now change the **title** and save.
  **Expect:** "…the listing is back in review…" and the status shows **In review**. (Admin would need to approve it again.)
- [ ] **7.8** In **Availability**, click **Withdraw**.
  **Expect:** status **Withdrawn**, and the editing fields are greyed out. Click **Relist (goes to review)**.
- [ ] **7.9** In the admin window, check **Admin → Scam reports** and **Admin → Enquiries**.
  **Expect:** the report and both enquiries from Part 4.
- [ ] **7.10** Open **Admin → Messages sent**.
  **Expect:** for each enquiry, a **WHATSAPP NEW_LEAD** to the agent and an **EMAIL ENQUIRY_RECEIPT** to the buyer, all marked **LOGGED** (recorded, not sent, because no email/WhatsApp provider is connected). Click one to read the text.

Close the private window.

## Part 8 — An existing agent claims their listings

Use a **private window**.

- [ ] **8.1** Sign in by phone with `3000001`.
  **Expect:** you're signed in, and the header shows **Agent portal**.
- [ ] **8.2** Open **Agent portal**.
  **Expect:** "Kombo Realty (sample)" with 8 listings. This shows how real agents get access: sign in with the number on their listings.
- [ ] **8.3** Open the **Leads** tab.
  **Expect:** the message and video request from Part 4 (the Tanji plot is Kombo's), with **WhatsApp** and **Email** reply buttons.
- [ ] **8.4** Set one lead to **Contacted**, click **Update**.
  **Expect:** the "New leads" counter goes down.
- [ ] **8.5** Edit one of Kombo's listings and upload a photo.
  **Expect:** it appears on the public listing straight away.
- [ ] **8.6** In the address bar, go to http://localhost:3000/admin.
  **Expect:** "404 This page could not be found" (agents can't open admin).

Close the private window.

## Part 9 — A full verification report

This is the main paid product. Stripe isn't connected yet, so you'll mark the order as paid by hand.

**9a. Buyer orders a report** (normal window, signed in as `buyer1@example.com`)

- [ ] **9.1** Open the Tanji plot listing → **Verify** tab. Choose **Full report with survey · £449**, click **Request verification report**.
  **Expect:** "…We'll email you a secure payment link…"
- [ ] **9.2** Go to **Account → Verification reports**.
  **Expect:** the order with status "Awaiting payment".

**9b. Create the team.** Each person needs an account first. In a **private window**, create three email accounts one after another (sign out between each): `lawyer1@example.com`, `field1@example.com`, `survey1@example.com`. Close the private window.

**9c. Admin sets up the case** (normal window: sign out of the buyer, sign in as admin)

- [ ] **9.3** **Admin → Team**: enter `lawyer1@example.com`, choose **Partner lawyer**, click **Set role**. Repeat for `field1@example.com` (**Field agent**) and `survey1@example.com` (**Surveyor**).
  **Expect:** "… is now Partner lawyer" (and so on). All three appear in the table.
- [ ] **9.4** **Admin → Verification orders**: on the buyer's order, change the dropdown to **Paid, checks in progress** and click **Save**. (This stands in for the Stripe payment.)
- [ ] **9.5** Click **Open case →**. In **Team**, choose the lawyer, field agent and surveyor, pick a due date, click **Save assignments**.
  **Expect:** "Assignments saved…"
- [ ] **9.6** Scroll down to **Publish the report**, choose **Verified**, write a summary, and click **Generate PDF and send to buyer**.
  **Expect:** it refuses: "The registry search isn't complete yet." (Good: it won't publish an incomplete report.)

**9d. Partners do their checks** (private window, one person at a time; sign out between each)

- [ ] **9.7** Sign in as `lawyer1@example.com`.
  **Expect:** a **Work** link in the header. Click it: the Tanji case is listed with "Registry search".
- [ ] **9.8** Open the case. Tick **This stage is complete** and **Save** without filling anything in.
  **Expect:** "Choose a result and write your findings…"
- [ ] **9.9** Choose **Clear**, write findings, tick complete, **Save**.
  **Expect:** "Saved and marked complete." Upload a PDF or photo under **Files** with a caption.
- [ ] **9.10** Check that the lawyer can only edit the Registry search section. The other sections are greyed out or hidden.
- [ ] **9.11** Sign out, sign in as `field1@example.com` → **Work** → the case. Write observations, upload 1–2 photos, tick complete, **Save**.
- [ ] **9.12** Sign out, sign in as `survey1@example.com` → **Work** → the case. In GPS points, type `51.5, -0.12, London` and save.
  **Expect:** an error asking for a point inside The Gambia.
- [ ] **9.13** Replace it with four points, one per line, for example:
  ```
  13.350400, -16.790700, NE corner
  13.350400, -16.790300, SE corner
  13.350000, -16.790300, SW corner
  13.350000, -16.790700, NW corner
  ```
  Add survey notes, tick complete, **Save**.
  **Expect:** saved. The map at the top shows the points.
- [ ] **9.14** Still as the surveyor, go to http://localhost:3000/admin.
  **Expect:** 404.

Close the private window.

**9e. Admin publishes** (normal window, admin)

- [ ] **9.15** Reopen the case.
  **Expect:** all three stage boxes are green with ✓, and the uploaded files are visible.
- [ ] **9.16** In **Publish the report**: outcome **Verified**, raise trust level to **4 · Fully verified**, write a summary of at least 30 characters, click **Generate PDF and send to buyer**.
  **Expect:** the page shows "Report published… This case is closed." Click **Download published PDF** and open it.
  **Expect:** a 1–2 page report with the outcome, property details, all three checks with names and dates, the GPS points, the site photos and the limitations section.
- [ ] **9.17** Open the Tanji listing on the public site.
  **Expect:** the badge now says **Fully verified**.
- [ ] **9.18** **Admin → Messages sent**.
  **Expect:** an **EMAIL REPORT_READY** to the buyer (LOGGED). Open it; it contains a private download link.
- [ ] **9.19** Copy that link into a **private window** (signed out) and open it.
  **Expect:** the PDF downloads. Change one letter of the link and try again; **Expect:** "Not found".

**9f. Buyer gets the report**

- [ ] **9.20** Sign out, sign in as `buyer1@example.com` → **Account**.
  **Expect:** the order shows "Report ready" and a **Download report (PDF)** button that works.

## Part 10 — On your phone (optional)

- [ ] **10.1** Same Wi-Fi: stop the server, run `npm run dev:lan`, open http://192.168.1.72:3000 on your phone. (Wi-Fi must be set to **Private** in Windows; see the README if your address has changed.)
  **Expect:** the site works. Try search, the map and the photo gallery.
- [ ] **10.2** Anywhere: with `npm run dev` running, open a second terminal and run `npm run tunnel`. Open the `https://….trycloudflare.com` address on your phone using **mobile data**.
  **Expect:** the site works. Phone sign-in shows **no** code on screen (the code only appears in your terminal). Press Ctrl+C to close the link when done.
- [ ] **10.3** On the tunnel link, go to **List a property** and tap **Use my current location** while outside.
  **Expect:** "Location added."

## Part 11 — Quick safety checks

- [ ] **11.1** Signed out, go to http://localhost:3000/admin.
  **Expect:** you're sent to the sign-in page.
- [ ] **11.2** Signed out, go to http://localhost:3000/agent.
  **Expect:** sent to sign-in.
- [ ] **11.3** Signed in as the buyer, go to http://localhost:3000/work.
  **Expect:** 404.

## Part 12 — Comparing properties (S10)

- [ ] **12.1** Open **Land** in the top menu. Every card has a small **+ Compare** button. Click it on 2 plots.
  **Expect:** the buttons change to **✓ Comparing**, and a bar appears at the bottom: "2 of 4 properties selected to compare".
- [ ] **12.2** Click **+ Compare** on 3 more plots (5 in total).
  **Expect:** the 5th is refused with "You can compare up to 4 properties. Remove one first."
- [ ] **12.3** Open a listing page.
  **Expect:** a **+ Compare** button next to **Save** (or **✓ Comparing** if it's already in your list), and the bar is still at the bottom.
- [ ] **12.4** Click **Compare now** in the bar.
  **Expect:** a side-by-side table with photos, price (in your currency plus dalasi), price per sqm, plot size, tenure, trust level, the checks done, who listed it and when. **Green** cells mark the best value in each row (lowest price, lowest price per sqm, largest plot, most verified).
- [ ] **12.5** Switch the currency at the top to **GMD**, then **USD**.
  **Expect:** all prices in the table change; the green highlights stay on the same properties.
- [ ] **12.6** Click **Remove** under one property.
  **Expect:** that column disappears and the web address updates.
- [ ] **12.7** Click **Copy link**, open a **private window**, and paste the link.
  **Expect:** the same comparison appears, even though that window has nothing saved. This is how a buyer shares a shortlist with family.
- [ ] **12.8** Click **WhatsApp**, then **Facebook**, then **Email**.
  **Expect:** WhatsApp opens with a message and the comparison link; Facebook opens its share window; your email app opens with the link. Don't send unless you want to. (Facebook can't show a preview of a `localhost` link; it will once the site is live.)
- [ ] **12.8a** On your **phone**, open the site through the tunnel (`npm run tunnel`, an https address) and open the same comparison.
  **Expect:** an extra **Share to Instagram, TikTok and more** button that opens your phone's share menu with all your apps (Instagram, TikTok, Facebook, Messenger, Telegram, SMS…). Phones only offer this on secure (https) addresses, so it doesn't appear on the Wi-Fi address (`http://192.168…`). On a computer you'll see a note to copy the link and paste it into Instagram or TikTok instead.
- [ ] **12.9** Add a **rental** (from **Rent**) to a comparison with houses for sale, then open the comparison.
  **Expect:** a yellow note that prices aren't ranked because sales and rentals are mixed, and no green on the price rows.
- [ ] **12.10** Compare only plots of land.
  **Expect:** there are no Bedrooms/Bathrooms rows (rows empty for every property are hidden).
- [ ] **12.11** Click **Order verification** under a property.
  **Expect:** the listing opens with the **Verify** tab already selected.
- [ ] **12.12** On your phone (or a narrow browser window), open a comparison.
  **Expect:** "Swipe the table sideways…" hint; the row labels stay on the left while you swipe through the properties.
- [ ] **12.13** Click **Clear** in the bottom bar.
  **Expect:** the bar disappears and all buttons go back to **+ Compare**.

## Part 13 — Drawing a search area on the map (S9)

- [ ] **13.1** Open **Land** in the top menu and click **✏️ Draw an area** (next to Save search).
  **Expect:** the map opens with a dark box saying "Tap the map to mark the corners of your area (0 so far, at least 3)", plus **Undo**, **Cancel** and **Finish** (Finish is greyed out).
- [ ] **13.2** Click 4 points on the map around the coast (Banjul down to Kartong), leaving out Farafenni and Soma further inland.
  **Expect:** a dotted green outline joins the points; the box shows the number of corners and the size in km².
- [ ] **13.3** Click **Undo**.
  **Expect:** the last corner disappears and the count goes down by one. Add it back.
- [ ] **13.4** Click **Finish** (or click the first, larger corner).
  **Expect:** the page reloads with the heading "… in your drawn area", the size in km² under it, a dashed blue outline on the map, and only listings inside it (Farafenni and Soma are gone).
- [ ] **13.5** Click **List**.
  **Expect:** the same listings as cards, with a blue note "Showing only listings inside the area you drew", plus **See it on the map** and **Clear area** links.
- [ ] **13.6** In the filters, set **Max** price to `7000` and click **Search**.
  **Expect:** fewer results, and the drawn area is still applied (the filters show "Filtering inside your drawn area").
- [ ] **13.7** Go back to **Map**, click **✏️ Redraw area** on the map, click two points, then **Cancel**.
  **Expect:** your original area comes back unchanged.
- [ ] **13.8** Copy the web address, open it in a **private window**.
  **Expect:** the same drawn-area search, so it can be bookmarked or sent to someone.
- [ ] **13.9** Sign in as a buyer, draw an area, click **Save search**, then open **Account → Saved searches**.
  **Expect:** the search is listed as "… in your drawn area" with "drawn area of about … km²"; clicking it reopens the area.
- [ ] **13.10** Draw a tiny area in the sea or somewhere with no listings and finish.
  **Expect:** a yellow note "No listings inside this area yet…", and the map still shows so you can redraw.
- [ ] **13.11** Click **✕ Clear area**.
  **Expect:** the outline disappears, results go back to everywhere, and your other filters are kept.
- [ ] **13.12** On your phone (or a narrow window), open **Land → Draw an area**.
  **Expect:** the map appears straight away above the filters; tapping the map adds corners.

## Part 14 — Area pages for Google and share previews (S11, L7)

- [ ] **14.1** Open http://localhost:3000/land-for-sale/brikama.
  **Expect:** a page titled "Land for sale in Brikama" with breadcrumbs, a short intro, stat boxes (listings, price range, typical price per sqm, site-verified), the listings, "Land for sale nearby" and "More in Brikama" links, and a "Buying safely" section.
- [ ] **14.2** Switch the currency to **GMD**.
  **Expect:** the price stats and cards change to dalasi.
- [ ] **14.3** Try other addresses: `/houses-for-rent/kololi`, `/short-lets/kololi`, `/property-for-sale/west-coast`, `/land-for-sale/the-gambia`.
  **Expect:** each has a matching heading ("Houses to rent in Kololi", "Property for sale in West Coast Region"…). Rental pages show prices per month (short lets per night).
- [ ] **14.4** Open `/land-for-sale/london` and `/flats/brikama`.
  **Expect:** "404 This page could not be found."
- [ ] **14.5** Open `/land-for-sale/basse` (no listings there).
  **Expect:** a friendly "no land for sale in Basse right now" message and links to other places.
- [ ] **14.6** On the home page, scroll to **Popular searches**.
  **Expect:** links like "Apartments to rent in Kololi (2)"; each opens the matching area page.
- [ ] **14.7** In the footer, check **Browse**.
  **Expect:** links to Land for sale, Houses for sale, Houses to rent, Apartments to rent, Short lets, Land in West Coast Region.
- [ ] **14.8** Open any listing.
  **Expect:** the breadcrumb at the top now links to area pages (e.g. "Land for sale / West Coast / Brikama").
- [ ] **14.9** Open http://localhost:3000/sitemap.xml.
  **Expect:** a list of web addresses: the home page, area pages and your own listings (sample listings are left out on purpose).
- [ ] **14.10** Open http://localhost:3000/robots.txt.
  **Expect:** private pages (admin, agent, account…) are listed under "Disallow", plus a link to the sitemap.
- [ ] **14.11** Open a listing's preview image: http://localhost:3000/og/property/ followed by the listing's address name (the part after `/property/`). Try one with a photo and one without.
  **Expect:** a 1200×630 card with the title, price in £ and dalasi, size, trust badge and (if it has one) the cover photo.
- [ ] **14.12** Open http://localhost:3000/og/area/land-for-sale/brikama.
  **Expect:** a dark blue card "Land for sale in Brikama · 3 listings from £…".
- [ ] **14.13** Real share test (optional): run `npm run tunnel`, copy a listing link using the tunnel address, and paste it into a WhatsApp chat to yourself.
  **Expect:** a preview with the picture, title and price appears before you send. (The first preview can take a few seconds.)

## Part 15 — Plot boundaries on a satellite map (L8)

The sample data includes two boundaries: a **surveyed** one on "Fenced 500 sqm plot near Brikama highway" and a **lister-drawn** one on "Corner plot in Tanji with sea breeze".

- [ ] **15.1** Open the listing **"Fenced 500 sqm plot near Brikama highway"** and scroll to **Location and plot boundary**.
  **Expect:** a satellite photo zoomed in on the plot with a **solid yellow** outline, a green **"✓ Surveyed boundary"** label, "Area inside the boundary: about 496 sqm · listed as 500 sqm", and a **Corner GPS points (4)** list you can open.
- [ ] **15.2** Hover over (or tap) a corner dot.
  **Expect:** its name and GPS coordinates.
- [ ] **15.3** Use the layers button at the bottom left of the map to switch to **Map**, then back to **Satellite**.
  **Expect:** the street map and the satellite photo swap; the outline stays.
- [ ] **15.4** Click **Open in Google Maps**.
  **Expect:** Google Maps opens at the plot.
- [ ] **15.5** Open **"Corner plot in Tanji with sea breeze"**.
  **Expect:** a **dashed** yellow outline and an amber **"Approximate boundary drawn by the lister"** label saying it isn't checked.
- [ ] **15.6** Open a listing with no boundary (e.g. "Plot in Kartong near the river").
  **Expect:** a normal map titled **Location**, with a note that no boundary has been drawn and how to switch to Satellite.
- [ ] **15.7** Sign in as the agent for the Tanji plot (phone code with `3000001`), open **Agent portal → Corner plot in Tanji → Edit**, and find **Plot boundary**.
  **Expect:** a satellite map with the current boundary and a box of corner GPS points.
- [ ] **15.8** Click **✏️ Redraw boundary**, tap 4 corners on the map, then **Finish**.
  **Expect:** the GPS box fills with "Corner 1…4" and the size in sqm updates. Nothing is saved yet.
- [ ] **15.9** Replace the GPS box with points far away, e.g. `13.2745, -16.6515` and three more nearby lines, then **Save boundary**.
  **Expect:** "The boundary is more than 3 km from the listing's location…"
- [ ] **15.10** Draw a boundary about twice the listed size and **Save boundary**, then open the public listing.
  **Expect:** "Boundary saved: … sqm"; on the listing, an amber warning that the drawn area differs from the listed size by more than 15%.
- [ ] **15.11** Back in the editor, clear the GPS box and click **Save (no boundary)**.
  **Expect:** "Boundary removed." The listing goes back to the plain Location map.
- [ ] **15.12** As **admin**, open **Admin → Pending/Live listings → Photos & details** on any listing.
  **Expect:** the same **Plot boundary** editor. A boundary saved by admin is labelled "Boundary drawn by Gambia Homes".
- [ ] **15.13** In a verification case with a completed GPS survey (Part 9), look at **Publish the report**.
  **Expect:** a ticked box "Show the surveyed boundary (… corners) on the public listing's satellite map". After publishing, the listing shows "✓ Surveyed boundary", and the agent can no longer change it ("Only our team can change it").
- [ ] **15.14** Compare the Brikama plot, the Tanji plot and the Kartong plot (Part 12).
  **Expect:** a **Plot boundary** row: "✓ Surveyed", "Approximate (lister)", "Not drawn".

## Part 16 — Neighbourhood information (L9)

**Note:** nearby places come from The Gambia's OpenStreetMap data, saved in your database with `npm run places:import` (already done once on 28 Nov 2026). If the database was reset, stop the server and run that command again first.

- [ ] **16.1** Open the listing **"Furnished 2-bed apartment in Kololi"** and scroll to **Neighbourhood**.
  **Expect:** three boxes: Road access "Tarred road", Electricity "NAWEC grid connected", Water "NAWEC mains water", with "As described by the lister".
- [ ] **16.2** Open **"Plot in Soma near the junction"**.
  **Expect:** all three say "Not stated", with "The lister hasn't described road, power or water yet. Ask them before viewing."
- [ ] **16.3** Open **"Fenced 500 sqm plot near Brikama highway"** and scroll to **Neighbourhood**.
  **Expect:** cards for Schools, Health centres and clinics, Pharmacies, Markets and supermarkets, Mosques and churches, Banks and cash machines, and Police, each with a count ("27 within 3 km") and the nearest few with distances. Named places are listed first, for example Brikama Hospital, Brikama Market, Brikama Central Mosque, Ecobank and Brikama Police Station. Below: "None mapped nearby: beaches."
- [ ] **16.4** Check the small print under the cards.
  **Expect:** "Places from OpenStreetMap contributors, updated 28 Nov 2026…" with a link to the OpenStreetMap copyright page.
- [ ] **16.5** Open **"Beach-side plot in Sanyang"** and **"Villa with pool at Cape Point"**.
  **Expect:** Sanyang (rural) shows only a few places but includes Beaches; Cape Point shows many places and up to 4 beaches within 8 km. Both load almost instantly.
- [ ] **16.5a** On a phone (or a narrow window), scroll down a listing past the map.
  **Expect:** the map's + / − buttons scroll under the top bar, not over it.
- [ ] **16.6** Open **List a property**.
  **Expect:** new **Road access**, **Electricity** and **Water** dropdowns (all optional).
- [ ] **16.7** As an agent (Part 8), edit a live listing and change **Water**, then save.
  **Expect:** "…back in review…" (like other detail changes); the new value shows once approved.
- [ ] **16.8** Compare two houses (Part 12).
  **Expect:** **Road access**, **Electricity** and **Water** rows.

---

## Part 17 — Price guides and price history (L10)

**Before you start:** stop the server and run `npx prisma db push`, then `npx tsx --env-file=.env prisma/seed.ts --price-history-only` (adds a few sample price reductions), then `npm run dev`. Prices below are in GBP; switch currency at the top to see dalasi, dollars or euros.

- [ ] **17.1** Open **"Fenced 500 sqm plot near Brikama highway"** and find **Is the price fair?** under "About this property".
  **Expect:** a green "About 17% below typical" label "for plots for sale in West Coast Region", a bar with a dot for "this listing" and a tick for "typical", then This listing / Typical (median) / Middle half of prices, all per sqm. Small print says how many listings it was compared with and that these are asking prices, not valuations.
- [ ] **17.2** In the same section, look at **Price history**.
  **Expect:** two rows, newest first: "Price reduced −13.1%" (25 Oct 2026) and "Listed" (2 Jul 2026), then "149 days on Gambia Homes, 1 price change…". (Day counts move on each day.)
- [ ] **17.3** Open **"Furnished 2-bed apartment in Kololi"** (no price changes).
  **Expect:** "Listed on … at £…. No price changes since". If there aren't 3 similar listings to compare with, it says so instead of showing a label.
- [ ] **17.4** Click **Prices** in the top menu (or "See the price guide for all areas").
  **Expect:** a table with The Gambia, each region in bold and its areas beneath, with columns Land per sqm / Homes for sale / Homes to rent per month. Each figure shows how many listings it's based on; with fewer than 3 it says "too few to rely on".
- [ ] **17.5** Click a figure, for example West Coast Region's land price.
  **Expect:** the matching area page (Land for sale in West Coast Region).
- [ ] **17.6** Scroll to **Recent price reductions**.
  **Expect:** four listings (Fajara, Brusubi, Brikama, Sukuta), each with the new price, the old price struck through and the % cut.
- [ ] **17.7** Open any area page, such as **Land for sale in Brikama**.
  **Expect:** a **Price guide** button next to "See them on a map", which opens /prices with that area's row highlighted.
- [ ] **17.8** As the sample agent (Part 8), edit one of your listings and lower the price only. Save.
  **Expect:** "Saved." (no review, because price changes go live at once). On the listing: "Price reduced −x%" in the history, and it tops "Recent price reductions" on /prices.
- [ ] **17.9** On the same listing in the agent portal, click **Mark as sold**.
  **Expect:** the listing leaves the site, but its asking price still counts in the price guide as a sold listing.
- [ ] **17.10** Put it back: in the **Agent portal**, open the listing and relist it. Then as admin: **Admin → Pending listings**, choose **Live** and click **Save**. Open the listing.
  **Expect:** its price history now includes "Marked as sold" and "Back on the market".
- [ ] **17.11** If you created a test listing with a mistyped plot size (e.g. 1 sqm), open it.
  **Expect:** a red "Very different from typical" label asking you to check the price and size, and no bar. The typo doesn't distort the price guide.

## Part 18 — Investment calculator (L11)

No database changes: just make sure `npm run dev` is running. Figures below are in GBP.

- [ ] **18.1** Open **"Modern 4-bed house in Brusubi Phase 2"** and scroll to **Investment calculator**.
  **Expect:** Purchase price £100,000, Buying costs 6%, Rent per month about £526 with a note "Pre-filled with the typical rent for houses in The Gambia… (2 listings)". Results: Gross yield 6.3%, Net yield 4.0%, Cash flow year 1 £4,211 (£351 a month), Return over 10 years 6.2% a year.
- [ ] **18.2** Change **Rent per month** to 800.
  **Expect:** the results change as you type: gross yield about 9.6%, net yield about 6.5%.
- [ ] **18.3** Click **Short let / holiday let**.
  **Expect:** Rate per night and Nights booked (45%) appear, management changes to 20%, and the results recalculate.
- [ ] **18.4** Open **Borrowing, growth and selling** and set **Borrowed** to 50.
  **Expect:** "Loan repayments" appears in the breakdown, "Your money in" drops to about half plus costs, and the cash flow may turn red (negative) at a 10% interest rate.
- [ ] **18.5** Open **Year by year**.
  **Expect:** one row per year with rent, costs, cash flow and value, rising each year.
- [ ] **18.6** Switch the currency at the top to **GMD**.
  **Expect:** every money box and result shows in dalasi (price D9,500,000) without losing your figures. Switch back to GBP.
- [ ] **18.7** Click **Reset to starting figures**.
  **Expect:** the original figures come back.
- [ ] **18.8** Open **"Corner plot in Tanji with sea breeze"**.
  **Expect:** no calculator, but a line "Building to let?… investment calculator". Click it.
  **Expect:** /calculator with the plot price, a note about building, a building cost already filled in, and "This adds to the property's value" ticked. Results look sensible (single-digit yields, a positive return).
- [ ] **18.9** Untick **This adds to the property's value**.
  **Expect:** "Value after 10 years" and the 10-year return fall a lot (only the plot would grow in value).
- [ ] **18.10** Open **Prices** in the menu.
  **Expect:** a link to the "rental yield calculator" under the table.
- [ ] **18.11** On a phone (or narrow window), open /calculator.
  **Expect:** inputs first, results underneath; nothing runs off the side of the screen.

## Part 19 — Booking a viewing in your time zone (C6)

**Before you start:** the database already has the new tables. Just run `npm run dev`. Emails and WhatsApp messages are recorded in **Admin → Messages sent** until a provider is connected.

- [ ] **19.1** Open **"Modern 4-bed house in Brusubi Phase 2"** and click the **Book viewing** tab (on the right, or below on a phone).
  **Expect:** Video call / In person, a "Show times in" box set to your computer's time zone, a row of days (Monday to Saturday, from tomorrow for 2 weeks), and 30-minute times from 09:00 to 16:30.
- [ ] **19.2** Change **Show times in** to **New York**.
  **Expect:** times move to 04:00, 04:30… with "09:00 Banjul", "09:30 Banjul" under each. Choose **London** in winter: "same in Banjul".
- [ ] **19.3** Pick a day and a time.
  **Expect:** a summary like "Tuesday 1 December at 09:00 your time · Tue 14:00 in Banjul", and the button changes to "Book this viewing".
- [ ] **19.4** Fill in your name, email and WhatsApp number, then book.
  **Expect:** "✓ Viewing booked" with both times and an **Add to my calendar** button. Opening the downloaded file adds a 30-minute event at the right time in your calendar.
- [ ] **19.5** Try booking with **Video call** and no WhatsApp number.
  **Expect:** "Please add your WhatsApp number so the agent can video call you."
- [ ] **19.6** Reload the listing and open **Book viewing** again.
  **Expect:** the time you booked is no longer offered.
- [ ] **19.7** Admin → **Messages sent**.
  **Expect:** a WhatsApp alert to the agent (Banjul time) and a "Viewing booked" email to you (both times and a calendar link).
- [ ] **19.8** Sign in as the sample agent (phone **3000001**, Part 8) → **Agent portal** → **Viewings**.
  **Expect:** a red "1" on the tab; your booking with "Needs confirming", Banjul time, the buyer's own time and city, plus WhatsApp / Email / Add to calendar buttons. It also appears under **Leads** as "Viewing booked".
- [ ] **19.9** Click **Confirm**.
  **Expect:** it shows "Confirmed", the lead becomes "Contacted", and a "Viewing confirmed" email appears in Messages sent.
- [ ] **19.10** In **Your viewing hours**, tick only **Sat**, set 10:00 to 12:00 and **1 hour**, then save.
  **Expect:** "Viewing hours saved…". On a listing from this agent, only Saturdays at 10:00 and 11:00 are offered.
- [ ] **19.11** Untick **Let buyers book viewings online** and save, then open the listing's **Book viewing** tab.
  **Expect:** "No times are open for booking right now…" with the old request form.
- [ ] **19.12** Back in **Viewings**, click **Cancel** on your booking.
  **Expect:** it shows "Cancelled" and a "Viewing cancelled" email asks the buyer to book another time, linking straight to the booking tab.
- [ ] **19.13** If you booked while signed in as a buyer, open **Account**.
  **Expect:** a **Your viewings** section with both times and the status.
- [ ] **19.14** Finally, put the agent's hours back: tick Mon–Sat, 09:00 to 17:00, 30 minutes, bookings on, and save.

## Part 20 — Production build check (optional)

This runs the site the way it will run when it's live. Do it before deploying, or whenever you want to be sure an error isn't just a development-mode glitch.

**Before you start:** stop `npm run dev`. Then, in a terminal in the project folder:

```powershell
npm run build
```

```powershell
$env:AUTH_TRUST_HOST="true"; npm run start -- -p 3001
```

Open http://localhost:3001. When you finish, press Ctrl+C in that terminal and go back to `npm run dev` (it replaces the production build automatically).

- [ ] **20.1** Watch the terminal running `npm run build`.
  **Expect:** "✓ Compiled successfully" and a list of pages, with no red errors.
- [ ] **20.2** On http://localhost:3001, browse the home page, a listing, **Prices** and **/calculator**.
  **Expect:** everything loads as it does in development.
- [ ] **20.3** Sign in → **Phone / WhatsApp** → enter any number → **Send code**.
  **Expect:** "We couldn't send a code to that number right now. Please sign in with email, or try again later." No "Application error" page. (No code appears on screen in production; that only happens in development.)
- [ ] **20.4** Sign in with **email and password** (for example the admin account), then open the **Agent portal** or **Admin** and save something, such as a listing status.
  **Expect:** it saves, with no error page. The one-off "Unexpected end of JSON input" error you may sometimes see right after saving in development doesn't happen here.
- [ ] **20.5** Stop the server, start it again **without** the `$env:AUTH_TRUST_HOST="true";` part, and try to sign in.
  **Expect:** sign-in fails, and the terminal shows "UntrustedHost". This is why the live site needs `AUTH_URL` (its web address) or `AUTH_TRUST_HOST=true` in its settings (see `.env.example`).

## Part 21 — Phone sign-in codes by WhatsApp or SMS (A9)

Real messages need Twilio or WhatsApp Cloud API keys in `.env` (see the README section "Phone sign-in codes"). Until then you can test everything except the message arriving.

**Without keys (now):** restart `npm run dev` first.

- [ ] **21.1** Sign in → **Phone / WhatsApp**.
  **Expect:** under the number box, "Send the code by" with **WhatsApp** (selected) and **Text message (SMS)**.
- [ ] **21.2** Choose **Text message (SMS)**, enter **3000001**, click **Send code**.
  **Expect:** "We sent a 6-digit code to +220 ••• 001." plus the yellow "Development only: your code is …. No SMS/WhatsApp provider is set up, so nothing was sent." Enter it and you're signed in as the sample agent.
- [ ] **21.3** Sign out, then ask for another code for the same number straight away.
  **Expect:** "Please wait a minute before asking for another code."
- [ ] **21.4** Production check (Part 20 steps): phone sign-in says "We couldn't send a code to that number right now. Please sign in with email, or try again later." No code on screen, no error page.

**With keys (once you have a provider):** fill in the keys in `.env` and restart.

- [ ] **21.5** Sign in → Phone / WhatsApp with **your own** number, choose **WhatsApp**, Send code.
  **Expect:** the page says "…on WhatsApp to …", **no** code on screen, and a WhatsApp message "… is your Gambia Homes sign-in code…" arrives. Enter it and you're signed in.
- [ ] **21.6** Repeat with **Text message (SMS)** (wait a minute first).
  **Expect:** "…by text message (SMS)…" and an SMS arrives.
- [ ] **21.7** Admin → **Messages sent**.
  **Expect:** rows of kind SIGN_IN_CODE, status SENT, body "Sign-in code (not stored)". The code itself never appears.
- [ ] **21.8** If WhatsApp isn't working for a number (e.g. it has no WhatsApp), the code goes by SMS instead.
  **Expect:** "We couldn't use WhatsApp, so we used SMS instead." A FAILED WhatsApp row and a SENT SMS row in Messages sent.
- [ ] **21.9** Optional: set `SMS_ALLOWED_COUNTRIES="220"`, restart, and request an SMS code for a UK number.
  **Expect:** "We couldn't send a code to that number right now…" and nothing is sent. Remove the setting afterwards (or list all the countries you want).

## Part 22 — Saved-search alerts (A10)

**Before you start:** restart `npm run dev` (the database already has the new fields). Emails are recorded in **Admin → Messages sent** until an email provider is connected. You need a signed-in buyer account with a **verified** email (create one at /signup if needed, then follow 24.2 and 24.4). Unverified accounts don't get email alerts.

- [ ] **22.1** As the buyer, search **Land** for sale in **Brikama** and click **Save search**. Open **Account → Saved searches**.
  **Expect:** the search with Email ticked and a menu showing **Once a day** (also "As soon as possible" and "Once a week").
- [ ] **22.2** Set it to **As soon as possible** and click **Update**.
- [ ] **22.3** In another browser (or after signing out), sign in as the sample agent (phone **3000001**) and **List a property**: Land for sale, with **Area = Brikama** (it must match your saved search), any price. Then sign in as admin, open avatar menu → **Admin → Pending listings**, choose **Live** in that row and click **Save**.
- [ ] **22.4** In a terminal in the project folder:
  ```powershell
  npm run alerts:send -- --dry-run
  ```
  **Expect:** "… Would send 1 emails …" and nothing changes.
- [ ] **22.5** Now for real:
  ```powershell
  npm run alerts:send
  ```
  **Expect:** "… Sent 1 emails …". Admin → Messages sent shows a SEARCH_ALERT to the buyer, "1 new listing: …", listing the plot with its price in £ and dalasi, a link to it, "See every match" and "Stop alerts for this search".
- [ ] **22.6** Run `npm run alerts:send` again straight away.
  **Expect:** "Sent 0 emails". The same listing is never sent twice.
- [ ] **22.7** As the sample agent, lower the price of a Brikama plot (Agent portal → edit → price). Run `npm run alerts:send`.
  **Expect:** a new alert with "PRICE CUT: … was £…".
- [ ] **22.8** Copy the "Stop alerts for this search" link from the message into the browser.
  **Expect:** "Stop alerts for this search?" with a button. Click it: "Alerts stopped". In Account, Email is now unticked. (Changing one letter of the link gives "This link doesn't work".)
- [ ] **22.9** Set a search to **Once a day** and run the job twice within a day.
  **Expect:** at most one alert a day for that search; weekly searches at most once a week.
- [ ] **22.9a** With an account whose email isn't verified, save a search, then run `npm run alerts:send`.
  **Expect:** Account → Saved searches says "Email alerts start once you've confirmed your email", and the command reports it as "waiting for the person to confirm their email". Nothing is sent to that address.
- [ ] **22.10** Open http://localhost:3000/api/cron/alerts.
  **Expect:** "Set CRON_SECRET to enable scheduled alerts." (Hosting uses this address with the secret.)

## Part 23 — Forgotten password (A11)

You need an ordinary account with an email and password (create one at /signup, e.g. `test-buyer@example.test`). Don't use the admin account: its reset link is never shown on screen, so use `npm run admin:password` for that. Restart `npm run dev` first.

- [ ] **23.1** Sign in with that account, so you have a session to watch. Then open a **private/incognito window** and go to Sign in.
  **Expect:** a **Forgot password?** link next to "Password".
- [ ] **23.2** Click it, enter an email that has **no** account (e.g. `nobody@example.test`), and send.
  **Expect:** "If nobody@example.test has a Gambia Homes account, we've emailed it a link…", the same message as for a real account. No reset link appears.
- [ ] **23.3** Go back and enter **your test account's** email.
  **Expect:** the same message, plus a yellow note: "No email was sent, because no email provider is set up yet… open the reset link".
- [ ] **23.4** Admin → **Messages sent**.
  **Expect:** a PASSWORD_RESET email to that address showing "[reset link hidden]", never the real link.
- [ ] **23.5** Click **open the reset link**.
  **Expect:** "Choose a new password, for <your email>. You'll be signed out on any other devices."
- [ ] **23.6** Type two different passwords and save.
  **Expect:** "The passwords don't match."
- [ ] **23.7** Type the same new password twice (8+ characters) and save.
  **Expect:** you land on Sign in with "Password changed. Sign in with your new password."
- [ ] **23.8** Go back to your **first window** (the old session) and reload any page.
  **Expect:** you're signed out there.
- [ ] **23.9** Sign in with the **old** password, then with the **new** one.
  **Expect:** old: "Wrong email or password." New: signed in, and you stay signed in.
- [ ] **23.10** Open the same reset link again.
  **Expect:** "This link has expired" with a **Send a new link** button. Links work once, for 1 hour.
- [ ] **23.11** Admin → Messages sent.
  **Expect:** a "Your Gambia Homes password was changed" email to the account.
- [ ] **23.12** Ask for a reset link 4 times in a row for the same email.
  **Expect:** the first 3 give a link; the 4th shows the normal message but no link (max 3 an hour, so nobody can flood an inbox).

## Part 24 — Email verification (A12)

Emails are recorded in **Admin → Messages sent** until an email provider is connected, so the link also shows on screen locally.

- [ ] **24.1** Sign out, then **Create an account** with a made-up email such as `verify-me@example.test`.
  **Expect:** you're signed in straight away, and the account page shows "Confirm your email" with a **Send a new link** button.
- [ ] **24.2** Click **Send a new link**.
  **Expect:** "No email was sent, because no email provider is set up yet", with **open the confirmation link here**. (Once a provider is connected: "We've sent a new link…" and a real email.)
- [ ] **24.3** Open that link but don't press the button. Go back to **Account**.
  **Expect:** "Is this your email?" on the link page; the account still says "Confirm your email".
- [ ] **24.4** Open the link again and press **Yes, confirm my email**.
  **Expect:** "✓ Email verified". In **Account** the notice is gone and your email shows "✓ Verified".
- [ ] **24.5** With another unverified account, get a link and change one letter near the end of the address.
  **Expect:** "This link doesn't work".
- [ ] **24.6** Admin → **Messages sent**.
  **Expect:** "Confirm your email for Gambia Homes", with "[confirmation link hidden]" instead of the link.

## Part 25 — Sharing a shortlist with family (A14)

**Before you start:** restart `npm run dev` (the database already has the new fields). Sign in as a buyer and save at least 2 homes (♡).

- [ ] **25.1** Open **Saved**.
  **Expect:** "Deciding with family?" with a **Share with family** button.
- [ ] **25.2** Click it.
  **Expect:** "Shared with family" with the link and the same share buttons as Compare (WhatsApp, Facebook, Email, Copy link, and on a phone over https, **Share to Instagram, TikTok and more**). WhatsApp opens with "Can you help me choose?…" and the link.
- [ ] **25.3** Copy the link and open it in a **private/incognito window** (that's "family").
  **Expect:** "<your first name>'s shortlist" with your saved homes. Only your first name is shown, never your email. The **Send** buttons are greyed out.
- [ ] **25.4** Type a name (e.g. **Mum**), tap **👍 Like it** on one home, write a note and click **Send**.
  **Expect:** "Thanks, they'll see it." and "👍 Mum (you): <note>", with a 👍 1 count. The button now says **Update**.
- [ ] **25.5** Change it to **👎 Not for us** and click **Update**.
  **Expect:** it changes (no second entry).
- [ ] **25.6** Open the same link in a **different** browser or on your phone, use another name (e.g. **Lamin**) and vote on the same home.
  **Expect:** both people listed, with counts like 👍 1 👎 1. Only your own entry says "(you)".
- [ ] **25.7** Back in your own window, refresh **Saved**.
  **Expect:** "What your family think" under that home, with both votes and notes.
- [ ] **25.8** Click **Make a new link**, then reload the old link in the private window.
  **Expect:** "This shortlist isn't shared any more". The new link works.
- [ ] **25.9** Click **Stop sharing**.
  **Expect:** the **Share with family** button returns, the link stops working, and the family notes stay on your Saved page.

## Part 26 — Assisted purchase (V11)

**Before you start:** restart `npm run dev`. You need three accounts: a **buyer** (any normal account), a **partner lawyer** (create an account, then as admin go to **Admin → Team** and give it the role *Partner lawyer*), and your **admin**. Use a private window for the second person so you can stay signed in as two people. Emails are recorded in Admin → Messages sent.

**Buyer requests help**
- [ ] **26.1** As the buyer, open a house **for sale** (e.g. "3-bed bungalow in Bijilo").
  **Expect:** under the contact forms, "Ready to buy? Buy with Gambia Homes" and **Start an assisted purchase**. (Not shown on rentals.)
- [ ] **26.2** Click it.
  **Expect:** the 4-step explanation and a form with your name and email filled in. Add a phone number and an offer (e.g. 60000 GBP), then **Request assisted purchase**.
  **Expect:** your case page "Assisted purchase GH-P-…" with "We're assigning a partner lawyer… Don't pay anyone yet" and the 5 stages. It also appears under **Account → Your purchases**.

**Admin assigns a lawyer**
- [ ] **26.3** As admin: **Admin → Purchases**.
  **Expect:** the case with a red "Assign a lawyer" badge. Open it, choose your lawyer under **Admin** on the right, click **Assign lawyer**.

**Lawyer works the case** (sign in as the lawyer: **Work** shows "Assisted purchases")
- [ ] **26.4** Open the case. Enter the **price agreed with the seller** and click **Record agreed price**.
  **Expect:** stage 1 gets a ✓; the next step asks for the signed sale agreement.
- [ ] **26.5** Click **Mark contract signed** without uploading anything.
  **Expect:** "Upload the signed sale agreement first." Upload any PDF as **Sale agreement**, then click it again: stage 2 ✓.
- [ ] **26.6** Fill in the client-account details (account name, bank, account number) and **Save payment details**.
  **Expect:** a yellow box "Waiting for a second check. Hidden from the buyer."
- [ ] **26.7** As the **buyer**, reload the case.
  **Expect:** "Don't pay yet…", with **no** account number on the page.

**Admin double-checks the bank details**
- [ ] **26.8** As admin: Admin → Purchases shows "Check bank details". Open the case, tick "I phoned the lawyer…", click **Confirm details are correct**.
  **Expect:** a green "✓ Checked by Gambia Homes" box. (If the admin had typed the details themselves, the site refuses: a different person must check.)
- [ ] **26.9** As the buyer, reload.
  **Expect:** the account details in green with "phone your lawyer… to confirm", and **How much you sent**. Enter an amount and click **I've sent the money**, then upload any PDF as **Proof of payment**.
- [ ] **26.10** Optional safety check: as the lawyer, change one digit of the account number and save (confirm the warning).
  **Expect:** the buyer's page goes back to "Don't pay yet", and Messages sent shows "IMPORTANT: payment details changed. Don't pay yet". Re-enter the right number; the admin checks it again.

**Money held → transfer → release**
- [ ] **26.11** As the lawyer: **Confirm money received** with the amount. Stage 3 ✓.
- [ ] **26.12** Click **Mark transfer registered**: it asks for the deed first. Upload a PDF as **Transfer deed / lease**, then click again. Stage 4 ✓.
- [ ] **26.13** As the lawyer, look for a release button.
  **Expect:** "Waiting for the buyer to… approve". The lawyer can't release yet.
- [ ] **26.14** As the buyer: "Approve releasing the money". Tick the box, click **Approve release to the seller** and confirm.
- [ ] **26.15** As the lawyer: **Record money released to seller**.
  **Expect:** "Purchase complete" for everyone, all 5 stages ✓, and the **Timeline** listing every step with who did it and when.

**Privacy and safety**
- [ ] **26.16** Admin → **Messages sent**: open the purchase emails.
  **Expect:** none of them contain the account number; they say to sign in to see the details.
- [ ] **26.17** Copy the case address and open it signed in as a **different** buyer.
  **Expect:** "Page not found".

## Part 27 — Paying with Wave or Afrimoney (V12)

Real payments need a Wave Business account and an Afrimoney merchant number. You can test the Afrimoney flow and the payment page now with a pretend number.

**Before you start:** stop `npm run dev`, add `AFRIMONEY_MERCHANT_NUMBER="7000001"` to `.env`, and start `npm run dev` again.

- [ ] **27.1** Open any listing → **Verify**, choose **Basic report**, enter a name and email, click **Continue to payment**.
  **Expect:** "Choose how to pay" with the price as **£199 by card, or D18,905 by mobile money**, a reference like GH-XXXXXXXX, and an **Afrimoney** box (Card shows once Stripe keys are added; Wave once Wave keys are added).
- [ ] **27.2** In the Afrimoney box, enter a made-up transaction ID (e.g. `AM12345678`) and number `7123456`, then **I've paid with Afrimoney**.
  **Expect:** "Thank you. We'll check the payment…". Reloading shows "You sent an Afrimoney payment (transaction AM12345678). We're checking it".
- [ ] **27.3** Order another report and enter the **same** transaction ID.
  **Expect:** "That transaction ID has already been submitted."
- [ ] **27.4** As admin: **Admin → Verification orders**.
  **Expect:** the order shows PENDING · Afrimoney · D18,905, the transaction ID and "from +2207123456", with **Confirm received** and **Not found**. Messages sent has "Check Afrimoney payment…".
- [ ] **27.5** Click **Confirm received**.
  **Expect:** PAID; the order moves to "Paid, checks in progress"; Messages sent has "Payment received" to the buyer. (**Not found** instead marks it FAILED and emails the buyer to check the ID; they can then submit again.)
- [ ] **27.6** Signed in as a buyer with an unpaid order: **Account → Pay now**.
  **Expect:** the same "Choose how to pay" page.

**Wave (once you have Wave Business keys)**
- [ ] **27.7** Add `WAVE_API_KEY` (and `WAVE_WEBHOOK_SECRET`, with the webhook address `https://<your tunnel or site>/api/wave/webhook` registered in the Wave Business Portal), restart, and open the site through `npm run tunnel` (https).
- [ ] **27.8** On "Choose how to pay", click **Pay with Wave**.
  **Expect:** Wave's payment page for D18,905. Pay with a small real amount only if you've set a low test price; afterwards you return to "Payment received" and the order shows Paid.
- [ ] **27.9** On http://localhost, click **Pay with Wave**.
  **Expect:** "Wave needs a secure (https) web address…" (that's Wave's rule).

When you've finished, remove the pretend `AFRIMONEY_MERCHANT_NUMBER` from `.env` (or put in the real one).

## Part 28 — Sharper satellite photos

- [ ] **28.1** Open any listing and scroll to the map.
  **Expect:** under it, **Open in Google Maps (satellite)**. It opens Google Maps in satellite view, zoomed in on that spot.
- [ ] **28.2** Optional: get a free key at mapbox.com, add `NEXT_PUBLIC_MAPBOX_TOKEN="pk...."` to `.env`, and restart `npm run dev`.
  **Expect:** the map's layer button (bottom left) offers **Map**, **Satellite (Mapbox)** and **Satellite (Esri)**. Compare them where the photo was blurry and keep whichever is sharper.

## Part 29 — Agent profiles and reviews (G9)

You need: a buyer account, a second account that has never contacted Kombo Realty, and the admin.

- [ ] **29.1** Open any Kombo Realty listing. In the agent box, click the agent name (or **View profile**).
  **Expect:** `/agents/kombo-realty-…` with the name, ID badge, "No reviews yet", the number of listings and sold/let, the listing cards and a **Chat on WhatsApp** button.
- [ ] **29.2** Signed out, scroll to **Reviews**.
  **Expect:** "Sign in to review Kombo Realty if you've dealt with them through Gambia Homes."
- [ ] **29.3** Sign in with the account that has never contacted them and open the profile.
  **Expect:** "You can review Kombo Realty after you've enquired, booked a viewing or bought through them…" and no form.
- [ ] **29.4** As the buyer, send a message from one of their listings, then open the profile again.
  **Expect:** a **Review Kombo Realty** form. Pick 4 stars, type "Good" and click **Post review**.
  **Expect:** an error saying the review needs at least 20 characters.
- [ ] **29.5** Write a proper review (20+ characters) and post it.
  **Expect:** it appears with 4 stars, your first name and **Verified enquiry**; the header shows **4 (1 review)**. The listing page's agent box now shows the stars and "View profile and reviews". Admin → Messages sent has "New 4-star review on Gambia Homes" to the agent.
- [ ] **29.6** Sign in as the agent (phone code to `3000001`, the code shows on screen locally) → **Agent portal → Profile and reviews**. Fill in About you, areas (e.g. `Brusubi, Bijilo, , Kololi`) and languages, then **Save profile**.
  **Expect:** "Profile saved". **View it as buyers see it** shows the text, area tags (empty items removed) and languages.
- [ ] **29.7** On the same tab, reply to the review and click **Post reply**.
  **Expect:** the reply shows on the public profile as "Reply from Kombo Realty", and the reply box is gone (one reply per review).
- [ ] **29.8** As the agent, open your own public profile.
  **Expect:** no review form (agents can't review themselves).
- [ ] **29.9** As admin: **Admin → Reviews**. Enter a reason and click **Hide**.
  **Expect:** the review disappears from the public profile ("No reviews yet"); the buyer sees "Your review was hidden by our team (reason)". Click **Show again**: it is back with the same stars and reply.

## Part 30 — Sign up with Google, Facebook or Apple

- [ ] **30.1** Signed out, click **Register**.
  **Expect:** above the email form, **Sign up with Google**, **Sign up with Facebook** and **Sign up with Apple** with their logos, greyed out, and a yellow "Development only… aren't switched on yet" note. **Sign in** shows the same buttons as **Continue with…**.
- [ ] **30.2** Open http://localhost:3000/signin?error=OAuthAccountNotLinked
  **Expect:** a red message: "That email address already has a Gambia Homes account. Sign in with your email and password or phone code instead…".

**Once you have Google keys** (see README, "Sign in with Google, Facebook or Apple")
- [ ] **30.3** Add `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` to `.env`, with `http://localhost:3000/api/auth/callback/google` as the redirect URL in Google Cloud, and restart `npm run dev`.
  **Expect:** the Google button is now normal (not greyed out); the note lists only the others.
- [ ] **30.4** Click **Sign up with Google** and choose a Google account that has no Gambia Homes account.
  **Expect:** you come back signed in, with your Google name; Account shows the email as ✓ Verified.
- [ ] **30.5** Sign out. Register with email and password using another of your Gmail addresses, don't confirm it, sign out, then **Continue with Google** with that Gmail.
  **Expect:** you're signed into that same account (not a new one), the email shows ✓ Verified, and the old password no longer works ("Forgot password" sets a new one).

**Once you have Facebook keys**
- [ ] **30.6** Add `AUTH_FACEBOOK_ID` and `AUTH_FACEBOOK_SECRET`, redirect URL `http://localhost:3000/api/auth/callback/facebook`, restart, and click **Continue with Facebook** with a Facebook account whose email isn't on Gambia Homes.
  **Expect:** you come back signed in. With a Facebook email that already has an account, you get the red "already has a Gambia Homes account" message instead.

## Part 31 — Featured listings and the Pro plan (G10)

**Before you start:** stop `npm run dev`, add `AFRIMONEY_MERCHANT_NUMBER="7000001"` to `.env` (a pretend number, so a payment method shows), and start `npm run dev` again. You'll need the agent (phone code to `3000001`) and the admin.

- [ ] **31.1** As the agent: **Agent portal → Promote**.
  **Expect:** "You're on the Free plan", Free and Pro boxes with **1 month: £20 (D1,900)** and **12 months: £200 (D19,000)**, and a table of your live listings with views, saves, leads, Featured and buttons **7 days: £8** / **30 days: £25**. A listing our team features shows "By our team" with no buttons.
- [ ] **31.2** Click **7 days: £8** on one listing.
  **Expect:** "Choose how to pay" says "Featured for 7 days for <listing>: £8 by card, or D760 by mobile money", with the Afrimoney steps.
- [ ] **31.3** Enter a made-up transaction ID (e.g. `AM-TEST-1`) and number `7123456`, then **I've paid with Afrimoney**.
  **Expect:** "You sent an Afrimoney payment… We're checking it". Promote → **Your orders** shows it as Not paid, with **Pay now**.
- [ ] **31.4** Back on Promote, click **1 month: £20** and pay the same way with another made-up ID.
- [ ] **31.5** As admin: **Admin → Agent plans** (red badge 2).
  **Expect:** both payments under "Afrimoney payments to check". Click **Confirm received** on each.
  **Expect:** "Pro agents: Kombo Realty… until <a month from today> · 2 free features left", the orders show Paid with end dates, and "Paid this month (mobile money)" is D2,660. Messages sent has "payment received" WhatsApp messages to the agent (and emails if the agent has an email address).
- [ ] **31.6** Open **Buy**.
  **Expect:** the featured listing is near the top with a **Featured** badge; after the featured listings come Kombo Realty's listings, before other agents'. The home page shows it under featured listings.
- [ ] **31.7** Open one of Kombo Realty's listings and their profile.
  **Expect:** a green **PRO** badge next to the agent name, and **Pro agent** on the profile.
- [ ] **31.8** As the agent: Promote now says "Pro until <date> · 2 free features left" and each listing has **7 days free**. Click it on a listing.
  **Expect:** "Featured until <a week from today>", 1 free feature left; the order list shows "Featured for 7 days (free Pro feature)".
- [ ] **31.9** Sign out and open one of the agent's listings, then sign back in as the agent.
  **Expect:** that listing's views went up by 1 (your own visits as the agent, and admin visits, don't count).
- [ ] **31.10** Admin → Agent plans: for a new Afrimoney payment, click **Not found** instead.
  **Expect:** the order stays Not paid (the agent can pay again) and Messages sent has "we couldn't find Afrimoney transaction…" to the agent.

When you've finished, remove the pretend `AFRIMONEY_MERCHANT_NUMBER` from `.env`. Features and plans end by themselves on their end date; the dev data keeps them until then.

## Part 32 — Estates sold plot by plot (G11)

**Before you start:** your database already has the sample estate. If it doesn't (for example after `npm run db:reset` from an older copy), stop `npm run dev`, run `npx tsx prisma/seed.ts --estate-only`, and start it again. You'll need the agent (phone code to `3000001`) and the admin.

**What a buyer sees**
- [ ] **32.1** Open the home page.
  **Expect:** an **Estate** card for *Tujereng Palm Gardens (sample)* under Featured ("From £…", "15 of 20 plots available"), and a section **Estates selling plots now** with the same estate and **See all estates**. The header has an **Estates** link, and the footer has **Estates selling plots**.
- [ ] **32.2** Click the estate.
  **Expect:** `/estates/tujereng-palm-gardens-sample` shows the note "Sample estate for development", "Plots from £…", "15 available · 2 reserved · 3 sold · 20 plots in total" with a coloured bar, and a satellite map with 20 numbered plots: 1–3 red (sold), 4–5 amber (reserved), the rest green.
- [ ] **32.3** Click a green plot on the map.
  **Expect:** a popup with the plot number, Available, price and size, and **View plot and enquire**. Following the link opens the plot's listing with a blue banner, "Plot 7 of Tujereng Palm Gardens (sample). See every plot on the estate map".
- [ ] **32.4** Click a red plot.
  **Expect:** the popup says Sold, with no link.
- [ ] **32.5** Go to **Buy** and choose area **Tujereng**.
  **Expect:** the estate shows as **one** Estate card, not 15 plot cards. The same happens on `/land-for-sale/the-gambia`.

**What the developer does**
- [ ] **32.6** Sign in as the agent. Go to **Agent portal → Estates → Add an estate**. Enter the name `My Test Estate`, region West Coast, area Sanyang, a description of at least 30 characters, latitude `13.27` and longitude `-16.76`, then click **Create estate**.
  **Expect:** the estate dashboard opens with "Estate created. Now add its plots below." and "Waiting for review".
- [ ] **32.7** Under **Add plots quickly**, enter how many `3`, prefix `B`, size `400` and price `500000`, then click **Add plots**.
  **Expect:** "3 plots added. They go on sale when we approve the estate." The table shows B1, B2 and B3 as "Not yet approved", each with a **Draw** link.
- [ ] **32.8** Under **Import the layout plan**, set the default price to `650000` and paste:
  ```
  {"type":"FeatureCollection","features":[{"type":"Feature","properties":{"plot_no":"A1","price":600000},"geometry":{"type":"Polygon","coordinates":[[[-16.7602,13.2702],[-16.76,13.2702],[-16.76,13.27],[-16.7602,13.27],[-16.7602,13.2702]]]}},{"type":"Feature","properties":{"plot_no":"A2"},"geometry":{"type":"Polygon","coordinates":[[[-16.76,13.2702],[-16.7598,13.2702],[-16.7598,13.27],[-16.76,13.27],[-16.76,13.2702]]]}}]}
  ```
  Then click **Import plots**.
  **Expect:** "2 plots imported with boundaries." The map shows A1 and A2 side by side in grey. A1 is D600,000 and A2 is D650,000, the default price.
- [ ] **32.9** On A1, click **Reserve**, type the buyer `Test Buyer`, and click **Reserve**.
  **Expect:** A1 shows "Reserved · Test Buyer · until <date 14 days away>", and **Sales activity** shows the reservation.
- [ ] **32.10** On A1, click **Sold**, leave the fields as they are, and click **Mark sold**.
  **Expect:** A1 shows "Sold · Test Buyer · D600,000" with **Undo sale**. The stats show Sold 1 (20%), Sold value D600,000 and Still to sell D2,150,000. A1 turns red on the map.
- [ ] **32.11** Go to **Agent portal → Estates**.
  **Expect:** a card for My Test Estate with "Waiting for review", the counts and a progress bar. Plots are **not** listed under Listings.

**What the admin does**
- [ ] **32.12** As admin, go to **Admin → Estates** (red badge 1).
  **Expect:** My Test Estate shows "5 plots · 0 available · 0 reserved · 1 sold · 4 awaiting approval". Its plots are **not** under Pending listings.
- [ ] **32.13** Choose **Documents checked** and click **Approve estate**.
  **Expect:** the estate shows Live with "4 available" and the badge disappears. `/estates` now lists it, and its public page shows the 4 plots on sale with the "Docs checked" badge.
- [ ] **32.14** As the agent, quick-add 1 more plot.
  **Expect:** it goes straight on sale, because the estate is already live.
- [ ] **32.15** As admin, click **Take estate down** on My Test Estate.
  **Expect:** it shows Closed. Its plots disappear from search and from `/estates`.

**Reservations end by themselves:** a reserved plot goes back on sale once its date passes, the next time a search, area or home page loads (at most once a minute) or when the scheduled job runs. The activity log shows "Released · Reservation ran out".

## Part 33 — Rentals: tenants, rent and repairs (G12)

**Before you start:** your database already has three sample tenancies for the Kombo Realty agent. If it doesn't, stop `npm run dev`, run `npx tsx prisma/seed.ts --rentals-only`, and start it again. The same command puts the samples back as they were after you've tested. Sign in as the agent (phone code to `3000001`). Tenant phone numbers are pretend, so WhatsApp messages only appear in **Admin → Messages sent**.

**The landlord's overview**
- [ ] **33.1** Go to **Agent portal → Rentals** (the tab has an amber **1**, for one new repair).
  **Expect:**
  - The cards show Tenancies 3, Rent due this month, Collected this month, **Owed now D30,000** and Open repairs 1.
  - A red note says 1 tenant is behind.
  - The table lists three tenancies:
    - *3-bed house to rent in Fajara*: "Paid until 1 <next month>"
    - *Flat 2, Kairaba Avenue, Kololi*: red "Owes D30,000 · N days late", with 1 open repair
    - *Office space in Serrekunda*: "Paid until …" about 10 months away, because it was paid a year ahead

**Rent and receipts**
- [ ] **33.2** Click **Open** on the Kololi flat.
  **Expect:**
  - The header says "Owes D30,000". The cards show what's charged, paid and owed.
  - The statement lists every monthly rent and the one payment, with a running balance, newest first.
  - Under the private link there are **Copy link**, **Send on WhatsApp**, **Ask for the overdue rent** and **Make a new link**.
- [ ] **33.3** Click **Send on WhatsApp**.
  **Expect:** WhatsApp (or wa.me) opens with a message to the tenant containing their link. You don't need to send it.
- [ ] **33.4** Under **Record a payment**, enter `15000`, leave the method as Cash and the receipt box ticked, then click **Record payment**.
  **Expect:**
  - "D15,000 recorded on <today>, receipt R-…". The status changes to "Owes D15,000".
  - The payment appears at the top of the statement.
  - **Admin → Messages sent** shows a WhatsApp "Receipt R-… … Still owed: D15,000. Statement: [tenant link]". The private link isn't stored.
- [ ] **33.5** Click **Receipt** on that payment.
  **Expect:** a receipt page with the number, tenant, amount, date, method, property and landlord. **Print or save as PDF** prints it without the site menu.
- [ ] **33.6** Click **Delete** on the payment, and click **OK** when asked.
  **Expect:** it's gone, and the tenant owes D30,000 again.

**Repairs**
- [ ] **33.7** On the "No water since yesterday" repair (Reported, Urgent), choose **Being fixed**, type a note to the tenant, and click **Update**.
  **Expect:** "Saved. The tenant is told on WhatsApp." Admin → Messages sent shows "…your repair "No water since yesterday" is now being fixed. Note: …".
- [ ] **33.8** Open **Add a repair or job yourself**, enter `Repaint the gate` with cost `3000`, and click **Add repair**.
  **Expect:** it appears as "Added by you", and **Spent on repairs** shows D3,000.

**What the tenant sees**
- [ ] **33.9** Click **Copy link**, then open it in a private/incognito window (no sign-in).
  **Expect:**
  - "Rent statement from Kombo Realty (sample)" and "You owe D…".
  - The next rent date and a **WhatsApp Kombo Realty** button.
  - The repairs with your note, and the statement with **Receipt** links.
- [ ] **33.10** In the incognito window, under **Report a repair**, enter `Bedroom door lock broken`, a sentence of details, and click **Report repair**.
  **Expect:**
  - "Thank you. Your landlord has been told…", and it shows under Your repairs as Reported.
  - Back in the agent portal, it's on the tenancy page.
  - Admin → Messages sent has a WhatsApp to the agent: "repair reported by Binta Ceesay…".
- [ ] **33.11** On the tenancy page, click **Make a new link** and confirm.
  **Expect:** the link changes. Reloading the old link in the incognito window shows "Page not found".

**Adding and ending a tenancy**
- [ ] **33.12** Agent portal → Rentals → **Add a tenancy**. Choose the listing *Family house to rent in Brusubi*.
  **Expect:**
  - The unit name suggests the listing title.
  - Rent is filled in from the listing.
  - A ticked box reads "Take the listing off the site (mark it let)".
- [ ] **33.13** Fill in the form:
  - tenant `Test Tenant`, phone `7000099`
  - **Paid** Every 3 months, rent `135000`
  - a start date about 3 months ago, deposit `20000`
  - **Rent already paid so far** `135000`

  Then click **Add tenancy**.
  **Expect:**
  - "Tenancy added…". The status reads "Paid until <start + 3 months>".
  - The statement shows the first quarter and the opening payment ("Paid before this record").
  - If the next quarter is due within a week, it shows greyed as "(upcoming)".
  - The Brusubi listing now shows "Sold / let" under Listings.
- [ ] **33.14** Click **End tenancy…**, keep today's date, set the deposit to **Returned in full**, and click **End tenancy**.
  **Expect:** the header shows "ended <today>" and the deposit "(returned in full)". There's no payment form. The tenancy moves under "Show 1 ended tenancy" on the Rentals tab.
- [ ] **33.15** Clean up: on the Brusubi listing's edit page, put it back on the site if you want it live again.

**Automatic reminders** (WhatsApp, recorded in Admin → Messages sent until a WhatsApp provider is connected)
- [ ] **33.16** Stop the server and run `npm run alerts:send -- --dry-run`.
  **Expect:** a line "Rent: 3 active tenancies, would send 0 "due soon" and 1 overdue reminders" (numbers depend on today's date).
- [ ] **33.17** Run `npm run alerts:send`.
  **Expect:**
  - Messages sent shows "RENT_OVERDUE" to the Kololi tenant and "RENT_OVERDUE_LANDLORD" to the agent (WhatsApp, plus email if the agent has one).
  - Running it again sends nothing new: each charge is reminded once.
  - Tenants also get a "due soon" reminder 3 days before each due date.

## What isn't testable yet

| Feature | Why |
|---|---|
| Real card payment | Needs Stripe test keys in `.env` (see README). Covers verification reports, featured listings and Pro plans |
| Emails and WhatsApp messages actually arriving | Needs an email provider and the WhatsApp Business Platform. Until then, check Admin → Messages sent |
| Phone codes actually arriving by SMS or WhatsApp | Built (Part 21); needs Twilio or WhatsApp Cloud API keys. Codes show on screen locally |
| Google / Facebook / Apple sign-in actually working | Built (Part 30); needs their keys |
| Password reset emails actually arriving | Built (Part 23); needs an email provider (`SMTP_URL`). Locally the link shows on screen |
| Saved-search alert emails actually arriving | Built (Part 22); needs an email provider (`SMTP_URL`). Until then, check Admin → Messages sent |

## Reset the test data

To start again with only the sample listings: stop the server and run `npm run db:reset`. This **deletes all accounts, orders and listings you created** and recreates the admin from `.env`. Then run `npm run places:import` to reload the nearby places, and `npm run admin:password` if you had changed the admin password and want it back to the `.env` value. Uploaded files in the `storage` folder can be deleted by hand.

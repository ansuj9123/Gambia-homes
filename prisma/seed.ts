// Sample data for local development. Every listing and agent here is fictional.
import { PrismaClient } from "@prisma/client";
import { randomBytes } from "node:crypto";
import { hashPassword } from "../src/lib/password";

const db = new PrismaClient();

const agents = [
  { key: "kombo", name: "Awa Jallow", agency: "Kombo Realty (sample)", phone: "+2203000001", verified: true },
  { key: "coast", name: "Lamin Ceesay", agency: "Atlantic Coast Homes (sample)", phone: "+2203000002", verified: true },
  { key: "brikama", name: "Fatou Sanneh", agency: "Brikama Land Partners (sample)", phone: "+2203000003", verified: false },
  { key: "owner", name: "Private seller (sample)", agency: null, phone: "+2203000004", verified: false },
];

type Seed = {
  title: string; purpose: "SALE" | "RENT"; type: string; region: string; area: string;
  priceGmd: number; rentPeriod?: string; bedrooms?: number; bathrooms?: number; plotSqm?: number;
  tenure?: string; lat: number; lng: number; trustLevel: number; featured?: boolean; agent: string;
  description: string;
};

const listings: Seed[] = [
  { title: "Fenced 500 sqm plot near Brikama highway", purpose: "SALE", type: "LAND", region: "West Coast", area: "Brikama", priceGmd: 650_000, plotSqm: 500, tenure: "LEASEHOLD", lat: 13.2745, lng: -16.6512, trustLevel: 4, featured: true, agent: "brikama", description: "Fenced plot with lease papers, 300 m from the main road. Electricity poles on the street. Survey and registry search completed." },
  { title: "Two plots side by side in Gunjur", purpose: "SALE", type: "LAND", region: "West Coast", area: "Gunjur", priceGmd: 900_000, plotSqm: 1000, tenure: "CUSTOMARY", lat: 13.1832, lng: -16.7571, trustLevel: 3, agent: "brikama", description: "Two adjoining 500 sqm plots, 10 minutes from Gunjur beach. Site visited and GPS boundary recorded; documents under review." },
  { title: "Beach-side plot in Sanyang", purpose: "SALE", type: "LAND", region: "West Coast", area: "Sanyang", priceGmd: 1_200_000, plotSqm: 600, tenure: "LEASEHOLD", lat: 13.2521, lng: -16.7802, trustLevel: 2, agent: "coast", description: "Plot 800 m from Sanyang beach, suitable for a guesthouse or holiday home. Lease papers checked." },
  { title: "Affordable plot in Busumbala", purpose: "SALE", type: "LAND", region: "West Coast", area: "Busumbala", priceGmd: 420_000, plotSqm: 400, tenure: "CUSTOMARY", lat: 13.3311, lng: -16.6688, trustLevel: 1, agent: "owner", description: "Quiet residential area, good for a first home. Seller ID checked; papers not yet reviewed." },
  { title: "Corner plot in Tanji with sea breeze", purpose: "SALE", type: "LAND", region: "West Coast", area: "Tanji", priceGmd: 780_000, plotSqm: 500, tenure: "LEASEHOLD", lat: 13.3502, lng: -16.7905, trustLevel: 3, agent: "kombo", description: "Corner plot near the Tanji fishing village road. Site verified with video tour available." },
  { title: "Large farm land in Farato", purpose: "SALE", type: "LAND", region: "West Coast", area: "Farato", priceGmd: 2_400_000, plotSqm: 5000, tenure: "CUSTOMARY", lat: 13.3015, lng: -16.6478, trustLevel: 0, agent: "owner", description: "Half-hectare of farm land with a well. Unverified listing: order a report before paying anything." },
  { title: "Plot in Kartong near the river", purpose: "SALE", type: "LAND", region: "West Coast", area: "Kartong", priceGmd: 550_000, plotSqm: 500, tenure: "CUSTOMARY", lat: 13.0905, lng: -16.7612, trustLevel: 2, agent: "brikama", description: "Peaceful plot close to Kartong village and the Allahein river." },
  { title: "Modern 4-bed house in Brusubi Phase 2", purpose: "SALE", type: "HOUSE", region: "West Coast", area: "Brusubi", priceGmd: 9_500_000, bedrooms: 4, bathrooms: 3, plotSqm: 600, tenure: "LEASEHOLD", lat: 13.4185, lng: -16.7331, trustLevel: 4, featured: true, agent: "kombo", description: "Detached house with en-suite master bedroom, solar panels, borehole and boys' quarters. Fully verified with lawyer registry search." },
  { title: "3-bed bungalow in Bijilo", purpose: "SALE", type: "HOUSE", region: "West Coast", area: "Bijilo", priceGmd: 6_200_000, bedrooms: 3, bathrooms: 2, plotSqm: 500, tenure: "LEASEHOLD", lat: 13.4212, lng: -16.7365, trustLevel: 3, agent: "coast", description: "Bungalow five minutes from Bijilo beach and the forest park. Garden and parking for two cars." },
  { title: "Family compound in Sukuta", purpose: "SALE", type: "COMPOUND", region: "West Coast", area: "Sukuta", priceGmd: 7_800_000, bedrooms: 7, bathrooms: 4, plotSqm: 900, tenure: "CUSTOMARY", lat: 13.4105, lng: -16.7083, trustLevel: 2, agent: "kombo", description: "Walled compound with a main house and two flats. Ideal for extended family or rental income." },
  { title: "Villa with pool at Cape Point", purpose: "SALE", type: "HOUSE", region: "Kanifing", area: "Cape Point", priceGmd: 22_000_000, bedrooms: 5, bathrooms: 5, plotSqm: 1200, tenure: "LEASEHOLD", lat: 13.4802, lng: -16.6708, trustLevel: 4, featured: true, agent: "coast", description: "Five-bedroom villa with pool, generator and sea views. Fully verified." },
  { title: "Starter house in Yundum", purpose: "SALE", type: "HOUSE", region: "West Coast", area: "Yundum", priceGmd: 2_900_000, bedrooms: 2, bathrooms: 1, plotSqm: 400, tenure: "CUSTOMARY", lat: 13.3402, lng: -16.6815, trustLevel: 1, agent: "owner", description: "Simple two-bedroom house near the airport road. Needs finishing work." },
  { title: "Shop unit on Kairaba Avenue", purpose: "SALE", type: "COMMERCIAL", region: "Kanifing", area: "Kerr Serign", priceGmd: 5_500_000, plotSqm: 120, tenure: "LEASEHOLD", lat: 13.4405, lng: -16.6982, trustLevel: 3, agent: "kombo", description: "Ground-floor shop on a busy stretch of Kairaba Avenue." },
  { title: "Furnished 2-bed apartment in Kololi", purpose: "RENT", type: "APARTMENT", region: "Kanifing", area: "Kololi", priceGmd: 38_000, rentPeriod: "MONTH", bedrooms: 2, bathrooms: 2, lat: 13.4495, lng: -16.7178, trustLevel: 3, featured: true, agent: "coast", description: "Air-conditioned apartment near the Senegambia strip, with security and backup power." },
  { title: "3-bed house to rent in Fajara", purpose: "RENT", type: "HOUSE", region: "Kanifing", area: "Fajara", priceGmd: 55_000, rentPeriod: "MONTH", bedrooms: 3, bathrooms: 2, lat: 13.4741, lng: -16.6902, trustLevel: 2, agent: "kombo", description: "Quiet street close to the golf club and embassies." },
  { title: "Room near UTG Brikama campus", purpose: "RENT", type: "APARTMENT", region: "West Coast", area: "Brikama", priceGmd: 4_500, rentPeriod: "MONTH", bedrooms: 1, bathrooms: 1, lat: 13.2701, lng: -16.6455, trustLevel: 1, agent: "brikama", description: "Student room with shared kitchen, walking distance to campus." },
  { title: "Office space in Serrekunda", purpose: "RENT", type: "COMMERCIAL", region: "Kanifing", area: "Serrekunda", priceGmd: 30_000, rentPeriod: "MONTH", plotSqm: 90, lat: 13.4382, lng: -16.6781, trustLevel: 2, agent: "kombo", description: "First-floor office suitable for 6-8 staff, near Westfield junction." },
  { title: "Beach apartment short let in Kololi", purpose: "RENT", type: "SHORT_LET", region: "Kanifing", area: "Kololi", priceGmd: 3_500, rentPeriod: "NIGHT", bedrooms: 1, bathrooms: 1, lat: 13.4521, lng: -16.7215, trustLevel: 3, agent: "coast", description: "Holiday apartment 3 minutes from the beach. Great for visiting family." },
  { title: "Family house to rent in Brusubi", purpose: "RENT", type: "HOUSE", region: "West Coast", area: "Brusubi", priceGmd: 45_000, rentPeriod: "MONTH", bedrooms: 4, bathrooms: 3, lat: 13.4161, lng: -16.7302, trustLevel: 3, agent: "kombo", description: "Spacious house with garden, close to the Brusubi turntable." },
  { title: "Townhouse in Banjul old town", purpose: "SALE", type: "HOUSE", region: "Banjul", area: "Banjul", priceGmd: 4_800_000, bedrooms: 3, bathrooms: 2, plotSqm: 250, tenure: "LEASEHOLD", lat: 13.4549, lng: -16.5781, trustLevel: 2, agent: "coast", description: "Colonial-era townhouse in need of renovation, near Albert Market." },
  { title: "Plot in Farafenni town", purpose: "SALE", type: "LAND", region: "North Bank", area: "Farafenni", priceGmd: 300_000, plotSqm: 500, tenure: "CUSTOMARY", lat: 13.5705, lng: -15.6021, trustLevel: 1, agent: "owner", description: "Residential plot near the Trans-Gambia highway." },
  { title: "Plot in Soma near the junction", purpose: "SALE", type: "LAND", region: "Lower River", area: "Soma", priceGmd: 250_000, plotSqm: 500, tenure: "CUSTOMARY", lat: 13.4412, lng: -15.5302, trustLevel: 0, agent: "owner", description: "Plot close to Soma junction. Unverified." },
  { title: "Estate plots in Tujereng (serviced)", purpose: "SALE", type: "LAND", region: "West Coast", area: "Tujereng", priceGmd: 850_000, plotSqm: 450, tenure: "LEASEHOLD", lat: 13.3011, lng: -16.7905, trustLevel: 3, featured: true, agent: "coast", description: "Serviced estate plots with road access, water and electricity planned. Payment plans available." },
  { title: "Apartment block in Bakau", purpose: "SALE", type: "APARTMENT", region: "Kanifing", area: "Bakau", priceGmd: 14_000_000, bedrooms: 8, bathrooms: 6, plotSqm: 700, tenure: "LEASEHOLD", lat: 13.4781, lng: -16.6801, trustLevel: 2, agent: "kombo", description: "Four 2-bed apartments, all currently rented. Good investment for diaspora buyers." },
];

const slug = (t: string, i: number) =>
  `${t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}-${i + 1}`;

async function main() {
  await db.savedProperty.deleteMany();
  await db.savedSearch.deleteMany();
  await db.otpCode.deleteMany();
  await db.scamReport.deleteMany();
  await db.verificationOrder.deleteMany();
  await db.enquiry.deleteMany();
  await db.tenancy.deleteMany();
  await db.property.deleteMany();
  await db.estate.deleteMany();
  await db.agent.deleteMany();
  await db.account.deleteMany();
  await db.session.deleteMany();
  await db.user.deleteMany();

  // Local admin account for /admin. Credentials come from .env (development only).
  const adminEmail = (process.env.ADMIN_EMAIL ?? "admin@gambiahomes.test").toLowerCase();
  await db.user.create({
    data: {
      name: "Admin",
      email: adminEmail,
      role: "ADMIN",
      passwordHash: await hashPassword(process.env.ADMIN_PASSWORD ?? "change-me-dev-only"),
    },
  });

  const ids: Record<string, string> = {};
  for (const a of agents) {
    const { key, ...data } = a;
    ids[key] = (await db.agent.create({ data })).id;
  }

  for (const [i, l] of listings.entries()) {
    const { agent, ...data } = l;
    await db.property.create({
      data: { ...data, slug: slug(l.title, i), status: "LIVE", publishedAt: new Date(), sample: true, agentId: ids[agent] },
    });
  }
  // Sample plot boundaries (rectangles around the sample points) to demo the satellite boundary view.
  const rect = (lat: number, lng: number, wM: number, hM: number) => {
    const dLat = hM / 2 / 111_320;
    const dLng = wM / 2 / (111_320 * Math.cos((lat * Math.PI) / 180));
    return [
      { lat: +(lat + dLat).toFixed(6), lng: +(lng - dLng).toFixed(6), label: "NW corner" },
      { lat: +(lat + dLat).toFixed(6), lng: +(lng + dLng).toFixed(6), label: "NE corner" },
      { lat: +(lat - dLat).toFixed(6), lng: +(lng + dLng).toFixed(6), label: "SE corner" },
      { lat: +(lat - dLat).toFixed(6), lng: +(lng - dLng).toFixed(6), label: "SW corner" },
    ];
  };
  for (const [slugStart, w, h, source] of [["fenced-500-sqm-plot-near-brikama", 20, 25, "SURVEY"], ["corner-plot-in-tanji", 20, 25, "LISTER"]] as const) {
    const p = await db.property.findFirst({ where: { slug: { startsWith: slugStart } } });
    if (p) await db.property.update({ where: { id: p.id }, data: { boundary: JSON.stringify(rect(p.lat, p.lng, w, h)), boundarySource: source, boundaryUpdatedAt: new Date() } });
  }

  // Sample road / power / water details (left blank on a couple of listings to show "Not stated").
  await applySampleNeighbourhood();
  // A sample estate sold plot by plot, with a plot map and some plots reserved or sold.
  await applySampleEstate();
  // Sample tenancies for the Kombo Realty agent: one paid up, one behind with a repair, one paid a year ahead.
  await applySampleRentals();
  // Sample price history (a few reductions) for the price history and price guide pages.
  await applySamplePriceHistory();

  console.log(`Seeded ${agents.length} agents, ${listings.length} listings and admin ${adminEmail}.`);
}

export async function applySampleNeighbourhood() {
  const towns = ["Kololi", "Bakau", "Fajara", "Cape Point", "Serrekunda", "Kerr Serign", "Kanifing", "Banjul", "Brusubi", "Bijilo"];
  const suburbs = ["Brikama", "Sukuta", "Busumbala", "Yundum"];
  const rows = await db.property.findMany({ where: { sample: true }, select: { id: true, area: true, type: true } });
  for (const r of rows) {
    if (r.area === "Soma" || r.area === "Farato") continue; // intentionally not stated
    const data = towns.includes(r.area)
      ? { roadAccess: "TARRED", electricity: "GRID", water: "MAINS" }
      : suburbs.includes(r.area)
        ? { roadAccess: "LATERITE", electricity: r.type === "LAND" ? "NEARBY" : "GRID", water: r.type === "LAND" ? "BOREHOLE" : "MAINS" }
        : { roadAccess: r.area === "Kartong" ? "TRACK" : "LATERITE", electricity: r.type === "LAND" ? "NEARBY" : "SOLAR", water: r.area === "Gunjur" ? "WELL" : "BOREHOLE" };
    await db.property.update({ where: { id: r.id }, data });
  }
}

// Turns the Tujereng estate listing into an estate of 20 plots (4 rows of 5) with boundaries.
// Safe to run again: it replaces the sample estate each time.
export async function applySampleEstate() {
  const old = await db.estate.findMany({ where: { sample: true }, select: { id: true } });
  await db.property.deleteMany({ where: { estateId: { in: old.map((e) => e.id) } } });
  await db.estate.deleteMany({ where: { sample: true } });
  const listing = await db.property.findFirst({ where: { sample: true, title: { startsWith: "Estate plots in Tujereng" } } });
  const agent = listing ? { id: listing.agentId } : await db.agent.findFirst({ where: { phone: "+2203000002" }, select: { id: true } });
  if (!agent) return;
  if (listing) await db.property.delete({ where: { id: listing.id } });

  const lat = 13.3011, lng = -16.7905, now = new Date(), day = 86_400_000;
  const services = { tenure: "LEASEHOLD", roadAccess: "LATERITE", electricity: "NEARBY", water: "BOREHOLE" };
  const estate = await db.estate.create({
    data: {
      slug: "tujereng-palm-gardens-sample", name: "Tujereng Palm Gardens (sample)", region: "West Coast", area: "Tujereng", lat, lng,
      description: "Serviced estate plots 10 minutes from the coast road, with laterite roads between every row, a borehole and power poles along the main road. Fictional sample estate for development.",
      status: "LIVE", trustLevel: 3, ...services, facilities: "Perimeter fence, Security gate, Borehole, Mosque plot", paymentPlan: "30% deposit, balance over 12 months",
      sample: true, publishedAt: new Date(now.getTime() - 60 * day), agentId: agent.id,
    },
  });
  // Plots are 20 m x 22.5 m (450 m²) with a 6 m road between rows.
  const mLat = 1 / 111_320, mLng = 1 / (111_320 * Math.cos((lat * Math.PI) / 180));
  const fx = (n: number) => +n.toFixed(6);
  const buyers = ["Ousman Bah (sample)", "Mariama Touray (sample)", "Ebrima Jobe (sample)", "Isatou Njie (sample)", "Modou Faal (sample)"];
  for (let i = 0; i < 20; i++) {
    const row = Math.floor(i / 5), col = i % 5, n = String(i + 1);
    const north = lat + (34 - row * 28.5) * mLat, west = lng + (-50 + col * 20) * mLng;
    const south = north - 22.5 * mLat, east = west + 20 * mLng;
    const boundary = [[north, west, "NW"], [north, east, "NE"], [south, east, "SE"], [south, west, "SW"]].map(([a, b, c]) => ({ lat: fx(a as number), lng: fx(b as number), label: `${c} corner` }));
    const corner = col === 0 || col === 4;
    const price = corner ? 950_000 : 850_000;
    // Plots 1-3 sold, 4-5 reserved, the rest available.
    const status = i < 3 ? "SOLD" : i < 5 ? "RESERVED" : "LIVE";
    const p = await db.property.create({
      data: {
        slug: `tujereng-palm-gardens-plot-${n}-sample`, title: `Plot ${n}, Tujereng Palm Gardens (sample)`, description: `${estate.description}

Payment plan: ${estate.paymentPlan}`,
        purpose: "SALE", type: "LAND", region: "West Coast", area: "Tujereng", priceGmd: price, plotSqm: 450, ...services,
        lat: fx((north + south) / 2), lng: fx((west + east) / 2), trustLevel: 3, status, featured: i === 5, sample: true,
        boundary: JSON.stringify(boundary), boundarySource: "LISTER", boundaryUpdatedAt: now,
        publishedAt: estate.publishedAt, estateId: estate.id, plotNumber: n, agentId: agent.id,
        reservedUntil: status === "RESERVED" ? new Date(now.getTime() + (i === 3 ? 9 : 2) * day) : null,
      },
    });
    await db.estateActivity.create({ data: { kind: "ADDED", plotNumber: n, priceGmd: price, estateId: estate.id, propertyId: p.id, createdAt: estate.publishedAt! } });
    if (status !== "LIVE") {
      await db.estateActivity.create({ data: { kind: "RESERVED", plotNumber: n, buyerName: buyers[i], buyerPhone: `+220700001${i}`, estateId: estate.id, propertyId: p.id, createdAt: new Date(now.getTime() - (40 - i * 7) * day) } });
    }
    if (status === "SOLD") {
      await db.estateActivity.create({ data: { kind: "SOLD", plotNumber: n, buyerName: buyers[i], buyerPhone: `+220700001${i}`, priceGmd: price - 25_000, estateId: estate.id, propertyId: p.id, createdAt: new Date(now.getTime() - (30 - i * 7) * day) } });
    }
  }
}

// Rent charges aren't stored here: the app creates them from the start date when a page loads.
export async function applySampleRentals() {
  await db.tenancy.deleteMany({ where: { sample: true } });
  const agent = await db.agent.findFirst({ where: { phone: "+2203000001" } });
  if (!agent) return;
  const fajara = await db.property.findFirst({ where: { sample: true, title: "3-bed house to rent in Fajara" } });
  const now = new Date();
  const month = (offset: number, day = 1) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, day));
  const token = () => randomBytes(24).toString("base64url");
  let receipt = 0;
  const rno = () => `R-SAMPLE${String(++receipt).padStart(2, "0")}`;

  // 1. Paid up: rent on the 1st for the last 5 months, paid each month, a repair already fixed.
  const paidUp = await db.tenancy.create({
    data: {
      unitName: fajara ? fajara.title : "3-bed house, Fajara (sample)", propertyId: fajara?.id, tenantName: "Modou Sowe (sample)", tenantPhone: "+2207000021",
      rentGmd: 25_000, period: "MONTH", startDate: month(-4), leaseEnd: month(8), depositGmd: 50_000, depositStatus: "HELD", token: token(), sample: true, agentId: agent.id,
    },
  });
  for (let i = -4; i <= 0; i++) {
    await db.rentPayment.create({ data: { tenancyId: paidUp.id, amountGmd: 25_000, paidAt: month(i, 2), method: i % 2 ? "WAVE" : "CASH", reference: i % 2 ? `WV-SAMPLE-${5 + i}` : null, receiptNo: rno() } });
  }
  await db.repair.create({ data: { tenancyId: paidUp.id, title: "Bathroom tap dripping", details: "The tap in the main bathroom drips all night.", reportedBy: "TENANT", status: "DONE", costGmd: 1_500, contractor: "Musa (plumber)", landlordNote: "New washer fitted.", resolvedAt: month(-2, 12), createdAt: month(-2, 10) } });

  // 2. Behind: rent on the 5th for 3 months, only the first month paid, an urgent repair reported.
  const behind = await db.tenancy.create({
    data: { unitName: "Flat 2, Kairaba Avenue, Kololi (sample)", tenantName: "Binta Ceesay (sample)", tenantPhone: "+2207000022", rentGmd: 15_000, period: "MONTH", startDate: month(-2, 5), depositGmd: 15_000, depositStatus: "HELD", token: token(), sample: true, agentId: agent.id },
  });
  await db.rentPayment.create({ data: { tenancyId: behind.id, amountGmd: 15_000, paidAt: month(-2, 5), method: "AFRIMONEY", reference: "AM-SAMPLE-1", receiptNo: rno() } });
  await db.repair.create({ data: { tenancyId: behind.id, title: "No water since yesterday", details: "The tank is empty and the pump makes a noise but no water comes.", priority: "URGENT", reportedBy: "TENANT", createdAt: new Date(now.getTime() - 20 * 3_600_000) } });

  // 3. Paid a year ahead (common for shops and offices).
  const office = await db.property.findFirst({ where: { sample: true, title: "Office space in Serrekunda" } });
  const yearly = await db.tenancy.create({
    data: { unitName: office ? office.title : "Office, Serrekunda (sample)", propertyId: office?.id, tenantName: "Sukuta Traders (sample)", tenantPhone: "+2207000023", rentGmd: 180_000, period: "YEAR", startDate: month(-2), token: token(), sample: true, agentId: agent.id },
  });
  await db.rentPayment.create({ data: { tenancyId: yearly.id, amountGmd: 180_000, paidAt: month(-2), method: "BANK", reference: "Trust Bank transfer", receiptNo: rno() } });
}

export async function applySamplePriceHistory() {
  const day = 86_400_000;
  const now = Date.now();
  // [slug start, original price as a multiple of today's, days since listed, days since the reduction]
  const reductions: [string, number, number, number][] = [
    ["fenced-500-sqm-plot-near-brikama", 1.15, 150, 35],
    ["modern-4-bed-house-in-brusubi", 1.1, 200, 20],
    ["family-compound-in-sukuta", 1.2, 260, 60],
    ["3-bed-house-to-rent-in-fajara", 1.12, 90, 10],
  ];
  const rows = await db.property.findMany({ where: { sample: true }, select: { id: true, slug: true, priceGmd: true, rentPeriod: true, createdAt: true } });
  await db.priceEvent.deleteMany({ where: { propertyId: { in: rows.map((r) => r.id) } } });
  for (const r of rows) {
    const red = reductions.find(([start]) => r.slug.startsWith(start));
    if (red) {
      const [, factor, listedAgo, reducedAgo] = red;
      const original = Math.round((r.priceGmd * factor) / 1000) * 1000;
      await db.priceEvent.create({ data: { propertyId: r.id, kind: "LISTED", priceGmd: original, rentPeriod: r.rentPeriod, createdAt: new Date(now - listedAgo * day) } });
      await db.priceEvent.create({ data: { propertyId: r.id, kind: "PRICE_CHANGE", priceGmd: r.priceGmd, rentPeriod: r.rentPeriod, createdAt: new Date(now - reducedAgo * day) } });
      await db.property.update({ where: { id: r.id }, data: { createdAt: new Date(now - listedAgo * day) } });
    } else {
      await db.priceEvent.create({ data: { propertyId: r.id, kind: "LISTED", priceGmd: r.priceGmd, rentPeriod: r.rentPeriod, createdAt: r.createdAt } });
    }
  }
}

if (process.argv.includes("--neighbourhood-only")) {
  applySampleNeighbourhood().finally(() => db.$disconnect());
} else if (process.argv.includes("--rentals-only")) {
  applySampleRentals().finally(() => db.$disconnect());
} else if (process.argv.includes("--estate-only")) {
  applySampleEstate().then(applySamplePriceHistory).finally(() => db.$disconnect());
} else if (process.argv.includes("--price-history-only")) {
  applySamplePriceHistory().finally(() => db.$disconnect());
} else {
  main().finally(() => db.$disconnect());
}

import { REGIONS } from "./constants";
import { siteUrl } from "./stripe";

// Search-engine friendly area pages: /<category>/<place>, e.g. /land-for-sale/brikama.

export type Category = {
  slug: string;
  purpose: "SALE" | "RENT";
  type?: string; // undefined = any type
  noun: string; // "Land", "Houses", ...
  phrase: string; // "land for sale"
};

export const CATEGORIES: Category[] = [
  { slug: "land-for-sale", purpose: "SALE", type: "LAND", noun: "Land", phrase: "land for sale" },
  { slug: "houses-for-sale", purpose: "SALE", type: "HOUSE", noun: "Houses", phrase: "houses for sale" },
  { slug: "compounds-for-sale", purpose: "SALE", type: "COMPOUND", noun: "Compounds", phrase: "compounds for sale" },
  { slug: "apartments-for-sale", purpose: "SALE", type: "APARTMENT", noun: "Apartments", phrase: "apartments for sale" },
  { slug: "commercial-property-for-sale", purpose: "SALE", type: "COMMERCIAL", noun: "Commercial property", phrase: "commercial property for sale" },
  { slug: "property-for-sale", purpose: "SALE", noun: "Property", phrase: "property for sale" },
  { slug: "houses-for-rent", purpose: "RENT", type: "HOUSE", noun: "Houses", phrase: "houses to rent" },
  { slug: "apartments-for-rent", purpose: "RENT", type: "APARTMENT", noun: "Apartments", phrase: "apartments to rent" },
  { slug: "commercial-property-for-rent", purpose: "RENT", type: "COMMERCIAL", noun: "Commercial property", phrase: "commercial property to rent" },
  { slug: "short-lets", purpose: "RENT", type: "SHORT_LET", noun: "Short lets", phrase: "short lets" },
  { slug: "property-for-rent", purpose: "RENT", noun: "Property", phrase: "property to rent" },
];

export const placeSlug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

export type Place =
  | { kind: "country"; slug: "the-gambia"; name: "The Gambia" }
  | { kind: "region"; slug: string; name: string; areas: string[] }
  | { kind: "area"; slug: string; name: string; region: string };

export function findCategory(slug: string) {
  return CATEGORIES.find((c) => c.slug === slug) ?? null;
}

export function findPlace(slug: string): Place | null {
  if (slug === "the-gambia") return { kind: "country", slug: "the-gambia", name: "The Gambia" };
  for (const [region, areas] of Object.entries(REGIONS)) {
    // Banjul is both a region and an area; the region page covers it.
    if (placeSlug(region) === slug) return { kind: "region", slug, name: region, areas };
    const area = areas.find((a) => placeSlug(a) === slug);
    if (area) return { kind: "area", slug, name: area, region };
  }
  return null;
}

/** How a place reads in text: regions get "Region" (except Banjul, which is both). */
export function placeName(p: Place) {
  return p.kind === "region" && p.name !== "Banjul" ? `${p.name} Region` : p.name;
}

/** "Land for sale in Brikama", "Houses to rent in Kololi", "Property for sale in West Coast Region". */
export function pageTitle(c: Category, p: Place) {
  return `${c.phrase.charAt(0).toUpperCase()}${c.phrase.slice(1)} in ${placeName(p)}`;
}

export function areaPath(c: Category | string, p: Place | string) {
  return `/${typeof c === "string" ? c : c.slug}/${typeof p === "string" ? p : p.slug}`;
}

export function categoryFor(purpose: string, type?: string | null) {
  return CATEGORIES.find((c) => c.purpose === purpose && c.type === type) ?? CATEGORIES.find((c) => c.purpose === purpose && !c.type)!;
}

export const absoluteUrl = (path: string) => `${siteUrl()}${path}`;

/** "Land for sale in Brikama" for a path like /land-for-sale/brikama (null if it isn't an area page). */
export function titleForPath(path: string) {
  const [, c, p] = path.split("/");
  const category = findCategory(c);
  const place = findPlace(p);
  return category && place ? pageTitle(category, place) : null;
}

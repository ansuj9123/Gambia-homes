import { headers } from "next/headers";
import { siteUrl } from "./stripe";

const isPrivateHostname = (h: string) =>
  h === "localhost" ||
  h === "127.0.0.1" ||
  h === "[::1]" ||
  /^10\.\d+\.\d+\.\d+$/.test(h) ||
  /^192\.168\.\d+\.\d+$/.test(h) ||
  /^172\.(1[6-9]|2\d|3[01])\.\d+\.\d+$/.test(h);

async function incoming() {
  const h = await headers();
  // Requests arriving through Cloudflare (e.g. `npm run tunnel`) carry these headers.
  const viaProxy = Boolean(h.get("cf-ray") || h.get("cf-connecting-ip"));
  // Visitors can send their own X-Forwarded-Host; Cloudflare sets Host to the real tunnel address.
  const host = ((viaProxy ? null : h.get("x-forwarded-host")) ?? h.get("host") ?? "").split(",")[0].trim().toLowerCase();
  const proto = (h.get("x-forwarded-proto") ?? "http").split(",")[0].trim();
  return { host, hostname: host.replace(/:\d+$/, ""), proto, viaProxy };
}

/**
 * True only for requests from this computer or the local network, never for
 * requests through a public tunnel. Used to decide whether development helpers
 * (like showing sign-in codes on screen) are safe to show. Always false in production,
 * where these headers could be faked.
 */
export async function isLocalRequest() {
  if (process.env.NODE_ENV === "production") return false;
  const r = await incoming();
  return !r.viaProxy && isPrivateHostname(r.hostname);
}

/**
 * The address the visitor is using (localhost, Wi-Fi address or tunnel), for links
 * in emails and payment return pages. Unknown hosts fall back to NEXT_PUBLIC_SITE_URL,
 * so a forged Host header can't redirect people elsewhere. Production always uses
 * NEXT_PUBLIC_SITE_URL: these links carry password resets and payments.
 */
export async function requestOrigin() {
  if (process.env.NODE_ENV === "production") return siteUrl();
  try {
    const r = await incoming();
    const configured = new URL(siteUrl()).host;
    const trusted = r.host === configured || isPrivateHostname(r.hostname) || r.hostname.endsWith(".trycloudflare.com");
    if (trusted && /^https?$/.test(r.proto)) return `${r.proto}://${r.host}`;
  } catch {}
  return siteUrl();
}

/**
 * The visitor's IP address, for rate limits. Cloudflare's header is used when the request came
 * through a Cloudflare tunnel or proxy; otherwise the first X-Forwarded-For address.
 */
export async function clientIp() {
  const h = await headers();
  const ip = h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip");
  return ip?.trim().slice(0, 64) || null;
}

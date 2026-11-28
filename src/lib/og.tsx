import { ImageResponse } from "next/og";
import sharp from "sharp";
import { readStoredFile } from "./storage";

// 1200×630 PNG preview cards for WhatsApp, Facebook, X and LinkedIn link previews.
export const OG_SIZE = { width: 1200, height: 630 };

const GREEN = "#1f7a3a";
const NAVY = "#0d1f4d";

/** Turns an uploaded photo (/media/photos/...webp) into a JPEG data URL the image renderer can use. */
export async function photoDataUrl(src: string | undefined) {
  if (!src?.startsWith("/media/")) return null;
  const data = await readStoredFile(src.slice("/media/".length));
  if (!data) return null;
  const jpeg = await sharp(data).resize(700, 630, { fit: "cover" }).jpeg({ quality: 78 }).toBuffer();
  return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
}

export async function ogCard({
  eyebrow,
  title,
  lines,
  badge,
  photo,
}: {
  eyebrow: string;
  title: string;
  lines: string[];
  badge?: string;
  photo?: string | null;
}) {
  const png = new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", background: "#ffffff", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "56px 56px 48px", width: photo ? 620 : 1200, background: photo ? "#ffffff" : NAVY, color: photo ? NAVY : "#ffffff" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 28, fontWeight: 700, color: photo ? GREEN : "#bfe3c9" }}>
              <div style={{ display: "flex", flexDirection: "column", width: 34, height: 34, borderRadius: 6, overflow: "hidden" }}>
                <div style={{ flex: 1, background: "#ce1126" }} />
                <div style={{ height: 3, background: "#fff" }} />
                <div style={{ flex: 1, background: "#0c1c8c" }} />
                <div style={{ height: 3, background: "#fff" }} />
                <div style={{ flex: 1, background: "#3a7728" }} />
              </div>
              Gambia Homes
            </div>
            <div style={{ display: "flex", marginTop: 34, fontSize: 24, textTransform: "uppercase", letterSpacing: 2, opacity: 0.75 }}>{eyebrow}</div>
            <div style={{ display: "flex", marginTop: 10, fontSize: photo ? 50 : 64, fontWeight: 700, lineHeight: 1.1 }}>{title}</div>
            {lines.map((l) => (
              <div key={l} style={{ display: "flex", marginTop: 16, fontSize: 32 }}>{l}</div>
            ))}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            {badge && (
              <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 22px", borderRadius: 999, background: GREEN, color: "#fff", fontSize: 26, fontWeight: 700, whiteSpace: "nowrap" }}>
                {/* a drawn tick: the built-in font has no check-mark character */}
                <div style={{ display: "flex", width: 12, height: 22, borderRight: "4px solid #fff", borderBottom: "4px solid #fff", transform: "rotate(45deg)", marginTop: -6 }} />
                {badge}
              </div>
            )}
            <div style={{ display: "flex", fontSize: 24, opacity: 0.7 }}>{badge ? "" : "Verified property in The Gambia"}</div>
          </div>
        </div>
        {photo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} width={580} height={630} style={{ objectFit: "cover" }} alt="" />
        )}
      </div>
    ),
    OG_SIZE,
  );
  // Re-encode as JPEG: photo cards are ~500 KB as PNG, which some apps (WhatsApp) skip.
  const jpeg = await sharp(Buffer.from(await png.arrayBuffer())).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
  return new Response(new Uint8Array(jpeg), { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=3600" } });
}

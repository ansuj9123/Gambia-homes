import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/seo";

// /robots.txt — keep private and per-user pages out of search engines.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/agent", "/work", "/account", "/saved", "/signin", "/signup", "/payments", "/api/", "/compare"],
      },
    ],
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}

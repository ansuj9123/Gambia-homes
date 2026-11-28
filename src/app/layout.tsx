import type { Metadata } from "next";
import "./globals.css";
import "leaflet/dist/leaflet.css";
import { currentUser } from "@/auth";
import { requestOrigin } from "@/lib/request-origin";
import { db } from "@/lib/db";
import { CurrencyProvider } from "@/components/CurrencyProvider";
import { AccountProvider, type AccountUser } from "@/components/AccountProvider";
import { Footer, Header } from "@/components/Header";
import { CompareProvider } from "@/components/CompareProvider";

export async function generateMetadata(): Promise<Metadata> {
  // Absolute links for share previews follow the address in use (localhost, tunnel or the live domain).
  const origin = await requestOrigin();
  return {
    metadataBase: new URL(origin),
    title: "Gambia Homes — verified property in The Gambia",
    description: "Buy, rent and verify land and homes in The Gambia, from home or abroad. Verified listings, prices in £, $, € and dalasi.",
    openGraph: { siteName: "Gambia Homes", type: "website", locale: "en_GB" },
  };
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const u = await currentUser();
  const user: AccountUser | null = u
    ? { id: u.id, name: u.name, email: u.email, phone: u.phone, country: u.country, role: u.role }
    : null;
  const savedIds = u
    ? (await db.savedProperty.findMany({ where: { userId: u.id }, select: { propertyId: true } })).map((s) => s.propertyId)
    : [];

  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        <CurrencyProvider>
          <AccountProvider user={user} savedIds={savedIds}>
            <CompareProvider>
              <Header user={user} />
              <main>{children}</main>
              <Footer />
            </CompareProvider>
          </AccountProvider>
        </CurrencyProvider>
      </body>
    </html>
  );
}

import type { Metadata, Viewport } from "next";
import { Courier_Prime, Newsreader, Outfit } from "next/font/google";
import { Nav } from "@/components/Nav";
import { Press } from "@/components/Press";
import { Providers } from "@/components/Providers";
import { OG_IMAGE, SITE } from "@/lib/site";
import "./globals.css";

const newsreader = Newsreader({ variable: "--font-newsreader", subsets: ["latin"], style: ["normal", "italic"], weight: ["400", "500", "600"] });
const outfit = Outfit({ variable: "--font-outfit", subsets: ["latin"], weight: ["400", "500", "600", "700"] });
const courier = Courier_Prime({ variable: "--font-courier", subsets: ["latin"], weight: ["400", "700"] });

const description = "Same Again is an unofficial demo of a phone-order voice agent for Foodics restaurants: it knows the caller, offers their usual, reads back the VAT total and only orders on a clear yes.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: `${SITE.name} · ${SITE.tagline}`, template: `%s · ${SITE.name}` },
  description,
  alternates: { canonical: "/" },
  openGraph: { title: `${SITE.name} · ${SITE.tagline}`, description, url: "/", siteName: SITE.name, images: [OG_IMAGE], type: "website" },
  twitter: { card: "summary_large_image", title: `${SITE.name} · ${SITE.tagline}`, description, images: [OG_IMAGE.url] },
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = { themeColor: "#7a0c2a" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${newsreader.variable} ${outfit.variable} ${courier.variable} antialiased`}>
      <body className="min-h-screen">
        <Providers>
          <Nav />
          <Press />
          {children}
        </Providers>
      </body>
    </html>
  );
}

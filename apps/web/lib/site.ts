export const SITE = {
  name: "Same Again",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "https://same-again.vercel.app",
  repo: "https://github.com/SudeepGowda55/same-again",
  tagline: "a phone-order voice agent for Foodics restaurants",
  disclaimer: "Unofficial demo by Sudeep B D. Not affiliated with Foodics.",
};

export const OG_IMAGE = { url: "/og.png", width: 1200, height: 627, alt: "Same Again: a phone-order voice agent built on the Foodics API shapes" };

export const pageMeta = (title: string, description: string, path: string) => ({
  title,
  description,
  alternates: { canonical: path },
  openGraph: { title: `${title} · ${SITE.name}`, description, url: path, images: [OG_IMAGE] },
  twitter: { card: "summary_large_image" as const, title: `${title} · ${SITE.name}`, description, images: [OG_IMAGE.url] },
});

export const FAKE_CALLERS = [
  { name: "Ahmed Al-Harbi", phone: "+966 55 123 4567", note: "regular: chicken shawarma meal, extra garlic" },
  { name: "Noura Al-Qahtani", phone: "+966 50 111 2233", note: "falafel wraps, spicy" },
  { name: "Faisal Al-Otaibi", phone: "+966 53 987 6543", note: "blacklisted in the fake POS" },
  { name: "A new caller", phone: "+966 56 400 7788", note: "not in the system yet" },
];

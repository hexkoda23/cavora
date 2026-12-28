import type { Metadata, Viewport } from "next";
import { Italiana, Poppins } from "next/font/google";
import { Header } from "@/components/Header";
import { Smooth } from "@/components/Smooth";
import { currentUser } from "@/lib/auth";
import { getSettings } from "@/lib/booking";
import { SETTINGS } from "@/lib/catalog";
import { SITE, fill } from "@/lib/content";
import { getSite } from "@/lib/site-store";
import { siteUrl } from "@/lib/site";
import "./globals.css";

const poppins = Poppins({ subsets: ["latin", "latin-ext"], weight: ["400", "500", "600"], variable: "--poppins", display: "swap" });
const italiana = Italiana({ subsets: ["latin"], weight: "400", variable: "--italiana", display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const { search } = await getSite().catch(() => SITE);
  return {
  metadataBase: new URL(siteUrl()),
  title: { default: search.title, template: "%s | Cavora" },
  description: search.description,
  openGraph: { title: search.title, description: search.description, images: ["/og.jpg"], type: "website" },
  };
}
export const viewport: Viewport = { themeColor: "#facbd5", width: "device-width", initialScale: 1 };
export const dynamic = "force-dynamic";

const seen = `try{if(sessionStorage.getItem("cavora-opened")||matchMedia("(prefers-reduced-motion: reduce)").matches)document.documentElement.classList.add("opened","seen")}catch(e){}`;

export default async function Layout({ children }: { children: React.ReactNode }) {
  const [user, raw, s] = await Promise.all([currentUser().catch(() => null), getSite().catch(() => SITE), getSettings().catch(() => SETTINGS)]);
  const { announce, sections } = fill(raw, s);
  return (
    <html lang="en" className={`${poppins.variable} ${italiana.variable}`} suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: seen }} />
        <a className="skip" href="#main">Skip to content</a>
        {announce.on && announce.text && <p className="announce">{announce.link ? <a href={announce.link}>{announce.text}</a> : announce.text}</p>}
        <Header user={user && { name: user.name, role: user.role }} hidden={sections.filter((x) => !x.on).map((x) => x.id)} />
        <main id="main">{children}</main>
        <Smooth />
      </body>
    </html>
  );
}

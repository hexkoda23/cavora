import { Fragment } from "react";
import Image from "next/image";
import Link from "next/link";
import { Designer } from "@/components/Designer";
import { FreeDays } from "@/components/FreeDays";
import { Footer } from "@/components/Footer";
import { InfillClock } from "@/components/InfillClock";
import { Menu } from "@/components/Menu";
import { Motion } from "@/components/Motion";
import { Offer } from "@/components/Offer";
import { Opening } from "@/components/Opening";
import { PreviewBridge } from "@/components/PreviewBridge";
import { Scan } from "@/components/Scan";
import { Story } from "@/components/Story";
import { Words } from "@/components/Words";
import { currentUser } from "@/lib/auth";
import { getServices, getSettings, isNewClient, nextOpening } from "@/lib/booking";
import { SERVICES, SETTINGS } from "@/lib/catalog";
import { SITE, fill, type SectionId } from "@/lib/content";
import { q } from "@/lib/db";
import { getDraft, getSite } from "@/lib/site-store";
import { fmtTime, relativeDay } from "@/lib/time";

type Review = { id: string; rating: number; body: string; name: string; service_name: string };

/** The page still opens with the starting menu if the database is unreachable. */
async function load(wantsPreview: boolean) {
  try {
    const [services, settings, user] = await Promise.all([getServices(), getSettings(), currentUser()]);
    const preview = wantsPreview && user?.role === "studio", site = preview ? (await getDraft()).site : await getSite();
    const [next, reviews, isNew] = await Promise.all([
      services[0] ? nextOpening(services[0].id) : null,
      q<Review>("select r.id,r.rating,r.body,split_part(u.name,' ',1) as name,b.service_name from reviews r join users u on u.id=r.user_id join bookings b on b.id=r.booking_id where r.published order by r.created_at desc limit 6"),
      user ? isNewClient(user) : true,
    ]);
    return { services, settings, user, next, reviews, isNew, site: fill(site, settings), preview };
  } catch (e) {
    console.error("Could not load studio data:", e);
    return { services: SERVICES, settings: SETTINGS, user: null, next: null, reviews: [] as Review[], isNew: true, site: fill(SITE, SETTINGS), preview: false };
  }
}

export default async function Home({ searchParams }: { searchParams: Promise<{ preview?: string }> }) {
  const { services, settings, user, next, reviews, isNew, site, preview } = await load((await searchParams).preview === "1");
  const discount = settings.newClientPercent > 0, offer = discount && (preview || (isNew && user?.role !== "studio"));
  const sections: Record<SectionId, React.ReactNode> = {
    story: <Story text={site.story} />,
    scan: <Scan text={site.scan} />,
    design: <Designer services={services} signedIn={user?.role === "client"} text={site.design} />,
    menu: <Menu services={services} text={site.menu} />,
    days: services.length > 0 && <FreeDays services={services} horizon={settings.horizonDays} text={site.days} />,
    about: (
      <section id="about" className="about lid" data-scrub="enter">
        <div className="wrap">
          <div><h2><Words>{site.about.title}</Words></h2><p>{site.about.text}</p><ul data-scrub="through">{site.about.values.map((v, i) => <li key={i} style={{ "--i": i } as React.CSSProperties}>{v}</li>)}</ul></div>
          <div className="frame" data-scrub="through"><Image src={site.about.image} alt="A woman with full lashes holding a Cavora lash set" width={1000} height={1735} sizes="(max-width: 900px) 90vw, 40vw" /></div>
        </div>
      </section>
    ),
    infill: <InfillClock refillDays={settings.refillDays} text={site.infill} />,
    reviews: reviews.length > 0 && (
      <section id="reviews" className="reviews lid" data-scrub="enter"><div className="wrap"><h2><Words>From the chair</Words></h2><div>{reviews.map((r) => <figure key={r.id} data-rise><blockquote>{r.body}</blockquote><figcaption>{r.name}, {r.service_name.toLowerCase()}<span role="img" aria-label={`${r.rating} out of 5`}>{"★".repeat(r.rating)}</span></figcaption></figure>)}</div></div></section>
    ),
    care: (
      <section id="care" className="care lid" data-scrub="enter">
        <div className="wrap">
          <div data-rise><h2><Words>{site.care.title}</Words></h2><dl>{site.care.tips.map((t, i) => <div key={i}><dt>{t.t}</dt><dd>{t.d}</dd></div>)}</dl></div>
          <div data-rise className="faq"><h2><Words>{site.care.faqTitle}</Words></h2>{site.care.faqs.map((f, i) => <details key={i}><summary>{f.q}</summary><p>{f.a}</p></details>)}</div>
        </div>
      </section>
    ),
  };
  return (
    <>
      {preview ? <PreviewBridge /> : <Opening />}
      <Motion />
      <section id="hero" className="hero" data-scrub="through">
        <div className="photo"><Image src={site.hero.image} alt="A woman with full, lifted lashes" width={1500} height={2133} priority sizes="(max-width: 820px) 100vw, 58vw" /></div>
        <div className="wrap">
          <h1>{site.hero.title.split("\n").filter((l) => l.trim()).map((l, i) => <span key={i} style={{ "--i": i } as React.CSSProperties}><span>{l}</span>{" "}</span>)}</h1>
          {site.hero.text && <p>{site.hero.text}</p>}
          <div className="row"><Link className="btn" href="/book">{site.hero.button}</Link>{site.hero.button2 && <Link className="btn ghost" href="#design">{site.hero.button2}</Link>}</div>
          {next && <p className="next"><i />Next free chair: {relativeDay(next)} at {fmtTime(next)}</p>}
        </div>
      </section>
      {site.ribbon.length > 0 && <div id="ribbon" className="ribbon" aria-hidden="true"><div>{[0, 1].map((k) => <span key={k}>{[...site.ribbon, ...site.ribbon, ...site.ribbon].map((w, i) => <b key={i}>{w}<svg viewBox="0 0 20 20"><path d="M10 0c1 7 3 9 10 10-7 1-9 3-10 10-1-7-3-9-10-10 7-1 9-3 10-10Z" fill="currentColor" /></svg></b>)}</span>)}</div></div>}
      {site.sections.filter((s) => s.on).map((s) => <Fragment key={s.id}>{sections[s.id]}</Fragment>)}
      <div className="grow"><section id="close" className="close" data-scrub="enter">
        <Image src={site.close.image} alt="" fill sizes="100vw" />
        <div className="wrap"><h2><Words>{offer ? site.close.title : site.close.returnTitle}</Words></h2><p>{offer ? site.close.text : site.close.returnText}</p><Link className="btn light" href="/book">{site.close.button}</Link></div>
      </section></div>
      <Footer s={settings} />
      {offer && (preview || (site.offer.on && !user)) && <Offer offer={site.offer} preview={preview} />}
    </>
  );
}

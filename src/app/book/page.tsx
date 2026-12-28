import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BookFlow } from "@/components/BookFlow";
import { currentUser } from "@/lib/auth";
import { getServices, getSettings, isNewClient } from "@/lib/booking";

export const metadata: Metadata = { title: "Book a visit" };
export default async function Page({ searchParams }: { searchParams: Promise<{ service?: string; day?: string }> }) {
  const [{ service, day }, user, services, s] = await Promise.all([searchParams, currentUser(), getServices(), getSettings()]);
  if (user?.role === "studio") redirect("/admin");
  return <BookFlow services={services} first={(service ?? "").split(",").filter((id) => services.some((x) => x.id === id))} user={user && { name: user.name, design: user.design }} isNew={user ? await isNewClient(user) : true} percent={s.newClientPercent} horizon={s.horizonDays} day={/^\d{4}-\d\d-\d\d$/.test(day ?? "") ? day : undefined} />;
}

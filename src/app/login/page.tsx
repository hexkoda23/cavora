import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { AuthPage, safeNext } from "@/components/AuthPage";
import { currentUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Welcome back" };
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next), user = await currentUser();
  if (user) redirect(next ?? (user.role === "studio" ? "/admin" : "/account"));
  return <AuthPage title="Welcome back" text="Sign in to see your visits, reminders and saved lash design."><AuthForm mode="login" next={next} /></AuthPage>;
}

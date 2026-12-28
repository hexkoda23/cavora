import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { AuthPage, safeNext } from "@/components/AuthPage";
import { currentUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Create your account" };
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next), user = await currentUser();
  if (user) redirect(next ?? (user.role === "studio" ? "/admin" : "/account"));
  return <AuthPage title="Create your account" text="New clients get their first visit offer automatically when they book."><AuthForm mode="signup" next={next} /></AuthPage>;
}

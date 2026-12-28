import type { Metadata } from "next";
import { AuthForm } from "@/components/AuthForm";
import { AuthPage } from "@/components/AuthPage";
export const metadata: Metadata = { title: "Choose a new password", referrer: "no-referrer" };
export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  return <AuthPage title="Choose a new password" text="You will be signed in straight after."><AuthForm mode="reset" token={(await searchParams).token ?? ""} /></AuthPage>;
}

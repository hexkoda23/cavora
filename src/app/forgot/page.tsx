import type { Metadata } from "next";
import { AuthForm } from "@/components/AuthForm";
import { AuthPage } from "@/components/AuthPage";
export const metadata: Metadata = { title: "Reset your password" };
export default function Page() { return <AuthPage title="Reset your password" text="We will email you a link to choose a new one."><AuthForm mode="forgot" /></AuthPage>; }

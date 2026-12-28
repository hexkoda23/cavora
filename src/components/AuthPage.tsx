import Image from "next/image";
export function AuthPage({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return <section className="auth"><Image src="/brand/cover.jpg" alt="" width={1800} height={1800} priority sizes="50vw" /><div><h1>{title}</h1><p>{text}</p>{children}</div></section>;
}
/** Only paths on this site are followed after signing in. */
export const safeNext = (v?: string | string[]) => (typeof v === "string" && /^\/(?![/\\])/.test(v) ? v : undefined);

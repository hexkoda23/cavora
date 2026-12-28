"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
/** Lets the admin editor refresh this page and scroll it to the part being edited. */
export function PreviewBridge() {
  const router = useRouter();
  useEffect(() => {
    document.documentElement.classList.add("opened", "seen");
    const hear = (e: MessageEvent) => {
      if (e.origin !== location.origin) return;
      if (e.data?.cavora === "refresh") router.refresh();
      // scrollIntoView would also move the editor around this preview.
      const el = e.data?.cavora === "show" && e.data.id !== "offer" ? document.getElementById(e.data.id) : null;
      if (el) scrollTo({ top: e.data.id === "hero" ? 0 : el.getBoundingClientRect().top + scrollY - (e.data.id === "ribbon" ? 300 : 0), behavior: "smooth" });
    };
    const stay = (e: MouseEvent) => { const a = (e.target as Element).closest?.("a"); if (a && !a.getAttribute("href")?.includes("#")) { e.preventDefault(); e.stopPropagation(); } };
    addEventListener("message", hear); document.addEventListener("click", stay, true); parent.postMessage({ cavora: "ready" }, location.origin);
    return () => { removeEventListener("message", hear); document.removeEventListener("click", stay, true); };
  }, [router]);
  return null;
}

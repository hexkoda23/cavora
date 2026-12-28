import { LOGO } from "./logo-paths";

export function Mark({ className }: { className?: string }) {
  return <svg className={className} viewBox={`0 0 ${LOGO.mark.w} ${LOGO.mark.h}`} aria-hidden="true"><path fill="currentColor" fillRule="evenodd" d={LOGO.mark.d} /></svg>;
}
export function Wordmark({ className }: { className?: string }) {
  return <svg className={className} viewBox={`0 0 ${LOGO.type.w} ${LOGO.type.h}`} role="img" aria-label="Cavora"><path fill="currentColor" fillRule="evenodd" d={LOGO.type.d} /></svg>;
}

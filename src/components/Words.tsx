/** Splits a heading into words that can rise into place. Reads as normal text. */
export function Words({ children }: { children: string }) {
  return <span className="words" data-words>{children.split(" ").map((w, i) => <span key={i}><span style={{ "--i": i } as React.CSSProperties}>{w}</span>{" "}</span>)}</span>;
}

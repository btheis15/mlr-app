import type { ReactNode } from "react";

/**
 * Message/post text with @mentions highlighted and web links tappable. Shared by
 * every chat room, the Family Feed's posts and its comments, so a tag or a link
 * reads the same everywhere. `onColor` is for white-on-green chat bubbles, where
 * the usual green highlight would be invisible.
 */
export function LinkedText({
  text,
  mentions = [],
  members = [],
  onColor = false,
}: {
  text: string;
  mentions?: string[];
  members?: { id: string; name: string }[];
  onColor?: boolean;
}) {
  const names = mentions
    .map((id) => members.find((m) => m.id === id)?.name)
    .filter((n): n is string => !!n)
    .sort((a, b) => b.length - a.length) // longest first, so "@Mary Beth" isn't cut at "@Mary"
    .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const re = new RegExp(`(https?://[^\\s<]+|www\\.[^\\s<]+)${names.length ? `|@(?:${names.join("|")})` : ""}`, "gi");
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    // Punctuation that ends the sentence isn't part of the link.
    const hit = m[1] ? m[0].replace(/[.,!?;:'")\]]+$/, "") : m[0];
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(
      m[1] ? (
        <a
          key={m.index}
          href={/^https?:/i.test(hit) ? hit : `https://${hit}`}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className={`underline underline-offset-2 ${onColor ? "" : "text-lake"}`}
        >
          {hit}
        </a>
      ) : (
        <span key={m.index} className={`font-semibold ${onColor ? "" : "text-primary"}`}>
          {hit}
        </span>
      ),
    );
    last = m.index + hit.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return <>{out}</>;
}

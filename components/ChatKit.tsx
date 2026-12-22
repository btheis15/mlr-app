"use client";

import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Avatar } from "@/components/Avatar";
import { Icon, type IconName } from "@/components/Icon";
import { LinkedText } from "@/components/LinkedText";
import { ModalPortal } from "@/components/ModalPortal";
import { StickerArt } from "@/components/Stickers";
import { TypingIndicator } from "@/components/TypingIndicator";
import { formatChatStamp, formatClock } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { photoUrls } from "@/lib/media";
import { mediaSrc } from "@/lib/mediaToken";
import { reactionCounts } from "@/lib/reactions";

// The look and feel of every chat room (committee, house and event), modeled on
// iOS Messages: runs of bubbles with one tail, centered time marks, reactions
// pinned to the bubble's corner, and a press-and-hold menu. The rooms own their
// data; everything visual lives here so the three can't drift apart.

const REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🎉"];

export interface ChatMember {
  id: string;
  name: string;
  avatarUrl?: string | null;
}
export interface ChatMedia {
  url: string; // mini URL (or, for old messages, a Tenor URL / sticker id)
  type: "image" | "video" | "sticker" | "gif" | "file";
  width?: number | null;
  height?: number | null;
  name?: string | null; // original filename, for "file" attachments
}
export interface ChatMsg {
  id: string;
  authorId: string;
  author: string;
  authorAvatar?: string | null;
  text?: string;
  ts: string;
  editedAt?: string | null;
  deletedAt?: string | null;
  replyToId?: string | null;
  media: ChatMedia[];
  reactions: { userId: string; emoji: string }[];
  mentions: string[]; // user ids
}

export function replyPreview(m: ChatMsg): string {
  if (m.deletedAt) return "Message deleted";
  if (m.text) return m.text;
  const t = m.media[0]?.type;
  if (!t) return "Message";
  return t === "sticker" ? "Sticker" : t === "gif" ? "GIF" : t === "file" ? "📄 File" : t === "video" ? "🎬 Video" : "📷 Photo";
}

// ── Timeline layout ──────────────────────────────────────────────────────────

const RUN_GAP_MS = 5 * 60_000; // same person within this = one run of bubbles
const STAMP_GAP_MS = 45 * 60_000; // a pause this long gets its own time mark

/** Where the time marks go, and where each run of bubbles starts and ends.
 *  `authorId` null = not a message (a poll card), which always breaks a run. */
export function layoutTimeline<T>(
  items: T[],
  info: (item: T) => { ts: string; authorId: string | null },
): { item: T; stamp: string | null; first: boolean; last: boolean }[] {
  const rows = items.map((item, i) => {
    const cur = info(item);
    const prev = i > 0 ? info(items[i - 1]) : null;
    const t = new Date(cur.ts);
    const gap = prev ? t.getTime() - new Date(prev.ts).getTime() : Infinity;
    const newDay = !prev || t.toDateString() !== new Date(prev.ts).toDateString();
    const stamp = newDay || gap > STAMP_GAP_MS ? cur.ts : null;
    const first = !!stamp || !cur.authorId || prev?.authorId !== cur.authorId || gap > RUN_GAP_MS;
    return { item, stamp, first, last: true };
  });
  for (let i = 0; i < rows.length - 1; i++) rows[i].last = rows[i + 1].first;
  return rows;
}

export function ChatStamp({ ts }: { ts: string }) {
  const { day, time } = formatChatStamp(ts);
  return (
    <p className="pb-2 pt-4 text-center text-[0.7rem] text-faint">
      <span className="font-semibold">{day}</span>
      {` ${time}`}
    </p>
  );
}

// ── A bubble ─────────────────────────────────────────────────────────────────

/** One to three emoji and nothing else: shown large, with no bubble. */
const isBigEmoji = (text?: string) =>
  !!text && /^(?:\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier}|\u200D\p{Extended_Pictographic})*\s*){1,3}$/u.test(text.trim());

function Tail({ mine }: { mine: boolean }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 16 18"
      className={`absolute bottom-0 h-[18px] w-4 ${mine ? "-right-[5px] text-primary" : "-left-[5px] -scale-x-100 text-bubble"}`}
      fill="currentColor"
    >
      <path d="M11 3c0 8 1.5 12.5 5 14.6C11.5 18.6 7 17.2 3 14L0 13V3z" />
    </svg>
  );
}

function BubbleBody({
  m,
  mine,
  tail,
  members,
  onOpenPhoto,
}: {
  m: ChatMsg;
  mine: boolean;
  tail: boolean;
  members: ChatMember[];
  onOpenPhoto?: (url: string, photos: string[]) => void;
}) {
  const photos = m.media.filter((x) => x.type === "image");
  const others = m.media.filter((x) => x.type !== "image");
  const big = isBigEmoji(m.text) && m.media.length === 0;
  return (
    <div className={`flex flex-col gap-0.5 ${mine ? "items-end" : "items-start"}`}>
      {photos.length > 0 && (
        <div className={photos.length > 1 ? "grid w-64 max-w-full grid-cols-2 gap-0.5 overflow-hidden rounded-[1.15rem]" : "max-w-full"}>
          {photos.map((p, i) => (
            <button
              key={i}
              type="button"
              onClick={() => onOpenPhoto?.(p.url, photoUrls(m.media))}
              aria-label="View full photo"
              className={`block ${photos.length % 2 === 1 && photos.length > 1 && i === 0 ? "col-span-2" : ""}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={mediaSrc(p.url)}
                alt=""
                draggable={false}
                className={
                  photos.length === 1
                    ? "max-h-80 min-h-16 min-w-16 max-w-full rounded-[1.15rem] bg-bubble object-cover"
                    : `w-full bg-bubble object-cover ${photos.length % 2 === 1 && i === 0 ? "aspect-[2/1]" : "aspect-square"}`
                }
              />
            </button>
          ))}
        </div>
      )}
      {others.map((md, i) =>
        md.type === "sticker" ? (
          <StickerArt key={i} id={md.url} size={128} />
        ) : md.type === "gif" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={i} src={mediaSrc(md.url)} alt="GIF" className="max-h-56 max-w-full rounded-[1.15rem]" />
        ) : md.type === "video" ? (
          <video key={i} src={mediaSrc(md.url)} controls playsInline className="max-h-80 max-w-full rounded-[1.15rem] bg-black" />
        ) : (
          <a
            key={i}
            href={mediaSrc(md.url)}
            target="_blank"
            rel="noopener noreferrer"
            download={md.name ?? undefined}
            className="flex max-w-full items-center gap-2.5 rounded-[1.15rem] bg-bubble px-3 py-2.5 text-foreground"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-card text-primary">
              <Icon name="file" size={20} />
            </span>
            <span className="min-w-0 truncate text-sm font-medium">{md.name || "File"}</span>
          </a>
        ),
      )}
      {m.text &&
        (big ? (
          <p className="px-1 text-5xl leading-tight">{m.text}</p>
        ) : (
          <div className={`relative max-w-full rounded-[1.15rem] px-3.5 py-2 ${mine ? "bg-primary text-white" : "bg-bubble text-foreground"}`}>
            {tail && <Tail mine={mine} />}
            <p className="relative whitespace-pre-wrap break-words text-[0.97rem] leading-snug [overflow-wrap:anywhere]">
              <LinkedText text={m.text} mentions={m.mentions} members={members} onColor={mine} />
            </p>
          </div>
        ))}
    </div>
  );
}

// ── A message row ────────────────────────────────────────────────────────────

/** One message: bubble, media, reactions. Press and hold (or right-click) for
 *  the menu, swipe right to reply, tap for the exact time. */
export function ChatRow({
  domId, m, mine, first, last, uid, reply, members, flash = false, canRespond = true, canEdit = false, canDelete = false,
  onReact, onReply, onEdit, onDelete, onOpenMember, onOpenPhoto, onJumpToReply,
}: {
  /** The element id deep links scroll to. */
  domId: string;
  m: ChatMsg;
  mine: boolean;
  /** First / last bubble in this person's run. */
  first: boolean;
  last: boolean;
  uid: string | null;
  reply?: ChatMsg;
  members: ChatMember[];
  flash?: boolean;
  /** May this viewer react and reply here? */
  canRespond?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  onReact: (emoji: string) => void;
  onReply: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  onOpenMember?: (m: ChatMember) => void;
  onOpenPhoto: (url: string, photos: string[]) => void;
  onJumpToReply: (id: string) => void;
}) {
  const [dx, setDx] = useState(0);
  const [showTime, setShowTime] = useState(false);
  const [showReactors, setShowReactors] = useState(false);
  const [menuAt, setMenuAt] = useState<DOMRect | null>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const drag = useRef({ x0: 0, y0: 0, active: false, swiping: false });
  const press = useRef<ReturnType<typeof setTimeout> | null>(null);
  // A hold or a swipe ends in a click we must not also treat as a tap (which
  // would open the photo or link under the finger).
  const swallowClick = useRef(false);

  const clearPress = () => {
    if (press.current) clearTimeout(press.current);
    press.current = null;
  };
  useEffect(() => clearPress, []);

  const pending = m.id.startsWith("temp-");
  const canMenu = !m.deletedAt && !pending;
  const openMenu = () => {
    clearPress();
    if (!canMenu || !bubbleRef.current) return;
    haptic("medium");
    setMenuAt(bubbleRef.current.getBoundingClientRect());
  };

  const onDown = (e: React.PointerEvent) => {
    swallowClick.current = false;
    if (e.button !== 0) return;
    drag.current = { x0: e.clientX, y0: e.clientY, active: true, swiping: false };
    clearPress();
    press.current = setTimeout(() => {
      swallowClick.current = true;
      drag.current.active = false;
      openMenu();
    }, 420);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current.active) return;
    const ddx = e.clientX - drag.current.x0;
    const ddy = e.clientY - drag.current.y0;
    if (Math.abs(ddx) > 8 || Math.abs(ddy) > 8) clearPress();
    if (canRespond && canMenu && e.pointerType !== "mouse" && ddx > 8 && ddx > Math.abs(ddy)) {
      drag.current.swiping = true;
      setDx(Math.min(72, ddx));
    }
  };
  const onUp = () => {
    clearPress();
    if (drag.current.swiping) {
      swallowClick.current = true;
      if (dx > 48) {
        haptic("light");
        onReply();
      }
    }
    drag.current.active = false;
    drag.current.swiping = false;
    setDx(0);
  };

  const counts = reactionCounts(m.reactions);
  const mineEmoji = m.reactions.find((r) => r.userId === uid)?.emoji ?? null;
  const who = (id: string) => (id === uid ? "You" : members.find((x) => x.id === id)?.name || "Member");

  return (
    <div id={domId} className={`flex items-end ${mine ? "justify-end" : "justify-start"} ${first ? "mt-2.5" : "mt-0.5"}`}>
      {!mine && (
        <div className="mr-2 w-[30px] shrink-0">
          {last && (
            <button
              type="button"
              onClick={() => onOpenMember?.({ id: m.authorId, name: m.author, avatarUrl: m.authorAvatar })}
              aria-label={m.author}
              className="press block"
            >
              <Avatar name={m.author} url={m.authorAvatar} size={30} tint={m.authorId} />
            </button>
          )}
        </div>
      )}

      <div className={`group relative flex min-w-0 max-w-[78%] flex-col ${mine ? "items-end" : "items-start"}`}>
        {!mine && first && <p className="mb-0.5 ml-3.5 max-w-full truncate text-xs text-faint">{m.author}</p>}

        {reply && !m.deletedAt && (
          <button
            type="button"
            onClick={() => onJumpToReply(reply.id)}
            className="press mb-0.5 max-w-full rounded-[1rem] px-3 py-1.5 text-left text-xs ring-1 ring-inset ring-border"
          >
            <span className="block truncate font-semibold text-muted">{reply.authorId === uid ? "You" : reply.author}</span>
            <span className="line-clamp-2 text-faint [overflow-wrap:anywhere]">{replyPreview(reply)}</span>
          </button>
        )}

        {m.deletedAt ? (
          <p className={`rounded-[1.15rem] px-3.5 py-2 text-sm italic text-faint ring-1 ring-inset ${flash ? "ring-2 ring-primary" : "ring-border"}`}>
            Message deleted
          </p>
        ) : (
          <div
            ref={bubbleRef}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            onClickCapture={(e) => {
              if (!swallowClick.current) return;
              swallowClick.current = false;
              e.preventDefault();
              e.stopPropagation();
            }}
            onClick={(e) => {
              if (!(e.target as HTMLElement).closest("a,button,video")) setShowTime((s) => !s);
            }}
            onContextMenu={(e) => {
              if (!canMenu) return;
              e.preventDefault();
              if (!menuAt) openMenu();
            }}
            className={`relative max-w-full touch-pan-y rounded-[1.15rem] [-webkit-touch-callout:none] [@media(pointer:coarse)]:select-none ${counts.length ? "mt-3" : ""} ${
              flash ? "ring-2 ring-primary ring-offset-2 ring-offset-card" : ""
            } ${menuAt ? "invisible" : ""} ${pending ? "opacity-70" : ""}`}
            style={{
              transform: dx ? `translateX(${dx}px)` : undefined,
              transition: dx ? "none" : "transform 220ms var(--ease-ios), opacity 200ms",
            }}
          >
            {dx > 12 && (
              <span
                aria-hidden
                className={`absolute -left-9 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full ${dx > 48 ? "bg-primary text-white" : "bg-bubble text-muted"}`}
              >
                <Icon name="reply" size={16} />
              </span>
            )}
            <BubbleBody m={m} mine={mine} tail={last} members={members} onOpenPhoto={onOpenPhoto} />
            {counts.length > 0 && (
              <button
                type="button"
                onClick={() => setShowReactors((s) => !s)}
                aria-expanded={showReactors}
                aria-label={`See who reacted: ${counts.map(([e, c]) => `${e} ${c}`).join(", ")}`}
                className={`press absolute -top-3.5 z-10 flex h-6 items-center gap-0.5 whitespace-nowrap rounded-full px-1.5 text-sm leading-none ring-2 ring-card before:absolute before:-inset-2 before:content-[''] ${
                  mine ? "-left-3" : "-right-3"
                } ${mineEmoji ? "bg-mint" : "bg-bubble"}`}
              >
                {counts.slice(0, 3).map(([e]) => (
                  <span key={e}>{e}</span>
                ))}
                {m.reactions.length > 1 && <span className="pl-0.5 text-[0.7rem] font-semibold text-muted">{m.reactions.length}</span>}
              </button>
            )}
          </div>
        )}

        {/* Keyboard and mouse route to the same menu as press-and-hold. */}
        {canMenu && (
          <button
            type="button"
            onClick={openMenu}
            aria-label={`Options for message from ${mine ? "you" : m.author}`}
            className={`absolute bottom-0 flex h-8 w-8 items-center justify-center rounded-full text-faint opacity-0 focus-visible:opacity-100 [@media(hover:none)]:pointer-events-none [@media(hover:hover)]:group-hover:opacity-100 ${
              mine ? "right-full mr-2" : "left-full ml-2"
            }`}
          >
            <Icon name="more" size={18} />
          </button>
        )}

        {showReactors && counts.length > 0 && (
          <p className="mt-1 px-3 text-xs text-muted">
            {counts
              .map(([e]) => `${e} ${m.reactions.filter((r) => r.emoji === e).map((r) => who(r.userId)).join(", ")}`)
              .join("   ")}
          </p>
        )}
        {(pending || showTime || (m.editedAt && !m.deletedAt)) && (
          <p className="mt-0.5 px-3 text-[0.7rem] text-faint">
            {pending
              ? "Sending…"
              : [showTime ? formatClock(m.ts) : null, m.editedAt ? "Edited" : null].filter(Boolean).join(" · ")}
          </p>
        )}
      </div>

      {menuAt && (
        <MessageMenu
          at={menuAt}
          mine={mine}
          mineEmoji={mineEmoji}
          time={formatClock(m.ts)}
          onReact={canRespond ? onReact : undefined}
          actions={[
            ...(canRespond ? [{ icon: "reply" as const, label: "Reply", run: onReply }] : []),
            ...(m.text
              ? [{ icon: "copy" as const, label: "Copy", run: () => void navigator.clipboard?.writeText(m.text ?? "").catch(() => {}) }]
              : []),
            ...(canEdit && onEdit ? [{ icon: "edit" as const, label: "Edit", run: onEdit }] : []),
            ...(canDelete && onDelete ? [{ icon: "trash" as const, label: "Delete", run: onDelete, danger: true }] : []),
          ]}
          onClose={() => setMenuAt(null)}
        >
          <BubbleBody m={m} mine={mine} tail={last} members={members} />
        </MessageMenu>
      )}
    </div>
  );
}

/** The press-and-hold menu: the room dims, the bubble stays lit where it was,
 *  reactions float above it and the actions list sits below. */
function MessageMenu({
  at,
  mine,
  mineEmoji,
  time,
  actions,
  onReact,
  onClose,
  children,
}: {
  at: DOMRect;
  mine: boolean;
  mineEmoji: string | null;
  time: string;
  actions: { icon: IconName; label: string; run: () => void; danger?: boolean }[];
  onReact?: (emoji: string) => void;
  onClose: () => void;
  children: ReactNode;
}) {
  // The finger that opened this is still down, so its release lands here as a
  // click. Only a press that STARTED on the backdrop may close it.
  const armed = useRef(false);
  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    // The portal mounts a tick later than this component.
    const t = setTimeout(() => panel.current?.focus({ preventScroll: true }), 0);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    const close = () => closeRef.current();
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", close);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", close);
      if (prev && prev.tagName !== "TEXTAREA") prev.focus?.({ preventScroll: true });
    };
  }, []);

  const ROW = 46;
  const barH = onReact ? 60 : 0;
  const menuH = actions.length * ROW + 30;
  const vv = window.visualViewport;
  const top0 = vv?.offsetTop ?? 0;
  const minTop = top0 + 56 + barH;
  const maxBottom = top0 + (vv?.height ?? window.innerHeight) - 24 - menuH;
  const height = Math.min(at.height, Math.max(48, maxBottom - minTop));
  const top = Math.max(minTop, Math.min(at.top, maxBottom - height));
  const side = mine ? { right: window.innerWidth - at.right } : { left: at.left };
  const pop = {
    initial: { opacity: 0, scale: 0.7 },
    animate: { opacity: 1, scale: 1 },
    transition: { type: "spring", stiffness: 520, damping: 32 },
  } as const;

  return (
    <ModalPortal>
      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Message options"
        className="scrim-in fixed inset-0 z-[60] bg-foreground/25 outline-none backdrop-blur-md"
        onPointerDown={(e) => {
          armed.current = e.target === e.currentTarget;
        }}
        onClick={(e) => {
          if (armed.current && e.target === e.currentTarget) onClose();
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        {onReact && (
          <motion.div
            {...pop}
            className="absolute flex rounded-full bg-card p-1 shadow-xl"
            style={{ ...side, top: top - barH, transformOrigin: mine ? "bottom right" : "bottom left" }}
          >
            {REACTIONS.map((e) => (
              <button
                key={e}
                type="button"
                onClick={() => {
                  onClose();
                  onReact(e);
                }}
                aria-label={mineEmoji === e ? `Remove your ${e}` : `React ${e}`}
                aria-pressed={mineEmoji === e}
                className={`press flex h-11 w-11 items-center justify-center rounded-full text-2xl ${mineEmoji === e ? "bg-primary/20" : ""}`}
              >
                {e}
              </button>
            ))}
          </motion.div>
        )}
        <div
          aria-hidden
          inert
          className={`pointer-events-none absolute ${height < at.height ? "overflow-hidden rounded-[1.15rem]" : ""}`}
          style={{ left: at.left, width: at.width, top, height }}
        >
          {children}
        </div>
        <motion.div
          {...pop}
          className="absolute w-56 overflow-hidden rounded-2xl bg-card shadow-xl"
          style={{ ...side, top: top + height + 8, transformOrigin: mine ? "top right" : "top left" }}
        >
          <p className="px-4 pb-1 pt-2 text-[0.7rem] text-faint">{time}</p>
          {actions.map((a) => (
            <button
              key={a.label}
              type="button"
              onClick={() => {
                onClose();
                a.run();
              }}
              style={{ height: ROW }}
              className={`flex w-full items-center justify-between border-t border-border px-4 text-left text-[0.97rem] active:bg-foreground/5 ${a.danger ? "text-red-600" : ""}`}
            >
              {a.label}
              <Icon name={a.icon} size={19} />
            </button>
          ))}
        </motion.div>
      </div>
    </ModalPortal>
  );
}

// ── The composer ─────────────────────────────────────────────────────────────

export function ChatComposer({
  text, onText, onSend, canSend, sending, placeholder = "Message", textareaRef, fileRef, onPick, onPaste,
  pending, onRemovePending, reply = null, editing = null, onCancelContext, mentionCandidates = [], onMention,
  typers = [], status = null, onPoll, safeBottom = false,
}: {
  text: string;
  onText: (v: string) => void;
  onSend: () => void;
  canSend: boolean;
  sending: boolean;
  placeholder?: string;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  fileRef: RefObject<HTMLInputElement | null>;
  onPick: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onPaste?: (e: React.ClipboardEvent) => void;
  pending: { url: string; type: ChatMedia["type"]; name?: string }[];
  onRemovePending: (i: number) => void;
  /** The message being answered (`name` is who wrote it) or edited. */
  reply?: { name: string; preview: string } | null;
  editing?: { preview: string } | null;
  onCancelContext: () => void;
  mentionCandidates?: ChatMember[];
  onMention?: (m: ChatMember) => void;
  typers?: string[];
  status?: string | null;
  /** Only the standalone chat route, which has no room menu to hold it. */
  onPoll?: () => void;
  safeBottom?: boolean;
}) {
  // Grow with what's typed, one line up to a cap, and snap back after sending.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [text, textareaRef]);

  const context = editing
    ? { icon: "edit" as const, title: "Editing message", preview: editing.preview }
    : reply
      ? { icon: "reply" as const, title: `Replying to ${reply.name}`, preview: reply.preview }
      : null;

  return (
    <div className="shrink-0 border-t border-border/70 bg-card" style={safeBottom ? { paddingBottom: "env(safe-area-inset-bottom)" } : undefined}>
      <TypingIndicator names={typers} />
      {status && <p role="alert" className="px-4 pt-2 text-center text-xs font-medium text-accent">{status}</p>}

      {mentionCandidates.length > 0 && (
        <div className="max-h-52 overflow-y-auto border-b border-border px-2 py-1">
          {mentionCandidates.map((m) => (
            <button key={m.id} type="button" onClick={() => onMention?.(m)} className="press flex min-h-11 w-full items-center gap-2.5 rounded-xl px-2 text-left text-sm">
              <Avatar name={m.name} url={m.avatarUrl} size={30} tint={m.id} />
              <span className="font-medium">{m.name}</span>
            </button>
          ))}
        </div>
      )}

      {context && (
        <div className="flex items-center gap-2.5 pl-4 pr-1 pt-1.5 text-xs">
          <Icon name={context.icon} size={18} className="shrink-0 text-primary" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-primary">{context.title}</p>
            <p className="truncate text-muted">{context.preview}</p>
          </div>
          <button type="button" onClick={onCancelContext} aria-label={editing ? "Cancel edit" : "Cancel reply"} className="press flex h-11 w-11 shrink-0 items-center justify-center text-faint">
            <Icon name="close" size={18} />
          </button>
        </div>
      )}

      {/* ── The attach button ───────────────────────────────────────────────
          ⚠️ ONE "+" that opens the picker DIRECTLY: its onClick is nothing but
          `fileRef.current?.click()`, and the input is a plain, always-mounted
          sibling. Never reach a file input from inside a popup or menu: in an
          installed iOS PWA that silently delivers nothing (see CLAUDE.md, "Quick
          polls in chat"). The input is unfiltered (no `accept`), so iOS's own
          sheet offers Photo Library / Camera / Files. */}
      <div className="flex items-end gap-2 px-2.5 py-2">
        {!editing && (
          <>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              aria-label="Attach a photo, video, or file"
              className="press relative mb-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-bubble text-muted before:absolute before:-inset-1 before:content-['']"
            >
              <Icon name="plus" size={20} strokeWidth={2.2} />
            </button>
            <input ref={fileRef} type="file" multiple onChange={onPick} className="hidden" />
            {onPoll && (
              <button type="button" onClick={onPoll} aria-label="Create a poll" className="press mb-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-bubble text-base leading-none">
                🗳️
              </button>
            )}
          </>
        )}
        <div className="min-w-0 flex-1 rounded-[1.25rem] bg-card ring-1 ring-foreground/20 focus-within:ring-foreground/35">
          {pending.length > 0 && (
            <div className="flex gap-2 overflow-x-auto p-2 pb-0">
              {pending.map((p, i) => (
                <div key={p.url} className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-bubble">
                  {p.type === "video" ? (
                    <video src={mediaSrc(p.url)} className="h-full w-full object-cover" muted playsInline />
                  ) : p.type === "image" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={mediaSrc(p.url)} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-1 px-1.5 text-muted">
                      <Icon name="file" size={24} />
                      <span className="w-full truncate text-center text-[0.65rem]">{p.name}</span>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => onRemovePending(i)}
                    aria-label="Remove"
                    className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white before:absolute before:-inset-2 before:content-['']"
                  >
                    <Icon name="close" size={13} strokeWidth={3} />
                  </button>
                </div>
              ))}
            </div>
          )}
          <div className="flex items-end">
            {/* text-base (≥16px) is required: iOS Safari zooms the page when you
                tap into anything smaller. Enter adds a line (too easy to send by
                accident otherwise); ⌘/Ctrl+Enter sends. */}
            <textarea
              ref={textareaRef}
              value={text}
              onChange={(e) => onText(e.target.value)}
              onPaste={onPaste}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  onSend();
                }
              }}
              aria-label={editing ? "Edit message" : "Message"}
              placeholder={editing ? "Edit message" : placeholder}
              rows={1}
              enterKeyHint="enter"
              className="min-h-10 min-w-0 flex-1 resize-none overflow-y-auto bg-transparent py-2 pl-3.5 pr-1 text-base leading-snug outline-none placeholder:text-faint"
            />
            <button
              type="button"
              // Keep the keyboard up, like Messages: don't let the button take focus.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                haptic("light");
                onSend();
              }}
              disabled={!canSend}
              aria-label={editing ? "Save edit" : "Send"}
              className={`press relative m-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-white transition-[opacity,transform] before:absolute before:-inset-1.5 before:content-[''] ${
                canSend || sending ? "" : "scale-75 opacity-0"
              }`}
            >
              {sending ? (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              ) : (
                <Icon name={editing ? "check" : "send"} size={18} strokeWidth={2.6} />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Around the messages ──────────────────────────────────────────────────────

/** The bar at the top of an open room: back, who it is, and the room menu. */
export function ChatHeader({
  emoji,
  title,
  subtitle,
  backLabel,
  backHref,
  onBack,
  onMenu,
}: {
  emoji?: string | null;
  title: string;
  subtitle?: string | null;
  /** Where Back goes, for screen readers: "Feed", "House", "Committee". */
  backLabel: string;
  backHref?: string;
  onBack?: () => void;
  /** Opens the members sheet; also reached by tapping the title. */
  onMenu?: () => void;
}) {
  const side = "press flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-primary";
  const back = <Icon name="back" size={26} strokeWidth={2.4} />;
  const who = (
    <>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-bubble text-lg leading-none">{emoji || "💬"}</span>
      <span className="min-w-0 text-left">
        <span className="block truncate text-[0.97rem] font-semibold leading-tight">{title}</span>
        {subtitle && <span className="block truncate text-xs text-faint">{subtitle}</span>}
      </span>
    </>
  );
  return (
    // The header owns the top inset for every room. --band-h matters: in the installed
    // app .ios-top-band (globals.css) paints OVER the top of a chat, so without it the
    // header is clipped. Same background as the band, so the two read as one bar.
    <header
      className="flex shrink-0 items-center gap-1 border-b border-border bg-background px-1.5 pb-2"
      style={{ paddingTop: "calc(var(--safe-top) + var(--band-h) + 0.375rem)" }}
    >
      {backHref ? (
        <Link href={backHref} aria-label={`Back to ${backLabel}`} className={side}>{back}</Link>
      ) : (
        <button type="button" onClick={onBack} aria-label={`Back to ${backLabel}`} className={side}>{back}</button>
      )}
      {onMenu ? (
        <button type="button" onClick={onMenu} aria-label={`${title}: members and options`} className="press flex min-w-0 flex-1 items-center gap-2.5">
          {who}
        </button>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-2.5">{who}</div>
      )}
      {onMenu && (
        <button type="button" onClick={onMenu} aria-label="Members and options" className={side}>
          <Icon name="more" size={24} />
        </button>
      )}
    </header>
  );
}

/** Full-screen room for the standalone chat routes (the Feed tab brings its own).
 *  iOS Safari ignores `interactive-widget`, so the keyboard would cover a fixed
 *  composer; size the shell to the visible area instead. */
export function ChatShell({ children, ...header }: { children: ReactNode; emoji: string; title: string; subtitle?: string; backHref: string; backLabel: string }) {
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const vv = window.visualViewport;
    const el = rootRef.current;
    if (!vv || !el) return;
    const apply = () => {
      el.style.height = `${vv.height}px`;
      el.style.transform = `translateY(${vv.offsetTop}px)`;
    };
    apply();
    vv.addEventListener("resize", apply);
    vv.addEventListener("scroll", apply);
    return () => {
      vv.removeEventListener("resize", apply);
      vv.removeEventListener("scroll", apply);
    };
  }, []);
  return (
    <div ref={rootRef} className="fixed inset-x-0 top-0 z-50 mx-auto flex h-[100dvh] max-w-md flex-col bg-card">
      <ChatHeader {...header} />
      {children}
    </div>
  );
}

/** Keep a room pinned to its newest message while you're at the bottom: photos
 *  finishing loading, the keyboard and a growing composer all move the end. The
 *  scroller's first child must wrap everything in it. */
export function useStickToBottom(scrollRef: RefObject<HTMLDivElement | null>, atBottomRef: RefObject<boolean>, ready: unknown) {
  useEffect(() => {
    const sc = scrollRef.current;
    if (!sc?.firstElementChild || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      if (atBottomRef.current) sc.scrollTop = sc.scrollHeight;
    });
    ro.observe(sc);
    ro.observe(sc.firstElementChild);
    return () => ro.disconnect();
  }, [scrollRef, atBottomRef, ready]);
}

export function JumpToLatest({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="press absolute bottom-3 left-1/2 z-10 flex min-h-10 -translate-x-1/2 items-center gap-1.5 rounded-full bg-card px-4 text-sm font-semibold text-primary shadow-lg ring-1 ring-border"
    >
      <Icon name="down" size={16} strokeWidth={2.6} />
      New messages
    </button>
  );
}

export function EmptyChat({ emoji, title, children }: { emoji: string; title: string; children: ReactNode }) {
  return (
    <div className="mx-auto mt-14 max-w-xs text-center">
      <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-bubble text-3xl">{emoji}</span>
      <p className="mt-3 text-base font-semibold">{title}</p>
      <p className="mt-1 text-sm text-muted">{children}</p>
    </div>
  );
}

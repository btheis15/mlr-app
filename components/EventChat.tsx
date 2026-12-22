"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useIdentity } from "@/components/IdentityProvider";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import {
  ChatComposer,
  ChatHeader,
  ChatRow,
  ChatStamp,
  EmptyChat,
  JumpToLatest,
  layoutTimeline,
  replyPreview,
  useStickToBottom,
  type ChatMedia,
  type ChatMember as Member,
  type ChatMsg as Msg,
} from "@/components/ChatKit";
import { MemberSheet } from "@/components/MemberSheet";
import { Lightbox } from "@/components/Lightbox";
import { prepareImageForUpload, uploadErrorMessage, uploadToMini } from "@/lib/media";
import { toggleReaction } from "@/lib/reactions";
import { useDeepLinkFlash, useUrlParam } from "@/lib/hooks";
import { markEventChatRead } from "@/lib/eventChats";

/**
 * One event's chat room — the people going to a Work Weekend / holiday weekend
 * talking to each other, instead of to the whole Family Feed (migration 0216).
 *
 * Deliberately LEANER than CommitteeChat/HouseChat rather than a third near-copy
 * of them: text, photos/videos/files, replies, tapback reactions, @mentions,
 * optimistic send and realtime. It does NOT carry chat polls, meeting bars,
 * stickers or GIF search — an event room is a short-lived logistics thread, and
 * a third 1,200-line clone of the same component is a maintenance liability.
 * Those can be lifted in later if anyone asks for them.
 *
 * ⚠️ **Access is never decided here.** `is_event_chat_member` (0216) is the only
 * authority, and it has NO app-admin override — so an admin who isn't going
 * genuinely cannot read this, by design. This component resolves membership by
 * asking whether the room appears in the viewer's own list, so it can show a
 * clear lock instead of an unexplained empty thread.
 *
 * ⚠️ **Archived rooms are read-only**, enforced in RLS (the insert policy checks
 * `is_event_chat_archived`), not merely hidden here. A chat archives itself 7
 * days after its event ends.
 */

type Access = "loading" | "member" | "none";

interface Pending {
  file: File;
  url: string;
  type: ChatMedia["type"];
  name?: string;
}

export function EventChat({
  eventId,
  title,
  emoji,
  archived,
  canPost,
  when,
  onBack,
}: {
  eventId: string;
  title: string;
  emoji?: string | null;
  archived: boolean;
  /** RSVP'd going or maybe. A creator/host who hasn't answered can read but not
   *  post (0217) — the composer is replaced by the RSVP prompt below. */
  canPost: boolean;
  when?: string | null;
  onBack: () => void;
}) {
  const { user, effectiveUserId, previewAsId } = useIdentity();
  const uid = effectiveUserId;
  const [access, setAccess] = useState<Access>("loading");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [text, setText] = useState("");
  const [pending, setPending] = useState<Pending[]>([]);
  const [replyTo, setReplyTo] = useState<Msg | null>(null);
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{ url: string; photos: string[] } | null>(null);
  const [memberSheet, setMemberSheet] = useState<Member | null>(null);
  const [showJump, setShowJump] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const atBottomRef = useRef(true);
  const prevLenRef = useRef(0);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const objectUrls = useRef<string[]>([]);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Deep-link (&m=<id>) scroll-to + flash, same as every other room.
  const deepLinkMsg = useUrlParam("m");
  const flashMsgId = useDeepLinkFlash("eventmsg-", deepLinkMsg, messages.length > 0);

  // ⚠️ "View as" is read-only AND content-blind for event chats: an admin
  // previewing a member may confirm they HAVE the room, never read it. FeedView
  // blocks the tap, so reaching this component while previewing means something
  // routed around that — refuse rather than attempt a fetch RLS would deny
  // anyway (the admin isn't a member, so it would just look broken).
  const blockedByPreview = Boolean(previewAsId);

  useEffect(() => () => objectUrls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const load = useCallback(async () => {
    const sb = supabase;
    if (!isSupabaseConfigured || !sb || !uid || blockedByPreview) return;

    // Membership: is this room in my own list? Uses the same predicate the
    // policies do, so it can't disagree with what I can actually read.
    const { data: mine } = await sb.rpc("my_event_chats");
    const inRoom = ((mine ?? []) as { event_id: string }[]).some((r) => r.event_id === eventId);
    if (!inRoom) {
      setAccess("none");
      return;
    }
    setAccess("member");

    const msgRes = await sb
      .from("event_chat_messages")
      .select("id, author_id, text, reply_to_id, created_at, edited_at, deleted_at")
      .eq("event_id", eventId)
      .order("created_at", { ascending: true });
    const rows = (msgRes.data ?? []) as {
      id: string; author_id: string; text: string | null; reply_to_id: string | null;
      created_at: string; edited_at: string | null; deleted_at: string | null;
    }[];
    const ids = rows.map((r) => r.id);

    // Everyone going or maybe — the room's roster and the @mention candidates.
    // ⚠️ event_attendance has THREE FKs to profiles (user_id, sponsor_user_id,
    // added_by — 0196), so the embed MUST name the one it means or PostgREST
    // answers the whole select with PGRST201 "more than one relationship found"
    // and the roster silently comes back empty.
    const [mediaRes, reactRes, mentionRes, roster] = await Promise.all([
      ids.length
        ? sb.from("event_chat_message_media").select("message_id, storage_path, media_type, file_name, position").in("message_id", ids)
        : Promise.resolve({ data: [] }),
      ids.length
        ? sb.from("event_chat_message_reactions").select("message_id, user_id, emoji").in("message_id", ids)
        : Promise.resolve({ data: [] }),
      ids.length
        ? sb.from("event_chat_message_mentions").select("message_id, mentioned_user_id").in("message_id", ids)
        : Promise.resolve({ data: [] }),
      sb
        .from("event_attendance")
        .select("user_id, profiles!event_attendance_user_id_fkey(id, display_name, avatar_url)")
        .eq("event_id", eventId)
        .in("status", ["going", "maybe"])
        .not("user_id", "is", null),
    ]);

    // ⚠️ PostgREST types a named to-one embed as an ARRAY in the generated
    // types even though it yields at most one row, so accept both shapes rather
    // than casting one away and reading undefined at runtime.
    type RosterProfile = { id: string; display_name: string | null; avatar_url: string | null };
    type RosterRow = { user_id: string; profiles: RosterProfile | RosterProfile[] | null };
    const names = new Map<string, string>();
    const avatars = new Map<string, string | null>();
    const people: Member[] = [];
    for (const r of (roster.data ?? []) as unknown as RosterRow[]) {
      const prof = Array.isArray(r.profiles) ? r.profiles[0] : r.profiles;
      if (!prof) continue;
      const name = prof.display_name?.trim() || "Member";
      names.set(prof.id, name);
      avatars.set(prof.id, prof.avatar_url);
      people.push({ id: prof.id, name, avatarUrl: prof.avatar_url });
    }
    people.sort((a, b) => a.name.localeCompare(b.name));
    setMembers(people);

    // An author may have since changed their RSVP and dropped off the roster —
    // their old messages must still show a name, so backfill any missing ones.
    const unknown = Array.from(new Set(rows.map((r) => r.author_id))).filter((id) => !names.has(id));
    if (unknown.length) {
      const { data: extra } = await sb.from("profiles").select("id, display_name, avatar_url").in("id", unknown);
      for (const p of (extra ?? []) as { id: string; display_name: string | null; avatar_url: string | null }[]) {
        names.set(p.id, p.display_name?.trim() || "Member");
        avatars.set(p.id, p.avatar_url);
      }
    }

    const mediaBy: Record<string, ChatMedia[]> = {};
    for (const m of (mediaRes.data ?? []) as { message_id: string; storage_path: string; media_type: string; file_name: string | null }[]) {
      (mediaBy[m.message_id] ||= []).push({
        url: m.storage_path,
        type: (["image", "video", "sticker", "gif", "file"].includes(m.media_type) ? m.media_type : "image") as ChatMedia["type"],
        name: m.file_name,
      });
    }
    const reactBy: Record<string, { userId: string; emoji: string }[]> = {};
    for (const r of (reactRes.data ?? []) as { message_id: string; user_id: string; emoji: string }[]) {
      (reactBy[r.message_id] ||= []).push({ userId: r.user_id, emoji: r.emoji });
    }
    const mentionBy: Record<string, string[]> = {};
    for (const m of (mentionRes.data ?? []) as { message_id: string; mentioned_user_id: string }[]) {
      (mentionBy[m.message_id] ||= []).push(m.mentioned_user_id);
    }

    setMessages(
      rows.map((r) => ({
        id: r.id,
        authorId: r.author_id,
        author: names.get(r.author_id) || "Member",
        authorAvatar: avatars.get(r.author_id) ?? null,
        text: r.text || undefined,
        ts: r.created_at,
        editedAt: r.edited_at,
        deletedAt: r.deleted_at,
        replyToId: r.reply_to_id,
        media: mediaBy[r.id] ?? [],
        reactions: reactBy[r.id] ?? [],
        mentions: mentionBy[r.id] ?? [],
      })),
    );
  }, [eventId, uid, blockedByPreview]);

  useEffect(() => {
    void load();
  }, [load]);

  // Realtime — one channel per room, torn down on unmount.
  useEffect(() => {
    const sb = supabase;
    if (!sb || access !== "member") return;
    const ch = sb
      .channel(`event-chat-${eventId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "event_chat_messages", filter: `event_id=eq.${eventId}` }, () => void load())
      .on("postgres_changes", { event: "*", schema: "public", table: "event_chat_message_reactions" }, () => void load())
      .subscribe();
    return () => {
      void sb.removeChannel(ch);
    };
  }, [eventId, access, load]);

  // Mark read on open and whenever new messages land while it's open. Never
  // while previewing — a read receipt is a write on the member's behalf.
  useEffect(() => {
    if (access === "member" && !previewAsId) void markEventChatRead(eventId);
  }, [access, eventId, messages.length, previewAsId]);

  // Open at the newest message (unless a deep link is about to place us), follow
  // new ones only when already at the bottom, and otherwise offer a jump button.
  const toBottom = (smooth: boolean) => {
    const sc = scrollRef.current;
    if (sc) sc.scrollTo({ top: sc.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  };
  useEffect(() => {
    const prev = prevLenRef.current;
    prevLenRef.current = messages.length;
    if (messages.length <= prev) return;
    if (prev === 0) {
      if (deepLinkMsg) atBottomRef.current = false;
      else toBottom(false);
    } else if (atBottomRef.current || messages[messages.length - 1].authorId === uid) toBottom(true);
    else setShowJump(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages.length]);

  useStickToBottom(scrollRef, atBottomRef, access);

  const canSend =
    !archived &&
    canPost &&
    access === "member" &&
    !previewAsId &&
    (text.trim().length > 0 || pending.length > 0) &&
    !sending;

  const mentionIds = useMemo(() => {
    // Resolve "@Name" fragments against the roster — longest name first so
    // "@Mary Beth" isn't matched as "@Mary".
    const found = new Set<string>();
    const byLength = [...members].sort((a, b) => b.name.length - a.name.length);
    for (const m of byLength) if (text.includes(`@${m.name}`)) found.add(m.id);
    return Array.from(found);
  }, [text, members]);

  const pickFiles = (files: FileList | null) => {
    if (!files?.length) return;
    const next: Pending[] = [];
    for (const f of Array.from(files)) {
      const url = URL.createObjectURL(f);
      objectUrls.current.push(url);
      const type: ChatMedia["type"] = f.type.startsWith("image/") ? "image" : f.type.startsWith("video/") ? "video" : "file";
      next.push({ file: f, url, type, name: f.name });
    }
    setPending((p) => [...p, ...next]);
  };

  const send = async () => {
    const sb = supabase;
    if (!sb || !uid || !canSend) return;
    setSending(true);
    setStatus(null);

    const draftText = text.trim();
    const draftPending = pending;
    const draftMentions = mentionIds;
    const draftReply = replyTo;
    const me = members.find((m) => m.id === uid);
    const tempId = `temp-${Date.now()}`;

    // Optimistic: the bubble lands instantly, media uploads behind it, then the
    // reload reconciles. On failure we roll back and restore the composer, so a
    // send is never silently lost.
    setMessages((prev) => [
      ...prev,
      {
        id: tempId,
        authorId: uid,
        author: me?.name || "You",
        authorAvatar: me?.avatarUrl ?? null,
        text: draftText || undefined,
        ts: new Date().toISOString(),
        replyToId: draftReply?.id ?? null,
        media: draftPending.map((p) => ({ url: p.url, type: p.type, name: p.name })),
        reactions: [],
        mentions: [],
      },
    ]);
    setText("");
    setPending([]);
    setReplyTo(null);

    const rollback = (msg: string) => {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setText(draftText);
      setPending(draftPending);
      setReplyTo(draftReply);
      setStatus(msg);
      window.setTimeout(() => setStatus(null), 6000);
    };

    try {
      const uploaded: { url: string; thumb: string | null; type: ChatMedia["type"]; name?: string }[] = [];
      if (draftPending.length) {
        const token = (await sb.auth.getSession()).data.session?.access_token;
        if (!token) throw new Error("your session expired — sign in again");
        for (const p of draftPending) {
          const f = p.type === "image" ? await prepareImageForUpload(p.file) : p.file;
          const res = await uploadToMini(f, token, { category: "chat", room: eventId });
          uploaded.push({ url: res.url, thumb: res.thumbnailUrl ?? null, type: p.type, name: p.type === "file" ? p.name : undefined });
        }
      }

      const { data: inserted, error } = await sb
        .from("event_chat_messages")
        .insert({ event_id: eventId, author_id: uid, text: draftText || null, reply_to_id: draftReply?.id ?? null })
        .select("id")
        .single();
      if (error) throw error;
      const newId = (inserted as { id: string }).id;

      if (uploaded.length) {
        await sb.from("event_chat_message_media").insert(
          uploaded.map((u, i) => ({
            message_id: newId,
            storage_path: u.url,
            media_type: u.type,
            file_name: u.name ?? null,
            thumbnail_url: u.thumb,
            position: i,
          })),
        );
      }
      if (draftMentions.length) {
        await sb.from("event_chat_message_mentions").insert(
          draftMentions.map((id) => ({ message_id: newId, mentioned_user_id: id })),
        );
      }
      await load();
    } catch (err) {
      // Carry the real reason up (the 0210 lesson: a generic "couldn't save"
      // made an app-wide outage look like one person's bad wifi).
      rollback(`Couldn't send: ${err instanceof Error ? err.message : uploadErrorMessage(err)}`);
    } finally {
      setSending(false);
    }
  };

  const react = async (messageId: string, emoji: string) => {
    // A reaction reads to the room as a participant, so it needs the same RSVP
    // as a message (0217 gates it in RLS too — this just avoids offering it).
    if (!uid || previewAsId || archived || !canPost) return;
    const msg = messages.find((m) => m.id === messageId);
    // One reaction per member per message (the PK), so "current" is whatever
    // they already have on it — passing it is what makes a second tap remove.
    const current = msg?.reactions.find((r) => r.userId === uid)?.emoji ?? null;
    const mine = current === emoji;
    // Optimistic flip, then persist.
    setMessages((prev) =>
      prev.map((m) =>
        m.id !== messageId
          ? m
          : {
              ...m,
              reactions: mine
                ? m.reactions.filter((r) => !(r.userId === uid && r.emoji === emoji))
                : [...m.reactions.filter((r) => r.userId !== uid), { userId: uid, emoji }],
            },
      ),
    );
    await toggleReaction({
      table: "event_chat_message_reactions",
      idColumn: "message_id",
      itemId: messageId,
      userId: uid,
      emoji,
      current,
    });
  };

  const remove = async (id: string) => {
    if (!supabase || !window.confirm("Delete this message? It'll show as “message deleted”.")) return;
    await supabase.from("event_chat_messages").update({ deleted_at: new Date().toISOString() }).eq("id", id);
    await load();
  };

  // ── Render ────────────────────────────────────────────────────────────────
  if (!user) {
    return <Locked onBack={onBack} title={title} body="Sign in to see this event's chat." />;
  }
  if (blockedByPreview) {
    return (
      <Locked
        onBack={onBack}
        title={title}
        body="You're viewing as someone else. You can see which chats they have, but not what's in them."
      />
    );
  }
  if (access === "loading") {
    return (
      <div className="flex h-full flex-col">
        <ChatHeader emoji={emoji} title={title} subtitle={when} backLabel="Feed" onBack={onBack} />
        <div className="flex flex-1 items-center justify-center">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-border border-t-primary" aria-label="Loading" />
        </div>
      </div>
    );
  }
  if (access === "none") {
    return (
      <Locked
        onBack={onBack}
        title={title}
        body="This chat is for the people going to this event. RSVP “Going” or “Maybe” on the event and you'll be added — you'll be able to read everything said so far."
      />
    );
  }

  const rows = layoutTimeline(messages, (m) => ({ ts: m.ts, authorId: m.authorId }));

  return (
    <div className="flex h-full min-h-0 flex-col">
      <ChatHeader emoji={emoji} title={title} subtitle={archived ? "Archived · read-only" : when || "Everyone going"} backLabel="Feed" onBack={onBack} />

      <div className="relative min-h-0 flex-1">
        <div
          ref={scrollRef}
          onScroll={(e) => {
            const sc = e.currentTarget;
            atBottomRef.current = sc.scrollHeight - sc.scrollTop - sc.clientHeight < 80;
            if (atBottomRef.current) setShowJump(false);
          }}
          className="h-full overflow-y-auto overflow-x-hidden overscroll-contain px-3 pb-3"
        >
          <div>
          {/* Why this room exists, stated once at the top of an empty thread. */}
          {messages.length === 0 && (
            <EmptyChat emoji={emoji || "📅"} title="Just the people going">
              Everyone who RSVP&apos;d Going or Maybe is here. Anyone who RSVPs later joins
              automatically and can read the whole conversation. Use this for the details that
              only matter to the people coming, so the Family Feed stays for everyone.
            </EmptyChat>
          )}
          {rows.map(({ item: m, stamp, first, last }) => (
            <div key={m.id}>
              {stamp && <ChatStamp ts={stamp} />}
              <ChatRow
                domId={`eventmsg-${m.id}`}
                m={m}
                mine={m.authorId === uid}
                first={first}
                last={last}
                uid={uid}
                reply={messages.find((x) => x.id === m.replyToId)}
                members={members}
                flash={flashMsgId === m.id}
                canRespond={!archived && canPost}
                canDelete={!archived && canPost && m.authorId === uid}
                onReact={(e) => void react(m.id, e)}
                onReply={() => {
                  setReplyTo(m);
                  requestAnimationFrame(() => textareaRef.current?.focus());
                }}
                onDelete={() => void remove(m.id)}
                onOpenMember={setMemberSheet}
                onOpenPhoto={(url, photos) => setLightbox({ url, photos })}
                onJumpToReply={(id) => document.getElementById(`eventmsg-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" })}
              />
            </div>
          ))}
          </div>
        </div>
        {showJump && (
          <JumpToLatest
            onClick={() => {
              setShowJump(false);
              toBottom(true);
            }}
          />
        )}
      </div>

      {archived ? (
        <div className="shrink-0 border-t border-border/70 px-4 py-3 text-center text-xs text-muted">
          🗄️ This chat is archived — you can still read everything, but nobody can post.
        </div>
      ) : !canPost ? (
        /* You can see and read this room (you created it, or you're a host) but
           haven't said whether you're coming. ⚠️ Per Brian, this prompt asks for
           GOING only — a Maybe also gets you in, but there's no reason to
           advertise that here. */
        <div className="shrink-0 border-t border-border/70 bg-primary/10 p-4 text-center">
          <p className="text-sm font-semibold">Say you&apos;re going to join in</p>
          <p className="mx-auto mt-1 max-w-xs text-xs text-muted">
            You can read along because you&apos;re helping run this one. RSVP that you&apos;re
            going and you can post here too.
          </p>
          <Link
            href={`/events?open=${encodeURIComponent(eventId)}`}
            className="press mt-3 inline-block rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white"
          >
            RSVP I&apos;m going →
          </Link>
        </div>
      ) : (
        <ChatComposer
          text={text}
          onText={setText}
          onSend={() => void send()}
          canSend={canSend}
          sending={sending}
          placeholder="Message everyone going"
          textareaRef={textareaRef}
          fileRef={fileRef}
          onPick={(e) => {
            pickFiles(e.target.files);
            e.target.value = "";
          }}
          pending={pending}
          onRemovePending={(i) => setPending((prev) => prev.filter((_, j) => j !== i))}
          reply={replyTo && { name: replyTo.authorId === uid ? "yourself" : replyTo.author, preview: replyPreview(replyTo) }}
          onCancelContext={() => setReplyTo(null)}
          status={status}
        />
      )}

      {lightbox && <Lightbox key={lightbox.url} url={lightbox.url} photos={lightbox.photos} onClose={() => setLightbox(null)} z="z-[55]" />}
      {memberSheet && (
        <MemberSheet key={memberSheet.id} id={memberSheet.id} name={memberSheet.name} avatarUrl={memberSheet.avatarUrl} onClose={() => setMemberSheet(null)} />
      )}
    </div>
  );
}

function Locked({ onBack, title, body }: { onBack: () => void; title: string; body: string }) {
  return (
    <div className="flex h-full flex-col">
      <ChatHeader title={title} backLabel="Feed" onBack={onBack} />
      <EmptyChat emoji="🔒" title={title}>
        {body}
      </EmptyChat>
    </div>
  );
}

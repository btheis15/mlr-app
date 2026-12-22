"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useIdentity } from "@/components/IdentityProvider";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { readPersisted, writePersisted } from "@/lib/swrCache";
import {
  ChatComposer,
  ChatRow,
  ChatShell,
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
import { MeetingSection } from "@/components/MeetingSection";
import { ChatPollCard } from "@/components/ChatPollCard";
import { ChatPollComposer } from "@/components/ChatPollComposer";
import { closeChatPoll, deleteChatPoll, setChatPollVotes, useChatPolls, type ChatPoll, type ChatPollScope } from "@/lib/chatPolls";
import { uploadToMini, prepareImageForUpload, uploadErrorMessage, describeFailedUploads } from "@/lib/media";
import { motion } from "framer-motion";
import { useDebouncedCallback, useTypingChannel, useUrlParam, useDeepLinkFlash } from "@/lib/hooks";
import { toggleReaction } from "@/lib/reactions";
import { Lightbox } from "@/components/Lightbox";
import { plural } from "@/lib/format";

// House chat — a private room for one house's members (e.g. "MJT House"), mirroring
// CommitteeChat but for a SINGLE room (no area channels) and admin-assigned
// membership (no request-to-join: an admin puts you in a house). Access is gated
// in the DB by is_house_member() (migration 0065). Surfaced as a channel in the
// Feed tab (see FeedView).

type Access = "loading" | "coming-soon" | "guest" | "member" | "none" | "setup";

// One entry in the merged message-timeline render: a real message, or a quick
// poll card (migration 0149) interleaved in by its own createdAt.
type TimelineItem = { kind: "message"; ts: string; msg: Msg } | { kind: "poll"; ts: string; poll: ChatPoll };

const EDIT_WINDOW_MS = 24 * 60 * 60 * 1000;
const within24h = (ts: string) => Date.now() - new Date(ts).getTime() < EDIT_WINDOW_MS;

// A file staged in the composer, uploaded on send. Photos/videos preview
// inline; anything else (PDFs, docs, …) shows as a file chip.
interface Pending {
  file: File;
  url: string;
  type: "image" | "video" | "file";
  name: string;
}

// Stale-while-revalidate room snapshot, mirroring CommitteeChat's
// committeeChatCache: memory for in-session re-entries, plus a persisted
// tail-of-conversation copy (`houseChatRoom.<uid>.<slug>`, lib/swrCache) so a
// cold app open into the house chat paints the last-known messages instead of
// a spinner. Keyed per room+viewer (real identity — see CommitteeChat's key
// comment); memory writes happen only inside effects, never during SSR.
interface RoomSnapshot {
  access: Access;
  houseId: string | null;
  messages: Msg[];
  members: Member[];
}
const houseChatCache = new Map<string, RoomSnapshot>();
const CHAT_SNAPSHOT_MSGS = 30;

export function HouseChat({ slug, name, emoji, houseId: houseIdProp = null, embedded = false, knownMember = false }: { slug: string; name: string; emoji: string; houseId?: string | null; embedded?: boolean; knownMember?: boolean }) {
  const { user, userId, isAdmin, promptSignIn, previewAsId, previewMode } = useIdentity();
  const configured = isSupabaseConfigured;
  const userIdRef = useRef(userId);
  userIdRef.current = userId;

  const key = `${slug}|${user?.email ?? "guest"}|${previewAsId ?? "self"}`;
  const cached = houseChatCache.get(key);

  const [uid, setUid] = useState<string | null>(null);
  const [houseId, setHouseId] = useState<string | null>(cached?.houseId ?? houseIdProp);
  const [access, setAccess] = useState<Access>(!configured ? "coming-soon" : cached?.access ?? (knownMember ? "member" : "loading"));

  const [messages, setMessages] = useState<Msg[]>(cached?.messages ?? []);
  const [members, setMembers] = useState<Member[]>(cached?.members ?? []);
  const [loaded, setLoaded] = useState(!!cached);

  // Write-through for the persisted snapshot — uid-scoped, trimmed to the
  // conversation tail, never while an admin previews, wiped on signOut.
  const persistRoom = (snap: RoomSnapshot) => {
    const u = userIdRef.current;
    if (previewAsId || !u) return;
    writePersisted(`houseChatRoom.${u}.${slug}`, {
      ...snap,
      messages: snap.messages.slice(-CHAT_SNAPSHOT_MSGS),
    });
  };

  // Cold-open seed (post-mount, hydration-safe): restore the persisted room
  // when memory is cold. loadAccess still re-derives (and can downgrade)
  // access; refetchMessages reconciles the list right behind this.
  const roomSeededRef = useRef(false);
  useEffect(() => {
    if (roomSeededRef.current || previewAsId || !userId || houseChatCache.has(key)) return;
    const snap = readPersisted<RoomSnapshot>(`houseChatRoom.${userId}.${slug}`);
    if (!snap) return;
    roomSeededRef.current = true;
    houseChatCache.set(key, snap);
    setHouseId(snap.houseId);
    setAccess(snap.access);
    setMessages(snap.messages);
    setMembers(snap.members);
    setLoaded(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, userId, previewAsId]);

  // Composer
  const [text, setText] = useState("");
  const [pending, setPending] = useState<Pending[]>([]);
  const [mentionIds, setMentionIds] = useState<string[]>([]);
  const [replyTo, setReplyTo] = useState<Msg | null>(null);
  const [editing, setEditing] = useState<Msg | null>(null);
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [memberSheet, setMemberSheet] = useState<Member | null>(null);
  // `photos` = every photo on that one message, so the full-screen viewer can
  // swipe through the rest of them without closing and reopening.
  const [lightbox, setLightbox] = useState<{ url: string; photos: string[] } | null>(null);
  const [pollComposing, setPollComposing] = useState(false);

  const fileRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const atBottomRef = useRef(true);
  const objectUrls = useRef<string[]>([]);
  const [debounceRefetch, cancelRefetch] = useDebouncedCallback(120);
  const isAdminRef = useRef(isAdmin);
  isAdminRef.current = isAdmin;

  const isMember = access === "member";

  // Ephemeral "who's typing" on its OWN realtime channel (never touches the
  // message subscription). notifyTyping() is throttled inside the hook.
  const myName = members.find((m) => m.id === uid)?.name || "Someone";
  const { typers, notifyTyping } = useTypingChannel(uid && houseId ? `house:${slug}` : null, uid, myName);

  // Quick polls (migration 0149) — merged inline into the message timeline by
  // createdAt below, not a pinned bar (too easy to miss). Called unconditionally
  // (rules of hooks) even though the room might not be a live member view yet;
  // the hook itself no-ops on a null scope.
  const pollScope: ChatPollScope | null = houseId ? { type: "house", houseId, slug } : null;
  const { polls, reload: reloadPolls } = useChatPolls(pollScope);

  const votePoll = async (poll: ChatPoll, optionIds: string[], otherText: string | null) => {
    const { error } = await setChatPollVotes(poll.id, optionIds, otherText);
    if (!error) await reloadPolls();
  };
  const closePollAction = async (poll: ChatPoll) => {
    if (!window.confirm(`Close "${poll.question}"? Voting stops and the results freeze.`)) return;
    const { error } = await closeChatPoll(poll.id);
    if (!error) await reloadPolls();
  };
  const deletePollAction = async (poll: ChatPoll) => {
    if (!window.confirm(`Delete "${poll.question}"? This removes everyone's votes for good.`)) return;
    const { error } = await deleteChatPoll(poll.id);
    if (!error) await reloadPolls();
  };

  // ── Who am I + do I have access? ───────────────────────────────────────────
  const loadAccess = async (id?: string | null) => {
    const sb = supabase;
    if (!sb) return;
    const hid = id ?? houseId;
    if (!hid) return;
    // Set access AND write the cache/persisted copy, so re-entry paints right
    // away — including DOWNGRADING a stale "member", so revoked access never
    // sticks.
    const setAndCache = (a: Access) => {
      setAccess(a);
      const snap = { ...(houseChatCache.get(key) ?? { messages: [], members: [] }), access: a, houseId: hid };
      houseChatCache.set(key, snap);
      persistRoom(snap);
    };
    // Context uid (first tick, no network); local getSession as the fallback.
    const me = previewAsId ?? userIdRef.current ?? (await sb.auth.getSession()).data.session?.user.id ?? null;
    setUid(me);
    if (!me) { setAndCache("guest"); return; }
    if (isAdminRef.current) { setAndCache("member"); return; }
    const { data } = await sb.from("profiles").select("house_id").eq("id", me).maybeSingle();
    const myHouse = (data as { house_id: string | null } | null)?.house_id ?? null;
    setAndCache(myHouse === hid ? "member" : "none");
  };

  // Resolve the house id from its slug (unless the caller passed it), then load
  // access. Realtime keeps both access + messages live.
  useEffect(() => {
    const sb = supabase;
    if (!sb) { setAccess("coming-soon"); return; }
    let cancelled = false;
    let channel: ReturnType<typeof sb.channel> | null = null;
    (async () => {
      let hid = houseIdProp;
      if (!hid) {
        const { data, error } = await sb.from("houses").select("id").eq("slug", slug).maybeSingle();
        if (cancelled) return;
        if (error || !data) { setAccess("setup"); return; }
        hid = (data as { id: string }).id;
      }
      setHouseId(hid);
      await loadAccess(hid);
      if (cancelled) return;

      const scheduleRefetch = () => debounceRefetch(() => void refetchMessages(hid!));
      channel = sb
        .channel(`house-chat-${slug}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "house_messages", filter: `house_id=eq.${hid}` }, scheduleRefetch)
        .on("postgres_changes", { event: "*", schema: "public", table: "house_message_media" }, scheduleRefetch)
        .on("postgres_changes", { event: "*", schema: "public", table: "house_message_reactions" }, scheduleRefetch)
        .on("postgres_changes", { event: "*", schema: "public", table: "house_message_mentions" }, scheduleRefetch)
        .subscribe();
    })();
    return () => {
      cancelled = true;
      cancelRefetch();
      if (channel) sb.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, previewAsId]);

  useEffect(() => {
    if (houseId && isAdmin) setAccess("member");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  useEffect(() => {
    if (isMember && houseId) void refetchMessages(houseId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMember, houseId]);

  useEffect(() => () => objectUrls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const refetchMessages = async (hid: string) => {
    const sb = supabase;
    if (!sb) return;
    // Prefer the soft-delete column; fall back if the migration isn't applied yet.
    const withDel = await sb
      .from("house_messages")
      .select("id, author_id, text, reply_to_id, created_at, edited_at, deleted_at")
      .eq("house_id", hid)
      .order("created_at", { ascending: true });
    const msgRows = withDel.error
      ? (await sb.from("house_messages").select("id, author_id, text, reply_to_id, created_at, edited_at").eq("house_id", hid).order("created_at", { ascending: true })).data
      : withDel.data;
    const rows = (msgRows ?? []) as {
      id: string; author_id: string; text: string | null; reply_to_id: string | null; created_at: string; edited_at: string | null; deleted_at?: string | null;
    }[];
    const ids = rows.map((r) => r.id);

    // Media select prefers the file_name column (migration 0073). If that
    // migration isn't applied yet, selecting it errors — fall back to the older
    // columns so media still loads (never blank the chat on deploy ordering).
    const fetchMedia = async () => {
      if (!ids.length) return { data: [] as Record<string, unknown>[] };
      const withName = await sb.from("house_message_media").select("message_id, storage_path, media_type, width, height, file_name, position").in("message_id", ids);
      if (!withName.error) return withName;
      return await sb.from("house_message_media").select("message_id, storage_path, media_type, width, height, position").in("message_id", ids);
    };
    const [mediaRes, reactRes, mentionRes, profilesRes, rosterRes] = await Promise.all([
      fetchMedia(),
      ids.length ? sb.from("house_message_reactions").select("message_id, user_id, emoji").in("message_id", ids) : Promise.resolve({ data: [] }),
      ids.length ? sb.from("house_message_mentions").select("message_id, mentioned_user_id").in("message_id", ids) : Promise.resolve({ data: [] }),
      sb.from("profiles").select("id, display_name, avatar_url"),
      sb.from("profiles").select("id").eq("house_id", hid),
    ]);

    const names = new Map<string, string>();
    const avatars = new Map<string, string | null>();
    for (const p of (profilesRes.data ?? []) as { id: string; display_name: string | null; avatar_url: string | null }[]) {
      names.set(p.id, p.display_name?.trim() || "Member");
      avatars.set(p.id, p.avatar_url);
    }
    const roster: Member[] = ((rosterRes.data ?? []) as { id: string }[])
      .map((r) => ({ id: r.id, name: names.get(r.id) || "Member", avatarUrl: avatars.get(r.id) ?? null }))
      .sort((a, b) => a.name.localeCompare(b.name));
    setMembers(roster);

    const mediaByMsg: Record<string, ChatMedia[]> = {};
    for (const m of (mediaRes.data ?? []) as { message_id: string; storage_path: string; media_type: string; width: number | null; height: number | null; file_name: string | null; position: number }[]) {
      (mediaByMsg[m.message_id] ||= []).push({
        url: m.storage_path,
        type: (["image", "video", "sticker", "gif", "file"].includes(m.media_type) ? m.media_type : "image") as ChatMedia["type"],
        width: m.width,
        height: m.height,
        name: m.file_name,
      });
    }
    const reactByMsg: Record<string, { userId: string; emoji: string }[]> = {};
    for (const r of (reactRes.data ?? []) as { message_id: string; user_id: string; emoji: string }[]) {
      (reactByMsg[r.message_id] ||= []).push({ userId: r.user_id, emoji: r.emoji });
    }
    const mentionByMsg: Record<string, string[]> = {};
    for (const m of (mentionRes.data ?? []) as { message_id: string; mentioned_user_id: string }[]) {
      (mentionByMsg[m.message_id] ||= []).push(m.mentioned_user_id);
    }

    const msgs: Msg[] = rows.map((r) => ({
      id: r.id,
      authorId: r.author_id,
      author: names.get(r.author_id) || "Member",
      authorAvatar: avatars.get(r.author_id) ?? null,
      text: r.text || undefined,
      ts: r.created_at,
      editedAt: r.edited_at,
      deletedAt: r.deleted_at,
      replyToId: r.reply_to_id,
      media: mediaByMsg[r.id] ?? [],
      reactions: reactByMsg[r.id] ?? [],
      mentions: mentionByMsg[r.id] ?? [],
    }));
    setMessages(msgs);
    setLoaded(true);
    // Snapshot the fresh room so a re-entry (or cold open) paints instantly. A
    // successful member fetch means access is "member".
    const snap: RoomSnapshot = { access: "member", houseId: hid, messages: msgs, members: roster };
    houseChatCache.set(key, snap);
    persistRoom(snap);
    // Skip while "view as" preview is active — the real admin's read row must
    // not be stamped by whatever the previewed member/guest opens.
    if (previewMode === "off") {
      const me = userIdRef.current ?? (await sb.auth.getSession()).data.session?.user.id;
      if (me) await sb.rpc("mark_house_read", { hid });
    }
  };

  // Deep-link target, read up here (rather than down by scrollToMessage/
  // useDeepLinkFlash below) so the initial-load auto-scroll effect right below
  // can see it and skip jumping to the bottom first — see that effect.
  const focusMsgId = useUrlParam("m");

  // Smart auto-scroll: jump to the bottom on first load; SMOOTH-follow a new
  // message only when you're already at the bottom; if you've scrolled up to
  // read history, don't yank you — surface a tappable "new messages" pill.
  const [showJump, setShowJump] = useState(false);
  const prevLenRef = useRef(0);
  useEffect(() => {
    const prev = prevLenRef.current;
    prevLenRef.current = messages.length;
    if (messages.length === 0) return;
    if (prev === 0) {
      // Skip the initial jump-to-bottom when a message deep-link is pending —
      // otherwise the room visibly jumps to the bottom and then a beat later
      // smooth-scrolls back up to the target, reading as an extra "hop". The
      // deep-link effect (useDeepLinkFlash) owns positioning in that case.
      if (!focusMsgId) bottomRef.current?.scrollIntoView({ block: "end" });
      else atBottomRef.current = false; // we're landing on an older message, not the bottom
      return;
    }
    if (messages.length > prev) {
      if (atBottomRef.current) bottomRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
      else setShowJump(true);
    }
  }, [messages.length, focusMsgId]);

  const jumpToBottom = () => {
    setShowJump(false);
    bottomRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  };

  // Spring-in for NEW messages only. `listReadyRef` is false through the first
  // render that has messages, so the initial batch mounts WITHOUT animating
  // (no open-cascade); it flips true right after, so a later arrival mounts with
  // an entrance. Existing rows keep their stable m.id key → they never remount,
  // so a realtime refetch never re-animates the whole list.
  const listReadyRef = useRef(false);
  useEffect(() => {
    if (messages.length > 0) listReadyRef.current = true;
  }, [messages.length]);

  const repinIfAtBottom = () => {
    if (!atBottomRef.current) return;
    requestAnimationFrame(() => {
      const sc = scrollRef.current;
      if (sc) sc.scrollTop = sc.scrollHeight;
    });
  };

  useEffect(() => {
    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    if (!vv) return;
    const onResize = () => repinIfAtBottom();
    vv.addEventListener("resize", onResize);
    return () => vv.removeEventListener("resize", onResize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    repinIfAtBottom();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending.length, replyTo, editing]);

  useStickToBottom(scrollRef, atBottomRef, access);

  const msgById = useMemo(() => {
    const m = new Map<string, Msg>();
    for (const x of messages) m.set(x.id, x);
    return m;
  }, [messages]);

  // ── Actions ────────────────────────────────────────────────────────────────
  // Classify a File into how we preview + store it: photos/videos inline, and
  // anything else (PDFs, docs, …) as a generic "file".
  const pendingFromFile = (f: File): Pending => {
    const url = URL.createObjectURL(f);
    objectUrls.current.push(url);
    const type = f.type.startsWith("video") ? "video" : f.type.startsWith("image") ? "image" : "file";
    return { file: f, url, type, name: f.name || "file" };
  };
  // Identical in shape to the Main Feed composer's picker (useMediaPicker's
  // `add` in lib/hooks.ts) — a plain change handler on a plain hidden input,
  // nothing clever around it. MATERIALIZE the picked files into a stable array
  // BEFORE clearing the input: on iOS WebKit `input.files` is live, and the
  // setPending updater runs *after* this handler returns — so if we clear
  // `e.target.value` while the updater still holds a live `list`, `Array.from`
  // runs against an already-emptied FileList and the pick silently vanishes
  // (the "select photos, nothing happens" report). Read sync, then clear.
  const pickFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = "";
    if (!files.length) return;
    const items = files.map(pendingFromFile);
    setPending((p) => [...p, ...items]);
  };
  // Paste images/files straight from the clipboard, iMessage-style. Text pastes
  // fall through to the textarea. Not while editing (media isn't part of an edit).
  const onPasteComposer = (e: React.ClipboardEvent) => {
    if (editing) return;
    const files = Array.from(e.clipboardData?.files ?? []);
    if (!files.length) return;
    e.preventDefault();
    setPending((p) => [...p, ...files.map(pendingFromFile)]);
  };
  const removePending = (i: number) => setPending((p) => p.filter((_, idx) => idx !== i));

  const onComposerChange = (v: string) => {
    setText(v);
    if (v.trim()) notifyTyping();
    if (mentionIds.length) {
      setMentionIds((ids) => ids.filter((id) => {
        const n = members.find((m) => m.id === id)?.name;
        return n ? v.includes(`@${n}`) : false;
      }));
    }
  };

  const mentionQuery = (() => {
    const m = /(?:^|\s)@(\S*)$/.exec(text);
    return m ? m[1].toLowerCase() : null;
  })();
  const mentionCandidates = mentionQuery !== null
    ? members.filter((m) => m.id !== uid && m.name.toLowerCase().includes(mentionQuery)).slice(0, 6)
    : [];
  const chooseMention = (m: Member) => {
    const at = text.lastIndexOf("@");
    setText(text.slice(0, at) + `@${m.name} `);
    setMentionIds((ids) => (ids.includes(m.id) ? ids : [...ids, m.id]));
  };

  const canSend = editing
    ? (text.trim().length > 0 || editing.media.length > 0) && !sending && isMember
    : (text.trim().length > 0 || pending.length > 0) && !sending && isMember;

  const send = async () => {
    const sb = supabase;
    if (!sb || !houseId || !uid || !canSend) return;
    setSending(true);
    setStatus(null);

    // ── Editing an existing message: update text + re-sync @mentions. ──
    if (editing) {
      try {
        const { error: updErr } = await sb
          .from("house_messages")
          .update({ text: text.trim() || null, edited_at: new Date().toISOString() })
          .eq("id", editing.id);
        if (updErr) throw updErr;
        await sb.from("house_message_mentions").delete().eq("message_id", editing.id);
        if (mentionIds.length) {
          await sb.from("house_message_mentions").insert(mentionIds.map((id) => ({ message_id: editing.id, mentioned_user_id: id })));
        }
        setText(""); setMentionIds([]); setEditing(null);
        await refetchMessages(houseId);
      } catch (err) {
        const m = err instanceof Error ? err.message : "please try again";
        setStatus(`Couldn't save the edit: ${m}`);
        window.setTimeout(() => setStatus(null), 6000);
      } finally {
        setSending(false);
      }
      return;
    }

    // ── New message — OPTIMISTIC. The bubble appears the instant you hit send
    // and the composer clears; the media (if any) uploads + inserts behind it,
    // then refetchMessages reconciles (the temp bubble is replaced by the real
    // row). On failure we roll the bubble back and restore the composer so a
    // send is never silently lost. (Moderation stays optimistic/async too — the
    // mini checks the media in the background and retroactively holds it via
    // migration 0128 if flagged.) ──
    const draftText = text.trim();
    const draftPending = pending;
    const draftMentions = mentionIds;
    const draftReply = replyTo;
    const me = members.find((mm) => mm.id === uid);
    const tempId = `temp-${Date.now()}`;
    const optimistic: Msg = {
      id: tempId,
      authorId: uid,
      author: me?.name || "You",
      authorAvatar: me?.avatarUrl ?? null,
      text: draftText || undefined,
      ts: new Date().toISOString(),
      replyToId: draftReply?.id ?? null,
      // Object-URL previews (revoked only on unmount) so photos show instantly too.
      media: draftPending.map((p) => ({ url: p.url, type: p.type, name: p.name })),
      reactions: [],
      mentions: [],
    };
    setMessages((prev) => [...prev, optimistic]);
    setText(""); setPending([]); setMentionIds([]); setReplyTo(null);
    atBottomRef.current = true; // follow the new bubble down

    try {
      const uploaded: ChatMedia[] = [];
      const token = (await sb.auth.getSession()).data.session?.access_token;
      // Upload each attachment independently. One bad file used to throw out of
      // the loop, which restored the whole draft — so resending re-uploaded the
      // files that had ALREADY landed (orphaning the first copies) and the sender
      // was never told which attachment was the problem.
      const failed: { name: string; reason: string }[] = [];
      const stillPending: typeof draftPending = [];
      for (const p of draftPending) {
        if (!token) throw new Error("Not signed in.");
        try {
          // Only photos are re-encoded; videos + files upload as-is.
          const f = p.type === "image" ? await prepareImageForUpload(p.file) : p.file;
          const res = await uploadToMini(f, token, { category: "chat", room: slug });
          uploaded.push({ url: res.url, type: p.type, name: p.type === "file" ? p.name : undefined });
        } catch (e) {
          failed.push({ name: p.name || (p.type === "video" ? "a video" : p.type === "image" ? "a photo" : "a file"), reason: uploadErrorMessage(e) });
          stillPending.push(p);
        }
      }
      // Something failed → don't send a message that silently drops attachments.
      // Put ONLY the failed ones back in the composer (the rest are already on
      // the mini and ride along on the next attempt) and name them.
      if (failed.length) {
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        setText(draftText); setMentionIds(draftMentions); setReplyTo(draftReply);
        setPending(stillPending);
        setStatus(`Didn't send · ${describeFailedUploads(failed)}`);
        window.setTimeout(() => setStatus(null), 8000);
        setSending(false);
        return;
      }

      const { data: ins, error: insErr } = await sb
        .from("house_messages")
        .insert({ house_id: houseId, author_id: uid, text: draftText || null, reply_to_id: draftReply?.id ?? null })
        .select("id")
        .single();
      if (insErr) throw insErr;
      const mid = (ins as { id: string }).id;

      if (uploaded.length) {
        const rows = uploaded.map((m, i) => ({ message_id: mid, storage_path: m.url, media_type: m.type, width: m.width ?? null, height: m.height ?? null, file_name: m.name ?? null, position: i }));
        const insMedia = await sb.from("house_message_media").insert(rows);
        // Before migration 0073, file_name doesn't exist — retry without it so
        // photos/videos still attach (file-type sends need the migration).
        if (insMedia.error) await sb.from("house_message_media").insert(rows.map(({ file_name, ...r }) => r));
      }
      if (draftMentions.length) {
        await sb.from("house_message_mentions").insert(draftMentions.map((id) => ({ message_id: mid, mentioned_user_id: id })));
      }

      await refetchMessages(houseId); // real row replaces the temp bubble
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setText(draftText); setPending(draftPending); setMentionIds(draftMentions); setReplyTo(draftReply);
      setStatus(`Couldn't send — ${uploadErrorMessage(err)}.`);
      window.setTimeout(() => setStatus(null), 6000);
    } finally {
      setSending(false);
    }
  };

  const react = async (messageId: string, emoji: string) => {
    if (!supabase || !uid) return;
    const mine = messages.find((m) => m.id === messageId)?.reactions.find((r) => r.userId === uid)?.emoji ?? null;
    await toggleReaction({ table: "house_message_reactions", idColumn: "message_id", itemId: messageId, userId: uid, emoji, current: mine });
    if (houseId) await refetchMessages(houseId);
  };

  const deleteMessage = async (id: string) => {
    if (!supabase || !houseId) return;
    if (!window.confirm("Delete this message? It'll show as “message deleted”.")) return;
    if (editing?.id === id) cancelEdit();
    await supabase.from("house_messages").update({ deleted_at: new Date().toISOString() }).eq("id", id);
    await refetchMessages(houseId);
  };

  const startEdit = (m: Msg) => {
    setReplyTo(null);
    setPending([]);
    setEditing(m);
    setText(m.text ?? "");
    setMentionIds(m.mentions);
    requestAnimationFrame(() => textareaRef.current?.focus());
  };
  const cancelEdit = () => { setEditing(null); setText(""); setMentionIds([]); };

  const scrollToMessage = (id: string) => {
    document.getElementById(`hmsg-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  // Deep-link from the Notifications tab / conversation search (…?m=<id>):
  // see CommitteeChat's matching comment — polls for the DOM node (the
  // cold-open snapshot only holds the last CHAT_SNAPSHOT_MSGS messages) and
  // re-arms on a second deep-link without needing a remount. (focusMsgId
  // itself is read further up, before the auto-scroll effect.)
  const flashMsgId = useDeepLinkFlash("hmsg-", focusMsgId, loaded);

  const startReply = (m: Msg) => {
    setReplyTo(m);
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const wrap = (subtitle: string, body: React.ReactNode) =>
    embedded ? (
      <div className="flex h-full min-h-0 flex-col">{body}</div>
    ) : (
      <ChatShell title={name} emoji={emoji} subtitle={subtitle} backHref="/posts" backLabel="Feed">
        {body}
      </ChatShell>
    );

  if (access === "loading") {
    return wrap("House chat", (
      <div className="flex flex-1 items-center justify-center px-6 py-10">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-border border-t-primary" aria-label="Loading" />
      </div>
    ));
  }

  // ── Gates (non-member states) ───────────────────────────────────────────────
  if (access !== "member") {
    return wrap("House chat", (
        <div className="flex flex-1 items-center justify-center px-6 py-10">
          <div className="w-full max-w-sm space-y-4 rounded-2xl bg-card p-6 text-center ring-1 ring-border">
            <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/15 text-3xl">
              🔒
            </div>
            {access === "coming-soon" || access === "setup" ? (
              <>
                <h2 className="text-lg font-bold">House chat is coming soon</h2>
                <p className="text-sm text-foreground/60">A private room for {name} lands with the next update.</p>
              </>
            ) : access === "guest" ? (
              <>
                <h2 className="text-lg font-bold">{name} chat is for members</h2>
                <p className="text-sm text-foreground/65">Sign in — just your name &amp; email, no password — to see your house&rsquo;s chat.</p>
                <button onClick={promptSignIn} className="press w-full rounded-xl bg-primary py-3 text-sm font-semibold text-white">Sign in</button>
              </>
            ) : (
              <>
                <h2 className="text-lg font-bold">{name} chat is private</h2>
                <p className="text-sm text-foreground/60">This chat is just for {name} members. Ask an admin to add you to the house.</p>
              </>
            )}
          </div>
        </div>
    ));
  }

  // ── The chat ─────────────────────────────────────────────────────────────────
  // Polls render INLINE in the timeline (sorted in by createdAt alongside real
  // messages), not a separate pinned bar — a top bar was too easy to miss.
  // ⚠️ Plain computation, not useMemo: this sits below the early returns above, and
  // a hook here crashes the room when access goes from "loading" to "member".
  const timeline: TimelineItem[] = [
    ...messages.map((m) => ({ kind: "message" as const, ts: m.ts, msg: m })),
    ...polls.map((p) => ({ kind: "poll" as const, ts: p.createdAt, poll: p })),
  ].sort((a, b) => new Date(a.ts).getTime() - new Date(b.ts).getTime());
  const rows = layoutTimeline(timeline, (item) => ({ ts: item.ts, authorId: item.kind === "message" ? item.msg.authorId : null }));

  return wrap(`${members.length} ${plural(members.length, "member")}`, (
    <>
      {/* Meeting scheduler — pinned above the messages so every house member
          sees an open proposal; admins can start one (houses have no leads). */}
      {houseId && (
        <MeetingSection scope={{ type: "house", houseId, slug }} members={members} />
      )}
      <div className="relative min-h-0 flex-1">
      <div
        ref={scrollRef}
        onScroll={(e) => {
          const sc = e.currentTarget;
          const atBottom = sc.scrollHeight - sc.scrollTop - sc.clientHeight < 80;
          atBottomRef.current = atBottom;
          if (atBottom) setShowJump(false);
        }}
        className="h-full overflow-y-auto overflow-x-hidden overscroll-contain px-3 pb-3"
      >
        <div>
        {loaded && timeline.length === 0 && (
          <EmptyChat emoji={emoji} title={name}>
            No messages yet. Say hi to the crew! 👋
          </EmptyChat>
        )}
        {rows.map(({ item, stamp, first, last }) => (
          <div key={item.kind === "poll" ? `poll-${item.poll.id}` : item.msg.id}>
            {stamp && <ChatStamp ts={stamp} />}
            <motion.div
              initial={listReadyRef.current ? { opacity: 0, y: 10 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: "spring", stiffness: 500, damping: 40 }}
            >
              {item.kind === "poll" ? (
                <div className="py-2">
                  <ChatPollCard
                    poll={item.poll}
                    creatorName={members.find((mm) => mm.id === item.poll.createdBy)?.name ?? "Someone"}
                    canManage={isAdmin || item.poll.createdByMe}
                    onVote={(optionIds, otherText) => void votePoll(item.poll, optionIds, otherText)}
                    onClosePoll={() => void closePollAction(item.poll)}
                    onDeletePoll={() => void deletePollAction(item.poll)}
                  />
                </div>
              ) : (
                <ChatRow
                  domId={`hmsg-${item.msg.id}`}
                  m={item.msg}
                  mine={item.msg.authorId === uid}
                  first={first}
                  last={last}
                  uid={uid}
                  reply={msgById.get(item.msg.replyToId ?? "")}
                  members={members}
                  flash={flashMsgId === item.msg.id}
                  canEdit={item.msg.authorId === uid && within24h(item.msg.ts)}
                  canDelete={(item.msg.authorId === uid && within24h(item.msg.ts)) || isAdmin}
                  onReact={(e) => void react(item.msg.id, e)}
                  onReply={() => startReply(item.msg)}
                  onEdit={() => startEdit(item.msg)}
                  onDelete={() => void deleteMessage(item.msg.id)}
                  onOpenMember={setMemberSheet}
                  onOpenPhoto={(url, photos) => setLightbox({ url, photos })}
                  onJumpToReply={scrollToMessage}
                />
              )}
            </motion.div>
          </div>
        ))}
        <div ref={bottomRef} />
        </div>
      </div>
        {showJump && <JumpToLatest onClick={jumpToBottom} />}
      </div>

      <ChatComposer
        text={text}
        onText={onComposerChange}
        onSend={() => void send()}
        canSend={canSend}
        sending={sending}
        textareaRef={textareaRef}
        fileRef={fileRef}
        onPick={pickFiles}
        onPaste={onPasteComposer}
        pending={pending}
        onRemovePending={removePending}
        reply={replyTo && { name: replyTo.authorId === uid ? "yourself" : replyTo.author, preview: replyPreview(replyTo) }}
        editing={editing && { preview: editing.text || replyPreview(editing) }}
        onCancelContext={() => (editing ? cancelEdit() : setReplyTo(null))}
        mentionCandidates={mentionCandidates}
        onMention={chooseMention}
        typers={typers}
        status={status}
        onPoll={embedded ? undefined : () => setPollComposing(true)}
        safeBottom={!embedded}
      />

      {lightbox && (
        <Lightbox key={lightbox.url} url={lightbox.url} photos={lightbox.photos} onClose={() => setLightbox(null)} z="z-[55]" />
      )}
      {memberSheet && (
        <MemberSheet key={memberSheet.id} id={memberSheet.id} name={memberSheet.name} avatarUrl={memberSheet.avatarUrl} onClose={() => setMemberSheet(null)} />
      )}
      {pollComposing && houseId && (
        <ChatPollComposer
          scope={{ type: "house", houseId, slug }}
          roomLabel={name}
          onClose={() => setPollComposing(false)}
          onCreated={() => setPollComposing(false)}
        />
      )}
    </>
  ));
}

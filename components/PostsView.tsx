"use client";

import { useEffect, useRef, useState } from "react";
import type { Post } from "@/lib/types";
import { FAMILY_FEST } from "@/lib/data";
import { useIdentity } from "@/components/IdentityProvider";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { readPersisted, writePersisted } from "@/lib/swrCache";
import { plural, dayKey, formatDayHeading, formatClock, timeAgo, toDatetimeLocal, groupByDay } from "@/lib/format";
import { uploadToMini, prepareImageForUpload, capturedAtForFile, moderatePostText, photoUrls, uploadErrorMessage, describeFailedUploads, type CapturedAtSource } from "@/lib/media";
import { fetchDropBoxes, addDropBoxMedia, type DropBox } from "@/lib/dropBoxes";
import { useMediaPicker, useDebouncedCallback, useSheetDismiss, useUrlParam, useDeepLinkFlash } from "@/lib/hooks";
import { toggleReaction, reactionCounts } from "@/lib/reactions";
import { Avatar } from "@/components/Avatar";
import { Icon } from "@/components/Icon";
import { LinkedText } from "@/components/LinkedText";
import { MemberSheet } from "@/components/MemberSheet";
import { Lightbox } from "@/components/Lightbox";
import { ReportButton } from "@/components/ReportButton";
import { Sheet, FIELD } from "@/components/Sheet";
import { POST_TEXT_MAX, fileRejectionReason } from "@/lib/moderation";
import { mediaSrc } from "@/lib/mediaToken";

type MediaType = "image" | "video";
interface Media {
  url: string;
  type: MediaType;
  path?: string; // raw post_media.storage_path — lets the editor remove this item (absent for legacy image_path)
  thumbnailUrl?: string | null; // small preview — grids render this instead of the full-res url
  // When the photo was actually taken (0176) — carried so that adding this
  // post's photos to an album later can use the real date instead of falling
  // back to the post's own timestamp.
  capturedAt?: string | null;
  capturedAtSource?: CapturedAtSource | null;
}
interface Tag {
  id: string;
  name: string;
}
interface Member {
  id: string;
  name: string;
  avatarUrl?: string | null;
}

interface FeedPost {
  id: string;
  author: string;
  authorId?: string;
  authorAvatar?: string | null;
  ts: string;
  text?: string;
  media: Media[];
  tags: Tag[];
  gradient?: string; // seed only (local fallback)
  emoji?: string;
  status?: string; // moderation status (0040): 'visible' | 'pending' | 'hidden' — only the author/admins ever receive non-visible rows
}

interface CommentItem {
  id: string;
  author: string;
  authorAvatar?: string | null;
  authorId: string;
  text: string;
  ts: string;
  mentions: string[]; // tagged user ids
  media: Media[];     // photo/video attachments (0162)
}

interface PostRow {
  id: string;
  text: string | null;
  image_path: string | null;
  created_at: string;
  occurred_at?: string | null;
  author_id: string;
  status?: string | null;
}
interface CommentRow {
  id: string;
  post_id: string;
  text: string;
  created_at: string;
  author_id: string;
}
interface MediaRow {
  post_id: string;
  storage_path: string;
  thumbnail_url?: string | null;
  media_type: string;
  position: number;
  captured_at?: string | null;
  captured_at_source?: string | null;
}
interface ReactionRow {
  post_id: string;
  user_id: string;
  emoji: string;
}
interface CommentReactionRow {
  comment_id: string;
  user_id: string;
  emoji: string;
}
interface TagRow {
  post_id: string;
  tagged_user_id: string;
}
interface CommentMentionRow {
  comment_id: string;
  mentioned_user_id: string;
}
interface CommentMediaRow {
  comment_id: string;
  storage_path: string;
  thumbnail_url?: string | null;
  media_type: string;
  position: number;
}

const LS = { hidden: "posts-hidden" };
// Legacy Supabase Storage bucket — kept only to *display* any media saved
// there before the move to the mini. New uploads never write here. (New media
// goes to the Mac-mini media server via lib/media's uploadToMini.)
const BUCKET = "post-photos";
const REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🎉"];

// Insert a *_media row carrying the mini's generated thumbnail (0173) and the
// photo's capture date (0176). An unknown column fails the WHOLE insert
// (42703) — which would take the photo down with it, not just the extra field
// — so on that error the optional columns are dropped and it retries, newest
// migration first. The usual pre-migration degrade: the photo still attaches,
// it just loses the enrichment until the migration runs. Returns the error
// (rather than throwing) so each call site keeps the handling it had before.
const OPTIONAL_MEDIA_COLUMNS = [
  ["captured_at", "captured_at_source"], // 0176
  ["thumbnail_url"], // 0173
];
async function insertMediaRow(table: string, row: Record<string, unknown>) {
  if (!supabase) return { error: null };
  let attempt = { ...row };
  let { error } = await supabase.from(table).insert(attempt);
  for (const cols of OPTIONAL_MEDIA_COLUMNS) {
    if (!error || error.code !== "42703") break;
    if (!cols.some((c) => c in attempt)) continue;
    attempt = { ...attempt };
    for (const c of cols) delete attempt[c];
    ({ error } = await supabase.from(table).insert(attempt));
  }
  return { error };
}

// How many posts the persisted cold-open snapshot keeps (see the write in
// refetch): the visible top of the feed, not the history.
const POSTS_SNAPSHOT_COUNT = 15;
interface PostsFeedSnapshot {
  posts: FeedPost[];
  comments: Record<string, CommentItem[]>;
  reactions: Record<string, ReactionRow[]>;
  members: Member[];
  hasOccurredAt: boolean;
}

// True when a Supabase RPC failed because the function isn't in the DB yet
// (its migration hasn't run) — PostgREST's schema-cache miss (PGRST202) or
// Postgres 42883. Callers degrade to the pre-migration path, the same
// convention as MigrationHint / NotificationsView's missing-relation check.
function isMissingFunction(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  if (err.code === "PGRST202" || err.code === "42883") return true;
  return /could not find the function|function .* does not exist/i.test(err.message ?? "");
}

// Member tag search: an empty query matches everyone; otherwise a substring, or
// any word that starts with what's typed ("b" → all B names).
function matchesName(name: string, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const n = name.toLowerCase();
  return n.includes(q) || n.split(/\s+/).some((w) => w.startsWith(q));
}

/**
 * The shared feed — a little family social space. Posts carry multiple photos
 * and videos (swipeable carousel), tagged members, shared comments, and emoji
 * reactions, all live via Supabase. Names/tags resolve from a separate profiles
 * query (no PostgREST embed) so an ambiguous relationship can't blank the feed.
 */
export function PostsView({ seed, onBack }: { seed: Post[]; onBack?: () => void }) {
  const { user, userId, isAdmin, promptSignIn } = useIdentity();
  const configured = isSupabaseConfigured;

  // The REAL signed-in uid, straight from context (available on the first
  // client tick via the identity snapshot — no auth round-trip). Deliberately
  // not previewAsId: uid gates writes + ownership, which always belong to the
  // real account.
  const uid = userId;
  const uidRef = useRef<string | null>(uid);
  uidRef.current = uid;
  const [dbPosts, setDbPosts] = useState<FeedPost[]>([]);
  const [dbComments, setDbComments] = useState<Record<string, CommentItem[]>>({});
  const [dbCommentReactions, setDbCommentReactions] = useState<Record<string, CommentReactionRow[]>>({});
  const [dbReactions, setDbReactions] = useState<Record<string, ReactionRow[]>>({});
  const [members, setMembers] = useState<Member[]>([]);
  const [feedLoaded, setFeedLoaded] = useState(false);
  const [added, setAdded] = useState<FeedPost[]>([]); // local fallback only
  // Posts this device flagged as inappropriate — hidden locally for the flagger
  // immediately (persisted), while the 2-flag→hidden-for-everyone auto-hold (RLS)
  // handles public removal. content_reports is admin-read-only, so this is
  // device-local by design ("hidden at least for them in the meantime").
  const [flaggedByMe, setFlaggedByMe] = useState<Set<string>>(new Set());
  useEffect(() => {
    try {
      const ids = JSON.parse(localStorage.getItem("mlr.flaggedPosts") || "[]");
      if (Array.isArray(ids)) setFlaggedByMe(new Set(ids));
    } catch {}
  }, []);
  const hidePostLocally = (id: string) =>
    setFlaggedByMe((prev) => {
      const next = new Set(prev);
      next.add(id);
      try { localStorage.setItem("mlr.flaggedPosts", JSON.stringify([...next])); } catch {}
      return next;
    });
  // Whether the DB has the occurred_at column yet (migration 0005). Until then
  // we fall back to created_at and hide the backdate controls.
  const [hasOccurredAt, setHasOccurredAt] = useState(false);

  const [text, setText] = useState("");
  const { files, previews, add: pickFiles, removeAt: removePreview, reset: resetMedia } = useMediaPicker();
  const [tagIds, setTagIds] = useState<string[]>([]);
  const [tagPickerOpen, setTagPickerOpen] = useState(false);
  const [tagQuery, setTagQuery] = useState("");
  const [filterTaggedMe, setFilterTaggedMe] = useState(false);
  // Composer is collapsed by default (just the "Share something…" box); the
  // photo/tag/date controls reveal once it's focused.
  const [composerOpen, setComposerOpen] = useState(false);
  // Tap a member's avatar/name → their contact/pay popup.
  const [memberSheet, setMemberSheet] = useState<{ id: string; name: string; avatar?: string | null } | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  // Which picked files failed to upload, so the composer can name them and offer
  // a retry of just those instead of making the author re-pick everything.
  const [failedUploads, setFailedUploads] = useState<{ name: string; reason: string }[]>([]);
  // Files that DID reach the mini, keyed by the File itself, so a retry re-sends
  // only what failed. A ref (not state) because it must survive re-renders
  // without triggering them, and it's cleared whenever the picked set changes.
  const doneUploads = useRef(
    new Map<File, { path: string; type: MediaType; thumbnailUrl: string | null; capturedAt: string | null; capturedAtSource: CapturedAtSource | null }>()
  );
  // The picked set changed (added, removed, or reset), so the last attempt's
  // failure list no longer describes it — and anything remembered for a file
  // that's since been removed should be forgotten. `files` is state inside
  // useMediaPicker, so this fires only on a real change, not every render.
  useEffect(() => {
    setFailedUploads([]);
    const keep = new Set(files);
    for (const f of doneUploads.current.keys()) if (!keep.has(f)) doneUploads.current.delete(f);
  }, [files]);
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  // Which comment's emoji picker is open.
  const [commentPickerFor, setCommentPickerFor] = useState<string | null>(null);
  // Which comment reaction chip is expanded to show who reacted.
  const [commentReactorsFor, setCommentReactorsFor] = useState<{ commentId: string; emoji: string } | null>(null);
  // Which reaction chip is expanded to show who reacted ({postId, emoji}).
  const [reactorsFor, setReactorsFor] = useState<{ postId: string; emoji: string } | null>(null);
  const [hidden, setHidden] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  // Composer "when": default off = posts as now(); on = backdate to this moment.
  const [customWhen, setCustomWhen] = useState(false);
  const [whenValue, setWhenValue] = useState("");
  // Which post is open in the consolidated editor (author/admin).
  const [editingId, setEditingId] = useState<string | null>(null);
  // Which post's comment composer is open full-screen (Sheet).
  const [commentSheetFor, setCommentSheetFor] = useState<string | null>(null);
  // Timeline jump filter: "" = whole feed, else a "YYYY-MM" month or "YYYY-MM-DD" day.
  const [jump, setJump] = useState("");
  // Filters/tagging live behind one button now (collapsed by default) so the
  // feed header isn't three stacked rows of controls.
  const [filtersOpen, setFiltersOpen] = useState(false);
  // "Also add these photos to an album" — optional, Main Feed only. The
  // same media is referenced into the chosen album (no re-upload).
  const [albumOptions, setAlbumOptions] = useState<DropBox[]>([]);
  const [alsoAlbum, setAlsoAlbum] = useState(false);
  const [albumId, setAlbumId] = useState<string | null>(null);
  useEffect(() => {
    if (!configured || !uid) return;
    let alive = true;
    fetchDropBoxes(uid, false).then((bs) => {
      if (alive) setAlbumOptions(bs.filter((b) => !b.archivedAt));
    });
    return () => {
      alive = false;
    };
  }, [configured, uid]);
  // Full-screen photo viewer (tap a photo to see the whole, uncropped image).
  // The Lightbox owns its open/close animation; keying it by url remounts it
  // cleanly when you tap from one photo straight to another. `photos` carries
  // every photo in the same post/comment so the viewer can SWIPE between them
  // without closing and reopening (videos are excluded — they play inline).
  const [lightbox, setLightbox] = useState<{ url: string; photos: string[] } | null>(null);
  const openPhoto = (url: string, photos: string[]) => setLightbox({ url, photos });
  // Deep-link from the Notifications tab (/posts?post=<id>): once the real
  // feed data has loaded (feedLoaded — NOT the unrelated `loaded` flag above,
  // which just tracks a localStorage read), scroll that post into view and
  // flash a ring around it. useDeepLinkFlash polls for the DOM node (it may
  // not exist yet — a trimmed cold-open snapshot or a slow first fetch can
  // both land after this effect would otherwise have given up once) and
  // useUrlParam re-arms if a second notification points at a new post while
  // already on this page (Next doesn't remount for a same-route navigation).
  const focusPostId = useUrlParam("post");
  const flashId = useDeepLinkFlash("post-", focusPostId, feedLoaded);
  // A post_comment/post_reply/post_mention notification also carries &comment=
  // (the specific new/mentioning comment), so a tap lands right on it instead
  // of just the post it's on — same scroll-and-flash mechanism, a second
  // independent instance of the hook targeting comment DOM nodes instead of
  // post ones.
  const focusCommentId = useUrlParam("comment");
  const flashCommentId = useDeepLinkFlash("comment-", focusCommentId, feedLoaded);

  const inputRef = useRef<HTMLInputElement>(null);
  const [scheduleRefetch, cancelRefetch] = useDebouncedCallback(120);

  // ---- Shared feed from the database ----
  const refetch = async () => {
    const sb = supabase;
    if (!sb) return;
    const others = Promise.all([
      sb.from("post_media").select("post_id, storage_path, thumbnail_url, media_type, position, captured_at, captured_at_source").order("position", { ascending: true }),
      sb.from("post_comments").select("id, post_id, text, created_at, author_id").order("created_at", { ascending: true }),
      sb.from("post_reactions").select("post_id, user_id, emoji"),
      sb.from("post_tags").select("post_id, tagged_user_id"),
      sb.from("post_comment_mentions").select("comment_id, mentioned_user_id"),
      // Comment attachments (0162). Pre-migration this errors (42P01) and
      // supabase-js hands back `{ data: null }` rather than throwing, so the
      // feed simply renders comments with no media — same degrade as elsewhere.
      sb.from("post_comment_media").select("comment_id, storage_path, thumbnail_url, media_type, position").order("position", { ascending: true }),
      sb.from("profiles").select("id, display_name, full_name, avatar_url"),
      // Comment reactions (0223). Pre-migration this errors and resolves with
      // `{ data: null }`, so comments simply show no reactions.
      sb.from("comment_reactions").select("comment_id, user_id, emoji"),
    ]);
    // Prefer the timeline anchor (occurred_at). If the migration hasn't run yet,
    // the column is missing — fall back to created_at so the feed still loads.
    const withOcc = await sb
      .from("posts")
      .select("id, text, image_path, created_at, occurred_at, author_id, status")
      .order("occurred_at", { ascending: false });
    let postRowsRaw: PostRow[];
    let occ = true;
    if (withOcc.error) {
      // status column missing (0040 not yet run) but occurred_at present? Keep
      // the timeline ordering; only drop to created_at if occurred_at is gone too.
      const withoutStatus = await sb
        .from("posts")
        .select("id, text, image_path, created_at, occurred_at, author_id")
        .order("occurred_at", { ascending: false });
      if (!withoutStatus.error) {
        postRowsRaw = (withoutStatus.data ?? []) as unknown as PostRow[];
      } else {
        const base = await sb
          .from("posts")
          .select("id, text, image_path, created_at, author_id")
          .order("created_at", { ascending: false });
        postRowsRaw = (base.data ?? []) as unknown as PostRow[];
        occ = false;
      }
    } else {
      postRowsRaw = (withOcc.data ?? []) as unknown as PostRow[];
    }
    setHasOccurredAt(occ);
    const [mediaRes, commentsRes, reactionsRes, tagsRes, commentMentionsRes, commentMediaRes, profilesRes, commentReactionsRes] = await others;
    // Pre-0173 fallback: thumbnail_url doesn't exist on this project yet — retry
    // without it rather than losing post/comment media entirely (an unknown
    // column makes the whole select error, so `mediaRes.data` would otherwise
    // come back null and the feed would render with no photos at all).
    let mediaRows = (mediaRes.data ?? []) as unknown as MediaRow[];
    if (mediaRes.error) {
      // Step back one migration at a time: 0176's capture date, then 0173's
      // thumbnail — losing an enrichment beats losing every photo.
      const retryNoTaken = await sb.from("post_media").select("post_id, storage_path, thumbnail_url, media_type, position").order("position", { ascending: true });
      if (!retryNoTaken.error) {
        mediaRows = (retryNoTaken.data ?? []) as unknown as MediaRow[];
      } else {
        const retry = await sb.from("post_media").select("post_id, storage_path, media_type, position").order("position", { ascending: true });
        mediaRows = (retry.data ?? []) as unknown as MediaRow[];
      }
    }
    let commentMediaRows = (commentMediaRes.data ?? []) as unknown as CommentMediaRow[];
    if (commentMediaRes.error) {
      const retry = await sb.from("post_comment_media").select("comment_id, storage_path, media_type, position").order("position", { ascending: true });
      commentMediaRows = (retry.data ?? []) as unknown as CommentMediaRow[];
    }

    const names = new Map<string, string>();
    const avatars = new Map<string, string | null>();
    const memberList: Member[] = [];
    for (const p of (profilesRes.data ?? []) as { id: string; display_name: string | null; full_name: string | null; avatar_url: string | null }[]) {
      // Fallback chain for a blank display_name: first name off full_name
      // (first-name-only keeps the PrivateName posture), then generic "Member".
      const n = p.display_name?.trim() || p.full_name?.trim().split(/\s+/)[0] || "Member";
      names.set(p.id, n);
      avatars.set(p.id, p.avatar_url);
      memberList.push({ id: p.id, name: n, avatarUrl: p.avatar_url });
    }
    memberList.sort((a, b) => a.name.localeCompare(b.name));
    setMembers(memberList);
    const nameOf = (id: string) => names.get(id) || "Member";
    const avatarOf = (id: string) => avatars.get(id) ?? null;

    const mediaByPost: Record<string, Media[]> = {};
    for (const m of mediaRows) {
      (mediaByPost[m.post_id] ||= []).push({
        url: m.storage_path.startsWith("http")
          ? m.storage_path
          : sb.storage.from(BUCKET).getPublicUrl(m.storage_path).data.publicUrl,
        type: m.media_type === "video" ? "video" : "image",
        path: m.storage_path,
        thumbnailUrl: m.thumbnail_url ?? null,
        capturedAt: m.captured_at ?? null,
        capturedAtSource: (m.captured_at_source as CapturedAtSource | null) ?? null,
      });
    }

    const tagsByPost: Record<string, Tag[]> = {};
    for (const t of (tagsRes.data ?? []) as unknown as TagRow[]) {
      (tagsByPost[t.post_id] ||= []).push({ id: t.tagged_user_id, name: nameOf(t.tagged_user_id) });
    }

    const postRows = postRowsRaw;
    const mappedPosts = postRows.map((r) => {
      const media = mediaByPost[r.id]?.length
        ? mediaByPost[r.id]
        : r.image_path
          ? [{ url: sb.storage.from(BUCKET).getPublicUrl(r.image_path).data.publicUrl, type: "image" as const }]
          : [];
      return {
        id: r.id,
        author: nameOf(r.author_id),
        authorId: r.author_id,
        authorAvatar: avatarOf(r.author_id),
        ts: r.occurred_at || r.created_at,
        text: r.text || undefined,
        media,
        tags: tagsByPost[r.id] ?? [],
        status: r.status ?? undefined,
      };
    });
    setDbPosts(mappedPosts);

    const mentionsByComment: Record<string, string[]> = {};
    for (const m of (commentMentionsRes.data ?? []) as unknown as CommentMentionRow[]) {
      (mentionsByComment[m.comment_id] ||= []).push(m.mentioned_user_id);
    }

    const mediaByComment: Record<string, Media[]> = {};
    for (const m of commentMediaRows) {
      (mediaByComment[m.comment_id] ||= []).push({
        url: m.storage_path.startsWith("http")
          ? m.storage_path
          : sb.storage.from(BUCKET).getPublicUrl(m.storage_path).data.publicUrl,
        type: m.media_type === "video" ? "video" : "image",
        path: m.storage_path,
        thumbnailUrl: m.thumbnail_url ?? null,
      });
    }

    const byPost: Record<string, CommentItem[]> = {};
    for (const c of (commentsRes.data ?? []) as unknown as CommentRow[]) {
      (byPost[c.post_id] ||= []).push({ id: c.id, author: nameOf(c.author_id), authorAvatar: avatarOf(c.author_id), authorId: c.author_id, text: c.text, ts: c.created_at, mentions: mentionsByComment[c.id] ?? [], media: mediaByComment[c.id] ?? [] });
    }
    setDbComments(byPost);

    const reByPost: Record<string, ReactionRow[]> = {};
    for (const r of (reactionsRes.data ?? []) as unknown as ReactionRow[]) (reByPost[r.post_id] ||= []).push(r);
    setDbReactions(reByPost);

    const reByComment: Record<string, CommentReactionRow[]> = {};
    for (const r of (commentReactionsRes.data ?? []) as unknown as CommentReactionRow[]) (reByComment[r.comment_id] ||= []).push(r);
    setDbCommentReactions(reByComment);

    setFeedLoaded(true);

    // Persist a TRIMMED snapshot for the next cold open: just the top of the
    // feed (what's visible before any scrolling) with its comments/reactions,
    // never the whole history — a big feed would blow the 200KB persist cap
    // anyway. uid-scoped (posts are members-only under 0081), read back by the
    // seed effect below.
    const uidNow = uidRef.current;
    if (uidNow) {
      const top = mappedPosts.slice(0, POSTS_SNAPSHOT_COUNT);
      const topIds = new Set(top.map((p) => p.id));
      const trim = <T,>(all: Record<string, T>) =>
        Object.fromEntries(Object.entries(all).filter(([id]) => topIds.has(id)));
      writePersisted<PostsFeedSnapshot>(`postsFeed.${uidNow}`, {
        posts: top,
        comments: trim(byPost),
        reactions: trim(reByPost),
        members: memberList,
        hasOccurredAt: occ,
      });
    }
  };

  // Cold-open seed: paint the persisted top-of-feed immediately (post-mount,
  // hydration-safe) while the full refetch runs behind it. Skipped once the
  // real fetch has landed, and never re-applied after.
  const feedSeededRef = useRef(false);
  useEffect(() => {
    if (!configured || !uid || feedSeededRef.current || feedLoaded) return;
    const snap = readPersisted<PostsFeedSnapshot>(`postsFeed.${uid}`);
    if (!snap) return;
    feedSeededRef.current = true;
    setDbPosts(snap.posts);
    // `media` on a comment is new (0162), so a snapshot written by an older
    // build has none — normalize it rather than letting the render read
    // undefined.length.
    setDbComments(
      Object.fromEntries(
        Object.entries(snap.comments).map(([postId, list]) => [
          postId,
          list.map((c) => ({ ...c, media: c.media ?? [] })),
        ]),
      ),
    );
    setDbReactions(snap.reactions);
    setMembers(snap.members);
    setHasOccurredAt(snap.hasOccurredAt);
    setFeedLoaded(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, feedLoaded]);

  useEffect(() => {
    const sb = supabase;
    if (!sb) {
      setFeedLoaded(true);
      return;
    }
    refetch();
    // Coalesce bursts of row events into a single refetch (the feed pulls ~6
    // queries each time), so a flurry of posts/reactions can't storm the DB.
    const fire = () => scheduleRefetch(() => void refetch());
    const ch = sb
      .channel("posts-feed")
      .on("postgres_changes", { event: "*", schema: "public", table: "posts" }, fire)
      .on("postgres_changes", { event: "*", schema: "public", table: "post_media" }, fire)
      .on("postgres_changes", { event: "*", schema: "public", table: "post_comments" }, fire)
      .on("postgres_changes", { event: "*", schema: "public", table: "post_comment_mentions" }, fire)
      .on("postgres_changes", { event: "*", schema: "public", table: "post_comment_media" }, fire)
      .on("postgres_changes", { event: "*", schema: "public", table: "post_reactions" }, fire)
      .on("postgres_changes", { event: "*", schema: "public", table: "comment_reactions" }, fire)
      .on("postgres_changes", { event: "*", schema: "public", table: "post_tags" }, fire)
      .subscribe();
    return () => {
      cancelRefetch();
      sb.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      setHidden(JSON.parse(localStorage.getItem(LS.hidden) || "[]"));
    } catch {
      /* ignore */
    }
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (loaded) { try { localStorage.setItem(LS.hidden, JSON.stringify(hidden)); } catch { /* ignore */ } }
  }, [hidden, loaded]);

  const toggleTag = (id: string) => setTagIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  // Reporting is tied to identity — route a guest to sign-in first. Returns true
  // if it handled the guest (so the caller stops).
  const requireSignIn = () => {
    if (!user) { promptSignIn(); return true; }
    return false;
  };

  const openFacebook = (caption?: string) => {
    if (caption) navigator.clipboard.writeText(caption).catch(() => {});
    window.open(FAMILY_FEST.facebookGroupUrl, "_blank", "noreferrer");
  };
  const shareOut = async (p: FeedPost) => {
    const nav = navigator as Navigator & { canShare?: (d?: ShareData) => boolean };
    const data: ShareData = { title: FAMILY_FEST.shortName, text: p.text || FAMILY_FEST.shortName };
    if (nav.share && nav.canShare?.(data)) {
      try { await nav.share(data); return; } catch { return; }
    }
    openFacebook(p.text);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) { promptSignIn(); return; }
    if (!text.trim() && files.length === 0) return;
    const caption = text.trim();

    // Friendly client-side guards (the server re-checks both — see lib/moderation).
    if (caption.length > POST_TEXT_MAX) {
      setStatus(`That's a long one — please keep posts under ${POST_TEXT_MAX.toLocaleString()} characters.`);
      window.setTimeout(() => setStatus(null), 7000);
      return;
    }
    const badFile = files.map(fileRejectionReason).find(Boolean);
    if (badFile) {
      setStatus(badFile);
      window.setTimeout(() => setStatus(null), 7000);
      return;
    }

    if (configured && supabase) {
      if (!uid) { setStatus("One sec — finishing sign-in. Try again."); return; }
      setPosting(true);
      setFailedUploads([]); // this attempt gets a fresh verdict
      try {
        // Upload everything FIRST, so a failure can never leave a half-finished
        // post. Photos are compressed to web JPEGs (smaller + faster, fixes
        // HDR/HEIC display); videos upload as-is. All media goes to the Mac-mini
        // media server (no size cap); storage_path holds the full mini URL.
        const token = (await supabase.auth.getSession()).data.session?.access_token;
        if (!token) throw new Error("Not signed in.");
        const totalBytes = files.reduce((s, f) => s + f.size, 0) || 1;
        let doneBytes = 0;
        setProgress(0);
        // Upload each file INDEPENDENTLY and keep going after a failure, rather
        // than letting the first bad file abort the batch. Before this, one
        // oversized video in a 10-photo post threw out of the loop: the photos
        // already on the mini were orphaned, the rest were never attempted, and
        // the author got one generic "Couldn't post" with no clue which file was
        // the problem — so their only move was to re-pick all ten and hope.
        //
        // Successful uploads are remembered on `doneUploads` (keyed by the File)
        // so a retry only re-sends what actually failed.
        const failures: { name: string; reason: string }[] = [];
        for (let i = 0; i < files.length; i++) {
          const raw = files[i];
          if (doneUploads.current.has(raw)) { doneBytes += raw.size; continue; } // already up from a previous attempt
          const isVideo = raw.type.startsWith("video");
          try {
            // "Date taken" has to be read off the ORIGINAL file — prepareImageForUpload
            // strips it. Captured for every post photo (not just album-bound
            // ones) so it's stored on post_media and still available if these
            // photos are added to an album later.
            const taken = isVideo ? { iso: null, source: null } : await capturedAtForFile(raw);
            const f = isVideo ? raw : await prepareImageForUpload(raw);
            const res = await uploadToMini(f, token, {
              capturedAt: taken.iso,
              capturedAtSource: taken.source,
              onProgress: (loaded, total) => {
                const frac = total ? loaded / total : 0;
                setProgress(Math.min(99, Math.round(((doneBytes + frac * raw.size) / totalBytes) * 100)));
              },
            });
            doneUploads.current.set(raw, { path: res.url, type: isVideo ? "video" : "image", thumbnailUrl: res.thumbnailUrl, capturedAt: res.capturedAt, capturedAtSource: res.capturedAtSource });
          } catch (e) {
            failures.push({ name: raw.name || (isVideo ? "a video" : "a photo"), reason: uploadErrorMessage(e) });
          }
          doneBytes += raw.size;
        }
        // Stop before creating the post so nothing is published half-complete —
        // name what failed and let them retry just those, or remove them.
        if (failures.length) {
          setFailedUploads(failures);
          setStatus(
            `${files.length - failures.length} of ${files.length} uploaded · ${describeFailedUploads(failures)}`
          );
          setPosting(false);
          setProgress(null);
          return;
        }
        const uploaded = files.map((raw) => doneUploads.current.get(raw)!);
        setProgress(100);
        // Backdate when the author chose a different moment (and the DB supports
        // it). Otherwise the column default now() lands the post today.
        const occurredAt =
          hasOccurredAt && customWhen && whenValue ? new Date(whenValue).toISOString() : null;
        // AI text screen (fail-open): photos/videos are screened server-side at
        // /upload; this covers the caption. Flagged → create it held for review.
        const heldForText = caption ? await moderatePostText(caption, token) : false;
        // Atomic create via the create_post RPC (0080): posts + media + tags
        // land in ONE transaction, so a mid-write failure can never leave a
        // live half-finished post behind a "Couldn't post" error.
        const { data: rpcPostId, error: rpcErr } = await supabase.rpc("create_post", {
          p_caption: caption || null,
          p_occurred_at: occurredAt,
          p_media: uploaded.map((u) => ({ path: u.path, type: u.type, thumbnail: u.thumbnailUrl, capturedAt: u.capturedAt, capturedAtSource: u.capturedAtSource })),
          p_tags: tagIds,
          p_held: heldForText,
        });
        if (rpcErr && !isMissingFunction(rpcErr)) throw rpcErr;
        let newPostId: string | null = (rpcPostId as string | null) ?? null;
        if (rpcErr) {
          // Pre-migration fallback (0080 not applied yet): the old
          // multi-insert path — non-transactional, but the feature still works
          // until the migration runs (the MigrationHint-style degrade).
          const { data: np, error: insErr } = await supabase
            .from("posts")
            .insert({ author_id: uid, text: caption || null, ...(heldForText ? { status: "pending" } : {}), ...(occurredAt ? { occurred_at: occurredAt } : {}) })
            .select("id, status")
            .single();
          if (insErr) throw insErr;
          const postId = (np as { id: string; status: string } | null)?.id;
          if (!postId) throw new Error("Could not create the post.");
          newPostId = postId;
          for (let i = 0; i < uploaded.length; i++) {
            const { error: medErr } = await insertMediaRow("post_media", {
              post_id: postId, storage_path: uploaded[i].path, media_type: uploaded[i].type, position: i, thumbnail_url: uploaded[i].thumbnailUrl,
              captured_at: uploaded[i].capturedAt, captured_at_source: uploaded[i].capturedAtSource,
            });
            if (medErr) throw medErr;
          }
          if (tagIds.length) {
            const { error: tagErr } = await supabase
              .from("post_tags")
              .insert(tagIds.map((t) => ({ post_id: postId, tagged_user_id: t })));
            if (tagErr) throw tagErr;
          }
        }
        // Optionally reference the same uploaded media into a shared album
        // — NO re-upload; the album row points at the same mini URL, so
        // moderation carries over. Best-effort: a failure here never undoes the
        // post that already succeeded.
        if (alsoAlbum && albumId && uploaded.length) {
          for (const u of uploaded) {
            try { await addDropBoxMedia(albumId, u.path, u.type, u.thumbnailUrl, u.capturedAt, u.capturedAtSource); } catch { /* keep going */ }
          }
        }
        await refetch();
        // Clear the remembered uploads too — a later post must never reuse a
        // url from this one (resetMedia empties `files`, which the effect above
        // then prunes against, but be explicit rather than rely on ordering).
        doneUploads.current.clear();
        setFailedUploads([]);
        setText(""); resetMedia(); setTagIds([]); setTagPickerOpen(false);
        setCustomWhen(false); setWhenValue(""); setComposerOpen(false); setAlsoAlbum(false);
        // `heldForText`/`p_held` only reflects OUR OWN client-side AI text
        // pre-check — it says nothing about whether a server-side hold (a
        // photo/video verdict trigger) separately auto-held the row. The
        // RPC/insert reports success either way (the trigger never throws),
        // so re-check the row's ACTUAL resulting status before claiming it's
        // visible — otherwise a silently-held post looks like a normal,
        // successful post to its own author, with no way to tell it never
        // showed up for anyone else.
        let finalStatus: string | null = null;
        if (newPostId) {
          const { data: freshPost } = await supabase
            .from("posts")
            .select("status")
            .eq("id", newPostId)
            .maybeSingle();
          finalStatus = (freshPost as { status: string } | null)?.status ?? null;
        }
        setStatus(
          finalStatus === "pending"
            ? "Posted — held for admin review (only you and admins can see it until then) ⏳"
            : finalStatus === "hidden"
            ? "Posted — held for admin review (only you and admins can see it until then) ⏳"
            : "Posted — everyone can see it now ✓",
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : "please try again";
        const friendly = /max|size|large|exceed|413|payload/i.test(msg) ? "that file was too big to upload." : msg;
        setStatus(`Couldn't post: ${friendly}`);
      } finally {
        setPosting(false);
        setProgress(null);
        window.setTimeout(() => setStatus(null), 7000);
      }
      return;
    }

    // ---- local fallback (no backend) ----
    const post: FeedPost = {
      id: `local-${Date.now()}`,
      author: user.name,
      ts: customWhen && whenValue ? new Date(whenValue).toISOString() : new Date().toISOString(),
      text: caption || undefined,
      media: previews,
      tags: tagIds.map((t) => ({ id: t, name: members.find((m) => m.id === t)?.name || "Member" })),
    };
    setAdded((prev) => [post, ...prev]);
    setText(""); resetMedia(); setTagIds([]); setTagPickerOpen(false);
    setCustomWhen(false); setWhenValue(""); setComposerOpen(false);
    setStatus("Posted to the feed ✓");
    window.setTimeout(() => setStatus(null), 7000);
  };

  const nameById = (id: string) => (id === uid ? "You" : members.find((m) => m.id === id)?.name || "Member");
  const openMember = (id: string | undefined, name: string, avatar?: string | null) => {
    if (id) setMemberSheet({ id, name, avatar });
  };
  const toggleReactors = (postId: string, emoji: string) =>
    setReactorsFor((cur) => (cur && cur.postId === postId && cur.emoji === emoji ? null : { postId, emoji }));
  // My reaction, with an optimistic override while a toggle is in flight.
  // dbReactions only updates after the refetch, so without the override a fast
  // second tap on the same emoji would read the stale value and re-upsert
  // instead of deleting — the reaction would stick on. The intent lives in a
  // ref (setState is async, so a handler firing before the re-render must not
  // read stale state) mirrored into state for rendering, and toggles are
  // chained per post so they hit the server in tap order. The override is
  // dropped once the LAST in-flight toggle's refetch lands (reconcile).
  const pendingReaction = useRef(new Map<string, string | null>());
  const reactionChain = useRef(new Map<string, Promise<void>>());
  const [optimisticReaction, setOptimisticReaction] = useState<Record<string, string | null>>({});
  const dbReaction = (postId: string) => dbReactions[postId]?.find((r) => r.user_id === uid)?.emoji ?? null;
  const myReaction = (postId: string) =>
    postId in optimisticReaction ? optimisticReaction[postId] : dbReaction(postId);
  const reactionSummary = (postId: string) => reactionCounts(dbReactions[postId] ?? []);
  const react = async (postId: string, emoji: string) => {
    setPickerFor(null);
    if (!supabase || !uid) { promptSignIn(); return; }
    // Read the in-flight intent (not state) so a second tap sees the first.
    const current = pendingReaction.current.has(postId) ? pendingReaction.current.get(postId)! : dbReaction(postId);
    const next = current === emoji ? null : emoji;
    pendingReaction.current.set(postId, next);
    setOptimisticReaction((prev) => ({ ...prev, [postId]: next }));
    const op = (reactionChain.current.get(postId) ?? Promise.resolve())
      .then(() => toggleReaction({ table: "post_reactions", idColumn: "post_id", itemId: postId, userId: uid, emoji, current }))
      .then(() => refetch())
      .catch(() => {})
      .finally(() => {
        // Only the tail of the chain reconciles — earlier completions must not
        // wipe a newer tap's optimistic intent.
        if (reactionChain.current.get(postId) === op) {
          reactionChain.current.delete(postId);
          pendingReaction.current.delete(postId);
          setOptimisticReaction((prev) => {
            const { [postId]: _done, ...rest } = prev;
            return rest;
          });
        }
      });
    reactionChain.current.set(postId, op);
    await op;
  };

  // Comment reactions: same optimistic/chained toggle as `react` above, keyed
  // by comment id.
  const pendingCommentReaction = useRef(new Map<string, string | null>());
  const commentReactionChain = useRef(new Map<string, Promise<void>>());
  const [optimisticCommentReaction, setOptimisticCommentReaction] = useState<Record<string, string | null>>({});
  const dbCommentReaction = (commentId: string) => dbCommentReactions[commentId]?.find((r) => r.user_id === uid)?.emoji ?? null;
  const myCommentReaction = (commentId: string) =>
    commentId in optimisticCommentReaction ? optimisticCommentReaction[commentId] : dbCommentReaction(commentId);
  const reactToComment = async (commentId: string, emoji: string) => {
    setCommentPickerFor(null);
    if (!supabase || !uid) { promptSignIn(); return; }
    const current = pendingCommentReaction.current.has(commentId) ? pendingCommentReaction.current.get(commentId)! : dbCommentReaction(commentId);
    const next = current === emoji ? null : emoji;
    pendingCommentReaction.current.set(commentId, next);
    setOptimisticCommentReaction((prev) => ({ ...prev, [commentId]: next }));
    const op = (commentReactionChain.current.get(commentId) ?? Promise.resolve())
      .then(() => toggleReaction({ table: "comment_reactions", idColumn: "comment_id", itemId: commentId, userId: uid, emoji, current }))
      .then(() => refetch())
      .catch(() => {})
      .finally(() => {
        if (commentReactionChain.current.get(commentId) === op) {
          commentReactionChain.current.delete(commentId);
          pendingCommentReaction.current.delete(commentId);
          setOptimisticCommentReaction((prev) => {
            const { [commentId]: _done, ...rest } = prev;
            return rest;
          });
        }
      });
    commentReactionChain.current.set(commentId, op);
    await op;
  };

  const addComment = async (postId: string, body: string, mentionIds: string[] = [], commentFiles: File[] = []) => {
    const t = body.trim();
    // A photo with no words is a perfectly good comment (mirrors the post
    // composer's "text OR at least one file" rule).
    if (!t && commentFiles.length === 0) return;
    if (!supabase || !uid) { promptSignIn(); return; }
    const { data, error } = await supabase.from("post_comments").insert({ post_id: postId, author_id: uid, text: t }).select("id").single();
    if (error) return;
    const commentId = (data as { id: string } | null)?.id;
    if (commentId && mentionIds.length) {
      await supabase.from("post_comment_mentions").insert(mentionIds.map((id) => ({ comment_id: commentId, mentioned_user_id: id })));
    }
    // Attachments (0162), same pipeline as a post's media: compress photos to
    // web JPEGs, pass videos through, upload to the mini under the DEFAULT
    // "posts" category — which the mini moderates INLINE, so any flagged
    // verdict already exists in media_moderation by the time these rows land
    // and the DB trigger holds the comment for review with no client help.
    if (commentId && commentFiles.length) {
      const token = (await supabase.auth.getSession()).data.session?.access_token;
      if (token) {
        let pos = 0;
        for (const raw of commentFiles) {
          const isVideo = raw.type.startsWith("video");
          const f = isVideo ? raw : await prepareImageForUpload(raw);
          const res = await uploadToMini(f, token);
          await insertMediaRow("post_comment_media", {
            comment_id: commentId, storage_path: res.url, media_type: isVideo ? "video" : "image", position: pos++, thumbnail_url: res.thumbnailUrl,
          });
        }
      }
    }
    await refetch();
  };
  const removeComment = async (commentId: string) => {
    if (!supabase) return;
    await supabase.from("post_comments").delete().eq("id", commentId);
    await refetch();
  };

  const canEditPost = (p: FeedPost) => configured && (isAdmin || (!!uid && p.authorId === uid));

  const canDeletePost = (p: FeedPost, isAdded: boolean) =>
    configured ? isAdmin || (!!uid && p.authorId === uid) : isAdmin || (isAdded && !!user && p.author === user.name);
  const deletePost = async (p: FeedPost, isAdded: boolean) => {
    if (!window.confirm("Delete this post?")) return;
    if (configured && supabase) {
      await supabase.from("posts").delete().eq("id", p.id);
      await refetch();
      return;
    }
    if (isAdded) setAdded((prev) => prev.filter((x) => x.id !== p.id));
    else setHidden((prev) => [...prev, p.id]);
  };

  const visibleDbPosts = dbPosts.filter((p) => !flaggedByMe.has(p.id));
  const shownPosts = configured && filterTaggedMe && uid ? visibleDbPosts.filter((p) => p.tags.some((t) => t.id === uid)) : visibleDbPosts;
  const feed: { post: FeedPost; isAdded: boolean }[] = configured
    ? shownPosts.map((p) => ({ post: p, isAdded: false }))
    : [
        ...added.map((p) => ({ post: p, isAdded: true })),
        ...seed
          .filter((s) => !hidden.includes(s.id))
          .map((s) => ({ post: { id: s.id, author: s.author, ts: s.ts, text: s.text, media: [], tags: [], gradient: s.gradient, emoji: s.emoji } as FeedPost, isAdded: false })),
      ];

  const tagMembers = members.filter((m) => matchesName(m.name, tagQuery));

  // ---- Timeline: sort newest-first, filter by the jump selection, group by day ----
  const sortedFeed = [...feed].sort((a, b) => new Date(b.post.ts).getTime() - new Date(a.post.ts).getTime());
  const monthsPresent = Array.from(new Set(sortedFeed.map(({ post }) => dayKey(post.ts).slice(0, 7)))); // already desc
  const filteredFeed = jump ? sortedFeed.filter(({ post }) => dayKey(post.ts).startsWith(jump)) : sortedFeed;
  const dayGroups = groupByDay(filteredFeed, (item) => item.post.ts);
  const monthLabel = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString(undefined, { month: "long", year: "numeric" });

  return (
    <div className="space-y-3">
      {/* One slim bar: back, title, filter. It sticks so Back is always in reach
          on a long feed. These used to be two separate rows plus padding, which
          left a big empty band at the top of the screen. */}
      <header className="sticky top-[var(--band-h)] z-30 -mx-4 flex min-h-12 items-center bg-background/60 px-1.5 backdrop-blur-lg">
        {onBack ? (
          <button type="button" onClick={onBack} aria-label="Back to Feed" className="press flex h-11 w-11 shrink-0 items-center justify-center text-primary">
            <Icon name="back" size={26} strokeWidth={2.4} />
          </button>
        ) : (
          <span className="w-2.5 shrink-0" />
        )}
        <h1 className="min-w-0 flex-1 truncate text-xl font-bold tracking-tight">Family Feed</h1>
        {configured && user && (
          <button
            type="button"
            onClick={() => setFiltersOpen((o) => !o)}
            aria-expanded={filtersOpen}
            aria-label={filterTaggedMe || jump ? "Filter posts (on)" : "Filter posts"}
            className={`press flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${filterTaggedMe || jump ? "bg-primary/15 text-primary" : "text-primary"}`}
          >
            <Icon name="filter" size={22} strokeWidth={2.2} />
          </button>
        )}
      </header>

      {/* Collapsed-by-default filters + tagging panel (opened by the button). */}
      {configured && user && filtersOpen && (
        <div className="space-y-3 rounded-2xl bg-card p-3 ring-1 ring-border">
          <div className="flex gap-2 text-xs">
            <button onClick={() => setFilterTaggedMe(false)} className={`press rounded-full px-3 py-1.5 font-medium ${!filterTaggedMe ? "bg-primary text-white" : "bg-background text-foreground/60 ring-1 ring-border"}`}>
              Everyone
            </button>
            <button onClick={() => setFilterTaggedMe(true)} className={`press rounded-full px-3 py-1.5 font-medium ${filterTaggedMe ? "bg-primary text-white" : "bg-background text-foreground/60 ring-1 ring-border"}`}>
              🏷️ Tagged me
            </button>
          </div>
          {feed.length > 0 && (monthsPresent.length > 1 || jump) && (
            <div className="space-y-2 border-t border-border pt-2.5">
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                <button onClick={() => setJump("")} className={`press shrink-0 rounded-full px-3 py-1.5 text-xs font-medium ${!jump ? "bg-primary text-white" : "bg-background text-foreground/60 ring-1 ring-border"}`}>All</button>
                {monthsPresent.map((m) => (
                  <button key={m} onClick={() => setJump(jump === m ? "" : m)} className={`press shrink-0 rounded-full px-3 py-1.5 text-xs font-medium ${jump === m ? "bg-primary text-white" : "bg-background text-foreground/60 ring-1 ring-border"}`}>
                    {monthLabel(m)}
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-2 text-xs text-muted">
                <span>Jump to a day</span>
                <input type="date" value={jump.length === 10 ? jump : ""} onChange={(e) => setJump(e.target.value)} className="rounded-lg bg-background px-2 py-1 ring-1 ring-border outline-none focus:ring-2 focus:ring-primary" />
                {jump && <button onClick={() => setJump("")} className="press font-medium text-primary">Clear</button>}
              </label>
            </div>
          )}
        </div>
      )}

      <form onSubmit={submit} className="space-y-3 rounded-2xl bg-card p-3 ring-1 ring-border">
        <div className={`flex gap-2.5 ${composerOpen ? "items-start" : "items-center"}`}>
          {user && <Avatar name={user.name} url={user.avatarUrl} size={36} tint={uid} />}
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onFocus={() => setComposerOpen(true)}
            aria-label="Write a post"
            placeholder={user ? "Share something…" : "Add your name to post"}
            rows={composerOpen ? 3 : 1}
            className={`block min-w-0 flex-1 resize-none bg-transparent text-base leading-snug outline-none placeholder:text-faint ${composerOpen ? "py-1.5" : "py-2"}`}
          />
          {!composerOpen && (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              aria-label="Add photos or video"
              className="press flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"
            >
              <Icon name="camera" size={21} />
            </button>
          )}
          {/* Plain and always mounted, never inside anything that opens or closes
              (see the installed-iOS-PWA file picker warning in CLAUDE.md). */}
          <input
            ref={inputRef}
            type="file"
            accept="image/*,video/*"
            multiple
            onChange={(e) => {
              if (e.target.files?.length) setComposerOpen(true);
              pickFiles(e);
            }}
            className="hidden"
          />
        </div>
        {composerOpen && (
        <>
        {previews.length > 0 && (
          <div className="grid grid-cols-3 gap-2">
            {previews.map((m, i) => (
              <div key={i} className="relative aspect-square overflow-hidden rounded-xl bg-black/5 ring-1 ring-border">
                {m.type === "video" ? (
                  <video src={mediaSrc(m.url)} className="h-full w-full object-cover" muted playsInline />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={mediaSrc(m.url)} alt="" className="h-full w-full object-cover" />
                )}
                {m.type === "video" && (
                  <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-white">▶ Video</span>
                )}
                <button
                  type="button"
                  onClick={() => removePreview(i)}
                  className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-lg leading-none text-white before:absolute before:-inset-2.5 before:content-['']"
                  aria-label="Remove"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Also add these photos/videos to a shared album — optional, so
            the same media doesn't have to be added twice. Only when there's
            media attached and at least one album exists. */}
        {previews.length > 0 && albumOptions.length > 0 && (
          <div className="space-y-2 rounded-xl bg-background px-3 py-2.5 text-xs ring-1 ring-border">
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                checked={alsoAlbum}
                onChange={(e) => { setAlsoAlbum(e.target.checked); if (e.target.checked && !albumId) setAlbumId(albumOptions[0].id); }}
                className="mt-0.5 h-4 w-4 accent-[var(--color-primary)]"
              />
              <span className="text-foreground/70">
                <span className="font-semibold text-foreground">📸 Also add to an album</span> — save these to a shared album too, so you don&rsquo;t have to add them twice.
              </span>
            </label>
            {alsoAlbum && (
              <select
                value={albumId ?? ""}
                onChange={(e) => setAlbumId(e.target.value || null)}
                className="w-full rounded-lg bg-card px-2 py-1.5 ring-1 ring-border outline-none focus:ring-2 focus:ring-primary"
              >
                {albumOptions.map((b) => (
                  <option key={b.id} value={b.id}>{b.emoji ? `${b.emoji} ` : ""}{b.title}</option>
                ))}
              </select>
            )}
          </div>
        )}

        {/* Tag people */}
        {configured && (
          <div className="space-y-2">
            {tagIds.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {tagIds.map((t) => (
                  <span key={t} className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                    {members.find((m) => m.id === t)?.name || "Member"}
                    <button type="button" onClick={() => toggleTag(t)} aria-label="Remove tag" className="text-primary/60">×</button>
                  </span>
                ))}
              </div>
            )}
            <button type="button" onClick={() => setTagPickerOpen((o) => !o)} className="text-xs font-medium text-primary">
              🏷️ {tagIds.length ? "Edit tags" : "Tag people"}
            </button>
            {tagPickerOpen && (
              <div className="space-y-2 rounded-xl bg-background p-2 ring-1 ring-border">
                <input
                  value={tagQuery}
                  onChange={(e) => setTagQuery(e.target.value)}
                  placeholder="Search family…"
                  className="w-full rounded-lg bg-card px-2 py-1.5 text-xs ring-1 ring-border outline-none focus:ring-2 focus:ring-primary"
                />
                <div className="max-h-40 space-y-1 overflow-y-auto">
                  {tagMembers.map((m) => {
                    const on = tagIds.includes(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => toggleTag(m.id)}
                        className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-xs ${on ? "bg-primary/10 text-primary" : "text-foreground/70"}`}
                      >
                        <span>{m.name}{m.id === uid ? " (you)" : ""}</span>
                        <span>{on ? "✓" : "+"}</span>
                      </button>
                    );
                  })}
                  {tagMembers.length === 0 && <p className="px-2 py-1 text-xs text-faint">No matching members.</p>}
                </div>
              </div>
            )}
          </div>
        )}

        {(!configured || hasOccurredAt) && (
          <div className="rounded-xl bg-background px-3 py-2.5 text-xs ring-1 ring-border">
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                checked={customWhen}
                onChange={(e) => { setCustomWhen(e.target.checked); if (e.target.checked && !whenValue) setWhenValue(toDatetimeLocal(new Date())); }}
                className="mt-0.5 h-4 w-4 accent-[var(--color-primary)]"
              />
              <span className="text-foreground/70">
                <span className="font-semibold text-foreground">Set the date &amp; time</span> — posting late? Place it back to when it happened so it flows in with the rest (e.g. lake day at 2pm).
                <span className="block text-faint">Leave off to post as right now.</span>
              </span>
            </label>
            {customWhen && (
              <input
                type="datetime-local"
                value={whenValue}
                onChange={(e) => setWhenValue(e.target.value)}
                className="mt-2 w-full rounded-lg bg-card px-2 py-1.5 ring-1 ring-border outline-none focus:ring-2 focus:ring-primary"
              />
            )}
          </div>
        )}

        {(() => {
          const big = files.find((f) => f.type.startsWith("video") && f.size > 150 * 1024 * 1024);
          return big ? (
            <p className="rounded-xl bg-accent/10 px-3 py-2 text-xs text-foreground/70">
              🎬 Big video (~{Math.round(big.size / 1048576)} MB). It&rsquo;ll post at full quality, but may take a few minutes on slower Wi-Fi — a 1080p clip uploads much faster.
            </p>
          ) : null;
        })()}

        <div className="flex items-center justify-between gap-2">
          <button type="button" onClick={() => inputRef.current?.click()} className="press inline-flex min-h-10 items-center gap-2 rounded-full bg-primary/10 px-4 text-sm font-semibold text-primary">
            <Icon name="camera" size={19} />
            Photos / video
          </button>
          <button type="submit" disabled={posting} className="press rounded-full bg-primary px-5 py-2 text-sm font-semibold text-white disabled:opacity-50">
            {posting ? (progress != null ? `Posting… ${progress}%` : "Posting…") : "Post"}
          </button>
        </div>

        {posting && progress != null && (
          <div className="h-2 overflow-hidden rounded-full bg-background ring-1 ring-border" role="progressbar" aria-valuenow={progress}>
            <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${progress}%` }} />
          </div>
        )}
        </>
        )}

        {/* Named the files that failed and offer a retry of ONLY those — the
            successful ones are already on the mini and aren't re-sent. Tapping
            Post again runs the same loop, which skips anything in doneUploads. */}
        {failedUploads.length > 0 && (
          <div className="space-y-2 rounded-xl bg-accent/10 px-3 py-2.5">
            <p className="text-xs font-semibold text-foreground">
              {failedUploads.length === 1 ? "This file didn't upload:" : `${failedUploads.length} files didn't upload:`}
            </p>
            <ul className="space-y-0.5">
              {failedUploads.map((f, i) => (
                <li key={`${f.name}-${i}`} className="text-xs text-foreground/70">
                  <span className="font-medium">{f.name}</span> — {f.reason}
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted">
              Everything else uploaded fine. Tap Post to try just these again, or remove them and post without them.
            </p>
          </div>
        )}

        {status && <p className="rounded-xl bg-primary/10 px-3 py-2 text-center text-xs font-medium text-primary">{status}</p>}
      </form>

      {configured && feedLoaded && feed.length === 0 && (
        <p className="rounded-2xl bg-card p-6 text-center text-sm text-foreground/60 ring-1 ring-border">
          {filterTaggedMe ? "No posts you're tagged in yet." : "No posts yet — share the first photo! 📸"}
        </p>
      )}

      {feed.length > 0 && filteredFeed.length === 0 && (
        <p className="rounded-2xl bg-card p-5 text-center text-sm text-foreground/60 ring-1 ring-border">
          Nothing posted on that day. <button onClick={() => setJump("")} className="press font-medium text-primary">Show all</button>
        </p>
      )}

      <div className="space-y-6">
        {dayGroups.map((g) => (
        <section key={g.day} className="space-y-3">
          <h2 className="px-1 text-sm font-semibold text-muted">{formatDayHeading(g.day)}</h2>
          <ul className="space-y-3">
        {g.items.map(({ post: p, isAdded }, i) => {
          const summary = reactionSummary(p.id);
          const mine = myReaction(p.id);
          const postComments = dbComments[p.id] ?? [];
          return (
            <li key={p.id} id={`post-${p.id}`} style={{ "--i": Math.min(i, 8) } as React.CSSProperties} className={`rise rounded-2xl bg-card transition-shadow ${flashId === p.id ? "ring-2 ring-primary" : "ring-1 ring-border"}`}>
              <div className="flex items-center gap-1 pl-4 pr-2 pt-3">
                <button type="button" onClick={() => openMember(p.authorId, p.author, p.authorAvatar)} className="press flex min-w-0 flex-1 items-center gap-2.5 text-left">
                  <Avatar name={p.author} url={p.authorAvatar} size={40} tint={p.authorId} />
                  <div className="min-w-0">
                    <p className="truncate text-[0.97rem] font-semibold leading-tight">{p.author}</p>
                    <p className="text-xs text-faint">{formatClock(p.ts)}</p>
                  </div>
                </button>
                <div className="flex shrink-0 items-center gap-0.5">
                  {configured && !isAdded && p.authorId !== uid && (
                    <ReportButton entity="post" entityId={p.id} needsSignIn={requireSignIn} onReported={hidePostLocally} />
                  )}
                  {canEditPost(p) ? (
                    <button onClick={() => setEditingId(editingId === p.id ? null : p.id)} className="press flex h-10 w-10 items-center justify-center rounded-full text-faint hover:text-primary" aria-label={editingId === p.id ? "Close editor" : "Edit post"}>
                      <Icon name={editingId === p.id ? "close" : "edit"} size={18} />
                    </button>
                  ) : canDeletePost(p, isAdded) ? (
                    <button onClick={() => deletePost(p, isAdded)} className="press flex h-10 w-10 items-center justify-center rounded-full text-faint hover:text-accent" aria-label="Delete post">
                      <Icon name="trash" size={18} />
                    </button>
                  ) : null}
                </div>
              </div>

              {p.status === "pending" && (
                <p className="mx-4 mt-2 rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-700">
                  ⏳ Pending review — only you and admins can see this until an admin approves it.
                </p>
              )}
              {p.status === "hidden" && (
                <p className="mx-4 mt-2 rounded-xl bg-accent/10 px-3 py-2 text-xs text-accent">
                  🚫 Removed by an admin — hidden from the feed.
                </p>
              )}

              {editingId === p.id && (
                <EditPostPanel
                  post={p}
                  members={members}
                  uid={uid}
                  hasOccurredAt={hasOccurredAt}
                  onClose={() => setEditingId(null)}
                  onDelete={() => deletePost(p, isAdded)}
                  onSaved={refetch}
                />
              )}

              {p.text && (
                <p className={`whitespace-pre-wrap break-words px-4 pt-2.5 leading-snug [overflow-wrap:anywhere] ${p.media.length === 0 && !p.gradient && p.text.length < 80 ? "text-xl" : "text-base"}`}>
                  <LinkedText text={p.text} />
                </p>
              )}
              {p.tags.length > 0 && (
                <p className="px-4 pt-1.5 text-sm text-muted">with {p.tags.map((t, i) => (
                  <span key={t.id}>{i > 0 ? ", " : ""}<button type="button" onClick={() => openMember(t.id, t.name, members.find((m) => m.id === t.id)?.avatarUrl)} className="press font-semibold text-primary">{t.name}</button></span>
                ))}</p>
              )}

              {p.media.length > 0 ? (
                <MediaCarousel media={p.media} onOpenPhoto={openPhoto} />
              ) : p.gradient ? (
                <div className={`mt-3 flex aspect-[4/3] w-full items-center justify-center bg-gradient-to-br text-5xl ${p.gradient}`}>{p.emoji}</div>
              ) : null}

              {summary.length > 0 && (
                <div className="px-4 pt-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {summary.map(([emoji, count]) => {
                      const open = reactorsFor?.postId === p.id && reactorsFor.emoji === emoji;
                      return (
                        <button
                          key={emoji}
                          onClick={() => toggleReactors(p.id, emoji)}
                          className={`press min-h-8 rounded-full px-2.5 text-sm font-medium ${mine === emoji ? "bg-mint text-primary" : "bg-bubble text-muted"} ${open ? "ring-2 ring-primary/50" : ""}`}
                          aria-label={`See who reacted ${emoji}`}
                        >
                          {emoji} {count}
                        </button>
                      );
                    })}
                  </div>
                  {reactorsFor?.postId === p.id && (
                    <p className="mt-1.5 text-xs text-muted">
                      <span className="mr-1">{reactorsFor.emoji}</span>
                      {(dbReactions[p.id] ?? [])
                        .filter((r) => r.emoji === reactorsFor.emoji)
                        .map((r) => nameById(r.user_id))
                        .join(", ")}
                    </p>
                  )}
                </div>
              )}

              <div className={`mt-3 flex border-t border-border px-1 text-sm ${postComments.length > 0 || user || pickerFor === p.id ? "border-b" : ""}`}>
                <button onClick={() => setPickerFor(pickerFor === p.id ? null : p.id)} className={`press flex min-h-11 flex-1 items-center justify-center gap-1.5 font-medium ${mine ? "text-primary" : "text-muted"}`} aria-expanded={pickerFor === p.id}>
                  {mine ? <span className="text-lg leading-none">{mine}</span> : <Icon name="smile" size={20} />}
                  {mine ? "Reacted" : "React"}
                </button>
                <button onClick={() => setCommentSheetFor(p.id)} className="press flex min-h-11 flex-1 items-center justify-center gap-1.5 font-medium text-muted">
                  <Icon name="comment" size={20} />
                  {postComments.length > 0 ? `${postComments.length} ${plural(postComments.length, "comment")}` : "Comment"}
                </button>
                <button onClick={() => shareOut(p)} className="press flex min-h-11 flex-1 items-center justify-center gap-1.5 font-medium text-muted">
                  <Icon name="share" size={20} />
                  Share
                </button>
              </div>

              {pickerFor === p.id && (
                <div className="mx-3 my-2 flex justify-between rounded-full bg-bubble p-1">
                  {REACTIONS.map((emoji) => (
                    <button key={emoji} onClick={() => react(p.id, emoji)} className={`press flex h-11 w-11 items-center justify-center rounded-full text-2xl ${mine === emoji ? "bg-primary/20" : ""}`} aria-label={`React ${emoji}`}>
                      {emoji}
                    </button>
                  ))}
                </div>
              )}

              {(postComments.length > 0 || user) && (
                <div className="space-y-3 px-3 py-3">
                  {postComments.map((c) => {
                    const cMine = myCommentReaction(c.id);
                    const cSummary = reactionCounts(dbCommentReactions[c.id] ?? []);
                    return (
                    <div key={c.id} id={`comment-${c.id}`} className="flex items-start gap-2">
                      <button type="button" onClick={() => openMember(c.authorId, c.author, c.authorAvatar)} className="press mt-0.5 shrink-0">
                        <Avatar name={c.author} url={c.authorAvatar} size={30} tint={c.authorId} />
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className={`inline-block max-w-full rounded-[1.15rem] bg-bubble px-3.5 py-2 transition-shadow ${flashCommentId === c.id ? "ring-2 ring-primary" : ""}`}>
                          <button type="button" onClick={() => openMember(c.authorId, c.author, c.authorAvatar)} className="press block text-left text-sm font-semibold">
                            {c.author}
                          </button>
                          {c.text && <p className="whitespace-pre-wrap break-words text-[0.97rem] leading-snug [overflow-wrap:anywhere]"><LinkedText text={c.text} mentions={c.mentions} members={members} /></p>}
                        </div>
                        {c.media.length > 0 && <CommentMedia media={c.media} onOpenPhoto={openPhoto} />}
                        <div className="mt-1 flex items-center gap-4 px-3.5 text-xs text-faint">
                          <span>{timeAgo(c.ts)}</span>
                          <button
                            type="button"
                            onClick={() => setCommentPickerFor(commentPickerFor === c.id ? null : c.id)}
                            className={`press font-medium hover:text-primary ${cMine ? "text-primary" : ""}`}
                            aria-expanded={commentPickerFor === c.id}
                            aria-label={cMine ? `Your reaction ${cMine}, change` : "React to comment"}
                          >
                            {cMine ?? "React"}
                          </button>
                          {isAdmin || (!!uid && c.authorId === uid) ? (
                            <button onClick={() => removeComment(c.id)} className="press font-medium hover:text-primary">Delete</button>
                          ) : configured ? (
                            <ReportButton entity="comment" entityId={c.id} needsSignIn={requireSignIn} variant="comment" />
                          ) : null}
                        </div>
                        {commentPickerFor === c.id && (
                          <div className="mt-1 inline-flex rounded-full bg-bubble p-0.5">
                            {REACTIONS.map((emoji) => (
                              <button key={emoji} onClick={() => reactToComment(c.id, emoji)} className={`press flex h-10 w-10 items-center justify-center rounded-full text-xl ${cMine === emoji ? "bg-primary/20" : ""}`} aria-label={`React ${emoji}`}>
                                {emoji}
                              </button>
                            ))}
                          </div>
                        )}
                        {cSummary.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1 px-3">
                            {cSummary.map(([emoji, count]) => {
                              const open = commentReactorsFor?.commentId === c.id && commentReactorsFor.emoji === emoji;
                              return (
                                <button
                                  key={emoji}
                                  onClick={() => setCommentReactorsFor(open ? null : { commentId: c.id, emoji })}
                                  className={`press rounded-full px-2 py-0.5 text-xs font-medium ${cMine === emoji ? "bg-mint text-primary" : "bg-bubble text-muted"} ${open ? "ring-2 ring-primary/50" : ""}`}
                                  aria-label={`See who reacted ${emoji}`}
                                >
                                  {emoji} {count}
                                </button>
                              );
                            })}
                          </div>
                        )}
                        {commentReactorsFor?.commentId === c.id && (
                          <p className="mt-1 px-3 text-xs text-muted">
                            <span className="mr-1">{commentReactorsFor.emoji}</span>
                            {(dbCommentReactions[c.id] ?? [])
                              .filter((r) => r.emoji === commentReactorsFor.emoji)
                              .map((r) => nameById(r.user_id))
                              .join(", ")}
                          </p>
                        )}
                      </div>
                    </div>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setCommentSheetFor(p.id)}
                    className="press min-h-10 w-full rounded-full bg-card px-4 text-left text-sm text-faint ring-1 ring-inset ring-foreground/15"
                  >
                    Add a comment…
                  </button>
                </div>
              )}
            </li>
          );
        })}
          </ul>
        </section>
        ))}
      </div>

      {lightbox && (
        <Lightbox key={lightbox.url} url={lightbox.url} photos={lightbox.photos} onClose={() => setLightbox(null)} />
      )}

      {memberSheet && (
        <MemberSheet key={memberSheet.id} id={memberSheet.id} name={memberSheet.name} avatarUrl={memberSheet.avatar} onClose={() => setMemberSheet(null)} />
      )}

      {commentSheetFor && (
        <CommentComposerSheet
          members={members}
          uid={uid}
          onAdd={(t, ids, commentFiles) => addComment(commentSheetFor, t, ids, commentFiles)}
          onClose={() => setCommentSheetFor(null)}
        />
      )}
    </div>
  );
}

// One subtle "Edit" opens this — change the text, add/remove photos & videos,
// add/remove tags, move the date, or delete — all in one place so the card
// itself stays clean. Saves as a diff (RLS lets the author update the post and
// insert/delete its media + tags).
function EditPostPanel({
  post,
  members,
  uid,
  hasOccurredAt,
  onClose,
  onDelete,
  onSaved,
}: {
  post: FeedPost;
  members: Member[];
  uid: string | null;
  hasOccurredAt: boolean;
  onClose: () => void;
  onDelete: () => void;
  onSaved: () => Promise<void> | void;
}) {
  const [text, setText] = useState(post.text ?? "");
  const [tagIds, setTagIds] = useState<string[]>(post.tags.map((t) => t.id));
  const [removed, setRemoved] = useState<string[]>([]); // existing media storage_paths to drop
  const { files, previews, add: addFiles, removeAt: removePreview } = useMediaPicker();
  const [whenValue, setWhenValue] = useState(toDatetimeLocal(post.ts));
  const [tagOpen, setTagOpen] = useState(false);
  const [tagQuery, setTagQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  // "Also add these photos to an album" — same idea as the composer's own
  // toggle (see `alsoAlbum` above): reference media into a shared album too,
  // no re-upload. Covers BOTH newly-picked files here in the editor AND the
  // post's already-existing photos/videos (kept, un-removed) — so an admin
  // editing an old post can retroactively add its photos to an album, not
  // just ones attached during this edit. Only offered once there's at least
  // one photo (new or existing) and at least one album exists.
  const [albumOptions, setAlbumOptions] = useState<DropBox[]>([]);
  const [alsoAlbum, setAlsoAlbum] = useState(false);
  const [albumId, setAlbumId] = useState<string | null>(null);
  useEffect(() => {
    if (!supabase || !uid) return;
    let alive = true;
    fetchDropBoxes(uid, false).then((bs) => {
      if (alive) setAlbumOptions(bs.filter((b) => !b.archivedAt));
    });
    return () => {
      alive = false;
    };
  }, [uid]);

  const { closing, close } = useSheetDismiss(onClose);
  const keptMedia = post.media.filter((m) => !(m.path && removed.includes(m.path)));
  const toggleTag = (id: string) => setTagIds((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const tagMembers = members.filter((m) => matchesName(m.name, tagQuery));

  const save = async () => {
    if (!supabase) return;
    setSaving(true);
    setErr(null);
    try {
      await supabase
        .from("posts")
        .update({ text: text.trim() || null, ...(hasOccurredAt && whenValue ? { occurred_at: new Date(whenValue).toISOString() } : {}) })
        .eq("id", post.id);
      for (const path of removed) {
        await supabase.from("post_media").delete().eq("post_id", post.id).eq("storage_path", path);
      }
      if (files.length) {
        const token = (await supabase.auth.getSession()).data.session?.access_token;
        if (!token) throw new Error("Not signed in.");
        let pos = post.media.length;
        for (const raw of files) {
          const isVideo = raw.type.startsWith("video");
          // "Date taken" has to come off the ORIGINAL file — prepareImageForUpload
          // strips it.
          const taken = isVideo ? { iso: null, source: null } : await capturedAtForFile(raw);
          const f = isVideo ? raw : await prepareImageForUpload(raw);
          const res = await uploadToMini(f, token, { capturedAt: taken.iso, capturedAtSource: taken.source });
          await insertMediaRow("post_media", {
            post_id: post.id, storage_path: res.url, media_type: isVideo ? "video" : "image", position: pos++, thumbnail_url: res.thumbnailUrl,
            captured_at: res.capturedAt, captured_at_source: res.capturedAtSource,
          });
          // Optionally reference this same upload into a shared album too — NO
          // re-upload, the album row just points at the same mini URL (mirrors
          // the composer's own `alsoAlbum` flow). Best-effort: never undoes the
          // edit that already saved. Credited to the POST's author, not
          // whoever is editing (an admin editing someone else's post) — it's
          // still their photo either way.
          if (alsoAlbum && albumId) {
            try { await addDropBoxMedia(albumId, res.url, isVideo ? "video" : "image", res.thumbnailUrl, res.capturedAt, res.capturedAtSource, post.authorId); } catch { /* keep going */ }
          }
        }
      }
      // Also reference the post's already-existing (kept, un-removed) photos/
      // videos into the album — same no-re-upload idiom, just pointing the
      // album row at each one's already-stored url/thumbnail. This is what
      // lets an admin retroactively add an old post's photos to an album.
      //
      // The original File is long gone for these (only a URL remains), so
      // there's nothing to read EXIF from here. Best available, in order:
      //   1. the date stored on post_media when the photo was first posted
      //      (0176) — the real thing, read back rather than re-derived;
      //   2. the POST's own timestamp as a proxy, for anything posted before
      //      0176 shipped. The family's own statement of when the moment
      //      happened, and far better for album ordering than the upload
      //      second, which is identical for every photo in one bulk add.
      // Tagged so the mini's sweep can still upgrade a proxy to real metadata
      // if the stored bytes turn out to carry any (prepareImageForUpload leaves a
      // photo untouched whenever re-encoding wouldn't shrink it).
      //
      // Credited to the POST's author — this is the whole point of doing it
      // from the editor: an admin retroactively adding e.g. Cass's old post to
      // an album should still show Cass as who it's from in the album, not
      // the admin who happened to click the checkbox.
      if (alsoAlbum && albumId && keptMedia.length) {
        for (const m of keptMedia) {
          const taken = m.capturedAt ?? post.ts;
          const source: CapturedAtSource = m.capturedAt ? m.capturedAtSource ?? "exif" : "post";
          try { await addDropBoxMedia(albumId, m.url, m.type, m.thumbnailUrl ?? null, taken, source, post.authorId); } catch { /* keep going */ }
        }
      }
      const orig = post.tags.map((t) => t.id);
      const toAdd = tagIds.filter((id) => !orig.includes(id));
      const toRemove = orig.filter((id) => !tagIds.includes(id));
      if (toAdd.length) await supabase.from("post_tags").insert(toAdd.map((id) => ({ post_id: post.id, tagged_user_id: id })));
      for (const id of toRemove) await supabase.from("post_tags").delete().eq("post_id", post.id).eq("tagged_user_id", id);
      await onSaved();
      close();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't save the changes.");
      setSaving(false);
    }
  };

  return (
    <Sheet
      closing={closing}
      onDismiss={close}
      labelledBy="edit-post-title"
      header={<h2 id="edit-post-title" className="text-lg font-bold">Edit post</h2>}
      footer={
        <div className="flex items-center gap-2">
          <button type="button" onClick={onDelete} className="press rounded-full px-2 py-2 text-xs font-medium text-faint hover:text-accent">Delete</button>
          <div className="ml-auto flex gap-2">
            <button type="button" onClick={close} disabled={saving} className="press rounded-full px-4 py-2 text-sm font-medium text-foreground/55">Cancel</button>
            <button type="button" onClick={save} disabled={saving} className="press rounded-full bg-primary px-5 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Saving…" : "Save"}</button>
          </div>
        </div>
      }
    >
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={6}
        autoFocus
        placeholder="Say something…"
        className={`${FIELD} w-full resize-none`}
      />

      {(keptMedia.length > 0 || previews.length > 0) && (
        <div className="grid grid-cols-3 gap-2">
          {keptMedia.map((m, i) => (
            <div key={`k${i}`} className="relative aspect-square overflow-hidden rounded-lg bg-black/5 ring-1 ring-border">
              {m.type === "video" ? (
                <video src={mediaSrc(m.url)} className="h-full w-full object-cover" muted playsInline />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={mediaSrc(m.url)} alt="" className="h-full w-full object-cover" />
              )}
              {m.path && (
                <button type="button" onClick={() => setRemoved((r) => [...r, m.path!])} className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-lg leading-none text-white before:absolute before:-inset-2.5 before:content-['']" aria-label="Remove">×</button>
              )}
            </div>
          ))}
          {previews.map((m, i) => (
            <div key={`n${i}`} className="relative aspect-square overflow-hidden rounded-lg bg-black/5 ring-1 ring-border">
              {m.type === "video" ? (
                <video src={mediaSrc(m.url)} className="h-full w-full object-cover" muted playsInline />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={mediaSrc(m.url)} alt="" className="h-full w-full object-cover" />
              )}
              <span className="absolute bottom-1 left-1 rounded bg-primary/80 px-1 py-0.5 text-[9px] font-medium text-white">new</span>
              <button type="button" onClick={() => removePreview(i)} className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-lg leading-none text-white before:absolute before:-inset-2.5 before:content-['']" aria-label="Remove">×</button>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => fileRef.current?.click()} className="press rounded-full bg-card px-3 py-1.5 text-xs font-medium text-foreground/70 ring-1 ring-border">📷 Add photo / video</button>
        <input ref={fileRef} type="file" accept="image/*,video/*" multiple onChange={addFiles} className="hidden" />
        <button type="button" onClick={() => setTagOpen((o) => !o)} className="press rounded-full bg-card px-3 py-1.5 text-xs font-medium text-primary ring-1 ring-border">🏷️ {tagIds.length ? `Tags (${tagIds.length})` : "Tag people"}</button>
      </div>

      {/* Also add this post's photos/videos to a shared album — mirrors the
          composer's own toggle, but covers both newly-picked files AND the
          post's already-existing (kept) media, so an old post's photos can be
          added to an album retroactively too. Only offered once there's at
          least one photo (new or existing) and at least one album exists. */}
      {(keptMedia.length > 0 || previews.length > 0) && albumOptions.length > 0 && (
        <div className="space-y-2 rounded-xl bg-background px-3 py-2.5 text-xs ring-1 ring-border">
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              checked={alsoAlbum}
              onChange={(e) => { setAlsoAlbum(e.target.checked); if (e.target.checked && !albumId) setAlbumId(albumOptions[0].id); }}
              className="mt-0.5 h-4 w-4 accent-[var(--color-primary)]"
            />
            <span className="text-foreground/70">
              <span className="font-semibold text-foreground">📸 Also add to an album</span> — save {keptMedia.length > 0 ? "this post's" : "these new"} photos to a shared album too, so you don&rsquo;t have to add them twice.
            </span>
          </label>
          {alsoAlbum && (
            <select
              value={albumId ?? ""}
              onChange={(e) => setAlbumId(e.target.value || null)}
              className="w-full rounded-lg bg-card px-2 py-1.5 ring-1 ring-border outline-none focus:ring-2 focus:ring-primary"
            >
              {albumOptions.map((b) => (
                <option key={b.id} value={b.id}>{b.emoji ? `${b.emoji} ` : ""}{b.title}</option>
              ))}
            </select>
          )}
        </div>
      )}

      {tagOpen && (
        <div className="space-y-2 rounded-lg bg-card p-2 ring-1 ring-border">
          <input value={tagQuery} onChange={(e) => setTagQuery(e.target.value)} placeholder="Search family…" className="w-full rounded-lg bg-background px-2 py-1.5 text-xs ring-1 ring-border outline-none focus:ring-2 focus:ring-primary" />
          <div className="max-h-40 space-y-1 overflow-y-auto">
            {tagMembers.map((m) => {
              const on = tagIds.includes(m.id);
              return (
                <button key={m.id} type="button" onClick={() => toggleTag(m.id)} className={`press flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-xs ${on ? "bg-primary/10 text-primary" : "text-foreground/70"}`}>
                  <span>{m.name}{m.id === uid ? " (you)" : ""}</span>
                  <span>{on ? "✓" : "+"}</span>
                </button>
              );
            })}
            {tagMembers.length === 0 && <p className="px-2 py-1 text-xs text-faint">No matching members.</p>}
          </div>
        </div>
      )}

      {hasOccurredAt && (
        <label className="block text-xs text-foreground/60">
          <span className="font-medium text-foreground/70">Date &amp; time</span>
          <input type="datetime-local" value={whenValue} onChange={(e) => setWhenValue(e.target.value)} className="mt-1 w-full rounded-lg bg-card px-2 py-1.5 ring-1 ring-border outline-none focus:ring-2 focus:ring-primary" />
        </label>
      )}

      {err && <p className="text-xs font-medium text-accent">{err}</p>}
    </Sheet>
  );
}

function MediaCarousel({ media, onOpenPhoto }: { media: Media[]; onOpenPhoto?: (url: string, photos: string[]) => void }) {
  const [active, setActive] = useState(0);
  const photos = photoUrls(media);
  const open = (u: string) => onOpenPhoto?.(u, photos);
  if (media.length === 1) return <div className="mt-3"><MediaItem m={media[0]} onOpen={open} /></div>;
  return (
    <div className="relative mt-3">
      <div onScroll={(e) => setActive(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))} className="flex snap-x snap-mandatory overflow-x-auto">
        {media.map((m, i) => (
          <div key={i} className="w-full shrink-0 snap-center">
            <MediaItem m={m} onOpen={open} />
          </div>
        ))}
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center gap-1.5">
        {media.map((_, i) => (
          <span key={i} className={`h-1.5 w-1.5 rounded-full ring-1 ring-black/10 ${i === active ? "bg-white" : "bg-white/50"}`} />
        ))}
      </div>
      <div className="pointer-events-none absolute right-2 top-2 rounded-full bg-black/50 px-2 py-0.5 text-xs font-medium text-white">{active + 1}/{media.length}</div>
    </div>
  );
}

function MediaItem({ m, onOpen }: { m: Media; onOpen?: (url: string) => void }) {
  // Uniform square frame so single posts and carousels line up cleanly. Photos
  // fill (cropped) but tap to see the whole image full-screen; videos fit on
  // black (never cropped) and play inline.
  if (m.type === "video") {
    return (
      <div className="aspect-square w-full bg-black">
        <video src={mediaSrc(m.url)} controls playsInline className="h-full w-full object-contain" />
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={() => onOpen?.(m.url)}
      className="press block aspect-square w-full cursor-zoom-in bg-black/5"
      aria-label="View full photo"
    >
      {/* Renders the small mini-generated preview when there is one — the
          full-res photo only loads once someone taps through to the
          Lightbox (still m.url there). Falls back to the full image for
          rows with no thumbnail yet. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={mediaSrc(m.thumbnailUrl || m.url)} alt="" className="h-full w-full object-cover" />
    </button>
  );
}

// A comment's attachments (0162). Deliberately NOT the full-bleed square
// carousel a post uses (MediaCarousel/MediaGrid) — a comment is a small inline
// item in a list, so its photos read as thumbnails: a capped-width row that
// wraps, reusing MediaItem so photos still open in the Lightbox and videos still
// play inline exactly as they do on a post.
function CommentMedia({ media, onOpenPhoto }: { media: Media[]; onOpenPhoto?: (url: string, photos: string[]) => void }) {
  const photos = photoUrls(media);
  return (
    <div className="mt-1.5 flex flex-wrap gap-1.5">
      {media.map((m, i) => (
        <div key={i} className="w-24 overflow-hidden rounded-xl ring-1 ring-border">
          <MediaItem m={m} onOpen={(u) => onOpenPhoto?.(u, photos)} />
        </div>
      ))}
    </div>
  );
}

// Full-screen comment composer (Sheet) with inline @mention autocomplete —
// type "@" then a name to tag anyone in the family (same member list as post
// tagging) — plus photos/videos (0162), the same useMediaPicker + previews-grid
// pattern EditPostPanel uses. The chosen ids and picked files flow back through
// onAdd so addComment can write post_comment_mentions + post_comment_media.
function CommentComposerSheet({
  members,
  uid,
  onAdd,
  onClose,
}: {
  members: Member[];
  uid: string | null;
  onAdd: (text: string, mentionIds: string[], files: File[]) => void;
  onClose: () => void;
}) {
  const { closing, close } = useSheetDismiss(onClose);
  const [v, setV] = useState("");
  const [mentionIds, setMentionIds] = useState<string[]>([]);
  const { files, previews, add: addFiles, removeAt: removePreview } = useMediaPicker();
  const [err, setErr] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Keep only mentions whose "@Name" is still present in the text — on a word
  // boundary, matching how choose() inserts them ("@Name "): the character
  // right after the name must be absent or a non-name character, so member
  // "Jo" can't stay tagged off someone else's "@John".
  const liveMentions = (val: string) =>
    mentionIds.filter((id) => {
      const n = members.find((m) => m.id === id)?.name;
      if (!n) return false;
      const esc = n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp(`@${esc}(?![\\p{L}\\p{N}])`, "u").test(val);
    });

  const onChange = (val: string) => {
    setV(val);
    if (mentionIds.length) setMentionIds(liveMentions(val));
  };

  // A trailing "@token" opens the picker.
  const mentionQuery = (() => {
    const m = /(?:^|\s)@(\S*)$/.exec(v);
    return m ? m[1].toLowerCase() : null;
  })();
  const candidates = mentionQuery !== null
    ? members.filter((m) => m.id !== uid && matchesName(m.name, mentionQuery)).slice(0, 6)
    : [];
  const choose = (m: Member) => {
    const at = v.lastIndexOf("@");
    setV(v.slice(0, at) + `@${m.name} `);
    setMentionIds((ids) => (ids.includes(m.id) ? ids : [...ids, m.id]));
  };

  const submit = () => {
    const text = v.trim();
    // A photo on its own is enough — text OR at least one file, like the post
    // composer's own guard.
    if (!text && files.length === 0) return;
    // Same friendly client-side file guard the post composer runs (the mini
    // re-checks magic bytes + size server-side).
    const badFile = files.map(fileRejectionReason).find(Boolean);
    if (badFile) {
      setErr(badFile);
      return;
    }
    onAdd(text, liveMentions(v), files);
    close();
  };

  return (
    <Sheet
      closing={closing}
      onDismiss={close}
      labelledBy="comment-composer-title"
      header={<h2 id="comment-composer-title" className="text-lg font-bold">Add a comment</h2>}
      footer={
        <button
          type="button"
          onClick={submit}
          disabled={!v.trim() && previews.length === 0}
          className="press w-full rounded-xl bg-primary py-3 text-sm font-semibold text-white disabled:opacity-50"
        >
          Send
        </button>
      }
    >
      <textarea
        value={v}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Add a comment… (@ to tag)"
        rows={8}
        autoFocus
        className={`${FIELD} w-full resize-none`}
      />

      {previews.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {previews.map((m, i) => (
            <div key={i} className="relative aspect-square overflow-hidden rounded-lg bg-black/5 ring-1 ring-border">
              {m.type === "video" ? (
                <video src={mediaSrc(m.url)} className="h-full w-full object-cover" muted playsInline />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={mediaSrc(m.url)} alt="" className="h-full w-full object-cover" />
              )}
              {m.type === "video" && (
                <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-white">▶ Video</span>
              )}
              <button type="button" onClick={() => removePreview(i)} className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-lg leading-none text-white before:absolute before:-inset-2.5 before:content-['']" aria-label="Remove">×</button>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => fileRef.current?.click()} className="press rounded-full bg-card px-3 py-1.5 text-xs font-medium text-foreground/70 ring-1 ring-border">📷 Add photo / video</button>
        <input ref={fileRef} type="file" accept="image/*,video/*" multiple onChange={(e) => { setErr(null); addFiles(e); }} className="hidden" />
      </div>

      {err && <p className="text-xs font-medium text-accent">{err}</p>}

      {candidates.length > 0 && (
        <div className="space-y-1 rounded-xl bg-card p-1 ring-1 ring-border">
          {candidates.map((m) => (
            <button key={m.id} type="button" onClick={() => choose(m)} className="press flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-background">
              <Avatar name={m.name} url={m.avatarUrl} size={24} />
              <span className="font-medium">{m.name}</span>
            </button>
          ))}
        </div>
      )}
    </Sheet>
  );
}

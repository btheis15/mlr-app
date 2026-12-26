# CLAUDE.md — mlr-app

Entry point for Claude/AI sessions on this repo. Read this first. For a single
machine-readable map of the whole app (routes, nav graph, ~55-table data model,
every component by domain, backend, chat internals, the motion kit, hard
constraints, and an improvement backlog), see
[`docs/ARCHITECTURE.json`](docs/ARCHITECTURE.json).

**Motion (updated):** `framer-motion` is now installed and is the physics layer
on top of the CSS motion tokens in `app/globals.css`. One global
[`MotionProvider`](components/MotionProvider.tsx) (`reducedMotion="user"`) wraps
the app in `layout.tsx`. Reusable primitives: [`AnimatedNumber`](components/AnimatedNumber.tsx)
(rAF count-up), [`AnimatedList`](components/AnimatedList.tsx) (FLIP reorder),
[`SegmentedControl`](components/SegmentedControl.tsx) + FamilyFestNav's `layoutId`
pill, [`Celebration`](components/Celebration.tsx) (confetti), and
[`TypingIndicator`](components/TypingIndicator.tsx). A wide-gamut **P3/HDR** color
layer (`@supports (color: color(display-p3 …))` in `globals.css`) enriches the
accent palette on capable screens; sRGB stays the source of truth. Haptics via
[`lib/haptics.ts`](lib/haptics.ts) (Android-only, no-op on iOS). Nav-gated states
that used to flicker in late are cached on-device: [`useCanEditFest`](lib/hooks.ts)
(fest Edit affordances) + the MJT dues card, plus [`useTypingChannel`](lib/hooks.ts)
for chat typing on its own realtime channel. Chat is optimistic (instant send,
spring-in bubbles, smart scroll + jump pill); a hold-then-fade cover
(`chat-unmask`) masks the room-open paint on mobile.

## What this repo is

A **Next.js 16 + React 19 + Tailwind v4 PWA** for **Muskellunge Lake Resort
(MLR)** — the year-round resort app. Mobile-first, vertical, **light mode only**,
built around the official **forest-green** MLR logo (white cabin-in-the-pines,
EST 1987) with vintage heritage from the original resort (Leo & Dorothy Theis ·
Fishing · Hunting · Boating · light-housekeeping cabins · Tomahawk, WI). Same
conventions as the author's other apps (`stock-game`, `innjoy-mobile`): App
Router, CSS-variable theme tokens, bottom `TabBar`, iOS install hint. Live on
**Vercel** (mlr-app-omega.vercel.app); **fully interactive** — sign-in (email
OTP), posts/chat, RSVP, polls, cabins, uploads, admin, and push are all live.
(`lib/features.ts` `READ_ONLY` is now **vestigial** — it gates nothing; features
check `isSupabaseConfigured` + per-migration existence instead.)

MLR is the **umbrella app**, and **Family Fest** (the one-week annual gathering)
is now a **built-in section** of it at `/family-fest/*` — schedule, dinners,
crew/RSVP, photos, pay, plus anytime "things to do" (the scavenger hunt). There's
no separate app and no "open the full app" hop anymore. The section keeps its own
**Renaissance / parchment look**, scoped via the `.ff-section` class +
[`app/family-fest/layout.tsx`](app/family-fest/layout.tsx) (Cinzel font), and has
its own in-section sub-nav ([`FamilyFestNav`](components/FamilyFestNav.tsx)); the
forest-green resort chrome (bottom tabs, announcements) stays above it. *(The
standalone `family-fest` repo is being retired/redirected to this section.)*

**One-app feel via a shared "season"** — rather than the full code merge (still
deferred to the Supabase phase, NEXT-STEPS §0b), both apps share a **Family Fest
season model** ([`lib/festSeason.ts`](lib/festSeason.ts), mirrored byte-for-byte
in the `family-fest` repo) so the fest reads as a *season of the resort* that
rises and recedes through the year across five phases: **off-season** (quiet
banner) → **planning** (from ~60 days out: a partial takeover that rallies
volunteers and previews what's being planned) → **live** (the event week: MLR
leads with Family Fest — a "Day n of N + today's events" takeover, a live dot on
the tab, resort content recedes) → **wrap** (2 weeks after: the full takeover
lingers, nudging people to post the photos they didn't get to) → **concluded**
(that fest is history: the hub says thank you and the week moves to **Past
Years**). See **Family Fest season** and **Fest years: the archive & starting
fresh** below.

**Data model:** a mix by now — Supabase (Postgres + RLS + realtime) backs
identity, posts/chat, events/RSVP, committees, houses, polls, and more (see the
migrations below); a shrinking set of seed content (committee display roster,
resort events seed, Family Fest schedule/dinners fallback) still lives in
[`lib/data.ts`](lib/data.ts) as the pre-migration/offline fallback, never as the
only source once its table exists. Types in [`lib/types.ts`](lib/types.ts).
Some device-local bits (alert dismissals, demo-date override) still persist in
`localStorage`. Remaining gaps are scaffolded with a clean seam — see **Backend
seams**.

## The tabs

| Route | File | Status |
|---|---|---|
| `/` | [`app/page.tsx`](app/page.tsx) | Home — **kept lean**, in priority order: `WelcomeCard`/`HomeSignInCTA`, the Family Fest spotlight **call-out stack** ([`HomeSpotlight`](components/HomeSpotlight.tsx) → [`CalloutStack`](components/CalloutStack.tsx): the [`FamilyFestSpotlight`](components/FamilyFestSpotlight.tsx) is the permanent base, temporary call-outs stack on top as swipe-away cards — see **Home call-out stack**), nearest-event spotlight + RSVP ([`UpcomingEvents`](components/UpcomingEvents.tsx)), the collapsed-by-default [`WorkChecklist`](components/WorkChecklist.tsx), the always-visible **quick actions grid** ([`HomeQuickActions`](components/HomeQuickActions.tsx) — Events · Calendar · Committees · People · Ask for Help · Local Places · Cabin Stay · Albums), self-hiding **garnish cards** ([`WeatherCard`](components/WeatherCard.tsx) · [`WhosUpNorthCard`](components/WhosUpNorthCard.tsx) · [`ActivePollCard`](components/ActivePollCard.tsx) · [`BirthdaysCard`](components/BirthdaysCard.tsx) — see **Home delight cards**), [`HouseHubCard`](components/HouseHubCard.tsx), the admin-only [`AdminDashboardCard`](components/AdminDashboardCard.tsx) (a fast `/admin` entry point right under it — see **Admin dashboard**), [`OnThisDayCard`](components/OnThisDayCard.tsx), an "App & help" group, one-line heritage |
| `/family-fest` | [`app/family-fest/`](app/family-fest/) | **Family Fest section** (its own `.ff-section` theme + [`FamilyFestNav`](components/FamilyFestNav.tsx) sticky sub-nav). Overview ([`page.tsx`](app/family-fest/page.tsx): poster + [`FestStatus`](components/FestStatus.tsx) + next-up + [`FestWeek`](components/FestWeek.tsx) accordion — the full week, including **anytime events** in an "Anytime all week" group (the old separate "activities" were merged into anytime `fest_schedule_items`, migration 0141) — hidden once the fest is `concluded`, since the finished week moves to Past Years) · `past` (**Past Years** — the archive of finished fests, `?year=<yyyy>`; see **Fest years: the archive & starting fresh**) · `dinners` (index page reads like a weekly menu — day, serving time, the menu, head chef, and houses on crew, one scrollable list, no tap-to-expand and no click-through; deliberately omits the crew-prep time/location, which only the crew needs — still editable, just not shown to every reader. Edit opens from an always-visible Edit button. The standalone `dinners/[id]` detail route still exists (kept for any direct/deep link, and still shows the full logistics) but nothing in the app links to it anymore) · `pay` ([`PayView`](components/PayView.tsx)). The nav hides on the editor surfaces (`/family-fest/planner`, `/family-fest/master`) |
| `/posts` | [`app/posts/page.tsx`](app/posts/page.tsx) | **Feed** tab — the resort-wide Posts feed plus a live chat for each committee/house you're in, switchable by pills, no overlay ([`FeedView`](components/FeedView.tsx) wrapping [`PostsView`](components/PostsView.tsx)/[`CommitteeChat`](components/CommitteeChat.tsx)/[`HouseChat`](components/HouseChat.tsx)). Members-only (`SignInWall`) |
| `/calendar` | [`app/calendar/page.tsx`](app/calendar/page.tsx) | **Calendar** — birthdays, MLR events and your own house on one month view, each switchable on/off ([`CalendarView`](components/CalendarView.tsx)). Not a tab — reached from the Calendar tile in [`HomeQuickActions`](components/HomeQuickActions.tsx). See **Calendar** |
| `/polls` | [`app/polls/page.tsx`](app/polls/page.tsx) | **Polls** — the family's voting booth ([`PollsView`](components/PollsView.tsx) + [`PollComposer`](components/PollComposer.tsx)); any signed-in member can ask a question, one changeable vote each. Members-only (`SignInWall`). Not a tab — reached from the Home [`ActivePollCard`](components/ActivePollCard.tsx) when a poll is open, or `/polls` directly. See **Family polls** |
| `/admin` | [`app/admin/page.tsx`](app/admin/page.tsx) | **Admin dashboard** — the front door for admin tools (9 cards + a Family Fest Planner link), gated by [`AdminGuard`](app/admin/AdminGuard.tsx). Not a tab — reached from Profile, or the [`AdminDashboardCard`](components/AdminDashboardCard.tsx) on Home. See **Admin dashboard** |

**Posts feed** ([`PostsView`](components/PostsView.tsx)) supports `@mentions` in
**comments** as well as the existing post tagging — the comment box has inline
`@name` autocomplete over the whole member list, mentions persist in
`post_comment_mentions` (migration [`0022`](supabase/migrations/0022_post_comment_mentions.sql),
public-read like comments), and `@name` renders highlighted (shared
`MentionText` helper, mirrors the chat).

**Comments can carry photos/videos** (migration
[`0162`](supabase/migrations/0162_post_comment_media.sql)) — `post_comment_media`
mirrors `post_media` (0004) exactly: one row per attachment ordered by
`position`, members-only read (the 0081 lockdown doctrine), write narrowed to
the comment's own author (delete also allows an admin). The composer's photo/
video picker reuses `useMediaPicker` + the same compress/upload pipeline
`EditPostPanel` uses (uploads ride the **default** `posts` category, which the
mini moderates INLINE — so any flagged verdict already exists in
`media_moderation` by the time the client inserts the row, and the DB trigger
holds the comment automatically with no client-side handling needed). A
comment can be photo-only (text OR at least one file, same rule as the post
composer). Rendered as a small wrapping row of thumbnails (`CommentMedia`,
reusing `MediaItem` — NOT the full-bleed `MediaGrid`/`MediaCarousel` a post
uses, which is too heavy for an inline comment), tapping a photo opens the
existing `Lightbox`. Moderation mirrors post/chat media: `hold_comment_on_flagged_media`
(attach-time) + a fourth branch added to `hold_content_on_media_verdict`
(0128 §5b, the retroactive hold for an async verdict) — both set the
`mlr.mod_bypass` GUC so the automated hold isn't reverted by
`moderate_content_text()`'s member-edit pin. `entity_type = 'comment'` already
routed to `post_comments` in `moderation_queue()`/`set_content_status()` (0128),
so neither needed a change.

**Comment reactions (migration 0223).** Each comment in the Posts feed has a
small "React" link in its meta row (opens the same six-emoji picker as posts)
and count chips under it (tap a chip to see who reacted, as on posts; react via the picker). Table `comment_reactions` mirrors
`post_reactions` (PK `(comment_id, user_id)`, one emoji per member, approved
members read, own-row writes, realtime). `PostsView` reuses `toggleReaction`
with `idColumn: "comment_id"` and the same optimistic/chained toggle as post
reactions. Pre-migration the select errors and comments just show no reactions.

**Committee chat** ([`CommitteeChat`](components/CommitteeChat.tsx)) `@mentions`
are scoped to **that committee's roster only** — you can only tag people who can
see the room (Beautification members can tag Beautification members, etc.).
Reactions show **who reacted**: tapping a reaction pill expands an inline list
of the people behind that emoji (resolved from the room roster, "You" for
yourself), mirroring the Posts feed — reacting itself stays on the long-press
tray. Same behavior in [`HouseChat`](components/HouseChat.tsx). Messages can also
be **edited or deleted within 24h** by their author (admins
anytime); delete is a **soft delete** — it stamps `committee_messages.deleted_at`
and the bubble (and any reply that quotes it) becomes a **"message deleted"**
tombstone for everyone, regardless of who removed it; edits stamp `edited_at` and
show a subtle "edited". The 24h-author / admin-anytime rule is enforced in RLS,
not just the UI (migration [`0023`](supabase/migrations/0023_committee_message_edit_delete.sql)).
| `/notifications` | [`app/notifications/page.tsx`](app/notifications/page.tsx) | **Activity** tab (bell icon) — a per-member Notifications feed ([`NotificationsView`](components/NotificationsView.tsx)). Members only |
| `/people` | [`app/people/page.tsx`](app/people/page.tsx) | **People** — the member directory ([`PeopleDirectory`](components/PeopleDirectory.tsx)): everyone with an account, searchable, each with a quick Text / Call / pay bar + tap-through to their full profile ([`MemberSheet`](components/MemberSheet.tsx)), plus **email a group** ([`EmailMembersSection`](components/EmailMembersSection.tsx) → [`EmailMembers`](components/EmailMembers.tsx)) — pick specific people, a committee you're in (once its members have assigned areas, e.g. Family Fest, the composer's "By Role" tab lets you narrow to just that role/subcommittee — roles now ride on `committee_member_recipients`, migration [`0124`](supabase/migrations/0124_email_roles_and_admins.sql)), your house, App Admins, or Everyone. Members-only (`SignInWall`). **Not a tab** — reached from the People tile in [`HomeQuickActions`](components/HomeQuickActions.tsx) |
| `/profile` | [`app/profile/page.tsx`](app/profile/page.tsx) | Identity, avatar, contact/pay settings, email-alert opt-in, in-app notification prefs ([`NotifPrefs`](components/NotifPrefs.tsx)), Ask-for-Help opt-in, text size, sign out. Now **flattened** — the old nine nested admin accordions moved to the standalone **`/admin` dashboard** (a single `RowLink` here for admins); Preview-As moved to `/admin/preview`. **The last bottom tab** — it moved back here from the header avatar, which was removed |
| `/local-places` | [`app/local-places/page.tsx`](app/local-places/page.tsx) | **Local Places** — nearby businesses with quick Menu/Order/Call/Website links ([`LocalPlaceCard`](components/LocalPlaceCard.tsx)), data in the `local_places` table (migration 0225; [`lib/places.ts`](lib/places.ts) is the fallback + helpers), admin-editable at `/admin/local-places`; linked from Home. Inshalla hands off to the in-app `/tee-times` screen |
| `/events` | [`app/events/page.tsx`](app/events/page.tsx) | **Events** — the resort calendar + RSVP. Every upcoming gathering with a Going / Maybe / Can't-make control ([`AttendanceControl`](components/AttendanceControl.tsx)), a tap-through to who's coming + a per-day drill-down for Family Fest ([`EventSheet`](components/EventSheet.tsx)); admins create/edit ([`EventComposer`](components/EventComposer.tsx)). Linked from Home; nearest event is also spotlighted on Home ([`UpcomingEvents`](components/UpcomingEvents.tsx)). See **Resort events & attendance** |
| `/help` | [`app/help/page.tsx`](app/help/page.tsx) | **Help & how-to** — non-technical onboarding: what the app is, browse-vs-sign-in, "I didn't get my code" troubleshooting, add-to-home-screen ([`InstallButton`](components/InstallButton.tsx)), a **text-size control** ([`TextSizeControl`](components/TextSizeControl.tsx)), and a **"Take a quick tour"** link to the guided-tour walkthrough ([`/guide`](app/guide/page.tsx) — an in-app viewer that embeds `public/mlr-app-guide.pdf`, the portrait presenter/onboarding deck, keeping the TabBar + a Back button so it's never a dead-end; also surfaced as its own card in Home's "App & help" group). Leads with a human escape hatch (text/email `HELP_CONTACT` in [`lib/help.ts`](lib/help.ts)). Linked from Profile + the sign-in sheet. Not a tab |

Bottom nav: [`components/TabBar.tsx`](components/TabBar.tsx) (the `TABS` array
is the single source of truth for routes + labels + icons): Home · Feed ·
Family Fest · Activity · **Profile**. Icons are the hand-rolled SVG set in
[`components/Icon.tsx`](components/Icon.tsx) — the bar no longer renders emoji
(a tent replaces the old crossed-swords Family Fest glyph; the live dot/badges/
fest color are unchanged). (Profile moved back to a tab from the old header
avatar; People moved off the bar to a Home tile.)

Top app chrome: [`components/AppHeader.tsx`](components/AppHeader.tsx) — on
**Home only**, the **green MLR cabin logo centered** (`/brand-logo-green.png` —
the same mark as the opening splash, *not* the stylized wordmark) linking Home.
There is no header avatar and no bar on the other tabs (they carry their own
titles/back-links, and Profile is a bottom tab), so nothing floats across them.
Gated by the `usePathname() === "/"` check in `AppHeader`. Tagged `id="app-logo"`
so the splash can land on it (on a non-Home cold open it isn't present, so the
splash just clears — the fly is a Home thing). The logo is a **responsive
hero**: a viewport-derived `clamp()` (the `#app-logo` rule in
[`app/globals.css`](app/globals.css)) is the no-JS baseline, and an effect in
`AppHeader` **refines it against the live layout** — it measures the marked
anchor card and sizes the logo so it lands ~12px above the tab bar. The anchor
is **dynamic**: normally the quick-actions grid (`[data-fit-anchor]`,
[`HomeQuickActions`](components/HomeQuickActions.tsx)) — **but when Home has no
upcoming events** (the `[data-home-events]` block in
[`UpcomingEvents`](components/UpcomingEvents.tsx) renders nothing) it drops to
the "App & help" group at the bottom of Home
(`[data-fit-anchor-empty]`, in [`app/page.tsx`](app/page.tsx)) so the logo
**shrinks to show it** instead of ballooning to fill the freed space (the
garnish cards + House Hub in between self-hide for most viewers, so that group
is usually the next landing spot). It fits at load / on viewport change, **not**
on live reflow — so scrolling or a card self-hiding after mount doesn't
re-trigger it. Shrinks to the old `h-16` on short screens (SE).

App-open splash: [`components/SplashIntro.tsx`](components/SplashIntro.tsx) pops
the green logo center-screen while a short **seasonal animation** plays over it
([`SeasonalLogoFX`](components/SeasonalLogoFX.tsx), an SVG overlay in the logo's
own 1340×896 coordinate space): **fall** leaves drift down and land, **winter**
snow falls and settles along the real
outlines of the pines, cabin and hill (`TREETOPS`/`BRANCHES`/`LEDGES`, measured off the
logo; re-measure if the art changes), **spring** flowers grow up from the bottom,
**summer** a sun rises top-right. Falling snow, leaves and flowers are **reshuffled on
every app open** (size, drift, speed, timing); the settled snow is always the full set, on
every treetop and branch (Brian asked for that). It all comes from one seed the
splash and header share, so keep new pieces on `randomizer()` rather than on `i % 2`
patterns, which read as mirrored. The season comes from
[`lib/season.ts`](lib/season.ts) (meteorological, northern hemisphere, resolved
client-side after mount; `?season=winter|spring|summer|fall` overrides it for
previewing). Then the splash simply **fades away** — no fly into the header. The
header's `#app-logo` carries the same scene as a **still snapshot**
(`<SeasonalLogoFX animate={false} />`): the SVG's base styles are the final
state and the animations only apply under `.fx-anim` (keyframes in
[`app/globals.css`](app/globals.css)), so reduce-motion lands on the snapshot too.
`splash-wash` is the CSS-only self-clear fallback. The splash is also the app's **first-paint
mask**: it holds until `authReady` (the sign-in check settled) **plus, on a
cold open, up to +700ms more** while any cold data loads land — fed by the
readiness registry in [`lib/appReady.ts`](lib/appReady.ts), which
`useCachedResource` (see **Loading stability & the SWR cache**) marks pending
whenever a fetch starts with nothing seeded from cache. On a warm open every
card seeds instantly, nothing registers, and the hold adds ~0ms; the 4.5s
`MAX_WAIT_MS` safety cap is unchanged and always wins.

## Non-technical / accessibility UX

Built for a family of mixed ages, so the rough edges that stop the least
technical members are smoothed:

- **Sign-in (`SignInGate` in [`IdentityProvider`](components/IdentityProvider.tsx))** — passwordless email-OTP with a **"check your spam"** hint, a **Resend code** button (30s cooldown so taps can't trip Supabase's rate limit), plain-language error mapping (`friendlyAuthError`), and a "Need help signing in?" link to `/help`. Code input is **digit-count-agnostic on purpose** — it accepts 6-8 digits rather than hard-coding a length, since Supabase's email OTP is 6 digits by default and this can't drift out of sync with however the project is actually configured (see `supabase/README.md` "Auth emails"). Every sign-in entry routes through `promptSignIn()`, so that's the one chokepoint for sign-in gating.
- **"Add it first, sign in once" nudge** ([`InstallFirstNudge`](components/InstallFirstNudge.tsx)) — on **iOS**, Safari and the installed Home-Screen PWA keep **separate** logins, so a guest who signs in *in the browser* then adds MLR later has to sign in a **second** time in the icon app. So `promptSignIn()` intercepts when `isIos() && !isStandalone()` and shows this interstitial first (prominent "Add to Home Screen" → `requestInstall()` opens the same `InstallHint` walkthrough — there's no one-tap install API on iOS; plus a "Sign in here anyway" that falls through to `SignInGate`). Gated to iOS because Android/desktop installed PWAs reuse the browser session — no double sign-in to warn about.
- **Install** — [`InstallHint`](components/InstallHint.tsx) is the single install authority: the iOS first-run nag **plus** on-demand install via `requestInstall()` ([`lib/install.ts`](lib/install.ts)). On Android/desktop Chrome it fires the captured native `beforeinstallprompt`; on iOS it opens the Safari walkthrough. [`InstallButton`](components/InstallButton.tsx) (Home, Profile, Help) is the re-entry point — it self-hides once installed.
- **Welcome** — [`WelcomeCard`](components/WelcomeCard.tsx) shows once per device on Home, orienting newcomers to browse-first + no-password sign-in.
- **First-run member onboarding** — [`WelcomeIntro`](components/WelcomeIntro.tsx) is a guided two-step sheet that pops the first time a **brand-new** member verifies their sign-in code, when their profile is still essentially empty (only the name they typed at signup). **Step 1** welcomes them and collects the basics inline — phone, birthday, preferred payment — so they never have to discover Settings; **step 2** explains push and drops them into the real [`PushToggle`](components/PushToggle.tsx) settings (master on by default → untick what they don't want), then lands them on Home. It's gated by `IdentityProvider` `needsIntro` (`profiles.intro_seen` false **and** the profile is sparse), computed in a **separate, guarded** query so a pre-migration column never breaks sign-in. It deliberately **supersedes the standalone [`PushPrompt`](components/PushPrompt.tsx)** (which now holds off while `needsIntro`, and reaching the push step stamps `push_prompted` so nobody is asked twice). Migration [`0045`](supabase/migrations/0045_member_intro.sql) adds `profiles.intro_seen` (new accounts default false; existing members backfilled true so the current family isn't re-onboarded).
- **Text size + zoom** — [`TextSizeControl`](components/TextSizeControl.tsx) overrides the `<html>` rem root (16/19/21px); a boot script in [`layout.tsx`](app/layout.tsx) re-applies the saved choice before paint. Pinch-zoom is now allowed (viewport `userScalable: true`, was disabled). `body` uses `font-size: 1rem` so the override scales the whole app — **don't re-pin a px font-size on `body`/`html`** or you break it.
- **Sign-in walls** ([`Guard`](components/Guard.tsx), `CommitteeJoin`, `CommitteeChat`) carry a "just your name & email, no password" reassurance.
- **Scrolling & bounce** — `#app-scroll` (the `<main>` in [`app/layout.tsx`](app/layout.tsx))
  is the app's one and only scroll container; `html`/`body` never scroll (see
  the note in [`app/globals.css`](app/globals.css)). This gives real native
  iOS rubber-band bounce at both edges without the classic WebKit bug where
  dragging past the DOCUMENT's top/bottom drags any `position: fixed` element
  (the TabBar) along with it — the TabBar sits fixed relative to the viewport
  as a sibling of `#app-scroll`, not a descendant, so it never moves regardless
  of how `#app-scroll` bounces. There's no pull-to-refresh gesture (removed —
  realtime subscriptions keep data current, and [`UpdateBanner`](components/UpdateBanner.tsx)
  already nudges a refresh when a new build ships); [`ScrollReset`](components/ScrollReset.tsx)
  (mounted in `app/template.tsx`, same per-navigation lifecycle the old
  PullToRefresh rode) resets `#app-scroll` to the top on every route change,
  since it — unlike `template.tsx`'s children — lives in the persistent
  `RootLayout` and doesn't remount on its own.

## Committees & account linking

Committee rosters are **static** in [`lib/data.ts`](lib/data.ts) `COMMITTEES`
(see also `FAMILY_FEST_AREAS`). The real data is **Family Fest** — one committee
where each person's `roles[]` are the **areas** they own (Meals · Entertainment &
Games · Art & Decorating · Merchandise, Fundraising & Polling · Logistics,
Scheduling & Finance); a trailing `" · Lead"` on a role marks that area's lead.
The roster renders via [`CommitteeRoster`](components/CommitteeRoster.tsx): a
role-based committee is laid out **grouped by area** (Lead pinned on top); other
committees get a flat list; an **empty roster renders nothing** (so it never
shows a misleading "no members" next to the account-membership card). Most people
**have no account yet**, so `CommitteeMember.email`/`phone` (and `Chef.phone`,
`ScheduleEvent.start`) are **optional** — contact controls
([`CommitteeMemberContact`](components/CommitteeMemberContact.tsx),
`CommitteeJoin`, dinner/schedule leads) self-hide when there's no number, and
`formatTime()` renders **"TBD"** for a missing time.

**Admin-managed taxonomy (migration [`0112`](supabase/migrations/0112_admin_committee_taxonomy.sql)).**
App admins **create / rename / "delete" committees and the roles inside them**
from **Admin → Committees** ([`AdminCommittees`](components/AdminCommittees.tsx)):
create a committee (`create_committee` auto-slugs it), edit its
name/emoji/description (`update_committee` — **the slug never changes**, since
`committee_roster`/`committee_areas` key off it), and add/rename/archive its
**roles** (= areas; each role is its own chat channel, 0063). The committee +
role lists are now **DB-driven everywhere** ([`lib/committeeAdmin.ts`](lib/committeeAdmin.ts)
`fetchCommittees`/`fetchCommitteeAreas`) — `committee_areas` is the single
source of truth for "what roles exist" (the old hardcoded `FAMILY_FEST_AREAS`
reads in `CommitteeRoster`/`CommitteeJoin`/`CommitteeMembers` are gone; the
seed lives on only as an offline/first-paint fallback). Renaming a role
(`rename_committee_area`) cascades the text through **all seven places** it's
denormalized (allow-list, `committee_roster.roles[]`, `committee_members.areas[]`,
`committee_messages.area`, `committee_area_reads.area`,
`committee_join_requests.requested_areas[]`, and `meetings.area` — the last added
in migration [`0121`](supabase/migrations/0121_rename_area_meetings.sql) so a
role-scoped meeting isn't orphaned) in one transaction, so the chat history +
memberships + scheduled meetings follow the new name.

⚠️⚠️ **Incident: every role/subcommittee was INVISIBLE to every client, because
`committee_areas` had RLS enabled with ZERO policies (fixed by
[`0170`](supabase/migrations/0170_committee_areas_read_policy.sql)).** Adding a
subcommittee in Admin → Committees appeared to do nothing: you typed a name,
tapped Add, and the list came back empty — every time. The row really landed
(the 0112 write RPCs are `SECURITY DEFINER`, so they bypass RLS), but **reads
returned zero rows with no error** — RLS *filters*, it doesn't raise. No
migration ever enabled RLS here ([`0073`](supabase/migrations/0073_committee_area_validation.sql)
creates the table with no RLS clause, and 0081's own header lists
`committee_areas` as staying public-read), so it was switched on **out-of-band in
the Supabase dashboard**, almost certainly in response to the Security Advisor's
"RLS disabled in public" warning — which flags the table but can't know the app
reads it anonymously. **What hid it for so long: `fetchCommitteeAreas()`'s seed
fallback.** On an empty result it returns the in-code `FAMILY_FEST_AREAS`, so
Family Fest — the one committee anyone looks at — kept rendering its five roles
from hardcoded data and looked perfectly healthy; every *other* committee just
got `[]`. **Knock-on effect:** `CommitteeMembers` renders its per-member role
picker only when `areaOptions.length > 0` (and `CommitteeJoin` gates its picker
the same way), so the *assignment* UI didn't exist on screen either — making
"how do I put someone on a subcommittee?" unanswerable. One unreadable table
silently deleted the whole feature, in both directions. 0170 adds the
public-read policy that should have shipped with 0073 (labels only — a slug and
a role name, no PII; `committees` itself is already public-read) and
deliberately adds **no write policy**, since every write goes through 0112's
admin-gated RPCs — leaving direct table writes denied for anon *and*
authenticated, strictly tighter than the pre-dashboard state (RLS off + broad
table grants meant anyone could INSERT/UPDATE/DELETE directly). **Takeaway:
enabling RLS without a policy isn't securing a table, it's silently deleting it
from the client's point of view — and this codebase's seed/fallback idiom
(everywhere, for graceful pre-migration degradation) will happily disguise that
as normal empty-but-working behavior.** When a list reads empty but writes seem
to succeed, check `pg_policies` before anything else.

**Roles are managed ROLE-FIRST.** `RolesManager` (in
[`AdminCommittees`](components/AdminCommittees.tsx)) shows each role as an
expandable row with a live headcount badge; opening it lists exactly who's on
that role, with a picker over the committee's other members and a one-tap
**Make lead / Unset lead** — because "who's on Beautification?" is the question
an admin actually has, and the old layout made you open three separate member
rows to put three people on one role. The per-member chips in `CommitteeMembers`
answer the inverse ("what is this one person on?") and both remain: both write
`committee_roster` directly via `saveRosterEntry` (the roster-is-source-of-truth
path since 0057), and the shared `committee_roster` realtime subscription
re-syncs the other card. **Account-less roster people (no app account yet,
`linked_user_id` null) are first-class here** — they appear in `RolesManager`
and can be put on subcommittees like anyone else, shown with a **"Pending"**
chip; assignment used to go through the account-keyed `set_committee_areas` RPC
(which silently skipped them, since it keys on `user_id`), so they were
invisible. `CommitteeMembers` also gained an **"Add someone not in the app yet"**
name-(+optional-email-)only add, so a pending person can be created from the
admin card, not just the public committee page's roster editor. Assignment is
still scoped to people already in the committee (a role is a subdivision of it),
so the empty state points at the members card instead of offering a second way
to add people. Their email is the auto-link key (0056/0060): the Pending spot
links to a real account automatically when they sign in / are invited with a
matching email.
- **The `" · Lead"` suffix now has ONE home.** A role entry in
  `committee_members.areas` / `committee_roster.roles[]` is either the plain
  name or the name plus `" · Lead"`, and `can_access_committee_area` accepts
  either — so every membership check must strip it. `baseArea` / `isOnArea` /
  `isAreaLead` / `withArea` / `withoutArea` in
  [`lib/committeeAdmin.ts`](lib/committeeAdmin.ts) are that logic. This also
  **fixed a silent data-loss bug** in `CommitteeMembers`' chip editor, which
  compared raw strings: for someone holding `"Meals · Lead"` the Meals chip
  rendered *unlit*, so an admin editing any of their areas saved a list with the
  lead standing stripped. Use these helpers for any new role comparison.

**Everything about a committee is public to browse; CHAT is the only thing
membership buys.** The Committees index ([`CommitteeList`](components/CommitteeList.tsx))
lists each committee's **subcommittees as chips** under its member count, from a
single bulk read (`fetchAreasByCommittee` — one round-trip for every committee,
not one query per row), so what exists is discoverable without opening each
committee. On a committee page, [`CommitteeRoster`](components/CommitteeRoster.tsx)
renders a card per subcommittee **including the empty ones** ("Nobody on this one
yet") — that used to `return null` on an empty role, which hid precisely the roles
that need volunteers. The chat affordance is the one thing gated:
[`CommitteeDetail`](components/CommitteeDetail.tsx) resolves whether the viewer is
roster-linked to the committee (or an app admin — the same rule
`can_access_committee_area` enforces server-side) and **hides
`ChatEntryButton` entirely** for everyone else; the state starts `null` so the
button never flashes in and back out while the roster resolves. Reaching
`/committees/<slug>/chat` directly still lands on `CommitteeChat`'s existing
lock card with its "Request to join" flow, so the deep link isn't a dead end.

**"Delete" is an archive, not a destroy.** Archiving a committee or role
(`archive_committee`/`archive_committee_area`) sets `archived_at`: it drops out
of the live lists and its chat goes **read-only** (an insert guard in RLS via
`is_committee_area_archived`; reads still work for who was in it), but the roster
is untouched so `restore_*` brings it fully back. Archived chats surface under a
quiet **"Archived chats"** disclosure at the foot of the Feed tab
([`FeedView`](components/FeedView.tsx) `ArchivedChatsLine` → `CommitteeChat readOnly`).
Committee **routes are prerendered + DB-aware**: `/committees/[slug]` +
`/committees/[slug]/chat` render client components
([`CommitteeDetail`](components/CommitteeDetail.tsx) /
[`CommitteeChatRoute`](components/CommitteeChatRoute.tsx)) and their
`generateStaticParams` unions the seed with live DB slugs at build
([`lib/committeeParams.ts`](lib/committeeParams.ts), `dynamicParams = true`), so
an admin-created committee gets a real page (and works live on Vercel
immediately; the chat is also always reachable from the Feed tab regardless).

**Two distinct rosters — don't confuse them.** (1) The **static display roster**
above (`COMMITTEES`, public, includes account-less people). (2) The Supabase
**`committee_members`** table — account-only membership that gates **chat**,
managed by leads/admins via [`CommitteeMembers`](components/CommitteeMembers.tsx)
and readable only by that committee's members (RLS, [`0012`](supabase/migrations/0012_committees.sql)).
They count different things, so an admin can see e.g. "[2] members" (DB chat
membership) alongside a different static roster — that's expected, not a bug.

**Joining Family Fest requires at least one area.** For a role-based
committee (`areaOptions.length > 0` — only Family Fest today), tapping
"Request to join" in `CommitteeJoin` always opens a blocking
`RoleRequiredSheet` — that sheet is the *only* place the area picker lives
(there's no separate inline picker on the card, and no way to send the
request without going through it) — the requester must pick at least one
area there before "Send request" is enabled. This is UI-only
(`request_to_join` itself still accepts an empty `requested_areas` array
server-side), so nobody lands "on the committee" with nothing assigned via
this surface, without adding a DB-level constraint that could break other
callers.

**Area validation + self-service (migration [`0073`](supabase/migrations/0073_committee_area_validation.sql)).**
Every area value that gets persisted (`request_to_join`, `review_join_request`,
`set_committee_areas`) is checked against a real allow-list
(`committee_areas`, seeded from `FAMILY_FEST_AREAS`) — "general"/"General" is
always rejected since that word is reserved for the committee-wide default
channel (area `IS NULL`, [`0063`](supabase/migrations/0063_committee_area_chats.sql)),
never a real role. This closes the gap that let a bad `area = "general"` land
in a join request with no UI ever having offered it. A **member already in the
committee** can add/remove their own areas with **no admin approval** via the
new `set_my_committee_areas` RPC (UI: `CommitteeJoin`'s "Your areas" editor,
member state) — it can't self-appoint `"· Lead"`. **Only someone not yet in the
committee** needs `request_to_join` → Lead/admin approval, for any area(s) they
want. `leave_committee` now also unlinks the caller's `committee_roster` row
(was `committee_members`-only, which stopped mattering for access once
[`0057`](supabase/migrations/0057_roster_is_membership.sql) made the roster the
real gate — leaving silently didn't revoke chat access until this fix).

**Account linking (no duplicate slot).** `CommitteeRoster` resolves each static
slot to a real account by **email** (`profiles.contact_email`, which Supabase
seeds from the login email on signup; profiles are public-read) with a
[`nameMatches()`](lib/committees.ts) fallback. A linked slot renders the
**account** (avatar + current display name + tap-through to the profile) instead
of the placeholder, so a person **upgrades in place** when they sign up — one
slot per person, no duplicate. The link is **stamped in the DB**, not just the
UI: a `SECURITY DEFINER` trigger keeps `committee_roster.linked_user_id` in sync
with `profiles.contact_email` (the verified login email) in **both directions** —
from the *profiles* side when someone verifies (migration
[`0056`](supabase/migrations/0056_committee_roster.sql)) and from the *roster*
side when an admin adds/edits a slot's email to one that already has an account
(migration [`0060`](supabase/migrations/0060_committee_roster_link_both_directions.sql),
trim/case-insensitive). Because membership + chat key off `linked_user_id`
([`0057`](supabase/migrations/0057_roster_is_membership.sql)), the upgrade also
grants committee access. Email is the only **auto**-link key — the
[`nameMatches()`](lib/committees.ts) fallback stays **display-only** (never
stamps the link), so a slot only auto-replaces when the signup email matches its
roster email (a no-email slot or a mismatched signup email needs an admin to
"pick a member"). The DB-backed roster (`committee_roster`, read via
[`lib/committeeRoster.ts`](lib/committeeRoster.ts) `fetchCommitteeRoster()`) is
where the emails/phones used for the link key and `mailto:`/`tel:` actually
live — **not** the static `COMMITTEES` seed in `lib/data.ts`, which carries
names/roles only (no `email`/`phone` fields at all — see **Committees & account
linking**'s intro). Since migration
[`0081`](supabase/migrations/0081_rls_lockdown.sql), `committee_roster` reads
are members-only (`auth.uid() is not null`), so those emails no longer ship to
an anonymous fetch either — display is gated behind sign-in at both layers now.

**No name badge** — there used to be a tiny committee emoji tag next to a
person's name throughout the app (`CommitteeBadge`, keyed off the roster via a
`committeesForName()` helper); it was **removed**, so names now render plain
everywhere (People directory, `MemberSheet`, Posts + comments, committee/house
chat, the committee roster). The roster-name matcher that survives is
[`nameMatches()`](lib/committees.ts), used only for **account linking** (mapping a
static roster slot to a real profile), not for any badge.

### Leads chat, lead-run rosters & the Feed sections (migration [`0172`](supabase/migrations/0172_committee_leads_chat_and_lead_roster.sql))

Everything here keys off the **area lead** — a `committee_roster.roles[]` entry
ending in `" · Lead"` (the "Lead" badge the roster shows, what
`can_organize_meeting` uses), **not** `committee_members.role = 'Lead'`.

- **A private "Leads" chat per committee.** A reserved channel value
  `area = 'Leads'` on `committee_messages`, gated by a new branch in
  `can_access_committee_area` to `is_committee_area_lead(cid)` — anyone holding
  any `" · Lead"` role in that committee — with **no admin override** (an admin
  who isn't a lead of the committee is deliberately NOT in its Leads room). A
  `not exists(real 'Leads' area)` guard means the sentinel backs off to
  ordinary-area behavior if an admin ever names a role literally "Leads", so it
  can't hijack a real role (and we didn't have to reserve the word in
  add_/rename_committee_area). `can_access_committee_area` was recreated
  **verbatim from 0063** plus that one branch (the 0160 "recreate from current
  production form" rule). No new tables — it reuses `committee_messages` /
  `committee_area_reads` with the `'Leads'` string, so unread/mute/mark-read all
  work unchanged. [`CommitteeChat`](components/CommitteeChat.tsx) needed **no
  change**: it loads @mention members from `committee_members` (not
  area-filtered) and only the message query keys on the area string.
- **Leads get full roster control of their committee.** Three additive
  permissive RLS policies (`committee_roster lead {insert,update,delete}`, gated
  on `is_committee_area_lead_slug(committee_slug)`) OR onto the existing
  admin-only `FOR ALL` write policy (0056), so a Lead can add/remove people,
  edit them, assign areas, and set/unset other leads — **only within a committee
  they lead**, never cross-committee. This just widens the direct-table writes in
  [`lib/committeeRoster.ts`](lib/committeeRoster.ts) (`saveRosterEntry` /
  `deleteRosterEntry`); no new RPC. [`CommitteeRoster`](components/CommitteeRoster.tsx)'s
  add/edit affordances now gate on `canManage = (isAdmin || iAmLead) &&
  !previewAsId` instead of `isAdmin`.
- **Self-service on the committee page** ([`MyCommitteeCard`](components/MyCommitteeCard.tsx),
  pinned at the top of [`CommitteeDetail`](components/CommitteeDetail.tsx)): your
  roles at a glance, **step yourself down** from a Lead role (✕ on the chip —
  you stay on the role as a volunteer), edit your areas, or leave. A lead/admin
  edits via `saveRosterEntry` so their `" · Lead"` standing is preserved; a
  plain member uses `set_my_committee_areas` (which strips leads, but they have
  none). Self-hides for guests, non-members, seed-only committees; read-only in
  "View as".
- **Feed reorg** ([`FeedView`](components/FeedView.tsx)): the one "Committee
  chats" section split into three, in order — **Lead chats** (`kind:'leads'`,
  only shown where you lead something), **Full helping crew** (`kind:'general'`, the
  committee-wide `area IS NULL` channel — the old "General", retitled to the bare
  committee name + "Full helping crew" subtitle), and **Roles & subcommittees**
  (`kind:'area'`, one row per role you hold). `Channel` gained a `kind`; the
  Leads channel carries `area:'Leads'` and is skipped if a real "Leads" area
  exists (mirrors the SQL guard). `openMembers` + the ⋯ "Email members" sheet
  special-case `area === 'Leads'` to mean "everyone with a `· Lead` role."
- ⚠️ **Not mirrored to the standalone `/committees/[slug]/chat` route** (which
  only ever opens General) or to iOS yet — web Feed only. **Needs 0172 run** to
  function: until then the Leads rooms render but reads/writes are RLS-denied and
  a lead's roster edits fail.

## Houses (scoped chat + work items)

A **House** is a group members are designated into (e.g. "MJT House"). Each member
belongs to **at most one house** — modeled as a single `profiles.house_id` FK
(migration [`0064`](supabase/migrations/0064_houses.sql)), not a roster/membership
table like committees, because the relationship is one-per-person. **MLR is the
universal baseline**: everyone is always MLR and always sees resort-wide content; a
house is a *narrower* group layered on top, never a replacement. Assignment is
**admin-only** — `house_id` is deliberately kept out of the client update allowlist
(same escalation guard as `is_admin`), so the only write path is the
`set_member_house(target, hid)` RPC. The gate every house feature leans on is
`is_house_member(hid)` (admin OR `profiles.house_id = hid`), a `SECURITY DEFINER`
mirror of `is_committee_member` but simpler (a house is one room, no areas).

⚠️ **A policy predicate must be EXECUTABLE by every role that can reach the
table, or the read ERRORS instead of coming back empty** (migration
[`0211`](supabase/migrations/0211_is_house_member_anon_execute.sql)).
`is_house_member` was granted to `authenticated`/`service_role` but never
`anon`, while `work_items` — which names it in its read policy (0066/0183) —
still allows anon SELECT. RLS has to *evaluate* the expression before it can
filter, so every signed-out visitor's Home to-do list request died with
`42501 permission denied for function is_house_member` (16×/day in the
Postgres log). **It hid exactly the way the 0210 RSVP bug did:**
`fetchWorkItems()` swallows the error and returns `[]`, which is precisely what
a guest is supposed to see since 0183 — so the screen looked correct while the
request failed. Granting anon EXECUTE leaks nothing: with `auth.uid()` null
both arms match no row, so the function is **constant-false for anon** — it
can't even act as an existence oracle — and `work_items`' own
`is_approved_member()` conjunct still keeps every row away from a guest
(verified: anon reads 0 rows cleanly, a member still sees all of theirs).
⚠️ **Seven other predicates are reachable-but-not-executable for anon the same
way** (`can_edit_fest`, `is_cabin_approver`, `is_committee_lead`,
`is_committee_member`, `is_private_activity_member`,
`_can_manage_schedule_signups`, `is_house_admin`) — none firing today because
nothing anonymous queries those tables. Deliberately **not** swept in bulk:
each needs its own "is it constant-false for anon?" check, which is the entire
safety argument. **Takeaway: when adding a function to a policy on an
anon-readable table, grant it to anon too — and check the Postgres error log,
not just the screen, since a swallowed error looks identical to a correct
empty state.**

- **House chat** — a private, full-parity room per house (media/reactions/
  @mentions/replies/24h edit+soft-delete/unread), mirroring committee chat.
  Tables + RLS gated on `is_house_member` in migration
  [`0065`](supabase/migrations/0065_house_chat.sql) (`house_messages` +
  `house_message_media`/`_reactions`/`_mentions` + `house_reads`; `mark_house_read`
  RPC; an `@mention → chat_mention` notification trigger deep-linking
  `/posts?house=<slug>&m=<id>`). UI is [`HouseChat`](components/HouseChat.tsx) — a
  near-copy of [`CommitteeChat`](components/CommitteeChat.tsx) minus the area
  sub-scoping. **Surfaced as a channel in the Feed tab**
  ([`FeedView`](components/FeedView.tsx)): your house appears right after "Main
  Feed", above committee channels, with its own last-message/unread summary. Unlike
  committees, houses are **admin-assigned** — there's no request-to-join; a
  non-member sees a "ask an admin to add you" lock.
- **Scoped work items** — the checklist ([`WorkChecklist`](components/WorkChecklist.tsx))
  now sections by scope: `work_items.house_id` is `null` for **MLR** (resort-wide,
  everyone incl. guests — the old public-read behavior) or a house id for a
  **house-only** item (migration [`0066`](supabase/migrations/0066_work_item_house_scope.sql)
  swaps the `using(true)` read policy for `house_id is null or is_house_member(...)`).
  A house member sees an **MLR** section + their **house** section in one card; the
  RPCs (`create_work_item`/`mark_work_item_done`/`update_work_item`) were re-threaded
  with `p_house_id` and gate house writes on membership.
- **Work-item media** — every work item (MLR and house) can carry photo/video
  attachments (migration [`0067`](supabase/migrations/0067_work_item_media.sql),
  `work_item_media`, `add_work_item_media`/`remove_work_item_media` RPCs). The
  composer ([`WorkItemComposer`](components/WorkItemComposer.tsx)) reuses the shared
  upload pipeline (`uploadToMini` with `category:"work"`, `useMediaPicker`) and a new
  shared renderer [`MediaGrid`](components/MediaGrid.tsx) (extracted from PostsView's
  inline carousel/lightbox) displays them; `Media` type now lives in
  [`lib/media.ts`](lib/media.ts).
- **Work-item comments** — every work item (MLR and house) has a plain-text
  comment thread with `@mentions` (no reactions/media), so a task can hold a little
  Q&A (the requestor asks, others reply). Migration
  [`0068`](supabase/migrations/0068_work_item_comments.sql): `work_item_comments` +
  `work_item_comment_mentions`, RLS that **follows the parent item's visibility**
  (MLR-public vs house-only via `is_house_member`), and two new Activity kinds
  `work_item_comment` (→ item creator + prior commenters) / `work_item_mention`
  (deep-link `/?work=<id>`), added to `notif_types` (default on). Tapping any row in
  [`WorkChecklist`](components/WorkChecklist.tsx) opens
  [`WorkItemSheet`](components/WorkItemSheet.tsx) (details + media + the thread);
  an Edit button appears there for **admins (any item) and the item's author
  (their own)** — the `update_work_item` RPC enforces the same author-or-admin
  rule server-side (migration [`0079`](supabase/migrations/0079_work_item_author_edit.sql));
  delete stays admin-only. (The composer moved off the row tap.) Mention
  candidates are scoped to who can see the item (everyone for MLR, house members for
  house items). Helpers in [`lib/workItems.ts`](lib/workItems.ts)
  (`fetchWorkItemComments`/`addWorkItemComment`/`removeWorkItemComment`; `fetchWorkItems`
  also returns `commentCount`).
- **Work-item urgency + standalone card** — each item carries an urgency rating
  (`work_items.urgency` ∈ `asap` | `this_year` | `next_year` | `nice_to_have` |
  `custom`, migration [`0069`](supabase/migrations/0069_work_item_urgency.sql),
  widened by [`0185`](supabase/migrations/0185_work_item_urgency_custom.sql);
  `create_work_item`/`update_work_item` re-threaded with `p_urgency` +
  `p_custom_label`/`p_custom_color`). Shown as a colored chip — the four fixed
  tiers read from `URGENCY_META` in [`lib/workItems.ts`](lib/workItems.ts);
  `custom` carries its own free-text wording (`work_items.custom_label`) and a
  picked color (`custom_color`, one of `CUSTOM_URGENCY_COLORS` — red/orange/
  yellow/green/blue/purple/gray) for a timing more specific than the fixed set
  (e.g. "By Labor Day"). `urgencyMeta(item)` is the one place that resolves
  either shape to `{label, emoji, chip}` — always call it instead of indexing
  `URGENCY_META` directly, since a `custom` item has no entry there. The list is
  **always sorted by importance** (ASAP → This year → Next year/Custom → Nice to
  have → unrated, newest-first within each — `urgencyRank()` takes the whole item
  so it can rank `custom` between This year and Next year). The composer defaults
  new items to `this_year`. The **Work Checklist
  is now its own collapsed-by-default expandable card on Home**
  ([`app/page.tsx`](app/page.tsx), no longer nested in "Around the resort"): the
  header shows a live summary (incl. a `🔴 N ASAP` count) and toggles the list open.
- ⚠️ **Checking an item off was broken for EVERYONE until migration
  [`0221`](supabase/migrations/0221_work_item_completed_by_columns.sql).** 0088
  (adds `work_items.completed_by`/`completed_at`) never ran on production, yet
  0186's `mark_work_item_done()` writes those columns — so every check-off raised
  42703 and [`WorkChecklist`](components/WorkChecklist.tsx) silently un-ticked
  the box (reported as "it won't let Zack check it off"). The permission rule was
  always right: **any approved member checks off an MLR item, any house member a
  house item** — not just the author/admin. 0221 just adds the columns; the card
  now shows the server's reason when a check-off fails instead of reverting
  silently, and a "View as" preview no longer attempts the write.
- **Recurring items** (migration [`0186`](supabase/migrations/0186_work_item_recurring.sql)) —
  a task like "stain the deck" that's due every N years (1-15,
  `work_items.recur_every_years`, a +/- stepper in
  [`WorkItemComposer`](components/WorkItemComposer.tsx)'s "Does this repeat?"
  section) shouldn't just disappear once checked off. `mark_work_item_done()`
  now auto-creates the next cycle: a fresh open copy of the same item, carrying
  the same `recur_every_years` so it keeps repeating. It's stamped with
  `surface_on` = **January 1st of the year it's next due** (checked-off year +
  N), not the exact anniversary — staining the deck in August on a 3-year cycle
  resurfaces Jan 1 three years later, well before that summer, so there's a full
  season to plan instead of it popping up mid-summer with no notice.
  `fetchWorkItems()` filters out any item whose `surface_on` is still in the
  future — it exists in the DB immediately (the recurrence is never lost) but
  stays out of the list until its year arrives. **Deliberately no
  notification** on the auto-created copy — recurring items would otherwise
  spam a `work_item_created` ping every time something comes due — suppressed
  via a `mlr.skip_work_item_notify` session GUC set right before that one
  insert (the same bypass-a-trigger-for-one-write idiom as `mlr.mod_bypass`
  elsewhere in this app). A manually-added item is unaffected; the flag is
  read-and-reset per transaction. Shown as a `🔁 Every Nyr(s)` chip alongside
  the urgency chip in both the checklist row and `WorkItemSheet`.
- **New-work-item notifications** — adding a task fans out a `work_item_created`
  Activity notification (migration [`0070`](supabase/migrations/0070_work_item_created_notif.sql)):
  an MLR item notifies every member (resort-wide, like `new_post`); a house item
  notifies only that house's members + every app admin (mirrors the
  `committee_join_request` audience, 0042). Default **on**; toggle in Profile →
  Notifications → Work items (`NotifPrefs`). The actor is never notified of their
  own item. Also rides a **phone push** — `work_item_created` is a `PushType`
  (off by default, opt in via Profile → Notifications → Push, `PushToggle`) that
  the mini's [`push-sender.js`](media-server/push-sender.js) (web push) and
  [`apns-sender.js`](media-server/apns-sender.js) (iOS) both relay from the same
  feed row.
- **Admin** — Profile → Admin → **Houses** ([`AdminHouses`](components/AdminHouses.tsx)):
  create/rename/delete houses + assign each member (chips over the `admin_members()`
  directory, which was widened to return `house_id`/`house_name`).
  [`AdminMembers`](components/AdminMembers.tsx) shows each member's house as a chip.
- **House calendar + Hub** — a shared calendar of **stays** per house: one member
  says "I'm going up on these dates," so everyone sees who's staying and when, and
  overlapping stays show who's up at the same time. Resort-wide **MLR events** (the
  `events` table) are overlaid on the calendar so a house never misses a family-wide
  gathering. A stay's **added people** (spouse, kids, the dog, a friend) are a free
  list of names — no account needed; only the submitter has one. Migration
  [`0071`](supabase/migrations/0071_house_calendar.sql): `house_stays` (`house_id`,
  `created_by`, `title`, `start_date`/`end_date`, `guest_names text[]`, `note`),
  RLS read gated on `is_house_member`, SECURITY DEFINER `create_house_stay` /
  `update_house_stay` / `delete_house_stay` (member writes own; author-or-admin
  edits), and a `house_stay_created` Activity notification (→ the house + admins,
  default on, also a `PushType`). Surfaced via a **House Hub** — a Home card
  ([`HouseHubCard`](components/HouseHubCard.tsx), self-hides off-house) → `/house`
  ([`HouseHub`](components/HouseHub.tsx)) that gathers the house's **calendar, chat,
  shared lists, and work-item to-do list** in one place; the full calendar (month grid + agenda)
  is `/house/calendar` ([`HouseCalendar`](components/HouseCalendar.tsx),
  [`HouseCalendarScreen`](components/HouseCalendarScreen.tsx)) with
  [`HouseStayComposer`](components/HouseStayComposer.tsx) /
  [`HouseStaySheet`](components/HouseStaySheet.tsx). Both routes are **non-dynamic**
  and resolve the viewer's own house, or a `?house=<slug>`
  deep-link (admins can view any) via `useResolvedHouse` +
  [`useHouseCalendar`](lib/hooks.ts); client seam [`lib/houseCalendar.ts`](lib/houseCalendar.ts).
  - ⚠️ **"Who's staying" is NOT just `house_stays` — an event RSVP counts too**
    ([`lib/housePresence.ts`](lib/housePresence.ts)). **A square is a rectangle:** if
    you're in the house and you're `going` to a resort-wide event, you'll be at the
    house for it — whether you end up tenting or in one of the cabins — so you belong
    in the list. It does **not** run the other way: a stay implies nothing about any
    event, and every derivation is event → presence. The calendar was showing "No
    stays on the calendar yet" for MJT House while three of its members were RSVP'd
    to the Fall Work Weekend. Four rules keep the derived rows honest: a **real stay
    always wins** (no duplicate row for someone who stated actual dates, which are
    often wider than the event); **per-day RSVPs narrow the window** (a Mon–Wed
    attendee isn't shown all week); **only `going`** counts (a Maybe is not a stay);
    and **finished events are skipped**. ⚠️ An `ImpliedStay` is deliberately **not** a
    `HouseStay` — it's derived at read time, never persisted, has no row to edit or
    delete, and `ImpliedStayRow` renders it with a dashed ring + "RSVP" chip that taps
    through to the **event**. Persisting these would mean inventing rows nobody typed,
    which then need reconciling forever.
  - ⚠️ **"In the house" is THREE kinds of person, not one** — the derivation used to
    start `if (!row.userId) continue` ("no account, can't place them"), which silently
    dropped two whole categories who are just as much at the house. An `ImpliedStay`
    now carries `via`:
    - **`member`** — `profiles.house_id`, has an account, RSVP'd themselves.
    - **`roster`** — assigned to the house but **not on the app yet**
      (`family_roster.house_id` with no `linked_user_id`, 0123). They can't RSVP, but a
      host can add them to an event (`event_attendance.roster_id`, 0196) — Billy is
      assigned to MJT House and coming up, and the calendar didn't know he existed.
      `fetchHouseRosterMembers()` deliberately returns only UNLINKED slots: a claimed
      one is already covered by `profiles.house_id` and would list the person twice.
    - **`guest`** — not family at all, but `event_attendance.sponsor_user_id` (0196
      requires a sponsor so an outside guest is always traceable) points at a member of
      this house, so they're staying here too. Rendered "Guest of {sponsor}".
    ⚠️ Two knock-on fixes this forced: the "a real stay always wins" rule is now guarded
    on `row.userId` (`house_stays.created_by` is a uuid, so no real stay can belong to a
    roster person or guest — matching `createdBy === undefined` would have suppressed
    every one of them at once), and the synthetic id keys on the **attendance row's id**,
    not the user id (two guests at one event would otherwise collide on
    `event:<id>:undefined` and render as one person).
  - ⚠️⚠️ **THE DAY POPOVER AND THE LIST BELOW IT DISAGREED.** `DaySheet` counted only
    `house_stays`, so tapping Sep 25 said **"Staying (0) · Nobody's marked a stay for
    this day yet"** while "Who's staying", three inches lower on the same screen, listed
    five people for Sep 25–27. Both read the same data; only one knew an RSVP counts.
    **Neither derives it any more** — both call `occupantsOnDay()`, and a third surface
    that needs "who's here on day X" must call it too rather than become the next one to
    disagree. The heading carries a `stayingCount()` — **people, not rows**, so a stay's
    `guest_names` count and nobody is double-counted.
  - ⚠️ [`HouseDeliveryNudge`](components/HouseDeliveryNudge.tsx) shares this derivation
    and gets the roster people too: it asks "will anybody be there to take delivery?",
    and somebody without an app account can sign for a package just fine — omitting them
    would skip the reminder for a trip that IS happening.
  - ⚠️ **Don't interleave `{houseName}` with prose in JSX here.** The footnote rendered
    as "Anyone from MJT House**go**ing to a resort event" once a formatter wrapped the
    line between the expression and the next word; it's built as one template string now.
  - ⚠️ `ResortEvent.endDate` is **null on a single-day event**, so it can never be
    compared or passed along raw — a bare `endDate < today` treats every one-day event
    as ongoing forever. Always `endDate ?? startDate`.
- **"Order it in time" reminder** (migration
  [`0206`](supabase/migrations/0206_house_order_reminders.sql)) — an approved purchase
  just sits, because ordering it has no deadline. But there is one: **the next time
  anybody is actually at the house to take delivery.** So once a day, for each house
  with approved purchase requests nobody marked ordered, if somebody will be there
  within 7 days, every House Admin of that house gets one `house_request_reminder`
  (in-app + push). The `/house/requests` board carries the same nudge as a card
  ([`HouseDeliveryNudge`](components/HouseDeliveryNudge.tsx)) at a **wider 45-day**
  horizon — a push interrupts someone so it fires close in, while a passive card only
  appears when there's already overdue work and ordering something that has to *ship*
  needs more than a week's warning.
  - ⚠️ **It offers the other explanation too** — "already bought it? mark it ordered so
    nobody buys it twice." The thing may well have been ordered and simply never
    marked, and nagging an admin about a job they already did is how a reminder gets
    muted.
  - ⚠️ Runs on **pg_cron, not the mini** (like `run_scheduled_broadcasts` 0097 /
    `run_signup_reminders` 0140): the mini is often asleep, and a reminder that only
    fires when a laptop happens to be awake isn't one. The mini only relays the push.
  - ⚠️ **Purchases only** — an approved reimbursement needs *paying* (no delivery to
    time) and an approved idea has nothing to buy. A dedup ledger
    (`house_order_reminders_sent`, keyed house + occasion start) means one reminder per
    trip, not one per day for a week; a later trip gets its own.
  - ⚠️ **Known limit: Family Fest is synthesized in client code, not an `events` row**
    (one per fest year since 0219 — `festResortEvent`), so SQL can't see it and it
    won't trigger a reminder. Every admin-created event
    (work weekends, holidays) is a real row and works. Left as-is rather than mirroring
    the fest dates into SQL and creating a second source of truth.
- **House lists** — shared lists for a house: the grocery run, a cabin close-up
  checklist, what to pack, "stuff to fix". Deliberately **ONE flexible shape** —
  a list is a title (+ emoji handle + optional note) and items that can each be
  checked off — so a shopping list and a checklist are the same thing and there's
  no "kind" to pick at creation time. **Everything is shared:** anyone in the
  house can start a list and add / check / edit / delete *any* item on it (the
  person who gets the milk is rarely the one who wrote it down); the house's
  *tracked, author-owned* work stays in work items (0066). Migration
  [`0169`](supabase/migrations/0169_house_lists.sql): `house_lists` +
  `house_list_items`, both RLS-read on `is_house_member`, writes through
  SECURITY DEFINER RPCs that gate on **membership, not authorship**
  (`create/update/delete_house_list`, `add/update/delete_house_list_item`,
  `set_house_list_item_checked`, plus the two recurring-list sweeps
  `clear_checked_house_list_items` / `uncheck_house_list_items`). Two details
  worth keeping: items carry a **denormalized `house_id`** (copied from the
  parent list by the RPCs, re-derived by a before-insert/update trigger so it
  can't drift) so both the RLS read and the client's Realtime filter key off the
  house without a join; and "checked" is a **stamp** (`checked_at`/`checked_by`,
  cleared on uncheck) not a boolean, so the list also answers *who* got the milk.
  **No notifications, by design** — a grocery run would spam the house, so lists
  are a quiet pull-only surface kept live by Realtime. Surfaced as a **Lists**
  section on the House Hub (live subtitle: the top list + its progress) →
  `/house/lists` ([`HouseListsScreen`](components/HouseListsScreen.tsx) →
  [`HouseLists`](components/HouseLists.tsx)); the route is **non-dynamic** and
  resolves the viewer's house or `?house=<slug>` like the rest of `/house/*`.
  Checkboxes paint through a local optimistic override so they never wait on the
  round-trip; client seam [`lib/houseLists.ts`](lib/houseLists.ts) +
  [`useHouseLists`](lib/hooks.ts), types `HouseList` / `HouseListItem`.
  Pre-migration reads degrade to "no lists" (42P01) with a `MigrationHint` on the
  empty state. *(Not yet mirrored in the iOS app.)*
- Client seam: [`lib/houses.ts`](lib/houses.ts) (`fetchHouses`, `fetchMyHouse`,
  `setMemberHouse`, `saveHouse`/`deleteHouse`); types `House` + `HouseStay` +
  `WorkItemMedia` in [`lib/types.ts`](lib/types.ts).
- 📱 **iOS parity** — the native app (`mlr-app-ios`) has house **chat**,
  house-scoped **work items**, and now the **house calendar + Hub** (mirroring the
  same `house_stays` tables/RPCs, so both apps sync): `HouseStay` model,
  `HousesService` stay CRUD + realtime, `HouseCalendarView` (month grid + agenda),
  `HouseStayComposer`, `HouseHubView`, and a self-hiding House Hub card on Home.

### House Admins (migration 0194)

Houses were deliberately flat — no lead/organizer tier anywhere (`can_organize_meeting`,
0116, even states "Houses are admin-only"). **House Admins** add that tier so a house can
run its own money decisions (see **House requests** below) without funnelling everything
through an app admin. Same minimal shape as `0177_committee_level_leads.sql`: one additive
boolean, one inlined predicate, no new tables.

- **`profiles.house_admin`** — a member belongs to at most one house, so this can only
  ever mean "admin of MY house" and needs no house id of its own (a direct mirror of
  `is_admin`). **Not in any client update grant**, so `set_house_admin()` is the only
  write path — the same escalation guard as `is_admin`/`house_id`.
- ⚠️ **Who can appoint one: an App Admin who is THEMSELVES in that house.** Not any app
  admin, and *not* a House Admin promoting peers (unlike committee leads, who can). The
  RPC raises a distinct message per failure so the UI can say why. There is deliberately
  **no in-app bootstrap** — if no app admin is assigned to a house, the first House Admin
  there is set by hand in the SQL editor, exactly how the first app admin was (0008).
- **`is_house_admin(hid)`** is strict — **no app-admin override**, mirroring
  `is_committee_lead`. It answers "who actually holds the role" and drives the
  notification fan-out + the "ask one of these people" list, neither of which should
  silently mean "every app admin". Use **`can_review_house_request(hid)`** (app admin OR
  House Admin) for permission checks.
- ⚠️ **`can_review_house_request()` IS THE SEAM FOR THE LEDO TRUST.** "Resort Admins" (the
  LEDO Trust) will be the approver tier for resort-wide requests — `house_id is null`, the
  `work_items` convention from 0066. Widen that function's null branch with an
  `or is_ledo_trustee()` and every RPC, policy and screen picks it up untouched.
- ⚠️ **Changing houses clears the flag.** `set_member_house` was recreated (from 0064,
  verified as its only definition — the 0160/0187 rule) to set `house_admin = false`
  whenever the house actually changes. Without it, someone reassigned from House A to B
  keeps the flag and silently becomes an approver of B, since `is_house_admin` keys on the
  *current* `house_id` — a privilege escalation via an unrelated admin action.
- `admin_members()` is deliberately **untouched** — widening its return type is a risky
  DROP+CREATE, and `profiles` is members-readable with `house_admin` a non-PII boolean, so
  the client just reads it directly and joins client-side (migration 0181 gives the same
  reasoning for `profiles.approved`).
- **UI:** Admin → Houses ([`AdminHouses`](components/AdminHouses.tsx)) — a ★ toggle on each
  member chip, rendered only for members of the viewer's own house; everyone else sees the
  badge read-only so who holds the role stays visible.

## House requests — ideas, purchases & reimbursements (migration 0195)

The path from "somebody noticed the cabinet bumpers are shot" to "somebody who controls
house funds decided and ordered them" — built because ideas kept dying in conversation
("we need to stop just only coming up with ideas and actually do it"). Any member of a
house submits one of three kinds; a House Admin decides, then records what happened.

- **💡 Idea** — "could we clear the trees behind the house so we can see the lake?"
  **No cost field at all** and no link required; deliberately the lowest-friction kind,
  since the friction IS the problem. **🛒 Purchase request** — link + estimate + quantity
  + why. **🧾 Reimbursement** — "I already bought it", amount required (the RPC rejects
  one without it), optional receipt photo, and the composer warns you up front if your
  profile has no payment method, since otherwise nobody knows where to send the money.
- ⚠️⚠️ **INCIDENT: A PURCHASE REQUEST WAS READ AS "HE'S BUYING IT HIMSELF", SO NOBODY
  ORDERED IT (fixed by migration
  [`0205`](supabase/migrations/0205_house_request_kind_clarity.sql) + a UI pass).** Brian
  filed one for MJT House; the House Admins got "New purchase request for MJT House —
  Brian: <thing>" and assumed the sender was buying it. **Root cause: every surface named
  the PAPERWORK, never the DEAL.** "Purchase Request" is a form name — it says nothing
  about whose money is spent or who places the order — and the three kinds were three
  identically-sized tiles differing only by a noun and an emoji, on a board where the kind
  was conveyed by nothing but a small colored icon. Two structural causes made it worse:
  - **The composer opened with Purchase Request PRE-SELECTED**, so it was entirely
    possible to fill the form in and send it having never read the three options or made a
    choice at all. **There is now NO default kind** — picking one is its own step, the form
    does not exist until you've chosen, and the choice can't be skipped. A default here
    isn't a convenience; it's a decision made on the member's behalf about who spends
    whose money.
  - **Nothing stated the follow-through.** `KIND_META` (lib/houseRequests.ts) now carries
    per kind: `ask` (first-person chooser headline), **`deal`** (⚠️ the load-bearing
    sentence — whose money, who orders), `money` (badge), `youDo`, `adminDoes`, plus color
    tokens. **Every surface that shows a kind must show `deal`**: the chooser rows, the
    composer's FIXED header (so it stays on screen while the form is filled in), the board
    card, the detail sheet, the reviewer panel ("If you approve: …"), the email's Type row,
    and the notification body. A permanent, non-dismissible three-line **legend** sits on
    the board — not a first-run tip, since this board is read a few times a year and a
    legend dismissed in March helps nobody in August.
  - ⚠️ **`label` must stay a plain third-person NOUN.** Making it the punchy requester-voice
    phrase ("Pay me back") reads beautifully on a card and then produces *"Lee paid Brian's
    pay me back"* in the co-admin email — which `node scripts/preview-house-request-email.js`
    duly rendered. `ask` is where the first-person voice belongs. Likewise `deal`/`money`
    are phrased **neutrally** (no "you"/"your"): most views of a request are by somebody
    other than its author, so "You're owed" is wrong on a House Admin's screen. The
    composer adds its own second-person callout per kind, where the emphasis belongs.
- ⚠️ **The status ladder:** `pending → approved → ordered` for a purchase, and
  `pending → approved → received` ("Paid") for a reimbursement, which skips `ordered`
  outright (the RPC refuses it). **`approved` is NOT terminal** — "approved but nobody
  bought it" is the actual failure mode, so it's a first-class visible state rather than
  something indistinguishable from done, and it has its own board section ("Said yes — but
  nobody's done it yet").
  - ⚠️ **AN IDEA ENDS AT `approved` — it has no third step at all** (0205 makes
    `set_house_request_progress` refuse `ordered`/`received` for `kind = 'idea'`). Nothing
    is ever bought or paid for an idea, so agreeing to it IS the end: it reads "The house
    is up for it", `isSettled`/`requestGroup` count it as done, `ProgressActions` renders
    nothing, and the timeline stops at two steps. Previously an agreed idea said "Approved
    — not ordered yet" and offered "Mark ordered" forever, inventing a chore nobody owed
    and parking a permanent fake nag on the board. Its real next step is the sheet's
    **"🛒 Turn this into a purchase request"** — a NEW row seeded from the idea (the
    composer's `prefill` prop, the one legitimate exception to "no default kind", since a
    person deliberately chose it). The idea stays on the board as the record of the
    conversation. Open to any house member, not just reviewers.
  - ⚠️ `summarize()` splits **`notOrdered` (purchases only)** from **`unpaid`
    (reimbursements)** — an unpaid reimbursement means somebody in the family is
    personally out of pocket, which reads very differently from an unordered purchase, and
    an approved *idea* belongs in neither. Lumping all three under "approved, not bought
    yet" is what turned an agreed idea into a permanent chore.
  - ⚠️ **"They told me to just grab it" — a purchase request converts to a reimbursement
    IN PLACE** (migration
    [`0207`](supabase/migrations/0207_house_request_buy_it_myself.sql),
    [`HouseRequestBuyItMyself`](components/HouseRequestBuyItMyself.tsx)). The most common
    way this board went stale: a House Admin says in person *"easier if you just order it,
    we'll pay you back"*, and re-typing the whole thing as a reimbursement is enough
    friction that nobody did — they just bought it and the request sat there. One button
    on the sheet now asks only for **the total and the receipt**; the title, reason, links,
    photos, discussion and the approval already on it all carry over.
    - ⚠️ **Requester-only, and that's a CORRECTNESS rule, not a permissions preference.**
      A reimbursement pays `created_by` — the pay-methods panel resolves *that* person's
      Venmo/Zelle. If a House Admin could convert someone else's request, the money would
      route to whoever ASKED for the item rather than whoever actually paid for it.
    - ⚠️ **The approval survives; re-approval is demanded only when the number moved.**
      Making somebody re-approve a $7 item because the receipt came to $9.12 is exactly
      the friction this removes — but an approved estimate isn't a blank cheque either.
      Anything more than `_house_request_overspend_grace()` (**$25**) over what was
      approved drops back to `pending`, and a still-`pending` request stays pending. The
      form **states which will happen, live, as the amount is typed** —
      `conversionNeedsReapproval()` mirrors the SQL rule; keep the two in step.
    - `converted_from_kind`/`converted_at` keep the provenance, and the sheet says
      "Started as a purchase request — they bought it themselves." Without it an approved
      reimbursement reads as though it was always a receipt, and its approval looks like
      someone approved a spend that had already happened.
    - `quantity` is **cleared** on conversion: it's a purchase-request idea ("get me 2"),
      and on a receipt the total already covers however many, so keeping it made the sheet
      read "$42 · ×2" and imply $84 was owed.
    - The form also lets you **swap the title/link** (bought a different one — better
      price, original out of stock), collapsed behind "Bought something different?" so the
      common case stays a two-field form. 0207 additionally widens
      `update_house_request` so the **creator can edit their own request while `pending`
      OR `approved`** (was pending-only) — changing the link after approval is a normal
      need, and it locks once the request is ordered/paid/denied/withdrawn.
  - ⚠️ `fetchHouseRequests` uses a **column-group ladder** (`SELECT_LADDER`): an unknown
    column fails the WHOLE select with 42703 and renders an empty board, which `ready`
    would then report as "migration missing" — a healthy board nagging about a migration
    that HAS been run. Newest group peels off first (0207's `converted_from_kind`, then
    0200's `test_only`); only a missing-column error steps down, never a real one.
  - ⚠️ **`canDeleteRequest()` spells its statuses out and must NOT call `isSettled()`.**
    They used to be the same predicate; now `isSettled` counts an approved idea as done
    (for the Open/Done filter) while the server still refuses to delete any `approved` row
    (0203) — sharing it would paint a Delete button the RPC answers with an error.
  - ⚠️ **`ordered` IS terminal, and there is deliberately no "it arrived" step.** A thing
    that's been ordered obviously turns up, and a second box for a House Admin to come back
    and tick later is exactly how a board fills with stale rows nobody closes. So the
    timeline reads Submitted → Approved → Ordered and stops; `ProgressActions` offers a
    forward step **only from `approved`** and renders nothing afterwards. `received` remains
    reachable only for a reimbursement, where it means the money actually went out.
    `isSettled()` therefore counts `ordered` as done (so it lands in the Done filter and
    becomes deletable), and `statusLabel`'s non-reimbursement "Got it" wording is kept only
    so any pre-existing row still reads sensibly. The DB still *allows* `received` for a
    purchase — nothing creates it — so restoring the step would need no migration.
  - ⚠️ **Every wording change here is presentation-only — no row was migrated or
    deleted.** An existing pending/approved request keeps its kind, status, amounts and
    history untouched and simply re-renders in the clearer form (an already-approved idea,
    for instance, stops reading as an unfinished errand without anything being written).
- ⚠️ **NOT work items, and never merged with them.** [`work_items`](lib/workItems.ts) stays
  the more prominent list of things that NEED doing (urgency tiers, recurrence, event
  linking). This is the separate "should we?" board. Neither creates the other, there is
  deliberately **no repair/fix kind**, and on the House Hub the to-do list sits **above**
  Requests keeping its full-width card + urgency chips so "must do" never flattens into
  "maybe". Both the composer and the board footer point broken things at the to-do list.
- **Data model:** `house_requests` (+ `house_request_media`, a `work_item_media` mirror
  with a `hold_house_request_media_on_flagged` trigger copied from 0171). Members-read —
  **the whole house sees the whole board**, which is what makes a stuck request visible;
  ⚠️ that also means a reimbursement *amount* is visible to every member of that house, a
  deliberate call for a shared house fund. **Zero write policies** — every write goes
  through a SECURITY DEFINER RPC: `create_house_request`, `update_house_request`
  (creator-while-pending OR a reviewer any time — this is the "modify" in
  approve/deny/modify), `review_house_request`, `set_house_request_progress`,
  `withdraw_house_request`, `add_/remove_house_request_media`.
- **Attachments reuse the existing `category:"work"` upload path**, so the whole feature
  needed **no media-server change for uploads** — files land under `work/<ym>/` and are
  moderated in the background like anything else.
- **Every reviewer action carries an optional note, and the note travels on every
  channel** — in-app body, phone push body, and the email. Approve/deny take one in
  `ReviewActions`; marking ordered takes a "where from / order #" that rides the push too;
  and ⚠️ **a reviewer's EDIT notifies the requester** (`update_house_request` gained
  `p_note`/`p_notify` + `change_note`), because silently rewriting someone's ask and then
  approving "their" request is the one move here that could feel like being overruled
  behind your back. A creator editing their own pending request notifies nobody. The
  change email is a **request/sent claim PAIR** (`change_notify_requested_at` /
  `change_email_sent_at`, the 0104 cabin-edit idiom) so each separate edit can fire its
  own notice; it restates what the request says NOW, since the reader's copy is stale.
- **Notifications:** three kinds — `house_request_submitted` (→ that house's House Admins +
  app admins), `house_request_decision` (→ the requester, reused for
  approved/denied/ordered/paid **and the changed case** so one switch governs your own
  request's whole lifecycle), and `house_request_handled` (migration
  [`0198`](supabase/migrations/0198_house_request_coadmin_notify.sql) → the OTHER approvers).
- ⚠️⚠️ **INCIDENT: a house request emailed + pushed EVERY app admin (fixed by
  [`0199`](supabase/migrations/0199_house_request_approvers_scoped.sql)).** 0195's
  `_house_request_approvers` was "House Admins of this house **OR any app admin**", modeled
  on `cabin_request` — the wrong analogy, since a cabin is a shared resort asset whereas a
  house's own spending is exactly what the House Admins tier exists to keep inside the
  house. One MJT House vacuum request reached all 7 app admins, 6 of whom have nothing to
  do with that house. **The rule now: a house-scoped request notifies that house's House
  Admins and NOBODY else — no app-admin fallback**, because re-admitting "any app admin"
  under any condition is the bug. Consequence, accepted deliberately: a house with no House
  Admin notifies nobody (the request still shows on the board).
- ⚠️⚠️ **AND app admins could still DECIDE and READ everything (fixed by
  [`0202`](supabase/migrations/0202_house_requests_house_admins_only.sql)).** 0199 scoped
  who gets *notified* but left `can_review_house_request()` as "app admin OR House Admin",
  so with Beth + leetheis as MJT House's House Admins, **all 7 app admins could still
  approve / deny / modify / delete its requests** — four of them not even in the house —
  and every app admin could read every house's board. **The rule now:**
  - **see** — the request's author, and the members of its house. **No app-admin
    override.** ⚠️ The read policy compares `house_id` *directly* rather than calling
    `is_house_member()`, because that helper grants app admins a blanket pass (0064) and
    using it would silently re-open cross-house reads through the back door.
  - **decide** — the House Admins of that house, **only**. Being an app admin grants
    nothing. This one function gates review / progress / reviewer-edit / media / delete, so
    they all narrow together.
  - **your own ask** — modify while pending, or withdraw. Keyed on authorship, so it's
    unaffected either way. A test row is also always its author's to delete, since
    otherwise anyone who stopped being a House Admin could never clear their own tests.
  - Being an app admin still means something: only an app admin **in** a house can appoint
    its House Admins (`set_house_admin`, 0194). Authority is delegated, not lost, and no
    house can get permanently stuck.
  - **`/admin/house-requests` was DELETED** along with `AdminHouseRequests`,
    `useAllHouseRequests` and `fetchAllHouseRequests`: a cross-house queue is meaningless
    once nobody can see across houses, and a screen promising "every house" that can only
    show one is worse than no screen. `/house/requests` *is* the queue — House Admins are
    members of their house, so they already have it.
- **Deleting a finished request** (migration
  [`0201`](supabase/migrations/0201_house_request_delete.sql)) — reviewers can permanently
  remove a settled row (received / denied / withdrawn) or **any test row in any state**, so
  test junk doesn't accumulate. ⚠️ A still-PENDING request is deliberately NOT deletable
  (unless it's a test): quietly deleting someone's open ask isn't the same as denying it —
  a denial leaves them a note, a name and a timestamp, a deletion just makes their request
  evaporate. **Approved-but-unordered is also not deletable**, since that's precisely the
  "somebody still has to buy this" state the feature exists to keep visible. `canDeleteRequest()`
  in the seam mirrors the SQL gate so the button only appears where the RPC would succeed.
  Attachments cascade; the FILES go via orphan-sweep's 7-day quarantine like all media.
- **"Just test it — only notify me"** (migration
  [`0200`](supabase/migrations/0200_house_request_test_only.sql)) — a checkbox in the
  composer, shown only to reviewers, that submits a **real** request through the entire
  pipeline (RPC → realtime → push → email) while notifying **only its author** and staying
  hidden from the rest of the house (`test_only`, folded into the read policy). Exists
  because testing against the live family is how 6 app admins got paged about a vacuum.
  Badged `TEST` on the card. ⚠️ Two non-obvious pieces: `_notify` returns early when
  recipient = actor, so the self-notification passes **`p_actor => null`** — otherwise it's
  impossible to notify yourself; and `create_house_request` gained a defaulted param, so
  0200 **DROPs the old 7-arg signature** first (two overloads differing only by a trailing
  default is the 0115 cabin bug, where every call silently resolved to the older one).
  `_notify_house_request_coadmins` and both email-recipient RPCs skip test rows, so all
  four channels stay quiet. The client refuses to fall back pre-0200 when the flag is set —
  silently dropping a "notify just me" would page the whole house.
- ⚠️⚠️ **EVERY SEND MUST NAME ITS RECIPIENTS IN THE UI FIRST.** The audience above was
  undiscoverable from inside the app — Brian only learned it after 6 people were emailed.
  The composer now renders the resolved recipient list above the send button
  ("Goes to: …", or a loud "Nobody will be notified" when a house has no House Admin), and
  both reviewer panels carry a "Tells: …" line since a decision also fans a co-admin notice
  out (0198). ⚠️ Both previews read **`profiles.house_admin` for that house — the same
  predicate the server-side fan-out uses** — so they cannot drift; a preview built from a
  second source is worse than none. Precedent: `event_message_preview()` (0192).
- ⚠️ **CO-ADMIN VISIBILITY (0198).** A house can have several House Admins, and 0195 let
  each of them see a request arrive but **not what any of the others did about it** — so two
  admins could work the same queue blind, either double-ordering an item or each assuming
  the other had it. Any reviewer action now also fans `house_request_handled` out to the
  other approvers, naming who did what to whose request ("Lee approved Brian's
  reimbursement"), with the actor's note. `_notify` already skips the actor, so they're
  excluded for free; the **requester is excluded explicitly** (they get
  `house_request_decision`, and two notifications for one event reads as a bug). The email
  half is a FYI with no call to action and inverts the CC convention — the actor is the one
  person who must not receive it, so `replyTo` points at them instead. Backed by
  `last_action` / `last_action_by` + a `handled_notify_requested_at`/`handled_email_sent_at`
  claim pair, and `house_request_coadmin_emails()`. 0198 recreates the three write RPCs from
  0195's bodies (their current production form) — the 0160/0187 rule — and DROP+CREATEs
  `house_request_notification()` to widen its return type.
- ⚠️ **A reimbursement shows EVERY way the requester takes money, to the approver** — via
  the shared `payActions()` (`lib/contact.ts`), the same builder MemberSheet's Pay section
  uses, so handles/deep-links/preferred-ordering can't drift. Preferred is floated and
  flagged but **nothing is hidden**: whoever pays out may only have Zelle, and if the
  requester also has Zelle they should just be paid on Zelle. The preference is a hint,
  never a restriction. ⚠️ `pay_preferred` stores `'applecash'` but the COLUMN is
  **`apple_cash`** (0021, a boolean opt-in, not a handle) — selecting the non-existent
  `applecash` made PostgREST reject the whole select with 42703, which read back as "no
  payment method" and told people who HAD filled it in that they hadn't. `fetchPayMethods()`
  returns a `resolved` flag for exactly that reason: a failed read must render nothing, since
  it can't prove a negative.
  Both default ON in `notif_types` *and* backfilled into `push_types` for members who
  already have push on (the 0159/0161/0163 pattern), in both mini senders' pushable sets.
  Their `NotifPrefs` rows are deliberately **not `adminOnly`** — a House Admin is not an
  app admin, so that flag would hide the switch from exactly the people who receive it.
- **Email** ([`media-server/house-request-email-template.js`](media-server/house-request-email-template.js),
  preview: `node scripts/preview-house-request-email.js`) — its own module so the preview
  can't drift from the send, and deliberately NOT sharing the event template. Two builders:
  the new-request email to approvers (the important one — an approver may go days without
  opening the app) and the decision email to the requester.
  - ⚠️ **NO LINK TO THE APP, anywhere, by decision.** A member who installed MLR to their
    Home Screen has their signed-in session in *that* container; a bare link opens the
    browser, which on iOS is a separate signed-out session — so a link would cost them a
    re-sign-in rather than save one. The email names the screen in plain text ("House ›
    Requests") and says how many others are waiting, so "check the app" is a concrete
    errand. Product links (Amazon, Home Depot) ARE kept — they're the substance of a
    purchase request and have no session to lose.
  - ⚠️ **The real sender is NAMED and CC'd on every send.** All app email leaves from one
    shared personal mailbox, so without this a cousin's request arrives looking like the
    mailbox owner wrote it, and nobody knows who to answer. The requester (or the deciding
    House Admin) is the byline subject, is CC'd so they hold a copy of what went out in
    their name, gets `replyTo`, and a footer states plainly that the From address is the
    app's one sending account, not the author.
  - ⚠️ **`set_house_request_progress` re-opens `decision_email_sent_at`** (sets it back to
    null on a forward step). The approval email already claimed that column and the mailer
    only sends where it's null — so without this, Ordered/Paid would fire the in-app
    notification and push but **silently never email**.
- **Surfaces — one screen, no admin variant:** `/house/requests`
  ([`HouseRequestsScreen`](components/HouseRequestsScreen.tsx), non-dynamic + `?house=<slug>`
  like the rest of `/house/*`, `?request=<id>` deep-link with the scroll+flash ring), plus a
  Requests section on the House Hub with a live "N waiting" subtitle. Inline
  Approve/Modify/Deny lives on the card itself
  ([`HouseRequestCard`](components/HouseRequestCard.tsx)) so a stack of requests from six
  people can be worked top-to-bottom without opening one.
  - ⚠️ **There is deliberately no `/admin/*` surface** (0202 deleted the one that existed).
    A House Admin is a member of their house, not necessarily an app admin, and `AdminGuard`
    would lock them out of their own queue — the same reason the non-admin cabin approver
    works on `/request-stay` rather than `/admin/cabins` (0114). Since app admins have
    neither cross-house visibility nor authority, an admin queue has nothing left to show.
- **Client:** seam [`lib/houseRequests.ts`](lib/houseRequests.ts) (degrades to empty on
  42P01/42703, never throws) + `useHouseRequests` / `useAllHouseRequests` /
  `useIsHouseAdmin` in [`lib/hooks.ts`](lib/hooks.ts). ⚠️ The fetches return
  `{requests, ready}`, and the "run the migration" hint keys on **`ready`**, never on
  `requests.length === 0` — an empty board and an unapplied migration both produce an empty
  array, and conflating them showed a permanent "run 0195" nag on a perfectly healthy empty
  board (the same class of bug as the callout fallback masking an unreadable
  `committee_areas`). `formatMoney()` was added to
  [`lib/format.ts`](lib/format.ts) — the app's first real currency display; it drops cents
  on a whole amount and renders a missing amount as an em dash, never "$0", so "nobody
  said what it costs" can't read as "it's free". ⚠️ `numeric` comes back from PostgREST as
  a **string** — the seam coerces it, which is what stops every cost sum being
  concatenation.
- ⚠️ **Needs a mini `git pull` + restart** (Admin → Media server) for the email + push;
  until then requests queue and go out on the next restart via the 3-minute sweep.
- 📱 **No iOS parity yet** — web only; shared schema/RPCs.

## Identity, admins & alerts

- **Identity (on-demand, not a gate)** — the whole app is **public to browse**.
  [`components/IdentityProvider.tsx`](components/IdentityProvider.tsx) only asks
  for name + email when you try to *do* something (post in chat, RSVP, …): those
  actions call `promptSignIn()`, which opens a dismissible sign-in sheet.
  `useIdentity()` exposes `{ user, userId, isAdmin, authReady, updateUser,
  promptSignIn, signOut }` (`user` is `null` while browsing as a guest;
  `userId` is the REAL session uid — never the preview identity — available on
  the first client tick). Identity is a verified Supabase email-OTP session
  (persisted on-device by supabase-js); at sign-in the guest opts in/out of
  email alerts. An **on-device identity snapshot** (`mlr.cache.v1.identity.<uid>`,
  written after each profile load) restores `user`/`isAdmin` on
  the first client tick of a cold open — so a returning member never flashes
  the guest view (or the SignInWall) while the profile refetches. It's cleared
  by `signOut()` (via `clearAllCaches()`), never written during preview, and
  deliberately excludes the one-time intro flags. Trade-off: a since-demoted
  admin can paint admin UI for ~1s until the fresh profile lands — fine, since
  `is_admin` is UI-only and RLS is the real gate.
- **Admins** — strictly `profiles.is_admin` in Supabase; the database is the
  **single source of truth** (there is no client allow-list — it could only grant
  UI the server won't honor). The first admin is bootstrapped once from the SQL
  editor; after that admins promote each other in-app. Admins reach every admin
  tool from the **`/admin` dashboard** (see **Admin dashboard** below); the
  member directory ([`AdminMembers`](components/AdminMembers.tsx)) —
  promote/remove-admin *and* permanently remove a member — and **recent
  sign-ins** ([`AdminSignins`](components/AdminSignins.tsx)) live at
  `/admin/members` and `/admin/signins`. Clients can't write `is_admin`
  (column-level grant in `0001`, insert guard in `0010`); admin-gated SECURITY
  DEFINER functions back the rest: `admin_members()` + `set_admin()`
  ([`0008`](supabase/migrations/0008_admin_members.sql)), `delete_member()` (hard
  delete via `auth.users` cascade; can't delete yourself or an admin —
  [`0009`](supabase/migrations/0009_admin_remove_member.sql)), and
  `recent_signins()` (GoTrue audit log + IP, geolocated client-side —
  [`0011`](supabase/migrations/0011_admin_signin_log.sql)). Each section shows a
  "run the migration" hint until its function exists. Admins can also **view as**
  a member or guest ([`PreviewAs`](components/PreviewAs.tsx) at `/admin/preview`
  + floating [`PreviewBanner`](components/PreviewBanner.tsx)) — a device-local,
  UI-only `previewMode` override in `IdentityProvider` that re-renders the app as
  that role (to check the privacy wall); it never touches the real Supabase
  session.
- **Announcement banner** — [`components/AnnouncementBanner.tsx`](components/AnnouncementBanner.tsx)
  shows notices at the top of the app (server-fed seed +
  admin-posted alerts), dismissible per-device. Admin alerts also **auto-expire**
  so they don't sit at the top forever: the composer
  ([`AdminBroadcastComposer`](components/AdminBroadcastComposer.tsx)) picks a
  window (default **6h**, up to **30 days**) → stamped onto `Announcement.expiresAt` /
  `announcements.expires_at`, and the banner hides any notice past its expiry
  (people can still dismiss sooner with ✕; expired local alerts are pruned from
  `localStorage` on load). Migration
  [`0022`](supabase/migrations/0022_announcement_default_expiry.sql) gives the
  column a server-side 6h default; seed/legacy rows with no expiry never auto-hide.
  Since migration [`0126`](supabase/migrations/0126_unified_broadcast_composer.sql),
  the banner only renders rows with `show_banner = true` (the flag that lets a
  send email without ever painting the banner) — see **Reach everyone** below.
- **Privacy wall (guests vs members)** — the app is still browsable, but sensitive
  info is gated behind sign-in via [`components/Guard.tsx`](components/Guard.tsx) +
  [`lib/privacy.ts`](lib/privacy.ts): `SignInWall` (whole-screen gate — wraps
  **Posts** and **Pay**), `Protected` (inline gate for a phone/email/location —
  guests get a "🔒 Sign in" chip), and `PrivateName` (full name for members,
  **first name only** for guests). `useGuest()` returns `guest = isSupabaseConfigured && !user`,
  so with no backend the app stays fully open (we never lock everyone out of an
  app that can't sign in); during prerender `user` is null, so the static HTML
  ships the gated/guest view. Applied to: Posts (`/posts`), Polls (`/polls`), People (`/people`), Pay/dues,
  MemberSheet (contact+pay), schedule/dinner/committee detail pages (locations,
  chef/lead/member contacts), FestStatus/FestWeek (today's locations + contacts),
  CommitteeJoin — the first four are whole-screen `SignInWall`s, the rest use
  `Protected`/`PrivateName` inline. **The database now
  enforces this wall too** (migration
  [`0081`](supabase/migrations/0081_rls_lockdown.sql)): profiles, posts (+
  comments/media/tags/reactions/mentions/albums), committee_roster,
  event_attendance, work_items (incl. the MLR branch), and houses are
  members-only reads (`auth.uid() is not null`); events, cabins, announcements,
  committees, committee_areas, app_images, and the fest_content tables stay
  public (browse-first content, no PII). Guests get names/avatars from the
  `public_profiles` view (first name only, masked server-side); client fallbacks
  catch a missing view (42P01) pre-migration. Guest-visible surfaces degrade to
  sign-in nudges instead of false empties (EventCard/EventSheet/FestRsvp "Sign
  in to see who's coming", WorkChecklist "Sign in to see the resort to-do
  list"). PII is now also mostly out of the **client bundle**: the committee
  roster seed in `lib/data.ts` carries names/roles only (no `email`/`phone`),
  and `lib/help.ts`'s `HELP_CONTACT` no longer hard-codes a real name/phone/email
  (stripped along with ~18 relatives' contact details in the same pass — see
  **Help contact**/migration 0082). The one deliberate exception is
  `resort_config`'s help-contact fields, which stay **public-read by design** —
  they're the sign-in escape hatch itself, so they can't be gated behind the
  sign-in they exist to unblock (see the 0082 migration header).

### An unverified account can do NOTHING (migration [`0213`](supabase/migrations/0213_unverified_members_cannot_write.sql))

0181/0183 locked down what a self-signed-up, not-yet-approved account can
**see**, but never what it can **do**. Every write RPC gated on "is there a
session", not on approval — so a stranger who signed up with any email address
could still RSVP, post to the family feed, create a poll or a work item,
request a cabin. Their own screen looked empty (they can't read any of it
back), but the rest of the family saw it. **The rule now: signed in is not
enough — nothing is writable until an admin verifies you.**

- ⚠️ **It is ONE TRIGGER, not 180 function edits.** 181 SECURITY DEFINER write
  RPCs are callable by `authenticated` and exactly **one** checked approval.
  Adding the check to each body would mean recreating 180 definitions — which
  is precisely how the **0160 incident** happened (a "recreate" silently
  dropped an unrelated earlier fix, and Postgres cannot detect it). A SECURITY
  DEFINER function also bypasses RLS, so policies can't carry this either. A
  `before insert or update or delete` trigger (`require_approved_member()`)
  fires inside the RPC's own statement whatever function ran it, and
  `auth.uid()` still resolves to the **calling** member there (the JWT is a
  request GUC, unaffected by SECURITY DEFINER). **No function body was
  touched.**
- ⚠️ **The guard is `auth.uid() is not null and not is_approved_member()`** —
  that null check is load-bearing. service_role / pg_cron / the mac mini have
  no `auth.uid()`, so the mailer, both push senders and every cron sweep are
  untouched; anonymous visitors are likewise unaffected (they're already
  stopped by grants + RLS, 0212). It fires for exactly one caller: signed in,
  not yet verified. `is_admin` counts as approved via `is_approved_member()`'s
  own definition.
- **Pre-registered family are AUTO-APPROVED on signup**
  (`trg_auto_approve_preregistered`), so this adds no manual step for anyone an
  admin already put on the family roster. It bites genuine strangers only. At
  the time it shipped all 57 accounts were approved, so it changed nothing for
  anyone who existed.
- ⚠️ **The exemptions are each load-bearing — read the migration header before
  trimming the list.** `profiles` (signup CREATES that row, and the person must
  be able to fill in a name/phone or an admin has nothing to judge when
  deciding whether to approve them); `committee_roster` / `family_roster` (the
  roster-LINK triggers on `profiles`, 0056/0060/0123, write these **during
  signup**, while the account is by definition still unapproved — gating them
  breaks signup for anyone whose email matches a roster slot);
  `fest_activities`/`fest_dinners`/`fest_schedule_items` (`sync_fest_lead_names`,
  0113, rewrites the denormalized lead name when a member renames themselves);
  `notifications` (a derived fan-out); the push/APNs subscription tables and
  the `*_reads` receipts; plus the service-role ledgers, where `auth.uid()` is
  null anyway.
- ⚠️ **A new member-writable table does NOT inherit the guard** — the migration
  attaches triggers to the tables that existed then. The audit query at the
  foot of that file lists any table missing one; it should return only the
  documented exemptions.
- **Client side:** `useGuest()` already counts an unverified member as a guest,
  so surfaces behind `SignInWall` (Posts, Polls, Drop Boxes, Pay) and anything
  gating on `guest` were already correct. ⚠️ The gap was
  [`app/events/page.tsx`](app/events/page.tsx), whose "+ New event" and
  "🎉 Create an activity" buttons gated on the raw `user` — so an unverified
  account was offered actions that now hard-fail server-side. **Gate a create
  affordance on `signedIn`, never on `user` alone**, and hide it (rather than
  calling `promptSignIn()`) when `awaitingVerification`: they're already signed
  in, so a sign-in sheet is a loop.

### App Review sandbox (migration [`0226`](supabase/migrations/0226_app_review_sandbox.sql))

The App Store review account lives in `public.sandboxed_accounts(user_id)`; nothing it
does may be visible to, or notify, other members. Mechanisms: restrictive select
policies named `sandbox: hide from others` on 57 content tables; one BEFORE INSERT
trigger on `notifications`; email claim-column pre-stamp triggers (so `alert-mailer`
sees the row as already sent); an event-chat hide trigger; `is_sandboxed(uid)` RPC.

Rules for future work:
- A **new content table with an actor column** needs the `sandbox: hide from others`
  policy added by hand.
- A **new sender** (push/APNs/email running as service role) must call
  `isSandboxed(sb, actorId)` from `media-server/sandbox.js` and return early
  (cached 5 min, fails open if the table is missing).
- **SECURITY DEFINER read functions bypass RLS**, so they must filter `is_sandboxed` themselves.
- The sender part needs `git pull` + a restart of the media server on the mini.

- **0227** dropped 0158's three `app_review_block_*_reaction` triggers: with 0226 hiding the rows from everyone else, the review account keeps (and sees) its own reactions.

### Fest theme icons (migration [`0228`](supabase/migrations/0228_fest_theme_icons.sql))

`fest_config.theme_icons text[]` (max 5 emoji) and `fest_config.theme_icon_url text` (logo in `site-assets` under `fest/<year>/`). Both nullable, written by direct update under the existing `can_edit_fest()` policy, read via `select *`. The iOS app shows them on the Family Fest card and tiles (image wins, then emoji, then an automatic pick from the theme text). The web app ignores them today; `save_fest_config` does not touch them.

### Home-logo seasonal effects schedule (migration [`0229`](supabase/migrations/0229_logo_fx_settings.sql))

`resort_config.logo_fx jsonb` (nullable) holds the admin-editable schedule for the iOS Home-logo effect (leaves, snow): `{ enabled, seasons: { winter|spring|summer|autumn: { enabled, start: "MM-DD", end: "MM-DD" } } }`. Null or missing keys = the app's built-in defaults (winter starts Dec 1). Admin-only write under the existing `resort_config` policy; edited in the iOS Admin dashboard → Logo effects. The web app ignores it.

## Admin dashboard

`/admin` ([`app/admin/page.tsx`](app/admin/page.tsx)) is the front door for
every admin tool — a two-column grid of up to 10 cards plus a Family Fest
Planner banner, replacing the ~9 stacked, nested accordions that used to live
in Profile → Admin. Each card links to its own `/admin/*` sub-page mounting
the same component that used to live in the accordion (unchanged data flow,
just less nesting). One card (Media server) is `ownerOnly` — filtered out of
the grid for every admin except `lib/owner.ts`'s `OWNER_EMAIL`, see **Mac-mini
media server**'s "Remote restart" — so most admins see 10:

| Card | Route | Component |
|---|---|---|
| Members | `/admin/members` | [`AdminMembers`](components/AdminMembers.tsx) + [`AdminProfileOverride`](components/AdminProfileOverride.tsx) |
| Alerts & Notifications | `/admin/alerts` | [`AdminBroadcastComposer`](components/AdminBroadcastComposer.tsx) (the merged "reach everyone" composer — see **Reach everyone**) + [`AdminCallouts`](components/AdminCallouts.tsx) (Home call-out cards — see **Home call-out stack**) |
| Notification Test | `/admin/notification-test` | [`NotificationTestView`](components/NotificationTestView.tsx) — see **Test a member's notifications** |
| Content review | `/admin/content-review` | [`AdminModeration`](components/AdminModeration.tsx) |
| Committees & join requests | `/admin/committees` | [`AdminCommittees`](components/AdminCommittees.tsx) (also mounts the per-committee join-request queue) |
| Houses | `/admin/houses` | [`AdminHouses`](components/AdminHouses.tsx) |
| Cabin requests | `/admin/cabins` | [`AdminCabinBookings`](components/AdminCabinBookings.tsx) |
| Help contact | `/admin/help-contact` | [`AdminHelpContact`](components/AdminHelpContact.tsx) — see **Help contact** |
| Local Places | `/admin/local-places` | [`AdminLocalPlaces`](components/AdminLocalPlaces.tsx) — see **Local Places (migration 0225)** |
| Sign-ins | `/admin/signins` | [`AdminSignins`](components/AdminSignins.tsx) |
| Media server (owner-only) | `/admin/system` | [`AdminMediaServer`](components/AdminMediaServer.tsx) — one-tap "pull latest + restart" for the mac mini, see **Mac-mini media server** |
| View as | `/admin/preview` | [`PreviewAs`](components/PreviewAs.tsx) |

Every sub-page wraps its content in [`AdminGuard`](app/admin/AdminGuard.tsx) —
a skeleton while identity is still resolving, an "Admins only" card + a way back
Home for non-admins, the real page otherwise — so the isAdmin check + copy live
in one place instead of being repeated nine times. The dashboard also links to
`/family-fest/planner` (schedule, dinners, dues, and the Home callout cards —
see **Home call-out stack**). Profile itself is now **flattened**: it keeps
identity/avatar/contact/notification-prefs/text-size, and just a single
`RowLink` to `/admin` for admins.

**A second, faster entry point on Home.** [`AdminDashboardCard`](components/AdminDashboardCard.tsx)
is a horizontal card — same treatment as [`HouseHubCard`](components/HouseHubCard.tsx)
(solid color, icon chip, chevron), in `bg-accent` instead of `bg-primary` so
the two don't blur together — sitting right under it on Home
([`app/page.tsx`](app/page.tsx)). Self-hides for non-admins (`isAdmin`, which
already reads false during an admin's own "View as" preview — no extra
preview check needed). Purely a shortcut to `/admin`; Profile's `RowLink`
still works exactly as before.

⚠️ **"Is this MINE?" always resolves through `effectiveUserId`.**
[`useIdentity()`](components/IdentityProvider.tsx) exposes
`effectiveUserId` (= `previewAsId ?? userId`) — **the** canonical id for any read
or affordance meaning *"what does the current viewer see as their own"*: my stay,
my comment, my RSVP, my vote, is-this-my-post, the @mention picker skipping
yourself. Never reach for a raw `supabase.auth.getUser()`/`getSession()` (nor
`userId` alone) in that logic: both hand back the **real admin** during a "View
as" preview, so the admin's own Edit/Delete affordances leak onto the previewed
member's screen. It also resolves on the **first client tick**, so those
affordances no longer pop in a network round-trip late — the reason the old
`useState` + `getUser()` effect existed in the first place (removed from
[`HelpRequestsView`](components/HelpRequestsView.tsx),
[`HouseCalendar`](components/HouseCalendar.tsx) and
[`WorkItemSheet`](components/WorkItemSheet.tsx)). Reads are only half of it:
every **write** must additionally no-op while `previewAsId` is set, since
"View as" is strictly read-only (it never acts as the previewed member, and
never as the real admin dressed up as them). The `lib/*` seams that accept an
optional `asUserId` (`fetchMyBookings`, `fetchMyAttendance`) exist
for exactly this — pass the effective id rather than letting the seam resolve
the session itself.

## Local Places (migration 0225)

The `/local-places` list is the `local_places` table (migration
[`0225`](supabase/migrations/0225_local_places.sql)), seeded from the old
hard-coded list (14 places) and edited in-app by admins at `/admin/local-places`
([`AdminLocalPlaces`](components/AdminLocalPlaces.tsx)): every field, add,
delete (confirm), hide/show (`is_active`), reorder within a section, photo
upload to `site-assets/local-places/` (the 0055 write policy already covers
admins; nothing loosened). Read = active rows for everyone (anon too), admins
also see hidden; writes admin-only by RLS (`profiles.is_admin`). RLS has real
policies on purpose (see the `committee_areas`/0170 incident above).
[`lib/places.ts`](lib/places.ts) `fetchLocalPlaces()` falls back to the in-code
`PLACES` ONLY when the read **errors** (table missing/offline), never when the
table is empty. `place_group` is any string: golf/food/coffee keep their labels,
others render as their own title-cased section. The editor normalises phones to
E.164 (US default), auto-formats the display number when left blank, and
requires http(s) URLs. A wrong phone number is the worst bug here. Apply the
migration out-of-band like the others.

## Help contact

The Help page's human escape-hatch contact (name/phone/email) is no longer a
hard-coded string in the client bundle — it's a singleton row in Supabase
(`resort_config`, migration
[`0082`](supabase/migrations/0082_resort_config.sql)), fetched by
[`lib/resortConfig.ts`](lib/resortConfig.ts) `fetchResortConfig()` and edited
in-app via [`AdminHelpContact`](components/AdminHelpContact.tsx)
(`/admin/help-contact`). ⚠️ There is deliberately **no "resort info"** concept
anywhere in the app — MLR is an old family place, not an operating resort, so
the table's legacy address/phone/wifi/check-in columns are ignored (never read,
never edited; don't resurrect them). `RESORT_CONFIG_FALLBACK` mirrors the old
hard-coded contact and is used verbatim whenever the live value can't be
trusted (no Supabase configured, the 0082 migration hasn't run, or an
unexpected read error) — never throws. Read is **deliberately public**
(anon + authenticated): the help contact is the sign-in escape hatch itself, so
it can't be gated behind the very sign-in it exists to unblock.
Writes are admin-only (RLS against `profiles.is_admin`). `app/help/page.tsx` is
the one place that fetches + renders the live contact today — any new consumer
should call `fetchResortConfig()` too rather than reading real values from
`lib/help.ts`'s now-neutral `HELP_CONTACT` placeholder.

## Family Fest season (the "one app" spine)

Both apps share a phase model so Family Fest behaves as a season of the resort,
not a separate app — no backend needed:

- [`lib/festSeason.ts`](lib/festSeason.ts) — pure `getFestSeason(start, end)` →
  `{ phase: "off-season" | "planning" | "live" | "wrap" | "concluded", isLive,
  isPlanning, isWrap, isConcluded, isTakeover, daysUntilStart, isSoon, dayNumber,
  totalDays, daysSinceEnd, wrapDaysLeft }`, plus `toISODate()` and the
  `PLANNING_LEAD_DAYS` (60) / `WRAP_TAIL_DAYS` (14) window constants.
  **Mirrored byte-for-byte in the `family-fest` repo** (like the
  EVENT/FAMILY_FEST seed data) — edit both.
  - ⚠️⚠️ **"off-season" and "concluded" are BOTH quiet but are NOT the same
    phase — never collapse them back together.** "off-season" means the fest
    window is still AHEAD (too far out for the planning takeover); "concluded"
    means it's BEHIND us and the photo tail has closed. They used to share one
    phase, and the result was the hub rendering `<Countdown target={startDate}>`
    for a date in the **past** — which clamps to zero and reads
    **"🎉 Family Fest is on — welcome Up North!"**, so Family Fest 2026
    advertised itself as live for weeks after everyone had gone home, with the
    RSVP card still saying "You're in ✅ · you're here all week" underneath it.
    Nothing was stale in the DB; the phase model simply had no way to say
    "that one's over".
  - ⚠️ `isTakeover` is now spelled out as `isPlanning || isLive || isWrap`, NOT
    `phase !== "off-season"` — with a fifth phase that negation would have
    started counting a FINISHED fest as a takeover (hiding it from Upcoming
    Events, etc.). A concluded fest is quiet, exactly like the off-season.
  - ⚠️ Empty/malformed dates are guarded to "off-season" explicitly. Every
    comparison against `NaN` is false, so they'd otherwise fall through to the
    final branch and report a fest with **no dates at all** as concluded;
    callers that render before their dates resolve (`FestRsvp` passes `""`)
    documented off-season as the degrade, so that contract is now enforced.
- [`lib/useFestSeason.ts`](lib/useFestSeason.ts) — client hooks; compute the
  phase **on the client** (return `null` until mounted → no hydration mismatch).
  A build-time `new Date()` would freeze the phase at deploy.
  - `useFestSeason(start, end)` — an explicit window (the fest pages, which
    already hold a config; the Past Years archive, which is about another year).
  - **`useCurrentFestSeason()`** — the CURRENT fest's season read from the
    **database** config. ⚠️ Use this for anything outside `/family-fest/*` that
    keys off "is the fest happening": [`TabBar`](components/TabBar.tsx),
    [`UpcomingEvents`](components/UpcomingEvents.tsx),
    [`HomePreFestCards`](components/HomePreFestCards.tsx),
    [`FestDuesCallout`](components/FestDuesCallout.tsx),
    [`FestCommitteesLink`](components/FestCommitteesLink.tsx),
    [`MjtHouseDuesCard`](components/MjtHouseDuesCard.tsx). All six used to read
    `FAMILY_FEST.startDate`/`.endDate` from the seed, which was survivable while
    fest dates could only change in code — but a **new fest year can now be
    created in-app** (below), so a seed-based season would leave the tab bar and
    Home counting down to the fest that just ended while the hub planned the next
    one. It rides the shared `festContent` SWR cache, so it's a deduped read of
    data Home already loads.
- Consumers: [`FamilyFestSpotlight`](components/FamilyFestSpotlight.tsx) (home —
  quiet banner → planning partial-takeover → live takeover hero → wrap "post
  your photos" → concluded thank-you), [`FestStatus`](components/FestStatus.tsx)
  (hub — countdown → "Day n of N + Today at the Fest" → wrap photo nudge →
  concluded thank-you + Past Years), and [`TabBar`](components/TabBar.tsx) (live
  dot on the Family Fest tab during live + wrap).
- Dates come from the **`fest_config` row for the current fest year** (via
  `useFestContent`), with `FAMILY_FEST.startDate`/`.endDate` in `lib/data.ts` as
  the no-backend/first-paint seed only.
- The §0b full code merge is unchanged/deferred; this is the lighter-touch
  "feels like one app" layer that ships before the backend.

### Fest years: the archive (Past Years) & starting fresh

`fest_config` has been keyed on `fest_year` (its primary key) since migration
0053 — one row per fest — but **nothing read it that way**: the content layer
pinned a hardcoded `const FEST_YEAR = 2026`, so the app could only ever hold one
fest and a finished one had nowhere to go. Its schedule, dinners, menus and crew
assignments just sat on the hub going stale, and the only way to plan a new year
would have been to overwrite them. That's now data, not code — **no migration
was needed for any of this**.

- **[`lib/festYears.ts`](lib/festYears.ts)** is the new spine: `fetchFestYears()`
  (every config row, newest first, degrading to the in-code seed year),
  `currentFestYear(years)` = **the newest row**, and `pastFestYears(years, today)`
  / `isPastFestYear(y)`.
  - ⚠️ **Everything is derived from DATES, not an `is_archived` flag.** A flag
    would be a second source of truth someone has to remember to flip — and
    forgetting is precisely how the app came to advertise a finished fest as
    live. The dates are already the season model's input and already editable in
    the Planner.
  - ⚠️ **`pastFestYears` INCLUDES the current year once it's concluded.** The
    fest that just ended is the first thing anyone looks for in the archive; it
    must not wait for next year's row to exist before being reachable. It uses
    the same `WRAP_TAIL_DAYS` threshold as the `concluded` phase, so "that's a
    wrap" on the hub and the year appearing in Past Years flip on the same day.
- **[`lib/festContent.ts`](lib/festContent.ts) resolves the year instead of
  hardcoding it.** `fetchFestContent()` calls `fetchFestYears()`, takes the
  newest, and caches it in module scope (`resolvedFestYear`) for the write paths
  — and that single query **carries the config row**, so naming the year costs
  nothing: it replaced the old `fest_config`-by-year lookup rather than adding a
  round-trip. `useFestContent`'s Realtime subscription re-runs it on any
  `fest_config` change, so an open Planner starts writing to a newly-created year
  within a tick.
  - ⚠️⚠️ **The in-code seed backfills ONLY the seed year** (`seedEmpty` in
    `fetchYearContent`). `fetchYearContent`'s two flags were originally one
    (`seed`), which conflated "load `home_callouts`" with "backfill an empty table
    from lib/data.ts" — and the second is not generic filler, it *is* the 2026
    week with 2026 dates. So a brand-new fest with no schedule of its own rendered
    2026's on its hub ("Ye Olde Family Faire", "Gene Pool Concert", under day
    cards reading July 26–30 while the fest ran in August 2027), and deleting
    them in the Planner only brought them back, because they were never rows.
    Same for its dues tiers, payees and anytime activities — a new year showed
    last year's collector as its own. This is the mirror of the guard the archive
    path already had: **an archive must not fabricate history, and a new year
    must not inherit it.**
    - ⚠️ Do NOT "fix" a stray out-of-window row by clamping a render to
      `[startDate, endDate]`. **2026 has real events on July 23–25, three days
      before its posted start** (setup days), and a window clamp would hide them.
      Rows belong to the `fest_year` column they carry, not to the posted window.
    - Consequence: an unplanned year now renders honest empty states —
      [`FestWeek`](components/FestWeek.tsx) ("The week isn't planned yet" + an
      editor-only "Add the first event"),
      [`FestDuesCalculator`](components/FestDuesCalculator.tsx) and
      [`PayView`](components/PayView.tsx). Those states were previously
      unreachable on the hub.
  - **`fetchFestContentForYear(year)`** / **`useFestYearContent(year)`** read one
    specific year for the archive. ⚠️ Deliberately **no seed fallback and no
    call-outs**: the hub backfills an empty table with the in-code 2026 seed so
    it's never blank, but an archive doing that would **fabricate history** —
    displaying 2026's week as some other year's. Its cache key is per-year
    (`festContent.<year>`) so browsing the archive can't clobber the live
    bundle, and its empty value is `null`, not the seed.
- **Past Years** — [`/family-fest/past`](app/family-fest/past/page.tsx) →
  [`FestPastYears`](components/FestPastYears.tsx). One screen, two views, switched
  by a **`?year=` param read client-side** (the `/drop?box=` · `/house?house=`
  idiom — no dynamic segment to prerender, and `/family-fest/past?year=2026` is a
  shareable link). A junk `?year=abc` reads as "no year" → the index, never a
  detail page for `NaN`; a `?year=` pointing at a fest that **hasn't happened**
  bounces to the hub rather than rendering the live week as history.
  - The week itself is [`FestWeek`](components/FestWeek.tsx) with the new
    **`readOnly`** prop: no edit affordances **for anyone, including an admin**
    (the Planner's sheets write to the CURRENT year, so they'd silently edit the
    wrong fest), `uid` nulled so a chef doesn't get an Edit button on a dinner
    from a finished fest, and **no sign-up cards** (nothing left to sign up for).
    ⚠️ **Tournament brackets are deliberately KEPT**, read-only — who won the
    musky tournament is exactly the history worth archiving. It also skips the
    `can_edit_fest()` + drafts fetches entirely.
  - Each year links its own photo album via **`festAlbumBoxId(year)`**
    ([`lib/data.ts`](lib/data.ts)) — the year is a real segment of the
    well-known Drop Box id (`0000fe57-<year>-…`), so an archive links the right
    album with no extra column and no lookup table. An unseeded year degrades to
    "folder isn't available", so linking one early is harmless.
- **Starting fresh** — [`StartNextFestYear`](components/StartNextFestYear.tsx)
  (fest editors, shown on the hub only once the current fest is concluded) →
  **`startFestYear()`**.
  - ⚠️⚠️ **This CREATES a row; it is not `saveConfig` with new dates.**
    `saveConfig` upserts the *current* year, so moving 2026's dates to next
    summer — the intuitive way to "start next year" — would **drag the finished
    2026 fest forward with them**: its Past Years entry would describe a week
    that never happened, and the hub would count down to it all over again. The
    Planner's date editor now carries a notice saying exactly this whenever the
    fest it's editing is concluded.
  - Creating the row is all it takes to hand the hub over, since the current year
    is resolved as the newest row. It **refuses to overwrite** a year that
    already exists.
  - ⚠️⚠️ **THE DATES ARE ENTERED BY HAND AND START EMPTY. Do not add a computed
    default.** The Family Fest week is **different every year and the family
    decides it by POLL** — it is not derivable from the last one (not "+1 year",
    not "the same week 52 weeks on"; a first cut shipped the 52-week version and
    it was wrong). These dates drive the countdown, every phase of the season,
    the day pickers and RSVP, so a plausible-looking placeholder nobody
    remembered to change would have the whole app confidently counting down to
    the wrong week — the same class of bug as the finished fest that kept
    announcing itself as live. The Create button stays disabled until real dates
    are in, and the **year is derived from the start date** so the two can't
    disagree. Dates stay editable afterwards in the Planner's Details editor,
    which is the right place for "the poll moved it" (that editor warns only when
    the fest it's editing is already **concluded** — see above), and **moving the
    window now carries the planned week with it** — see below.
  - The **poll itself is not modeled here.** The app already has date-polling
    (family-scope `meetings` with date-range slots, and `/polls`); this screen's
    job starts once a week has been chosen.
  - The opt-in template copy carries each event's identity + logistics (title,
    emoji, time, location, description, bring, lead + crew) with days shifted
    onto the new window, plus dinners/dues/payees. ⚠️ It deliberately does **not**
    copy sign-up config or tournament flags — those are per-year live state whose
    slots, rosters and reminder times are keyed to specific dates. A copy failure
    is reported but **never rolls the year back**: the year existing is the part
    that matters, and an empty new fest is a fine place to start. ⚠️ The copy
    checks the **read** errors too, not just the inserts — a `select()` error
    leaves `.data` null, which hit the "empty payload ⇒ skip this table" branch,
    so a table whose read failed was silently left uncopied while the sheet still
    reported success with a smaller count.

### Moving the fest window carries the week (migration [`0220`](supabase/migrations/0220_shift_fest_year_dates.sql))

`fest_config.start_date`/`end_date` is the single source of truth for *when* a
fest is — the countdown, every season phase, the day pickers and RSVP all derive
from it. But the week's own rows carry **absolute dates**, and
[`saveConfig`](lib/festContent.ts) used to be a bare `fest_config` upsert, so
moving the window left every one of them behind:

| Carries an absolute date | Where |
|---|---|
| `fest_dinners.day` | the whole Dinners tab + `FestWeek` day cards |
| `fest_schedule_items.day` | the Overview/Schedule accordion |
| `fest_schedule_slots.day` · `fest_activity_slots.day` | custom sign-up slots (0136 / 0138), nullable ISO **text** |
| `event_attendance.days` **keys** | day-by-day RSVP on `family-fest-<year>` |

⚠️ **The family picks the week by POLL, so moving it is the NORMAL case.** When
2027 slid from Aug 1–7 to Jul 25–31, all seven dinners stayed on the old week —
the Dinners tab listed "Sunday Dinner · Sunday, August 1" under a fest starting
July 25. The quiet half was the RSVP: [`FestRsvp`](components/FestRsvp.tsx)
filters your going-days against the *current* window, so a non-empty `days` map
of out-of-window keys reads as **"going, present zero days"** — worse than never
having picked. (Both were repaired in place; 2026 was left alone.)

- ⚠️⚠️ **The config write and the shift are ONE transaction**, which is why this
  goes through the `save_fest_config` RPC instead of writing the table. Two
  client calls have no safe ordering: config-then-shift can leave the window
  moved and the week stranded, and the retry then computes a delta of **zero**
  and never repairs it — the failure becomes permanent and looks exactly like the
  bug it replaced. Shift-then-config fails the other way.
- ⚠️⚠️ **It is a rigid translation — NOTHING is clamped to the new window.** Rows
  belong to the `fest_year` column they carry, not to the posted window (2026 has
  real setup-day events three days *before* its start), so a uniform delta is the
  only move that preserves the shape of the week. This is the same reason the
  render path must not clamp either — see the warning above.
- **Only the START date feeds the delta.** Lengthening or shortening the week
  moves nothing, which is correct: the days already planned haven't gone
  anywhere. A rename or a new theme likewise shifts nothing.
- Malformed values are **guarded, not dropped** — a slot `day` or RSVP key that
  isn't ISO is passed through untouched rather than aborting the move (the cast
  would raise and take the legitimate rows with it) or being deleted (an RSVP key
  is someone's answer).
- The Planner reports the bulk edit rather than a bare "Saved." — *"The week
  moved 7 days earlier — 8 entries moved with it."* Pre-0220 databases degrade to
  the old behaviour (config saved, nothing shifted), the same per-migration
  contract as the rest of this layer.
- **Repairing a year that ALREADY drifted** — the automatic shift only fires when
  the start date *changes*, so it prevents drift without fixing a fest that
  drifted before 0220 existed. ⚠️ And that state is **unreachable from the
  Planner**: [`ScheduleEditor`/`DinnerEditor`](components/FestPlanner.tsx) map
  over the config window's days and drop every row outside it, so a stranded
  dinner isn't listed and can't be opened — while the day-RSVP maps have no admin
  UI at any time. "Just fix it row by row" is not available for the rows that
  need it, which left hand-written SQL as the only repair.
  [`WeekShifter`](components/FestPlanner.tsx) in the Planner's Details editor
  closes that: it shows the span of everything planned, warns when **all** of it
  falls outside the window (not when a day or two does — setup days legitimately
  do), and moves the lot by a delta the organizer picks. Seam
  [`shiftFestWeek()`](lib/festContent.ts) → the `shift_fest_year_dates` RPC.
  - ⚠️ The date input defaults to the window start **only when the week is
    stranded**. On a healthy fest that same default is a plausible-looking wrong
    answer — 2026's earliest planned day is a setup event three days before the
    start, so prefilling would arm a `+3` shift behind an enabled button and
    flatten the very offsets this preserves. Otherwise it defaults to where the
    week already is, making the delta 0 and the button disabled until someone
    actually picks a date.
  - ⚠️ It is `SECURITY DEFINER` for a reason beyond convenience: RLS lets a member
    write only their **own** attendance row, so no organizer — admin or not — can
    repair someone else's stranded day-RSVP through the normal table policies.
- This is distinct from [`startFestYear`](lib/festContent.ts)'s template copy,
  which shifts days while **inserting a new year** and *does* clamp to the new
  end (a shorter week). Editing a window moves rows that already belong to that
  year; the copy creates rows that don't exist yet.

### A fest year's own identity & look (migration [`0219`](supabase/migrations/0219_fest_year_look.sql))

The archive cycle above made the fest's *content* per-year. Its **identity** was
still in code and in app-wide singletons, which meant a new year inherited the
last one's face:

| Was | Now |
| --- | --- |
| `FAMILY_FEST.theme` in [`lib/data.ts`](lib/data.ts) — a hardcoded `"Ye Olde Family Feste"` | `fest_config.theme`, edited in the Planner's **Details** |
| `app_images.fest_cover` — ONE app-wide key | `fest_config.cover_url` per year, edited in the Planner's **Look** |
| `.ff-section` in [`app/globals.css`](app/globals.css) — parchment + heraldry, CSS only | `fest_config.theme_*` per year (palette, background, font), edited in **Look** |
| `family-fest-2026` — one hardcoded RSVP event | `festResortEvent(year)` per fest year (`family-fest-<year>`) |

- ⚠️⚠️ **NULL MEANS "USE THE BUILT-IN LOOK", and 0219 deliberately does not
  backfill the current hexes.** `.ff-section` stays the default — the 2026
  parchment — and a year overrides only what it chose. Writing the defaults into
  2026's row would have (a) frozen it onto sRGB literals, since an inline custom
  property beats the `@supports (color: display-p3)` rules that upgrade them, and
  (b) made "the default look" two sources of truth. A brand-new year therefore
  looks exactly like 2026 until someone picks something.
- **[`lib/festTheme.ts`](lib/festTheme.ts)** turns a year's look into inline CSS
  custom properties (`festThemeStyle`) — the SAME variables Tailwind's utilities
  read, which is why one object repaints the whole section. It also owns the
  presets, `hexOrNull`/`cssUrlOrNull` (these strings go into a `style` attribute
  — the DB has a matching CHECK, and both halves exist on purpose), and
  `contrastWarnings()`.
  - ⚠️ **`hasChosenLook` ≠ `hasCustomLook`.** The "Parchment & Heraldry" preset
    is stored as nulls + `bgStyle: 'default'`, so by `hasCustomLook` it's
    indistinguishable from never having opened the editor. The set-up checklist
    uses `hasChosenLook` (any field written) or its row could never tick and the
    card would become permanent furniture on the hub.
- **[`FestThemeScope`](components/FestThemeScope.tsx)** applies a look, and it
  **nests**: [`FestSectionTheme`](components/FestSectionTheme.tsx) wraps the whole
  `/family-fest/*` subtree in the CURRENT year's look, and an archived year's page
  re-wraps its own content in ITS look (inline styles on a descendant win). That's
  what lets 2026 keep looking like 2026 after 2027 repaints the hub — no
  route-level special casing. `canvas` also drives `<html>`'s ambient background
  (which a wrapper element can't reach) for the current year only.
- **[`FestLookEditor`](components/FestLookEditor.tsx)** is the in-app editor:
  cover photo, presets, six colour wells, background (soft wash / flat / uploaded
  photo or tile + strength), heading font, and a **live preview built from the
  real components**. Contrast is **warned, never clamped** — the family picks the
  look; the editor just says when a pair can't be read (the editor's own screen at
  full brightness is the best case, which is how an unreadable year would ship).
  - Each colour row has an explicit **Default** checkbox because
    `<input type="color">` has no empty state — without it, opening the screen and
    touching nothing would still look like six deliberate choices.
- **[`FestSetupChecklist`](components/FestSetupChecklist.tsx)** (fest editors, on
  the hub) is the discoverability half: a brand-new year's hub is just a
  countdown, so nothing said what was still blank. Every row is a real gap derived
  from the year's own data, links to `/family-fest/master?section=<key>`, and the
  card **removes itself** once nothing is missing (and never shows on a concluded
  fest — starting the next year is `StartNextFestYear`'s job).
  - ⚠️ Its schedule/dinner counts must be taken **within the fest window**. An
    empty current year falls back to the in-code 2026 seed so the hub is never
    blank; those days sit outside a new year's dates and render as nothing, so a
    raw `.length` would tick "build the daily plan" for a week showing no plan.
- ⚠️ **The RSVP event is per year now** (`festResortEvent` in
  [`lib/events.ts`](lib/events.ts), synthesized from every `fest_config` row —
  Family Fest is still not an `events` row). It was pinned to `family-fest-2026`,
  so creating a 2027 fest would have moved the hub, countdown and week onto the
  new dates while "Are you coming?" still collected answers against 2026 —
  offering 2026's days to pick, and showing people as already going because they
  answered last year. Same fix for `festAlbumHref(year)` (each year has its own
  Drop Box) and `familyFestTargetEventId()` in
  [`lib/activityNotify.ts`](lib/activityNotify.ts) (a pinned id would have
  filtered a 2027 notification against 2026's RSVPs, silently cutting out anyone
  who couldn't make *last* year).
- ⚠️ `fetchFestYears()` reads the 0219 columns with a **narrow retry**, not a bare
  try/catch: selecting a column that doesn't exist errors the whole query, and
  this function's error path returns the in-code seed — so one wide select would
  have replaced the real `fest_config` rows with the hardcoded 2026 seed
  everywhere on a pre-0219 database.
- The Planner's **Images** section is now labelled *app-wide* and `fest_cover`
  reads as the **fallback** behind every year — it's still what iOS reads and what
  a year with no cover of its own falls back to.

### Page layout, custom cards & extra look options (migration [`0230`](supabase/migrations/0230_fest_page_layout.sql))

`fest_config.layout` (jsonb, per year, null = the standard page) lets fest editors
arrange the section in **Planner → Page** ([`FestPageEditor`](components/FestPageEditor.tsx)):
reorder / hide / rename / colour each hub section, add their own cards, rename or hide
the tabs, and rewrite each page's intro. Shape + validation: [`lib/festLayout.ts`](lib/festLayout.ts)
(the hub renders `orderedSections(layout)`; a NEW hub section must be added to
`FEST_SECTIONS` there, plus a `case` in `app/family-fest/page.tsx`).

- **Look** options beyond 0219's columns (heading colour, fade-to colour, corners, card
  style, cover mode/focus, five more fonts) live in `layout.style`. ⚠️ New fonts must NOT
  go in `theme_font`: iOS only knows cinzel/playfair/sans and writes null over others.
  Effective font = `theme_font ?? layout.style.font`. Fonts are self-hosted in
  `app/family-fest/fonts/` (all OFL).
- `saveFestLook` patches only `layout.style`; `saveFestLayout` never touches `style`, so
  the two editors can't overwrite each other.
- **Colours always stay readable.** Fills use the picked colour; TEXT uses
  `--ff-primary-text` / `--ff-accent-text`, and text ON a fill flips via `--ff-on-*`
  (lib/festTheme.ts + the `.ff-section` rules in globals.css). Keep using
  `text-primary` / `bg-primary text-white` as normal; it's handled there.
- Hiding "Countdown" hides only the countdown: fest-week, wrap and concluded states
  still show (`keepWhenLive`).
- The hub is public, so custom cards are readable signed out (the editor says so).
- Archived years use `<FestThemeScope reset>` so 2026 doesn't inherit the current
  year's colours; `Sheet` / `ModalPortal` take the look from `useFestPortalLook()`.
- Pre-0230 the reads fall back and only layout saves fail, with a message. 📱 iOS ignores `layout`.

- 📱 **iOS is not updated** — the native app mirrors `festSeason.ts` and reads
  `fest_config` with its own hardcoded year, so it will keep treating the newest
  fest as the only one and has no Past Years. Shared schema, no backend change
  needed. ⚠️ **Do not port the fest section from
  [`docs/ios-parity-2026-08/13-family-fest.md`](docs/ios-parity-2026-08/13-family-fest.md)
  without reading this section first** — that doc predates this change and
  describes the four-phase season and the one-fest-at-a-time content layer, so
  building to it would reproduce the "finished fest says it's live" bug.

## Family Fest dues calculator

`family-fest/pay` doesn't just list dues tiers — [`FestDuesCalculator`](components/FestDuesCalculator.tsx)
puts a +/- stepper on each tier and auto-fills [`PayView`](components/PayView.tsx)'s
Amount + Note (and so the Venmo deep link) from the picks, so "2 adults" turns
into the right dollar total without anyone doing the math. A tier is either
**flat** (one-time/full-week — just a headcount) or **`DuesTier.perDay`**
(e.g. "Adult (Per day)") — per-day tiers share one "how many days" stepper
(capped to the fest's actual length via `getFestSeason(...).totalDays`) since
a single payment assumes everyone in it is here for the same span; a
household with mixed day-counts just runs the calculator (Reset clears it)
and taps Pay again for the second group. `PayView`'s Amount/Note are now
**controlled by the parent** (`app/family-fest/pay/page.tsx`) instead of
owning their own state, specifically so the calculator can drive them —
typing directly into either field still works exactly the same. Data model:
migration [`0078`](supabase/migrations/0078_fest_dues_per_day.sql) adds
`fest_dues.per_day` (backfilled from existing `"...(Per day)"` labels); the
Planner's dues editor ([`FestPlanner.tsx`](components/FestPlanner.tsx)
`DuesSheet`) has a matching "Billed per day" checkbox.

## Dinner chef/crew self-edit + inline admin editing (migration 0099)

Writing to `fest_dinners`/`fest_schedule_items` normally requires
`can_edit_fest()` (admin or Family Fest committee membership), exercised only
through the full [`FestPlanner`](components/FestPlanner.tsx) at
`/family-fest/master`. Two things layer on top of that, both surfaced right
where the schedule/dinner already show up — [`FestWeek`](components/FestWeek.tsx)'s
`EventRow`/`DinnerRow` (the Overview/Schedule accordion, tap-to-expand), the
**Dinners tab** index ([`app/family-fest/dinners/page.tsx`](app/family-fest/dinners/page.tsx)'s
`DinnerCard` — reads like a weekly menu: day, serving time, the menu, head
chef, and houses on crew, shown at once with no tap-to-expand and no
separate detail page to visit. Deliberately omits the crew-prep time/
location (only the crew needs that logistics; still editable via the same
edit sheet, just not part of this reader-facing card)), [`FestStatus`](components/FestStatus.tsx)'s
`TodayEvent`/`TodayDinner` (the "Happening today" cards during the live week —
same edit affordance, just without the tap-to-expand step since those cards
are always fully shown), and [`FestDinnerDetail`](components/FestDinnerDetail.tsx)
(the standalone `dinners/[id]` page, no longer linked from anywhere in-app but
left in place) — instead of only inside the Planner:

- **Chef/crew self-edit.** A dinner's **head chef and any assigned crew
  members** don't need to be on the Family Fest committee to be the ones
  actually running that night, so they can edit that one dinner's
  **operational details** (menu, served time/location, prep time/location —
  deliberately *not* day/title/chef/crew/houses, which stay admin/
  committee-managed) via the shared
  [`DinnerDetailsEditSheet`](components/DinnerDetailsEditSheet.tsx), which
  writes through a narrower `updateDinnerDetails()` (a plain partial update —
  not `writeRow`/`saveDinner`, which always write every `DinnerInput` field
  and would clobber fields this surface never touches).
  - **Data model:** `fest_dinners.chef_user_id` was already a real FK to
    `profiles` (day one, migration 0053) — no new column needed for the chef
    side. `crew_user_ids uuid[]` is new (mirrors the existing `houses text[]`
    column shape rather than a join table, since it's just a small assignment
    list). A second, narrower `for update` RLS policy (`chef_user_id =
    auth.uid() or auth.uid() = any(crew_user_ids)`) layers on top of the
    existing blanket `can_edit_fest()` write policy — Postgres ORs multiple
    permissive policies for the same command, so this composes without
    touching that one. It's **update-only**, not `for all`: a chef/crew
    member can edit an existing dinner, not insert or delete one.
  - **Assigning crew** is admin/committee-only, in the Planner's
    `DinnerSheet` — a "Crew members" multi-picker (`CrewPickerSheet`, a
    toggle-multiple sibling of the existing single-pick `MemberPickerSheet`
    used for the head chef) alongside the existing "Houses on crew" free-text
    field (still house names, not individual members — houses says which
    families are teaming up, crew members says who specifically gets edit
    rights).
- **Full admin/committee editing, in place.** A viewer with full
  `can_edit_fest()` access gets an Edit affordance on **every** row/card here,
  not just dinners — `EventRow`/`DinnerRow`, `TodayEvent`/`TodayDinner`, and
  `FestDinnerDetail` all reuse the Planner's own `ScheduleSheet`/`DinnerSheet`
  (both now `export`ed from `FestPlanner.tsx` for exactly this) rather than a
  duplicate, narrower form — so an admin can change a dinner's chef, crew,
  houses, day, and title (or an event's time, location, lead, everything)
  right from the accordion/"Happening today"/detail view, with no trip to
  `/family-fest/master` needed. This needs the full `DinnerDraft`/`ScheduleDraft`
  (carrying `position`, which the display `Dinner`/`ScheduleEvent` types don't)
  plus the member directory, so `FestWeek`/`FestStatus`/`FestDinnerDetail` each
  fetch `fetchDinnerDrafts()`/`fetchScheduleDrafts()`/`fetchMemberOptions()`
  themselves, but **only once `canEditFest()` resolves true** — a chef/crew
  self-editor or a regular member never pays for that extra round-trip. A
  chef/crew (non-admin) self-editor still gets only the narrower
  `DinnerDetailsEditSheet`. **`FestWeek`'s day-by-day accordion always lists
  every day, including today** — it used to omit today while the fest is
  live (on the theory that `FestStatus` already covers it up top), but that
  meant losing today's entry from the list entirely, plus its edit affordance
  had no equivalent up top until `FestStatus` gained its own here.

**Extended to schedule events + anytime activities (migration 0110).** The
same chef/crew shape now applies to `fest_schedule_items` (which already had
a `lead_user_id`/`lead_name`/`lead_phone` FK from day one, migration 0053,
but no crew — day/title/private stay admin/committee-managed, same as
dinner's day/title/houses) and to `fest_activities` ("Anytime all week" on
the Overview page — which had **no** lead/crew concept at all before this,
so `lead_user_id`/`lead_name`/`lead_phone`/`crew_user_ids` were all added
fresh). Same narrower self-edit RLS policy shape
(`lead_user_id = auth.uid() or auth.uid() = any(crew_user_ids)`), same
narrower detail-only update functions (`updateScheduleDetails()` — location/
description/bring; `updateActivityDetails()` — blurb/details/location), same
narrower edit sheets ([`ScheduleDetailsEditSheet`](components/ScheduleDetailsEditSheet.tsx),
[`ActivityDetailsEditSheet`](components/ActivityDetailsEditSheet.tsx)), and
the Planner's `ScheduleSheet`/`ActivitySheet` both grew a "Crew members"
`CrewPickerSheet` picker (identical to `DinnerSheet`'s); `ActivitySheet` also
grew a `LeadPicker` (activities had never had one). `FestWeek`'s `EventRow`/
`ActivityCard` and `FestStatus`'s `TodayEvent` all now compute
`canEditThis = canEditAll || lead/crew match` the same way `DinnerRow`/
`TodayDinner` do, so a self-editor without full `can_edit_fest()` access gets
the narrower sheet while a full editor still gets the Planner's own full
sheet in place. Not extended: the standalone `schedule/[id]` detail page
(`FestDinnerDetail` has full edit; the schedule equivalent has none at all,
pre-existing gap, not touched here).

**Denormalized lead/chef names stay in sync with the profile (migration
[`0113`](supabase/migrations/0113_sync_fest_lead_names.sql)).** Each fest row
stores a display-name *snapshot* next to the real link —
`fest_schedule_items.lead_name` / `fest_activities.lead_name` (← `lead_user_id`)
and `fest_dinners.chef_name` (← `chef_user_id`) — stamped from the person's
`display_name` when they're assigned, and it's that stored copy the public cards
render (`FestWeek` "IN CHARGE", `FestStatus`, dinner detail). So a member who
renamed *after* being assigned (e.g. a new member assigned while their name was
still the email prefix `motu42`, then set to `Mikey 😀`) kept showing the old
snapshot on the card even though "Edit event" resolved the live profile via
`*_user_id`. An `after update of display_name` trigger on `profiles`
(`sync_fest_lead_names`) now rewrites the stored name on every fest row that
person leads/cooks — matched by `*_user_id`, never the free-text name, so an
account-less lead is untouched — plus a one-time backfill for names that already
drifted. Fixes web + iOS at once (both read the same columns); no client change.

## Event sign-up slots (migrations 0135 → 0136, activities 0138)

A schedule event **or an "Anytime all week" activity** can take **limited
sign-ups** for time slots (e.g. a craft station that fits 4 at a time, or a play
where each role is a seat). Turned on in the item's editor
([`ScheduleSheet`](components/FestPlanner.tsx) / `ActivitySheet`, both via the
shared `SignupConfigEditor`) by "the creator" = `can_edit_fest()` **OR** the
item's own lead/crew (the 0110 self-edit predicate, wrapped as
`_can_manage_schedule_signups` / `_can_manage_activity_signups`). Surfaced by the
shared [`ScheduleSignupSlots`](components/ScheduleSignupSlots.tsx) (a `kind` prop
picks schedule- vs activity-backed tables/RPCs) wherever the item's details
already render ([`FestWeek`](components/FestWeek.tsx)'s `EventRow` **and
`ActivityCard`**, [`FestStatus`](components/FestStatus.tsx)'s `TodayEvent`, the
schedule detail page). Client seam [`lib/scheduleSignups.ts`](lib/scheduleSignups.ts).

- **Schedule events and activities are parallel, isolated implementations**
  (migration 0138 mirrors 0135/0136 for `fest_activities`): the config columns
  live on each parent (`fest_schedule_items` / `fest_activities`), and each has
  its own slots + signups child tables (`fest_{schedule,activity}_slots` /
  `_signups`) and its own RPCs (`sign_up_for_{schedule,activity}_slot`,
  `remove_{schedule,activity}_signup`). Real FKs, cascade deletes, no
  nullable-parent gymnastics. Activities have no day of their own, so
  interval-mode slots there are time-only; slots-mode slots carry an optional day.

- **Two ways to define the slots** (`fest_schedule_items.signup_mode`):
  - **`interval`** (migration 0135, the original) — a capacity + interval +
    first/last time on the event's single day. The slot list isn't stored; it's
    **derived** identically client-side (`computeSlots`) and server-side
    (`fest_schedule_slot_starts()`) so they can't disagree.
  - **`slots`** (migration 0136 — "you don't have to have an event range") —
    an arbitrary list of **independent** slots, each with its **own day + start**,
    an optional end, an optional label, and an optional per-slot capacity. No two
    need to share a length or increment ("Mon 10:50am, Wed 1:48pm, …"). Stored as
    `fest_schedule_slots` rows (public-read; writes RLS-gated to the same manage
    predicate via `_can_manage_item_signups(item_id)`). The Planner's inline
    `SignupSlotsEditor` adds/removes/**edits** them (an existing slot's people
    count is editable in place — ✏️ opens a small number input,
    `updateScheduleSlotCapacity()` in `lib/scheduleSignups.ts` — e.g. bumping a
    variety-show act from a solo spot to a whole group act; deleting +
    re-adding the slot instead would cascade-delete anyone already signed up
    for it). Capacity `null` (left blank) falls back to the event's own
    `signup_capacity` default, which itself defaults to null/no-value unless
    set — so a slot with neither set reads as capacity 0 (immediately full);
    set a number at the event level (`People per slot (default)`) or per slot
    to actually allow sign-ups. Times use a `TimeSelect` (hour · minute
    · AM/PM `<select>`s — an iOS wheel, a real pick-list on Android/desktop)
    rather than a native `<input type=time>`, which on Android/desktop left the
    value empty until AM/PM was chosen (so "Add this slot" stayed disabled); the
    slot start is pre-filled to noon. When editing an **existing** item it
    writes live; on a **brand-new** item (no id yet) it stages slots in the sheet
    and `flushPendingSlots()` creates them right after the first save (so you can
    build the slots while creating the event — `writeRow` now returns the new id).
- **Instructions + custom columns** (migration 0136). The creator can write
  free-text `signup_instructions` and define `signup_fields` — an ordered jsonb
  array of `{id,label}` extra columns **required on every person's row** (e.g. a
  play wants "Name" + "Character"). Per-person values live in
  `fest_schedule_signups.fields` (jsonb keyed by field id); the RPC enforces
  every defined field is non-empty.
- **One person per row; anyone can add anyone.** Each seat is a row —
  a **linked member** (name snapshotted from the profile) **or a typed name** for
  someone without an account. Migration 0136 **drops the organizer gate**: any
  signed-in member may fill out a row for anyone (and several), via
  `sign_up_for_schedule_slot(p_item, p_slot, p_for_user, p_name, p_slot_id,
  p_fields)`. Capacity + one-linked-member-per-slot are enforced server-side.
  Removal (`remove_schedule_signup`) is limited to the row's **adder**, the
  **linked person**, or an **organizer**.
- **Roster view for the organizer/crew.** `canManage` viewers get a "📋 View all"
  button on the sign-up card opening `SignupRosterSheet` — every slot, person, and
  custom-column value as one scannable table (in `ScheduleSignupSlots`).
- **Anytime schedule events** (migration 0139). The event editor has an
  **"Anytime (no set day)"** toggle (`fest_schedule_items.anytime`) so an event
  isn't locked to a day — it renders in the "Anytime all week" group instead of a
  day card. Modeled as a flag, not a nullable `day`, so date formatters
  stay safe; `FestWeek`/`FestStatus` exclude `anytime` events from day/"today"
  lists, and the schedule detail header shows "Anytime all week".
- **"Anytime activities" are now just anytime events (migration 0141).** The old
  separate `fest_activities` concept is **retired on the web**: existing rows
  (scavenger hunt, merch, …) were converted into anytime `fest_schedule_items`
  (carrying their sign-up config/slots/signups; provenance in
  `source_activity_id` etc., idempotent). The Planner's **"Anytime activities"
  editor + `FestWeek`'s `ActivityCard` are gone** — you create everything through
  the event editor (with the anytime toggle), and the merged items are linkable
  from Home callouts like any event. ⚠️ **iOS still reads `fest_activities`** for
  its own Anytime section, so the table + rows are **left in place** (not dropped)
  — the native app is a follow-up (web-now/iOS-later); until then the two can
  drift (a web edit to a converted event won't reflect on the untouched activity
  row). `fetchFestContent` still returns `activities` but nothing web renders it.
- **Per-slot reminder pushes** (migration 0140). The creator picks one or more
  lead times (`fest_schedule_items.signup_reminder_minutes` /
  `fest_activities.signup_reminder_minutes` — quick chips 15m/30m/1h/2h/3h/1d + a
  custom-minutes input in `SignupConfigEditor`), and everyone signed up for a slot
  gets a `signup_reminder` notification (in-app + phone push) that long before
  **their** slot starts. Fired by a `pg_cron` tick `run_signup_reminders()` (like
  `run_scheduled_broadcasts`, works with the app closed), which resolves each
  slot's absolute instant (day + "HH:MM" at `America/Chicago`) and dedupes via the
  `fest_signup_reminders_sent` ledger. Only fires for slots with a real date/time
  (a schedule event's day, or any slot with a day) — activity-interval / day-less
  slots have no moment to count down to and are skipped. The recipient is the
  linked member, or — for a free-text **write-in** row (no account) — whoever
  **added** it (`coalesce(user_id, added_by)`), so a coordinator who signed a
  guest up still gets the nudge (worded "{guest}'s slot starts …"). When 2+ people
  share the slot the body also lists the whole group by name ("In this slot:
  Alice, Bob, …") — names only, linked or write-in, no custom-field data. The push is an
  `signup_reminder` is a `NotifType`, on by default, mutable in Profile →
  Notifications → Family Fest.
- **Manual "notify this slot" send (migration 0158).** The 0140 reminders above
  are pre-configured/automatic only — there was no way for a coordinator to just
  say "this slot's time is close, tell everyone" on demand. [`ScheduleSignupSlots`](components/ScheduleSignupSlots.tsx)
  now shows a **"🔔 Notify this slot"** button (visible to the same `canManage`
  viewers as "📋 View all", once at least one person is signed up for that
  slot) that fires immediately — no waiting on the cron, no pre-configuration
  needed. There is deliberately **no lead-time picker** (see the 0165 note
  below — it used to offer chips whose label became the notification's wording
  verbatim); a manual nudge always just states the slot's real day + time. It
  reuses the exact same `signup_reminder` notification kind as 0140 (so no new
  in-app-prefs wiring), sent via the
  `send_signup_slot_reminder_now(kind, item, slot_id, slot_start, minutes, email)`
  RPC (client seam `sendSlotReminderNow()` in [`lib/scheduleSignups.ts`](lib/scheduleSignups.ts)),
  gated on the same creator predicate (`_can_manage_item_signups`/
  `_can_manage_activity_item_signups`). This send still doesn't touch the 0140
  dedup ledger, so it can't collide with or double the automatic cron
  reminders.
  - ⚠️ **Fixed: the notification text used to be the sender's chosen chip
    label verbatim ("starts in 30 minutes"), with zero connection to the
    slot's real stored day/time (migration
    [`0165`](supabase/migrations/0165_signup_notify_real_time.sql).** A
    coordinator clicking the wrong chip (or the wrong slot's button) could
    send "starts in 30 minutes" for a slot that was actually a full day away
    — the recipient had no way to tell the lead time was wrong from the
    message alone. `send_signup_slot_reminder_now` now resolves the SAME real
    instant `run_signup_reminders()` computes (day + start_time, Central,
    DST-safe via `AT TIME ZONE 'America/Chicago'`) and states it plainly
    ("starts Thu, Jul 30 at 3:00 PM") instead of trusting the sender's
    minutes label. The old descriptive phrasing survives only as a fallback
    for a slot with no resolvable real time (an activity's interval slot has
    no calendar day at all). The lead-time chips were removed from
    [`ScheduleSignupSlots`](components/ScheduleSignupSlots.tsx) entirely —
    there's nothing left to pick, so one "Send reminder" button replaces them.
    **The automatic cron's `_humanize_minutes(m)` wording ("starts in 30
    minutes") is deliberately UNCHANGED** — it's accurate there, because the
    cron fires *at* that offset. (Superseded by 0168 below, which states the
    absolute time in the cron's wording too and closes that migration's own
    "known wart": someone who signs up *inside* the lead window — at 2:45 for a
    3:00 slot — got "starts in 30 minutes" on the next tick when it was really
    15 away. Never an early buzz, just imprecise copy.)
  - ⚠️⚠️ **Incident: every sign-up slot was LABELED A DAY EARLY across the whole
    fest UI — the reminders were right, the labels were wrong (fixed by
    [`0168`](supabase/migrations/0168_signup_reminder_absolute_time.sql) + a
    one-line [`lib/format.ts`](lib/format.ts) fix).** Members reported
    "our slot was yesterday but the reminder came this morning" and "I got the
    notification the day after." The cron was never at fault — every automatic
    send in the live Muckylunge data landed at exactly slot−30min. The bug was
    **`formatDate()`**, which did a bare `new Date(input)`: for a
    `"YYYY-MM-DD"` string that parses as **UTC midnight**, which renders as the
    **previous day** in any negative-offset zone (Central). So a slot stored
    `2026-07-31 09:00` displayed as "Thu, Jul 30 · 9:00 AM" everywhere —
    including the Planner's own day dropdown, so the organizer *built* the slots
    against shifted labels and every surface agreed with itself. Nothing
    revealed the truth until the reminder fired off the real stored date,
    server-side. `formatDate` now routes through the existing `toLocalDate()`
    helper (which the file had already added for `dayKey`/`formatDayHeading`,
    with a comment describing this exact trap) — fixing
    [`lib/scheduleSignups.ts`](lib/scheduleSignups.ts)'s `slotLabel`,
    `FestPlanner`'s slot editor + day picker, `DemoDateControl`, and
    `activityReminderDefaults` in one place. **Takeaway: never hand a bare
    `YYYY-MM-DD` to `new Date()`.** Call sites that pre-appended `T00:00:00` to
    dodge this (`CalloutCard`, `AdminCallouts`, `WeatherCard`, `PollsView`,
    `HouseCalendar`, `FestRsvp`, `lib/cabins.ts`, …) were already correct and
    still are — a full ISO timestamp passes straight through.
    - ⚠️ **The stored DATA was shifted too, and needed a separate one-off
      correction (no migration).** Fixing the label was necessary but not
      sufficient: the slots had been *created* through the same broken dropdown
      (`FestPlanner`'s `SignupSlotsEditor` day `<select>`, whose `<option>`
      label came from `formatDate` while its `value` was the true ISO day), so
      picking the option that read "Thu, Jul 30" persisted `2026-07-31`. The
      label was **self-consistent** — weekday *and* date both named Thursday
      the 30th — so nothing on any screen could reveal the mismatch, and every
      Muckylunge slot ended up stored one day LATER than the family actually
      ran it. Confirmed by two independent member reports (a slot run Thursday
      that reminded Friday morning; a slot expected Wednesday that reminded
      Thursday). Corrected in place with
      `update fest_schedule_slots set day = (day::date - 1)::text where day is
      not null` — 10 rows, the only day-bearing slot rows in the database at
      the time (`fest_activity_slots` had none, and there were no interval-mode
      sign-ups). Sign-ups, slot ids and capacities were untouched. **Lesson: a
      display bug in a PICKER silently corrupts the data it writes.** When
      fixing a date-formatting bug, always check whether the bad label was also
      feeding a form — the label fix alone leaves the stored rows wrong and
      merely makes the wrongness newly visible.
  - **Migration [`0168`](supabase/migrations/0168_signup_reminder_absolute_time.sql)
    makes a reminder state its own real day + time**, so a mismatch like the one
    above is self-evident in the message instead of a support thread: the
    automatic cron body is now "…starts in 30 minutes — **Fri, Jul 31 at
    9:00 AM**." The wording moved into a shared `_format_slot_when(timestamptz)`
    used by BOTH the cron and 0165's manual RPC, so the two can't drift the way
    `moderate_content_text()` silently did in the 0160 incident. `run_signup_reminders()`
    was recreated from the **current production definition** (the 0159 version,
    with the email queueing), not from 0140's original body — same 0160 rule.
  - **Migration [`0166`](supabase/migrations/0166_signup_reminder_email_real_time.sql)**
    carries the same fix into the optional **email** half:
    `signup_reminder_email_recipients` now also returns the slot's resolved
    instant (`slot_when`), which the mini's [`alert-mailer.js`](media-server/alert-mailer.js)
    prefers over `lead_minutes` when wording the email (needs a mini
    restart, like all mini email/push). It also fixes a dedup fallout — the
    `fest_reminder_emails` unique index keys on `coalesce(lead_minutes, -1)`,
    so with manual sends now always passing null, every manual email for a
    slot collapsed onto one row *forever* (a deliberate re-send got the push
    but silently no email). The manual insert now `on conflict … do update`
    re-queues the row when it's older than 90s, keeping the index's real job
    (swallowing a double-tap) without pinning it permanently.
- **`signup_reminder` is a normal, default-on push category — not a hidden
  override (migration 0159).** It used to buzz anyone with push on regardless
  of category picks (like `help_urgent`); it's now a real
  [`PushToggle`](components/PushToggle.tsx) row — **"Activity reminders"** —
  that's simply **on by default**: new members get it via `DEFAULT_PUSH_TYPES`
  ([`lib/types.ts`](lib/types.ts)), and everyone who already had push on at
  all before this migration was backfilled to have it too (mirrors 0037's
  `help_request`/`help_response` backfill). It's still opt-out-able — a member
  can untick it without turning off push entirely — which the pure override
  couldn't do.
- **Optional email alongside the push/in-app reminder (migration 0159).** Both
  the automatic cron (a per-event **"Also email everyone signed up"** checkbox
  in `SignupConfigEditor`, stored as `fest_schedule_items`/`fest_activities`
  `.signup_reminder_email`, off by default) and the manual send above (a
  same-named checkbox in the notify panel) can additionally queue a group
  email. Neither sends inline — both insert a deduped row into
  `fest_reminder_emails` (one per (item, slot, lead-time), unique-indexed so
  the cron's per-recipient loop and an accidental double-click each collapse
  to one row), which the mini's [`alert-mailer.js`](media-server/alert-mailer.js)
  claims and BCCs via the service-role `signup_reminder_email_recipients(row)`
  RPC (only linked members with a resolvable email — write-in/typed-name
  rows have no account to email). Like meeting/cabin-message emails, this is
  transactional and overrides `email_alerts` — the organizer opted the item
  in and the member signed up, so there's no separate preference to check.
- **A Home callout can link to an event's sign-up** (migration 0137).
  `home_callouts.signup_item_id` (a `fest_schedule_items` id, text — same shape
  as `event_id`) makes [`CalloutCard`](components/CalloutCard.tsx) render a
  prominent **"📝 Sign up"** button that deep-links to
  `/family-fest/schedule/<id>`, where [`FestScheduleDetail`](components/FestScheduleDetail.tsx)
  now renders the event's [`ScheduleSignupSlots`](components/ScheduleSignupSlots.tsx).
  Picked from a dropdown of signup-enabled events in
  [`AdminCallouts`](components/AdminCallouts.tsx)' `CalloutSheet`. **Distinct from
  the callout's `event_id`** (migration 0096, targeting only — hide from
  non-attendees): a callout can be linked to Family Fest 2026 for targeting AND
  carry a Sign up button to a specific schedule item at the same time.
- **Headcount mode + teams (migration 0143, schedule events only — not
  mirrored to `fest_activities`).** A third `signup_mode = 'headcount'` has no
  time dimension at all — just a running count against `signup_capacity`
  (nullable in this mode ⇒ no cap, just track who's coming; interval/slots
  still require a real number). It reuses `fest_schedule_signups` with both
  `slot_start` and `slot_id` null — the item's one "no slot" bucket, resolved
  client-side by `resolveSlotViews()` as a single `SlotView` with an empty
  `label` (the card's own "Sign up" heading covers it) and server-side by a
  third branch in `sign_up_for_schedule_slot()`. Separately,
  `fest_schedule_items.signup_team_size` (null/1 = individual) lets the
  creator require signing up in a **fixed-size team** — e.g. 2 for baggo
  doubles — in **any** mode, not just headcount: one sign-up action resolves
  every member (linked or typed, same as today) and inserts all of their rows
  together, sharing a generated `team_id` + optional `team_name`
  (`fest_schedule_signups.team_id`/`.team_name`). Capacity math is
  **unchanged** — still a plain people-count, so a team of 2 just consumes 2
  seats; the RPC's single capacity check covers the whole team atomically (no
  race where two teams grab the last few spots). `ScheduleSignupSlots`' `SlotCard`
  groups signups by `team_id` for display (a "🤝 {team name}" sub-heading over
  its members) and swaps the individual add form for `TeamSignupForm` (one
  name/link picker per member) whenever `signupTeamSize > 1`; the roster sheet
  gets a "Team" column under the same condition. `SignupConfigEditor` only
  offers the headcount mode option and the team-size field when
  `kind === "schedule"` — activities keep exactly the interval/slots choice
  they've always had (`activitySignupPayload()` is a type-safety backstop that
  can never actually receive "headcount" at runtime, since the UI never offers
  it there). Also fixed in this migration: `fest_schedule_signups.slot_start`
  was still `not null` from 0135, but 0136's insert can leave it `NULL` for a
  `slots`-mode row — so "Specific times" sign-ups had been failing outright
  since 0136 shipped; column is now nullable.
- **Hide who's signed up (migration 0167, schedule events only — not mirrored
  to `fest_activities`).** `fest_schedule_items.signup_hide_names` lets the
  creator keep a sign-up's roster a surprise (e.g. a variety-show lineup) —
  every member still sees an accurate headcount, but individual names are
  visible only to the event's organizer/lead/crew (the same
  `_can_manage_schedule_signups` predicate as everywhere else in this feature)
  and to a person's own entry. Enforced in **RLS, not the client**: the
  `fest_schedule_signups` select policy only returns a row to its own
  `user_id`/`added_by`, or to anyone at all when `signup_hide_names` is false,
  or to a manager always. Since a non-manager's plain `select` is then missing
  everyone else's rows, the headcount badge instead comes from
  `fest_schedule_signup_counts(item)` — a `SECURITY DEFINER` RPC that counts
  every row regardless of RLS (`lib/scheduleSignups.ts`
  `fetchScheduleSignupCounts()`), called by
  [`ScheduleSignupSlots`](components/ScheduleSignupSlots.tsx) only when names
  are hidden from a non-manager. Toggled in `SignupConfigEditor`
  ("🙈 Hide who's signed up," schedule-only like team size/tournament); a
  hidden card shows a "🙈 who's signed up is a surprise" hint in place of the
  roster.
  - **The organizer defaults to hiding it from THEMSELVES too.** RLS lets a
    manager's fetch through in full (they have to be able to run the event),
    but `ScheduleSignupSlots` doesn't render those names until the manager
    deliberately taps a **"👀 Show participants"** button — otherwise even the
    organizer would be spoiled just by opening the card to check the
    headcount. Tapping it flips to "🙈 Hide again"; the reveal is per-mount
    only (not persisted anywhere), so navigating away and back starts hidden
    again on purpose. The "📋 View all" roster sheet is likewise hidden until
    revealed (same button governs both). **Your own entry always renders
    regardless** — a plain member's own row (the one RLS lets through) and a
    suppressing manager's own row(s) (filtered client-side out of their
    otherwise-full fetch — matched by `user_id` **or `added_by`**, so a
    hardcoded/typed-in name the manager personally added for someone without
    an account shows too, not just their own linked entry) both still show,
    with a "+N more hidden…" note for everyone else — seeing what you
    signed up or entered was never the spoiler, only seeing who else did.
- 📱 **No iOS parity yet** — web-only so far; the schema/RPCs are shared, so the
  native app can add the same UI against these tables without a backend change.

## Tournament brackets (migration 0144)

A competitive **activity** (cornhole, ping-pong, horseshoes) can run a
**tournament** on top of its sign-ups. It attaches to a `fest_schedule_items` row
(a uuid FK — a **real DB activity only**, never an in-code seed slug) and draws its
entrants from that item's `fest_schedule_signups` (individual OR fixed-size teams,
0143). Any signed-in member watches the live bracket; the activity's **lead/crew**
(the `_can_manage_item_signups` predicate — same gate as its sign-ups) seed,
arrange, and score it. **No new organizer role** — `is_tournament_manager(t)`
resolves the item and defers to that existing predicate.

- **Data model** (all members-read, writes via `SECURITY DEFINER` RPCs, realtime):
  `tournaments` (one per activity: format `single_elim|round_robin|pools_bracket`,
  `entrant_type`, `team_size`, `bye_strategy`, `status setup|live|complete`,
  `tiebreakers[]`, optional `target_score`/`win_by`, `winner_entrant_id`),
  `tournament_entrants` (a solo player or a team; `seed`, `display_name`, `pool`,
  `signup_team_id` back-link), `tournament_participants` (the people —
  **`entrant_id` null = the pre-team pool**; **`user_id` null = an account-less
  typed name**, the 0143 linked-or-typed idiom, `on delete set null` keeps the name
  snapshot), and `tournament_matches` (the bracket graph — `round`/`position`, two
  slot entrants, scores, winner, a `next_match_id`+`next_slot` progression pointer,
  `is_play_in`, `stage pool|bracket` + `pool` for the later formats).
- **Single-elimination is the shipped format (Phase A).** `generate_bracket`
  fold-seeds (standard 1-vs-N, mirrors the pure `seedOrder` in `lib/tournaments.ts`),
  sizes to the next power of two, and auto-resolves **byes** (a round-1 match with one
  null slot, completed at generation). `bye_strategy`: **byes** (top seeds rest — falls
  out of fold-seeding) or **play_in** (same graph, round-1 real games flagged/labeled
  play-in) — random seeding naturally scatters byes ("random byes").
- **Round-robin (Phase B, migration 0145)** — `generate_round_robin` schedules every
  pair once via the circle method (odd count → a phantom bye that round). Standings are
  computed **client-side** (`computeStandings` in `lib/tournaments.ts`) by the ordered
  `tiebreakers` (win% → head-to-head → point diff → points-for), rendered by
  [`TournamentStandings`](components/TournamentStandings.tsx); PF/PA/Diff columns only
  appear once a score is entered (scores stay optional). `record_match_result` is
  **format-aware** (0145): a round-robin game just records (no propagation), and once
  every game is complete the standings leader is crowned. Managers also get a
  **⇄ Rearrange** mode on a single-elim bracket (tap a team, tap a spot to move/swap).
- **Pools → bracket (Phase C, migration 0146)** — `generate_pools` snakes entrants
  into `pool_count` pools by seed, each a round-robin (`stage='pool'`, `pool='A'…`).
  Once every pool game is complete, `generate_bracket_from_pools` takes the top
  `advance_per_pool` of each pool and seeds a single-elim knockout via the shared
  `_tournament_build_bracket` helper, **cross-seeded** (global seed =
  `(pool_rank-1)*pool_count + pool_index + 1`) so pool winners meet only late.
  Pool games record without propagating (the format-aware `record_match_result`);
  the knockout crowns the champion like single_elim. UI: a **Pools / Games / Bracket**
  tab set, with a manager "Generate knockout bracket" button once pools finish.
- **Scoring is one tap: pick the winner; scores are OPTIONAL** (`record_match_result(
  p_match, p_winner, p_score1 default null, p_score2 default null)` — winner alone is a
  complete result). It propagates the winner into `next_match`; changing a decided
  result runs the recursive `_tournament_advance` cascade that **clears every stale
  downstream result** so they're replayed. `set_match_entrant`/`swap_match_entrants`
  hand-place seeds; `reset_bracket` re-opens for restructuring. A
  `pg_advisory_xact_lock(tournament_id)` serializes concurrent manager edits.
- **Entrants:** `import_entrants_from_signups` (teams → grouped by
  `fest_schedule_signups.team_id`; individuals → the pool), `generate_teams`
  (random-pair the pool into teams of `team_size`), plus `add_participant`/
  `add_entrant` for hand-adds — **including account-less typed names** (fully
  supported; they just can't receive notifications).
- **Client:** seam [`lib/tournaments.ts`](lib/tournaments.ts) (types, the pure bracket
  math `bracketSize`/`seedOrder`/`firstRoundPreview`/`bracketSummary` for the setup
  preview, fetch + RPC wrappers, `applyMatchResult` optimistic transform; degrades to
  "no tournament" on 42P01). Hook `useTournament(scheduleItemId)` in
  [`lib/hooks.ts`](lib/hooks.ts) (uid-scoped SWR `tournament.<uid>.<itemId>`, realtime
  over all four tables, optimistic `recordResult` with a per-match in-flight lock).
- **Gated by a per-activity flag (migration 0147):** `fest_schedule_items.tournament_enabled`
  (public-read, mirrors `signup_enabled`) — set by a **"🏆 Tournament" toggle in the activity
  editor** (`ScheduleSheet` in FestPlanner). `TournamentSection` renders **only** when the flag
  is on, so the section never shows on non-tournament activities (guests included). Wired through
  `lib/festContent.ts` (`ScheduleRow`/`mapSchedule`/`ScheduleInput`/`saveScheduleItem` + the
  schedule selects) and `ScheduleEvent.tournamentEnabled`.
- **Surfaces:** [`TournamentView`](components/TournamentView.tsx) (`TournamentSection`
  is the mount) renders on [`FestScheduleDetail`](components/FestScheduleDetail.tsx),
  inline in [`FestWeek`](components/FestWeek.tsx)'s `EventRow` (**mounted only when
  the row is open** — Expander keeps children in the DOM, so a per-row realtime channel
  would otherwise open for every event), and in [`FestStatus`](components/FestStatus.tsx)'s
  `TodayEvent` ("Happening today" card during the live week — no `open` gate needed, that
  card is always fully shown). ⚠️ **Was missing from `TodayEvent` entirely** — `FestWeek`'s
  `EventRow` had it from the start, but the live-week "Happening today" card (the ONLY
  place a viewer sees today's event once the fest goes live and `FestStatus` takes over
  the top of the page) never got it wired in, so a tournament-enabled activity showed its
  sign-ups but no way to set up/watch the bracket during the live week itself — fixed by
  mirroring `EventRow`'s block. A spectator "Now/Bracket" toggle
  ([`TournamentBracket`](components/TournamentBracket.tsx) round pager,
  [`MatchResultSheet`](components/MatchResultSheet.tsx),
  [`TournamentSetupSheet`](components/TournamentSetupSheet.tsx)). A Home call-out with
  `signup_item_id` already deep-links to the activity, so advertising a tournament is free.
- **Notifications:** `tournament_published` / `tournament_match_ready` /
  `tournament_champion` via `_notify` (Family Fest section of `NotifPrefs`, default on;
  `PushToggle` opt-in; both mini senders' `PUSHABLE_FEED_TYPES`). Account-less entrants
  get none (no `user_id`).
- 📱 **No iOS parity yet** — web-only; shared schema/RPCs.

### Tournament safety (migration [`0224`](supabase/migrations/0224_tournament_safety.sql))

A real tournament was wiped and reseeded halfway through: "Generate bracket" stayed on
the setup sheet after the start and the server never refused it; "Clear seeding &
bracket" and Rearrange had no confirmation. The rules now live on the server (an old
build or the other client can't skip them):

- `generate_bracket` / `generate_round_robin` / `generate_pools` run **only in `setup`**;
  `generate_bracket_from_pools` refuses over a knockout that has results.
- `reset_bracket(p_confirm)`, `set_match_entrant(p_force)` and `swap_match_entrants(p_force)`
  refuse to erase recorded results unless the flag is true. ⚠️ The client sends the flag
  **only when true** (`lib/tournaments.ts`), so it still works against the old signatures
  if the migration lands after the deploy.
- Every destructive operation (and both deletes) first writes a full copy to
  `tournament_snapshots` (managers read; no FK so it outlives a deleted tournament);
  `restore_tournament_snapshot()` puts one back and snapshots the current state first.
  The client lists them with `fetchTournamentSnapshots` (never selects `data`; a missing
  table reads as `available: false`).
- Clearing the final's result takes the tournament out of `complete`.
- **UI:** once the status isn't `setup`, [`TournamentSetupSheet`](components/TournamentSetupSheet.tsx)
  shows a locked note instead of Generate/format/re-sync/team/remove controls, plus a
  separated **Start over** (confirm states how many results will be erased) and
  **Restore an earlier copy**. Rearrange is hidden once complete and asks before touching
  a played game. `applyMatchResult` now clears downstream results like the server cascade,
  and matches/entrants are sorted deterministically (`compareMatches`/`compareEntrants`)
  so a realtime refetch can't reorder them. The private-activity delete confirm warns
  when its tournament has results.

## Private activities (migration 0150)

A **member-created, invite-only** one-off get-together that lives in the **Events**
tab (`/events`) but is visible ONLY to the people it's shared with — never
broadcast, no notification unless the organizer opts in, and then only to the
people involved. The use case: someone wants to run a quick **ping-pong / baggo
tournament** with a few family members over a random weekend, without making a big
resort "event", without an announcement, and without everyone seeing it. They tap
**"🎉 Create an activity"**, optionally flip on "🏆 Make it a tournament", and add
a handful of people (app members or **typed-in names** for anyone not on the app).

- **Who can create:** ANY signed-in member (the polls / work-items member-createable
  doctrine — NOT the admin-only `events` model). Guests get `promptSignIn()`.
- **Privacy = the houses/cabin-approver pattern.** A `SECURITY DEFINER`
  `is_private_activity_member(activity)` predicate (creator OR on the roster OR
  admin) is the RLS `using(...)` clause on both tables, so only the invited people
  can read the activity, its roster, and its tournament. `is_private_activity_host`
  (creator/admin/role='host') gates every mutation. There is deliberately **no
  all-members/public visibility** — private means private.
- **Data model:** `private_activities` (title/emoji/description/location, optional
  `starts_at`, `tournament_enabled`, `archived_at`, `created_by`) +
  `private_activity_members` (the roster: `user_id` null = a typed-in name, the
  0143 linked-or-typed idiom; `role host|player`; optional `rsvp going|maybe|out`).
  All writes via SECURITY DEFINER RPCs (`create_private_activity` bundles the
  invite list + an optional `p_notify`; `update_/delete_/set_private_activity_archived`,
  `add_/remove_private_activity_member`, `set_private_activity_member_role`,
  `set_private_activity_rsvp`). Realtime on both tables. **Stored in Supabase, not
  the mini** — that's what gets the privacy RLS, realtime, and tournament reuse for
  free (the mini is only media/push/email/moderation).
- **Tournaments are reused wholesale.** `tournaments` became **polymorphic**: it
  hangs off EITHER `schedule_item_id` (a fest activity) OR the new
  `private_activity_id` (exactly one, a `num_nonnulls(...) = 1` check).
  `is_tournament_manager` branches on which; the four tournament read policies were
  tightened so a private-activity tournament is visible only to that activity's
  members. Client-side, a `TournamentHost = {kind:'schedule'|'activity', id}`
  threads through `lib/tournaments.ts` (`fetchTournamentsForHost` /
  `createTournamentForHost` / `importEntrantsForHost`), `useTournament(host)`,
  `TournamentSection`, and `TournamentSetupSheet` — the same bracket/round-robin/
  pools/scoring UI, entrants imported from the roster instead of sign-ups
  (`import_entrants_from_activity_members`).
- **Notifications — only ever the people involved.** One kind,
  `private_activity_invite` (in-app on by default, phone push opt-in via `PushToggle`
  + both mini senders' pushable sets), fired ONLY when the organizer ticks "🔔 Let
  them know" on create (or adding a member with notify). The tournament's own
  `tournament_published/match_ready/champion` pings are already participant-scoped,
  so they stay private too; their deep-link now resolves via `_tournament_deep_link`
  to `/events?activity=<id>` for a private activity.
- **Archive + delete.** A host can **🗄️ Archive** a finished game (tucks it under a
  collapsed "Finished & archived" disclosure in the Events list, still deletable) or
  **Delete** it outright (cascades to roster + tournament).
- **One tournament per activity (migration 0151).** A partial unique index
  (`tournaments_one_per_activity` on `private_activity_id`) + an **idempotent**
  `create_activity_tournament` (returns the existing tournament if one exists) so a
  repeated "Create tournament" tap can never stack duplicates — it always lands on
  the one tournament.
- **Client:** seam [`lib/privateActivities.ts`](lib/privateActivities.ts) (degrades
  to none on 42P01), hook `usePrivateActivities()` in [`lib/hooks.ts`](lib/hooks.ts)
  (uid-scoped SWR `privateActivities.<uid>` + realtime), UI
  [`PrivateActivityComposer`](components/PrivateActivityComposer.tsx) +
  [`PrivateActivitySheet`](components/PrivateActivitySheet.tsx), listed + created on
  [`app/events/page.tsx`](app/events/page.tsx) (deep-link `?activity=<id>`).
- 📱 **No iOS parity yet** — web-only; shared schema/RPCs.

## Drop boxes — shared photo/video folders (migration 0171)

The app's **account-free alternative to a Google Drive shared folder**: a big
shared folder anyone with the app can **dump photos & videos into**, and
everyone can browse — and, unlike the Family Feed, **download** (originals, for
photo books etc.). One `/drop` screen ([`app/drop/page.tsx`](app/drop/page.tsx) →
[`DropBoxes`](components/DropBoxes.tsx)) switches between the **list of folders**
and **one open folder** via a `?box=<id>` param (read client-side — no dynamic
route segment, the `/house` `?house=` / Events `?activity=` idiom), so the
**shareable link is just `/drop?box=<id>`**. Reached from a **Drop Box tile in
[`HomeQuickActions`](components/HomeQuickActions.tsx)** (`images` icon, added to
[`Icon.tsx`](components/Icon.tsx)).

- **Access = members-only** (chosen with Brian over link-token / invite-only):
  the "link" opens for any signed-in member and prompts sign-in for a guest
  (`SignInWall`), like every private surface since 0081. So every upload is
  **attributed** and runs the **same Tier-2 AI moderation** as a Feed post — a
  flagged item is held (`status='pending'`), visible only to its uploader +
  admins, until an admin Approves it right in the carousel. **Fail-open, and
  MORE lenient than posts on purpose:** when the model can't run (an outage —
  common on the current on-device-FM-broken beta), a drop-box upload is
  **allowed and final** — the mini does NOT queue it for a later re-check
  (`category === "dropbox"` branch in `/upload`), so a shared family album never
  strands photos in "held for review" over an unreachable checker. A definitive
  FLAG (model reachable) still holds it; member Report + admin remove are the
  backstop.
- **Data model:** `drop_boxes` (title/emoji/`created_by`/`archived_at`) +
  `drop_box_media` (box_id, `storage_path` = the mini URL, `media_type`,
  moderation `status`, `uploaded_by`). Members-only reads, media read is
  status-aware (the posts-RLS shape). **All writes via SECURITY DEFINER RPCs**
  (`create_drop_box`/`update_drop_box`/`set_drop_box_archived`/`delete_drop_box`
  — creator-or-admin; `add_drop_box_media`/`remove_drop_box_media` — member/
  uploader; `set_drop_box_media_status` — admin, to un-hold). Realtime on both.
  The hold is a BEFORE INSERT trigger (`hold_drop_box_media_on_flagged`)
  mirroring 0043 — reads the mini's `media_moderation` verdict (recorded inline
  at upload, before /upload responds) and sets the new row's own status. Client
  seam [`lib/dropBoxes.ts`](lib/dropBoxes.ts) (degrades to none on 42P01), hooks
  `useDropBoxes()` / `useDropBox(id)` in [`lib/hooks.ts`](lib/hooks.ts) (uid-
  scoped SWR + realtime).
- **Uploads reuse the Family Feed pipeline exactly** — `compressImage` +
  `uploadToMini` with the new **`category:"dropbox"`** (mini files under
  `dropbox/<box-id>/<ym>/`; the box id rides in `?room`), no size cap, inline
  moderation. The picker is a **plain, always-mounted `<input>` triggered by a
  plain button** — never from inside a popup/menu — per the installed-iOS-PWA
  file-drop incident (see **Quick polls in chat**). Auto-uploads on pick (the
  "just dump" feel), progress bar, realtime fills the grid.
- **Viewing is a full-screen swipe carousel** over every item (`FolderCarousel`
  — native scroll-snap swipe + desktop edge arrows + Esc), so you page through
  photos/videos without close/reopen. Each slide has **Save** (that one file),
  plus Remove (uploader/creator/admin) and Approve (admin, held items).
- **Sorted by when it was actually TAKEN, not uploaded (migration 0174).**
  `drop_box_media.captured_at` holds the real shot date/time when it could be
  read off the file, and the grid sorts most-recent-first by that (falling
  back to upload time — `created_at` — for anything without readable
  metadata, never hiding an item for lacking it). Photos: EXIF
  `DateTimeOriginal` is read **client-side, from the ORIGINAL file**, by
  [`extractExifCapturedAt`](lib/media.ts) — this has to happen *before*
  `compressImage` re-encodes the photo through a `<canvas>`, which strips
  every byte of EXIF, so the mini would have nothing left to read even if it
  tried. Videos aren't recompressed client-side, so the mini reads the
  container's own `creation_time` tag via `ffprobe`
  ([`media-server/captured-at.js`](media-server/captured-at.js)) during
  `/upload`, before the background transcode replaces the file. Threaded
  through everywhere a file becomes an album item: the Drop Box composer
  itself, the Main Feed post composer's "Also add to an album" flow, and the
  post editor's (both new AND already-posted photos — the latter simply has
  no original file left to re-read EXIF from, so it falls back to upload
  time). `add_drop_box_media` carries a matching `p_captured_at` param
  (pre-migration calls degrade gracefully, same idiom as `p_thumbnail_url`
  in 0173).
  - ⚠️ **0174 alone did almost nothing in practice, because the dominant path
    into an album can't read EXIF at all (fixed by
    [`0175`](supabase/migrations/0175_captured_at_source_and_backfill.sql)).**
    The Family Fest album was 48 items: 41 referenced in from existing Feed
    posts, 7 direct uploads that predated the feature — so **every single row
    had `captured_at = null`** and the album fell back to upload order. Worse,
    a bulk "add to album" writes every row inside the SAME SECOND, so those 41
    had no meaningful order at all, and near-duplicate shots (the same photo
    uploaded once directly and once via a post — different files, different
    URLs, so no dedupe catches them) scattered instead of sitting together.
    The root cause is structural: `extractExifCapturedAt` reads the ORIGINAL
    `File` before `compressImage` strips it, but a photo referenced from an
    existing post has **no File on the client, only a URL**. 0175 adds two
    recovery sources, best-first, plus `drop_box_media.captured_at_source`
    (`'exif' | 'video' | 'post'`) so they can be ranked:
    1. **Real metadata read off the stored file, server-side**
       ([`media-server/captured-at-backfill.js`](media-server/captured-at-backfill.js),
       a periodic sweep). This works more often than it sounds: `compressImage`
       **returns the untouched original** whenever re-encoding wouldn't shrink
       the file (`blob.size >= file.size`), so those stored bytes still carry
       full EXIF. `captured-at.js` gained a hand-rolled JPEG/TIFF/IFD reader
       (no new dependency) mirroring the client's tag order exactly, so the two
       can't disagree; `/upload` uses it too, as the fallback when the client
       sent nothing.
    2. **The source post's own timestamp**, as an explicitly-marked proxy —
       both backfilled in 0175 and passed by `EditPostPanel` for kept media.
       It's the family's own statement of when the moment happened (the
       composer even lets you backdate), and for the live album it spread 41
       photos back across **6 distinct days of the real fest week** instead of
       one upload second.
    The sweep only ever **upgrades** toward real metadata, never the reverse.
    **Takeaway: a metadata read that only runs at upload time silently covers
    none of the content that's already there** — and with a null-tolerant sort
    ("fall back to upload time") the failure is invisible, since it looks
    exactly like "these photos have no metadata."
- **Maximum coverage on every NEW photo (migration 0176 + the 0175 sources).**
  `captured_at_source` ranks four providers, best first — `'exif'`/`'video'`
  (read from the file itself) > `'file'` (the picked file's mtime) > `'post'`
  (the source post's timestamp) — and any sweep may only move a row *up* that
  list. Filling every gap took a fix at each layer:
  - **HEIC.** [`extractExifCapturedAt`](lib/media.ts) parses JPEG only, so an
    iPhone HEIC returned null — then `compressImage` re-encoded it to JPEG and
    destroyed the EXIF, leaving the mini nothing either. The mini now falls
    back to **`sharp`/libvips** (`readExifViaSharp` in
    [`media-server/captured-at.js`](media-server/captured-at.js)), which opens
    HEIC/WebP/AVIF/TIFF and hands back the raw EXIF blob — parsed by the same
    IFD walk (`parseTiffForDate`) the JPEG scanner uses, so client and server
    can't disagree about a tag. Tried second, after the zero-decode byte scan.
  - **`file.lastModified` as a floor** (`capturedAtForFile`): for a camera-roll
    pick this is usually the shot date, and it's the only signal available when
    EXIF can't be reached. Guarded hard — rejected if missing, implausible
    (pre-1995 / future), or **within 60s of now**, which means the picker handed
    over a freshly-stamped temp copy and the value is upload time in disguise.
    Sent as `'file'` so the server and the sweep both know to overwrite it the
    moment real metadata turns up; `/upload` re-reads the stored bytes whenever
    the client's claim is only `'file'`.
  - **Feed photos keep their date** (`post_media.captured_at`, 0176). The
    composer was computing a capture date for every photo and **throwing it
    away** unless that upload was album-bound — so "add this post's photos to an
    album" months later fell back to the 0175 post-timestamp proxy even though
    the real date had been in hand at post time. `create_post` now persists it
    (two extra optional jsonb keys — no signature change), `EditPostPanel` reads
    it back, and a backfill recovers it from any album row that already resolved
    real metadata for the same file. `insertMediaRow`'s pre-migration retry
    became a **column-group ladder** (0176's pair, then 0173's `thumbnail_url`)
    since an unknown column fails the whole insert and would drop the photo.
- **Downloads** (the deliberate difference from the Feed):
  - **Per file** — `⬇ Save` in the carousel hits `<mini>/f/…?dl=1`, which the
    media server serves with `Content-Disposition: attachment` (works
    cross-origin, unlike the bare HTML `download` attr — app and mini are
    different origins).
  - **Whole folder / a selection as one .zip** — the mini streams a zip via the
    system `zip` (nothing buffered): `GET /dropbox-zip?box=&token=` for all,
    `POST /dropbox-zip` (form fields: token + `box` + many `path`) for a
    selection. The client submits a **hidden form → hidden iframe** so any
    number of paths + the token ride along (no URL-length limit) and the browser
    saves natively without navigating away. Token auth via query/body (an
    `<a>`/`<form>` download can't set an Authorization header), validated like
    `requireUser`. **Select mode** (a "Select" pill → checkable grid + a
    Download(N)/All/Cancel toolbar) drives the selection zip.
  - `relPathForItem()` derives each item's on-disk path (relative to
    `dropbox/<box>/`) from its URL; the zip endpoint sanitizes every `path`
    against traversal before handing it to `zip`.
- **Creator/uploader attribution (migration 0180).** Every album shows who
  made it — a "by {name}" line on the list tile ([`BoxCard`](components/DropBoxes.tsx))
  and "created by {name}" in the detail header — and the carousel
  ([`FolderCarousel`](components/DropBoxes.tsx)) shows who uploaded the item
  currently open. Names are resolved with one bulk `fetchProfiles()` call
  (`lib/roles.ts`) per fetch, keyed by each row's `created_by`/`uploaded_by`.
  **When a Feed post's photo/video is referenced into an album from
  `EditPostPanel`'s "also add to an album" checkbox, credit goes to the
  POST'S AUTHOR, not whoever clicked the checkbox** — the common case is an
  admin retroactively adding a member's old post to an album (e.g. this
  feature shipping after the photo was already posted), and it's still that
  member's photo either way. `add_drop_box_media` grew a trailing
  `p_credit_user_id` param, honored only when the caller is an admin (and the
  target id is a real profile) — a non-admin's value is silently ignored, so
  nobody can attribute an upload to someone else. The composer's own
  `alsoAlbum` flow (a brand-new post) doesn't pass it — the poster IS the
  caller there, so there's nothing to redirect.
  - **One-time backfill (no migration — a data correction, not schema).** This
    only fixes credit on NEW adds going forward; the live Family Fest 2026
    album already had **41 pre-existing rows** (the same 41 items referenced
    in from Feed posts described in the 0175 incident above) mis-credited to
    whichever admin had clicked "also add to an album" before this feature
    existed. Corrected in place with a one-off `update drop_box_media set
    uploaded_by = <post's author_id> where uploaded_by <> <post's author_id>`,
    joined on `storage_path` back to `post_media`/`posts` (verified first that
    no `storage_path` matched more than one distinct author, so the join was
    unambiguous). Same "the fix only covers what happens next, not what
    already exists" lesson as the `captured_at`/thumbnail backfills elsewhere
    in this doc — check for this pattern whenever a new derived-from-a-post
    field ships.
- **The official Family Fest 2026 album is a well-known box** with a **fixed
  id** (`FEST_ALBUM_BOX_ID` / `FEST_ALBUM_HREF` in [`lib/data.ts`](lib/data.ts) =
  `0000fe57-2026-4000-8000-000000000001`), seeded in Supabase so the app can
  deep-link straight to it. The **wrap-phase "upload your photos" CTAs** — Home
  ([`FamilyFestSpotlight`](components/FamilyFestSpotlight.tsx)) + the fest hub
  ([`FestStatus`](components/FestStatus.tsx)) — now point at
  `/drop?box=<FEST_ALBUM_BOX_ID>` (were `/posts?feed=main`), so "post your
  photos" means the shared, downloadable album, not the Feed. Until the row is
  seeded the link degrades to "folder isn't available" (harmless). Seed SQL is
  a one-row `insert into drop_boxes (id, title, emoji, created_by) …` with that
  id + an admin owner — handed to Brian to run (DB changes aren't applied via
  MCP).
- **A Home callout can link to a Drop Box folder** (migration 0172,
  `home_callouts.drop_box_id` — the signup_item_id pattern from 0137):
  [`CalloutCard`](components/CalloutCard.tsx) renders a prominent **"📸 Add &
  see photos"** button deep-linking `/drop?box=<id>`, picked from a folder
  dropdown in [`AdminCallouts`](components/AdminCallouts.tsx)' `CalloutSheet`.
  So an admin can post a callout (with an optional notification + push via the
  existing "🔔 Also send a notification" side-action) that drops everyone
  straight into (e.g.) the Family Fest album. `festContent.ts` maps
  `dropBoxId`; `saveCallout` retries without the column pre-migration.
- 📱 **No iOS-native parity yet** — web/PWA only; shared schema/RPCs. This is a
  **new upload category + two new mini endpoints** (`/dropbox-zip`, `?dl=1`),
  so shipping needs a **mini `git pull` + restart** (Admin → Media server), like
  all media-server changes. `zip` is a stock macOS binary (no npm dep added).

## Home call-out stack

The Home "what's happening" slot is a **Robinhood-style swipe-away card stack**
so temporary call-outs (future news/alerts) don't push the
page down — keeping the content below (nearest-event spotlight, Work
Checklist, the quick-actions grid) always in view without extra scrolling.
[`HomeSpotlight`](components/HomeSpotlight.tsx) assembles the stack and
[`CalloutStack`](components/CalloutStack.tsx) renders + animates it.

- **The base never moves.** Items are passed front-to-back: swipeable call-outs
  first (newest first), then the **permanent base** ([`FamilyFestSpotlight`](components/FamilyFestSpotlight.tsx),
  `swipeable: false`). You can swipe/✕ away every call-out but the base always
  stays — so the slot is one card tall no matter how many call-outs are active.
- **Swipe to dismiss.** The front card tracks a horizontal drag (axis-locked so
  vertical still scrolls the page, `touch-action: pan-y`); past a deliberately
  long ~140px throw it flings off and the next card slides up (the long
  threshold keeps a small drag/scroll jitter from dismissing). A small **✕** is
  the tap fallback, and a
  one-per-session **wiggle** (`.callout-wiggle` keyframe in
  [`globals.css`](app/globals.css), skipped under reduce-motion) hints it's
  swipeable. The cards still **behind** the front are implied by decorative
  "plates" (absolute `inset-0`, peeking a fixed sliver) so the stacked look is
  height-independent; only the front card's content is mounted.
- **Dismissals are session-scoped** — kept in `sessionStorage`
  (`mlr.callouts.dismissed`), keyed by each item's **id**. A swiped card stays
  gone while you move between tabs but **comes back the next time the app is
  opened** (a fresh session). Give a temporary call-out a *versioned* id (e.g.
  a date- or deadline-suffixed string) so a brand-new alert reappears even
  within a session where an old, same-purpose card was swiped.
- **Call-outs are admin-managed rows**, not code: the `home_callouts` table
  (migration [`0083`](supabase/migrations/0083_home_callouts.sql) — public-read,
  writes gated to `can_edit_fest()`, realtime) is edited from **Admin → Alerts
  & Notifications** ([`AdminCallouts`](components/AdminCallouts.tsx) — moved
  out of the Family Fest Planner since a call-out isn't necessarily
  fest-specific, e.g. a work-weekend flyer): title/body, optional site-assets
  image, **one or more** `tel:`/`mailto:`/`https` action links (migration
  [`0093`](supabase/migrations/0093_callout_multi_link.sql) — `links` jsonb
  array, replacing the old single `link_href`/`link_label` pair; each renders
  on its own line in [`CalloutCard`](components/CalloutCard.tsx) so two links
  read as distinctly separate actions), a show window, position, active
  toggle, and the versioned `dismiss_id`, with a live `CalloutCard` preview.
  `HomeSpotlight` maps the active, in-window rows (via
  `useFestContent`; `useDemoDate().today` drives the window) into swipeable
  `StackItem`s keyed by each row's `dismiss_id`. Pre-migration/offline,
  `fetchFestContent()` degrades to `FALLBACK_CALLOUTS` in
  [`lib/festContent.ts`](lib/festContent.ts) (the seeded t-shirt flyer, identical
  to the 0083 seed row) — but **only on a missing-table error**: an empty table
  legitimately means "no call-outs". The `home_callouts` realtime subscription
  sits on its **own channel** in [`lib/useFestContent.ts`](lib/useFestContent.ts)
  so a pre-0083 database can't fail the fest tables' shared channel join.
- **"I did this — don't show again"** (migration
  [`0098`](supabase/migrations/0098_callout_completions.sql)) is a second,
  **permanent** dismissal, distinct from the swipe/✕ (which is
  session-scoped and comes back next time the app opens): a small button
  rendered by `CalloutCard` when `HomeSpotlight` passes an `onMarkDone`
  handler (omitted in the admin editor's live preview, so it never shows
  there). Tapping it writes an own-row in `home_callout_completions`
  (client seam [`lib/calloutCompletions.ts`](lib/calloutCompletions.ts), plain
  RLS-gated table — no RPC needed) and the card is optimistically filtered out
  of `HomeSpotlight`'s `items` immediately, keyed on the callout's stable `id`,
  not the mutable `dismiss_id`. Guests get the sign-in sheet instead (nothing
  to attach a completion to).

### Reach everyone: the merged broadcast composer (migration 0126)

Admin → Alerts & Notifications used to have two separate forms — "Post an
alert" (a banner, + optional email) and "Send a notification" (an Activity-tab
entry, + an optional banner mirror) — that collected almost the same
title/body/event-target/schedule fields twice. **[`AdminBroadcastComposer`](components/AdminBroadcastComposer.tsx)**
replaces both with one form and three independent channel checkboxes:

- **📣 Banner** — the top-of-app notice, unchanged (auto-expires on the
  window below; already pushes to phones for anyone with alert pushes on —
  that's automatic per the recipient's own `push_types`, not a separate
  admin-facing toggle here).
- **🔔 Activity tab** — the unchanged `send_broadcast_notification` RPC:
  Everyone or Admins-only, an optional tap-through link, its own badge-expiry.
  **Now also rides a phone push** (fixed — see the incident note below).
- **✉️ Email** — opted-in members, or admins only.

Banner and Email both still write the same `announcements` row (Email alone
needs one too, since the mailer only watches that table) — what's new is
`announcements.show_banner` (default `true`), which lets a send **email
without ever painting the banner**. `AnnouncementBanner` only renders rows
where `show_banner = true`; `push-sender.js`'s `handleAlert` skips the phone
push for the same reason (push rides with the banner, not with email alone).
At least one channel must be checked. **Scheduling** (below) queues one
`scheduled_broadcasts` row per channel-group needed (an `'announcement'` row
for Banner and/or Email, a `'notification'` row for Activity tab) at the same
send time, rather than inventing a combined kind.

The two underlying primitives — insert-an-announcement and
call-send_broadcast_notification — live in
[`lib/broadcast.ts`](lib/broadcast.ts) (`postAnnouncement()` /
`sendActivityNotification()`), so a second surface can trigger the exact same
sends without duplicating the insert/RPC logic. **A Home callout is that
second surface**: `AdminCallouts`' `CalloutSheet` has two one-time side-action
toggles, reviewed right there before saving instead of a separate trip to
Alerts & Notifications — **"🔔 Also send a notification"** (a short input that
*is* the notification's title — deliberately no separate body field, since the
whole point is "a smaller text") and **"✉️ Also email everyone who opted in"**
(a textarea that defaults to the callout's own body/description until edited,
same auto-suggest idiom as the dismiss-id field). Both default **off** every
time the sheet opens — they're not a property of the saved callout, so editing
an existing callout later never silently resends. Firing happens right after
`saveCallout()` succeeds, using the callout's own `eventTarget` for the same
exclude-not-attending targeting the main composer offers; a failure there
surfaces as an error (blocking the sheet from closing) without undoing the
already-saved callout, so the admin can just retry.

⚠️ **Incident, fixed: the "🔔 Activity tab" channel (and callout's "🔔 Also
send a notification") never pushed to phones, for anyone, ever.** An admin
who checked "Also send a notification" on a callout (or used
`AdminBroadcastComposer`'s Activity-tab channel) saw the item land in the
Activity feed for recipients, but no one — including an admin with every push
category on — got buzzed. Root cause: `send_broadcast_notification()`
(migration 0100) inserts `notifications` rows with `type = 'broadcast'`, and
`'broadcast'` was never a real [`PushType`](lib/types.ts) — the mini's feed
relay (`push-sender.js`'s `PUSHABLE_FEED_TYPES` /
`apns-sender.js`'s `PUSHABLE`) gates a row on
`profile.push_types.includes(n.type)`, which can never be true for a type
that isn't a selectable push category at all. It wasn't an infra or
preference problem — no admin action or member setting could have produced a
push through this path, on either sender. Fixed in both mini senders by
adding `"broadcast"` to the pushable set and special-casing it (alongside the
existing `help_urgent`/`admin_test` override) to gate on the recipient's
existing **`alerts`** push category (the same "broadcast alerts" concept the
announcements-table channel already uses) rather than requiring a
non-existent `broadcast` category — no new `PushType`, no migration, no
client change needed.

### Test a member's notifications (migrations 0156-0157)

Its own Admin dashboard card — **Notification Test** (`/admin/notification-test`,
[`NotificationTestView`](components/NotificationTestView.tsx)) — with two related
tools any app admin can use, no more nested inside Alerts & Notifications:

- **Send a test to one member.** Pick ONE specific member (reusing FestPlanner's
  [`MemberPickerSheet`](components/FestPlanner.tsx)/`fetchMemberOptions()` search
  rather than a duplicate list) and fire a single test notification at them —
  for "I'm not getting notifications" support requests, so an admin can check
  the pipeline for that one person without alerting anyone else. Nothing sends
  until the admin explicitly picks someone and taps send.
  - **Data model:** `send_test_notification(p_user, p_title, p_body)` (migration
    0156, admin-gated SECURITY DEFINER) inserts one `notifications` row of type
    **`admin_test`** (client seam `sendTestNotification()` in
    [`lib/notificationTest.ts`](lib/notificationTest.ts)). It bypasses
    `profiles.notif_types` entirely, same as `broadcast` (0030) — the admin
    explicitly targeted this one person, so there's no preference to check.
    `admin_test` is a `NotifType` ([`lib/types.ts`](lib/types.ts)) with its own
    icon (🧪) in `NotificationsView`'s `TYPE_EMOJI` map, but **deliberately
    absent from `NotifPrefs`** (which is a hand-authored row list, not derived
    from the union) — same as `broadcast`, there's nothing to opt into.
  - **The phone push is an OVERRIDE**, exactly like `help_urgent`/`signup_reminder`
    in both mini senders (`push-sender.js`/`apns-sender.js`'s `PUSHABLE_FEED_TYPES`/
    `PUSHABLE` sets): anyone with phone push on (`push_types` non-empty) gets
    buzzed regardless of their per-category picks. The point is testing whether
    the push pipeline reaches that person's device at all, not respecting a
    category preference — if push is fully off, they correctly get nothing,
    which is itself useful diagnostic signal.
- **"Notifications confirmed" checklist (migration 0157).** Below the sender, a
  searchable list of every member with a checkbox: once an admin has actually
  watched a test notification land on someone's phone, they check the box next
  to that person's name — a lightweight, admin-visible record of who's been
  verified. It's deliberately **not wired to the send tool above** (an admin can
  check it off after a phone call just as well) and **not gated to whoever sent
  the original ping** — any app admin can check/uncheck anyone.
  - **Data model:** three plain columns on `profiles` —
    `notifications_confirmed boolean`, `notifications_confirmed_at timestamptz`,
    `notifications_confirmed_by uuid references profiles(id)` — flipped only by
    `set_notification_test_confirmed(p_user, p_value)` (admin-gated SECURITY
    DEFINER; stamps/clears the timestamp + who-confirmed together). Like
    `is_admin`/`house_id`, these are deliberately **absent from any client
    update grant** (`profiles`' blanket 0001 `revoke update ... from
    authenticated` covers new columns by default), so the RPC is the only write
    path. `fetchNotificationTestRoster()` in
    [`lib/notificationTest.ts`](lib/notificationTest.ts) resolves the
    "confirmed by" name from the same roster fetch (no second query) and
    degrades to a plain, all-unconfirmed list pre-migration rather than
    throwing.

### Event-targeted broadcasts (migration 0096)

All three admin broadcast tools under Admin → Alerts & Notifications — Home
call-outs, and the merged banner/Activity-tab/email composer
([`AdminBroadcastComposer`](components/AdminBroadcastComposer.tsx), see
**Reach everyone** above) — share one **"link to an event"** control
([`EventTargetPicker`](components/EventTargetPicker.tsx)): pick an event, and
an "only show to people attending" checkbox defaults **on**. The rule (see
[`lib/eventTargeting.ts`](lib/eventTargeting.ts) `isHiddenForEventTarget()`) is
deliberately narrow — it hides the item **only** from someone who explicitly
RSVP'd "Can't make it" to that event; a no-response member (or Going/Maybe)
still sees it, since they might still come and seeing it could nudge them to
RSVP. `event_attendance.status` is always the rolled-up value (kept in sync by
the client even for day-RSVP events like Family Fest — see `EventSheet`'s
day-picker), so a plain `status = 'not_going'` check is equivalent to the
client's `effectiveStatus()`.

- **Call-outs and the banner are fully client-rendered**, so filtering happens
  in the browser: `HomeSpotlight`/`AnnouncementBanner` both call `useEvents()`
  for the viewer's own `mine` RSVP map and run it through
  `isHiddenForEventTarget()`. `home_callouts`/`announcements` just carry two
  new columns (`event_id`, `exclude_not_attending`).
- **Broadcast notifications persist one row per recipient at send time**, so
  the filtering has to happen server-side: `send_broadcast_notification` grew
  two trailing-default params (`p_event_id`, `p_exclude_not_attending`) and
  excludes any profile with a matching `event_attendance.status = 'not_going'`
  row from the insert.
- Every write path degrades gracefully pre-migration (retries without the new
  columns/params on a column/param-not-found error), matching the existing
  `email_audience` fallback pattern in `lib/broadcast.ts`'s `postAnnouncement()`.
- **The mac-mini email itself is event-targeted too (migration
  [`0127`](supabase/migrations/0127_event_targeted_email.sql))** — the gap left
  by 0096: banner visibility, the Home callout, and the Activity-tab insert
  all respected "not going", but `alert-mailer.js`'s `handle()` emailed
  opted-in members regardless, since `alert_recipients()` had no idea an
  announcement was linked to an event. `alert_recipients()` grew the same two
  trailing params (`p_event_id`, `p_exclude_not_attending`) `send_broadcast_notification`
  already has, and the mailer passes the announcement row's own columns
  through (falling back to the old call shape pre-migration, same pattern as
  everywhere else). The mac mini's **phone push** for an alert
  (`push-sender.js`/`apns-sender.js` `handleAlert`) had the exact same gap —
  both now separately query `event_attendance` for `not_going` rows on the
  linked event and skip those profiles before sending. All four channels a
  banner/email send can reach — banner, Activity tab, email, push — now agree
  on who counts as "not going."

### Scheduled broadcasts (migration 0097)

`AdminBroadcastComposer` carries a shared
**"Send now" / "Schedule for later"** toggle
([`ScheduleSendPicker`](components/ScheduleSendPicker.tsx)). Scheduling one
writes a row to `scheduled_broadcasts` (`kind: 'announcement' | 'notification'`,
a `payload` jsonb mirroring exactly what the composer already collects,
`scheduled_at`) via `schedule_broadcast()` — client seam
[`lib/scheduledBroadcasts.ts`](lib/scheduledBroadcasts.ts). The actual send
happens **entirely inside Postgres via `pg_cron`** (already enabled on this
project — not the mac mini, not a Vercel cron), so a scheduled item still
fires even if the mini is asleep/off or nobody has the app open:
`run_scheduled_broadcasts()` ticks every minute, fires anything due (one row
at a time, wrapped so a bad payload can't sink the rest of the queue),
re-derives `expires_at` **relative to when it actually posts** (not when it
was scheduled — "6 hours" means 6 hours from going live either way), and
mirrors the exact same audience/event-targeting rules as an immediate send
(`send_broadcast_notification`) — see **Event-targeted broadcasts** above,
which this reuses rather than duplicating.

Admin → Alerts & Notifications → **Scheduled**
([`AdminScheduledBroadcasts`](components/AdminScheduledBroadcasts.tsx)) is the
queue view: pending items with **Edit** (`update_scheduled_broadcast`, migration
0101 — title/body/send-time, refuses once the row has already fired/cancelled)
and **Cancel** (`cancel_scheduled_broadcast`, a no-op if it already fired). Kept
live via Realtime, same shape as `AdminCabinBookings`. Already-fired rows never
get purged server-side (a quiet audit trail) — `fetchScheduledBroadcasts()`
(`lib/scheduledBroadcasts.ts`) fetches them as a separate, capped `history`
slice (most-recent-first) rather than mixing them into the same
ascending-by-scheduled-time query as `pending` (which would otherwise
eventually fill its limit with old history before ever reaching a genuinely
upcoming item). The UI keeps them out of the way in a collapsed **"🕘
Previously sent"** disclosure below the pending list (a failure is recorded on
the row (`error`) and surfaces there once expanded) — same "tucked below,
expand to see" idiom as the Feed tab's "Archived chats" line.

### Event/callout reminders (migration 0101)

An admin can attach one or more **reminder notifications** to a specific event
or Home callout — e.g. "remind everyone 1 day before the Faire sign-up
deadline" or "2 hours before the work weekend starts" — via
[`ReminderScheduler`](components/ReminderScheduler.tsx), embedded in
`EventComposer` (when editing an existing event) and `AdminCallouts`' sheet
(when editing an existing callout). A reminder is nothing new under the
hood — it's just another row in `scheduled_broadcasts` (see **Scheduled
broadcasts** above), tagged with `sourceType`/`sourceId`/`sourceLabel` in
`payload` so `ReminderScheduler` can list "reminders for this item" and
`AdminScheduledBroadcasts` can show what a reminder is attached to. It reuses
the same `eventId`/`excludeNotAttending` targeting as the other broadcast
composers when the event/callout itself has (or is linked to) an event.

**A callout reminder can skip anyone who already marked that callout "done"**
(`home_callout_completions`, the permanent per-member "I did this" from
migration 0098, distinct from the session-only swipe dismiss) — a checkbox in
`ReminderScheduler`, **"Skip anyone who already marked this callout 'done'"**,
default **on**, stored as `payload.excludeCalloutDone` (editable later too, in
`AdminScheduledBroadcasts`' edit sheet). This is the one payload field
`run_scheduled_broadcasts()` reads directly rather than treating as an opaque
label — when `sourceType = 'callout'` and the flag is on (`coalesce(...,
true)`, so pre-toggle rows from migration 0102 keep behaving as before), it
excludes any recipient with a completion row for that callout id before
sending, same idea as `excludeNotAttending` for event targeting. Migrations
[`0102`](supabase/migrations/0102_reminder_exclude_callout_done.sql) (always-on)
→ [`0103`](supabase/migrations/0103_reminder_exclude_callout_done_toggle.sql)
(made it optional).

Only usable once the item has a real id — a brand-new, unsaved event/callout
has nothing to attach a queued row to yet, so `ReminderScheduler` is mounted
only when editing an existing one (save first, then add reminders).

Two anchors gained an optional time to compute "N hours/days before" from:
- **`events.start_time`** (time, optional) — a plain `start_date` has no
  time-of-day; setting this offers hour-based offsets (1/2 hours before), not
  just day-based ones (which otherwise default to firing at 9am).
- **`home_callouts.deadline_at`** (timestamptz, optional) — distinct from
  `starts_on`/`ends_on` (which only gate the show/hide window), this is the
  actual "due by" moment a reminder counts down to.

Without an anchor set, `ReminderScheduler` falls back to an exact custom
date/time picker instead of relative offsets.

## Home delight cards

Below the quick-actions grid, Home carries a run of light, **self-hiding
garnish cards** — each renders nothing when it has nothing to say (guest, no
data, table not migrated yet), so Home never grows an empty box:

- [`WeatherCard`](components/WeatherCard.tsx) — first thing on Home: a sky that
  matches the weather and time of day over a pine treeline, with the temperature
  and today's high/low; tap for feels-like / wind / next sunrise or sunset, 12
  hours and six days. From **Open-Meteo** (no API key), fixed lat/long for
  Tomahawk, WI, cached via the shared SWR cache (`mlr.cache.v1.weather.v2`,
  localStorage, 30-minute TTL). ⚠️ Bump that key when `WeatherSnapshot` changes
  shape, or old phones seed the card with data it can't draw. Pictures and
  wording live in [`WeatherGlyph`](components/WeatherGlyph.tsx); colors are the
  `--color-sky-*` tokens, all deep enough for white text.
  - **Snow line** ([`lib/snow.ts`](lib/snow.ts), key `snow.v1`): inches on the ground
    and fallen since July 1. A separate fetch, so it can never cost the forecast. The
    season total joins Open-Meteo's history (runs days behind) with the last 14 days,
    stops at the current hour, and is dropped if any day is missing. Both are model
    estimates. It hides when there's no snow to report.
  - **Sources:** a small "Where does this come from?" link at the foot of the opened card
    names the source of each figure. Changing a data source means changing that wording too.
- [`WhosUpNorthCard`](components/WhosUpNorthCard.tsx) — members-only strip of
  who's at the resort *today*, reusing Ask-for-Help's presence rule (going to
  an event within its ±2-day window, or an approved cabin stay covering today)
  via the shared [`lib/presence.ts`](lib/presence.ts) (extracted from
  `lib/helpRequests.ts`'s single-viewer `amIPresent` check, widened to "who,
  not just am I").
- [`ActivePollCard`](components/ActivePollCard.tsx) — the newest open poll's
  question + running vote count, linking to `/polls`. See **Family polls**.
- [`BirthdaysCard`](components/BirthdaysCard.tsx) — members with a birthday in
  the next 14 days.
- [`HouseHubCard`](components/HouseHubCard.tsx) — unchanged from before (see
  **Houses**), sits just after these.
- [`OnThisDayCard`](components/OnThisDayCard.tsx) — a photo memory from a prior
  year within ±3 days of today's month-day, pulled from Posts feed photos.
  Members only.

All of these are client components reading Supabase directly (no new backend
seam); none needs its own migration beyond the tables they already read
(events/attendance/cabins, polls 0084, profiles, posts).

## Resort events & attendance

The resort calendar + a Facebook-style RSVP, backed by Supabase (migrations
[`0034`](supabase/migrations/0034_events.sql) `events`,
[`0035`](supabase/migrations/0035_event_attendance.sql) `event_attendance` +
upsert RPC, widened by [`0187`](supabase/migrations/0187_member_created_events.sql)
— see below). Both tables are **public-read**; all writes go through
`security definer` RPCs — the same shape as the cabin feature.

- **Any signed-in member can create an event** (migration 0187 — the
  polls/work-items member-createable doctrine, not the original admin-only
  model) — e.g. spinning up a Work Weekend and lining up its tasks without
  needing admin access. **Editing/deleting an event, and assigning work items
  to it, is admin OR that event's own creator** (`events.created_by`, the same
  author-or-admin shape as work items' `update_work_item`, 0079).
  [`app/events/page.tsx`](app/events/page.tsx)'s `canManageEvent(event)` is the
  one place that check lives client-side; `create_event`/`update_event`/
  `delete_event`/`sync_event_work_items` re-enforce it server-side regardless
  of what the client shows. `add_work_item_to_event` (0050, the single-item
  link from `WorkItemComposer`'s "link to event" picker) was **already** open
  to any signed-in member — only the full multi-select sync
  (`sync_event_work_items`, used by `EventComposer`'s "Work items" section)
  needed widening. [`EventSheet`](components/EventSheet.tsx)'s `canManage` prop
  (renamed from a raw `isAdmin`) drives its Edit/Delete footer and the "+ Add"
  work-item button — which opens [`EventWorkItemPicker`](components/EventWorkItemPicker.tsx),
  a checklist of every EXISTING open work item not yet linked to this event —
  each row showing its urgency chip and scope (Around the Resort vs. a named
  house) — (multi-select, `add_work_item_to_event` per pick), with a "＋ Create
  a new item instead" escape hatch into the original `WorkItemComposer` flow —
  so attaching an already-listed task (e.g. "Take out Pier") no longer means
  re-typing it as a brand-new item. A ✕ on each linked item unlinks it from the
  event (`remove_work_item_from_event`, migration 0188 — same admin-or-creator
  gate, never deletes the item itself from the checklist). **`EventSheet`'s
  "Work items planned" list is grouped by scope** — "🌲 Around the Resort" then
  one group per house, in house `position` order — via a shared
  `groupWorkItemsByScope(items, houses)` helper in
  [`lib/workItems.ts`](lib/workItems.ts) that `WorkChecklist` also uses now
  (was duplicated inline in both), plus a matching single-item
  `workItemScopeLabel()` for `EventWorkItemPicker`'s flat list. A house-scoped
  item is RLS-gated (0066) to that house's members + admins, so a non-member's
  `fetchEventWorkItems()` already silently drops those rows; a new
  `event_work_item_house_counts()` RPC (migration
  [`0189`](supabase/migrations/0189_event_work_item_house_counts.sql),
  SECURITY DEFINER, ordered by house position, mirrors
  `fest_schedule_signup_counts`' "aggregate is fine to reveal, specifics
  aren't" shape) fills in a **"🔒 MJT House · 2 items planned — details only
  visible to that house"** line instead of that house's items just vanishing
  with no trace. ⚠️ **Gated on `is_approved_member()`** — a SECURITY DEFINER
  read bypasses RLS entirely, so without that check a self-signed-up,
  not-yet-approved account (the exact threat [`0181`](supabase/migrations/0181_member_approval.sql)/[`0183`](supabase/migrations/0183_verified_member_reads.sql)
  exist for) could call it directly and read every house's name + item count
  for any event, even though `houses`/`work_items` are themselves locked to
  approved members (0183) — **any new SECURITY DEFINER read needs this same
  check**, it's easy to add a bypass-everything function and forget the gate.
  On the client, removing a work item from an event also **refetches the house
  counts**, not just the items — otherwise unlinking the last visible item in
  a house you belong to flips that section straight into a stale "🔒 N items
  planned" line for yourself until the next full reload.
  [`EventComposer`](components/EventComposer.tsx) hides its
  **Reminders** section from a non-admin creator — scheduled reminders ride the
  admin-only broadcast queue (0097), so a member sees no control that would
  just fail server-side. A seed/synthesized event (Family Fest, a future
  Google Calendar row) has no real `created_by` to match, so it stays
  effectively admin-only to manage.
- **Events** are member/admin-managed DB rows merged with an in-code **seed**
  ([`RESORT_EVENTS`](lib/data.ts)) so the calendar has content out of the box.
  **Family Fest is deliberately NOT a DB row** — it's synthesized from
  `FAMILY_FEST` so its dates have one source of truth and stay tied to the season
  model. Merge + helpers live in [`lib/events.ts`](lib/events.ts); the shared data
  flow (load, realtime, optimistic RSVP, per-event summaries) is the `useEvents`
  hook in [`lib/hooks.ts`](lib/hooks.ts).
- **Attendance** keys on a **stable string event id** (the DB uuid, or a seed
  slug like `family-fest-2026`) — *not* a FK — so synthesized events carry RSVPs
  just like DB ones. `delete_event()` cleans up their rows by id.
- ⚠️⚠️ **INCIDENT: NOBODY COULD RSVP FOR THEMSELVES for ~2 days — every "Going /
  Maybe / Can't make" tap answered "Couldn't save — try again", for every member,
  on every event (fixed by
  [`0210`](supabase/migrations/0210_fix_rsvp_conflict_target.sql)).** A member
  worked around it by opening **"Add a person" and adding himself**, which
  succeeded — that asymmetry is the whole clue and it points straight at the
  broken line. **Root cause:** [`0196`](supabase/migrations/0196_event_attendance_manual_add.sql)
  replaced `event_attendance`'s composite PK with a surrogate `id` + **PARTIAL**
  unique indexes (`… (event_id, user_id) where user_id is not null`), and
  Postgres will only infer a partial index as an `ON CONFLICT` arbiter when the
  statement **repeats its predicate**. A bare `on conflict (event_id, user_id)`
  therefore raises `42P10 there is no unique or exclusion constraint matching the
  ON CONFLICT specification`. 0196 knew this and fixed the conflict target — **on
  the wrong copy of the function.**
  - ⚠️ **There were TWO `set_event_attendance` overloads, and each client used a
    different one.** 0035 created the 3-arg version; [`0036`](supabase/migrations/0036_event_rsvp_notifications.sql)
    replaced it with a 4-arg (`…, p_title`) one that also fans out the "X is going
    to <event>" notification, and **explicitly DROPPED the 3-arg** "so PostgREST
    resolves the new overload unambiguously". [`0122`](supabase/migrations/0122_family_meetings_to_events.sql)
    then did `create or replace` on the **3-arg signature** to add
    `confirmed = true` — silently resurrecting the overload 0036 had removed, with
    a body that has no notification fan-out. 0196 then "recreated from 0122's
    current production body", i.e. the 3-arg one. The **web** app always sends 4
    args (it passes `p_title` so a seed event like Family Fest can be named in the
    notification) → it hit 0036's still-broken body; the fixed copy was reachable
    only from **iOS**, which sends 3.
  - ⚠️ **iOS was broken too, by a DIFFERENT error — which is why the two reports
    were never connected.** With both overloads live and `p_title` defaulted, a
    3-argument call matches **both**, and Postgres refuses it: `42725 function
    public.set_event_attendance(…) is not unique`. **Never re-add an overload of
    this function** — add a defaulted parameter to the one signature instead (the
    0115 cabin / 0200 house-request rule). 0210 keeps only the 4-arg body; a
    3-argument call resolves to it through `p_title`'s default.
  - ⚠️ **Two silent side effects of the same split**, both fixed by folding
    everything into the one canonical body: 0122's `confirmed = true` on re-RSVP
    **never applied to a web RSVP at all** (it only ever landed in the 3-arg copy),
    so "hasn't confirmed" could stick to somebody who HAD re-tapped their answer;
    and **iOS RSVPs never fanned out an `event_rsvp` notification.**
  - ⚠️ **`finalize_meeting_as_event()` carried the identical broken arbiter** when
    copying date-poll votes into `event_attendance`, so "turn the winning slot into
    a real Event" had been failing the same way since 0196. Fixed in 0210 too —
    when a partial index replaces a PK, **grep every `on conflict` against that
    table**, not just the obvious one.
  - ⚠️ **The UI made an app-wide outage look like one person's bad connection.**
    `useEvents.setStatus` returned a bare `false` on failure and
    [`AttendanceControl`](components/AttendanceControl.tsx) printed "Couldn't save —
    try again", discarding the server's actual message — indistinguishable from
    flaky wifi, so nobody reported it for two days. The seam now returns
    **`RsvpResult`** ([`lib/events.ts`](lib/events.ts)) — `true` saved · **a string
    = failed, and that string is the reason shown on screen** · `null` = nothing was
    attempted and the UI already said why (guest → sign-in sheet, "View as"; these
    used to render a spurious "couldn't save" behind the sign-in sheet). **Carry the
    reason up** on any new write surface; the wording is deliberately ugly because
    it's what gets screenshotted.
  - ⚠️ **Audit finding, NOT yet fixed: seven more functions still carry a stale
    shorter overload** left behind when a parameter was added — `create_event` /
    `update_event` (pre-`p_start_time`), `create_meeting` /
    `create_scheduled_meeting`, `request_help`, `send_broadcast_notification`
    (pre-0096 event targeting), `set_area_mute`. In every case the old signature
    is a strict prefix of the new one, so a caller that omits the newer params
    either resolves **silently to the stale body** (the 0115 cabin bug) or gets
    42725/PGRST203 (this one). They're latent today because the web client always
    sends the full parameter set — but `lib/broadcast.ts`'s deliberate
    pre-migration fallback calls the SHORT form of `send_broadcast_notification`,
    so that one is live-reachable. Check `pg_proc` for duplicate `proname`s before
    blaming anything else when an RPC behaves like an older version of itself.
- **Per-day drill-down:** multi-day events with `day_rsvp` (Family Fest) get an
  optional Sun–Sat picker; the `days` JSON map rolls up to the overall status —
  going at least one day reads as **Going** (`effectiveStatus()`).
- **Surfaces:** [`UpcomingEvents`](components/UpcomingEvents.tsx) spotlights the
  nearest event on Home (skips Family Fest while its own takeover spotlight is
  showing); [`/events`](app/events/page.tsx) is the full calendar.
  [`AttendanceControl`](components/AttendanceControl.tsx) /
  [`EventCard`](components/EventCard.tsx) /
  [`EventSheet`](components/EventSheet.tsx) /
  [`EventComposer`](components/EventComposer.tsx) reuse the existing sheet motion,
  Guard privacy wall (`PrivateName` masks guest names), and theme tokens.
- ⚠️ **RSVPing is members-only, and the SIGNED-OUT STATE LIVES IN
  `AttendanceControl` ITSELF — not at each mount site.** A visitor used to get
  the three live-looking Going / Maybe / Can't-make buttons; tapping one opened
  the sign-in sheet, so the control advertised an action it could never
  complete. It now renders a single **"🔒 Sign in to RSVP"** button instead.
  Keeping that branch inside the control means every RSVP surface — Home's
  spotlight, the calendar list, the sheet, `FestRsvp`, and anything added
  later — is covered by construction, with no call site able to forget it.
  ⚠️ `useGuest()` deliberately counts an **unverified** member as a guest, but
  they must NOT be offered a sign-in sheet (they're already signed in — it
  would loop), so that case gets its own "once an admin verifies you" line,
  matching what the database already shows them (0183). `verified` defaults
  **true** in `IdentityProvider`, so a returning member never flashes the
  signed-out state on a cold open.
- ⚠️ **The UI is the courtesy; the GRANT is the gate.** Every event write RPC is
  revoked from `anon` — `set_event_attendance`, `add_event_family_member`,
  `add_event_guest` (so a signed-out visitor cannot add *other people*, which
  is the affordance Eric's workaround used), `add_event_host`,
  `create_`/`update_`/`delete_event`, `remove_event_attendance_entry`,
  `sync_event_work_items`. `event_attendance` additionally has **zero write
  policies** under RLS, so a direct table write from anon is denied too
  (verified: insert rejected, a blanket `update … where true` touched 0 rows).
  Migration [`0212`](supabase/migrations/0212_revoke_anon_add_work_item_to_event.sql)
  closed the one inconsistency — `add_work_item_to_event` (0050) still carried
  the default PUBLIC grant. It was never exploitable (its body raises
  `auth required` on a null `auth.uid()`), but it was the only event write
  relying on an in-body check rather than the grant boundary. **When adding an
  event write RPC, revoke it from `anon` explicitly** — the default grant is
  PUBLIC, so forgetting is silent.
- **📣 Email everyone about an event** (migration
  [`0190`](supabase/migrations/0190_event_message_email.sql)) — a clean,
  professional email carrying the event's details **plus exactly what's assigned
  to it**, so a Work Weekend's task list (each item's **title + its
  details/notes**, urgency chip, people-needed) lands in inboxes instead of only
  living in the app. Entry point: a **"📣 Email everyone about this"** row in
  [`EventSheet`](components/EventSheet.tsx) →
  [`EventMessageSheet`](components/EventMessageSheet.tsx), open to the same
  **admin-or-creator** viewers as everything else in that sheet (0187) — not a
  new capability, since any member can already email Everyone from the People
  page's `mailto:` composer; this is just a far better delivery mechanism.
  Client seam [`lib/eventMessages.ts`](lib/eventMessages.ts); the template is
  [`media-server/event-email-template.js`](media-server/event-email-template.js).
  - ⚠️⚠️ **ONE SEND PER AUDIENCE ("bucket"), NOT ONE EMAIL.** A house-scoped work
    item is visible only to that house (0066 RLS / 0189) and a single BCC'd email
    has one body for everyone — so `event_message_email()` returns recipients
    **pre-sorted into buckets** and the mailer sends one BCC'd email each: one
    **per house** that has items on the event (its people get the resort-wide
    tasks **and** their own house's, in full), plus a **"general"** one for
    everybody else (resort-wide only, with *no hint* that a house has its own
    list). A person lands in **exactly one** bucket — keyed off their own
    `profiles.house_id`, or `family_roster.house_id` when they have no account —
    so nobody is emailed twice. **Admins are bucketed by their own house** like
    everyone else rather than receiving every house's list (which would mean
    several emails to one person); the app already shows an admin everything.
  - **The house copy SAYS it's the house copy.** Two people comparing emails
    would otherwise just find a discrepancy and wonder which one is wrong, so
    the house section carries an italic parchment note between its heading and
    its cards — "🔒 This part is only in {House}'s copy of this email —
    everyone else got the same note without these tasks" — and the count line
    spells the split out ("6 around the resort · 2 for MJT House") instead of a
    bare total, so a *different* total in a cousin's copy is self-explaining.
    Both are mirrored in the plain-text part. The general copy stays completely
    silent about it (no note, no labels, just "6 tasks for this weekend"), which
    is the point: it must not hint that a list it can't show exists.
  - **It always says how to answer.** The email's whole job is finding out who's
    coming, so "Can you make it? Let us know." is its own bordered block above
    the footer — **rendered unconditionally**, never a faint caption under a
    button — offering two routes: **RSVP in the app** (which moves the real
    headcount everyone sees) or **just reply to this email**, which reaches the
    sender via the Reply-To below. Nobody is stuck for not wanting to open the
    app. Mirrored in the plain-text part.
  - **Nothing sends until it's been reviewed** (migration
    [`0192`](supabase/migrations/0192_event_message_preview.sql)). The composer's
    button is **"Preview the email →"**, not Send: it opens a step showing the
    REAL rendered email — with a pager across **every version that will go out**
    (one chip per house, plus "Everyone else"), each labelled with how many
    people it reaches — and only that screen has a send button, beside an Edit
    that returns to the form. ⚠️ The preview is built by importing the mini's own
    [`buildEventEmail()`](media-server/event-email-template.js) into the app
    (`allowJs` + the `@/*` root alias; the module is a pure string builder with
    no `require`, so it bundles for the browser) and rendering it in an
    **iframe** — so what's on screen is byte-for-byte the send, and the email's
    table styles can't leak into the app. **Never fork a second layout for
    preview.** A `.d.ts` beside the JS gives the app real types.
    The content comes from `event_message_preview()` — a **dry run of the same
    SQL** `event_message_email()` runs, taking the composer's unsaved inputs
    (no `event_messages` row exists yet) and gated on `can_manage_event()`. It
    deliberately returns **no addresses**, only a per-bucket recipient count,
    which is what makes it safe to expose to a member caller while the mailer's
    own function stays service_role-only. Assembling the preview client-side was
    rejected outright: a house-scoped item is RLS-invisible to a non-member, so
    the client would render a *different* email than the one that sends. Pre-0192
    the call 404s (PGRST202) and the composer falls back to sending directly
    rather than stranding the feature.
  - **The note can be pre-filled** — a "Write one for me" button in
    [`EventMessageSheet`](components/EventMessageSheet.tsx) drops a draft from
    `suggestEventNote()` ([`lib/eventMessages.ts`](lib/eventMessages.ts)) into
    the box for the sender to edit (a plain textarea — freely editable after,
    and the button reads "Start over" once there's text so it never silently
    overwrites something typed). ⚠️ It restates **only** what the event row
    already carries — title, dates, location — and must never invent a
    commitment ("lunch is covered", "materials are bought"); a preview or draft
    that reads like a real plan is worse than none. It deliberately omits a task
    COUNT (the shared note body appears in every bucket, and would contradict
    the per-bucket count line) and the RSVP ask (the template always renders it).
  - **The sender is always NAMED, and replies go to them** (migration
    [`0191`](supabase/migrations/0191_event_message_sender.sql)). Every mini
    email goes out as `ALERT_FROM` — the resort's shared mailbox — never the
    clicker's address, which is right for deliverability and privacy but left a
    member-sent note reading as "from the resort" with no idea who organized it
    (and replies landing in a mailbox nobody watches). A **byline directly under
    the title** — "Sent by {name} · replies to this email go straight to them" —
    is rendered **unconditionally**, and `event_message_email()` returns
    `sender_email` so the mailer sets `replyTo`. Naming the sender every time IS
    the "someone else sent this" disclaimer: there's deliberately **no
    special-case** for an owner/usual-sender (nothing reliable to compare
    against — `lib/owner.ts`'s `OWNER_EMAIL` gates the media-server restart and
    wiring email copy to it would break the day that address changes), and a
    line that only appears sometimes is one readers learn to skip. A deleted
    sender account yields a null email — the byline still names them, the
    `replyTo` header is just omitted. The return TYPE changed, so 0191 is a
    DROP + CREATE recreated from 0190's current production body (the 0160 rule).
  - **Retry safety across multiple sends.** The older mailer handlers claim one
    `email_sent_at` and are done; here a failure partway through must not
    re-send the buckets that already went. `event_messages.sent_buckets text[]`
    records each bucket as it succeeds, the handler skips anything already
    listed, and only clears `email_sent_at` (re-opening it for the 3-minute
    sweep) when something actually failed.
  - ⚠️ **Only what's ASSIGNED — completed items are excluded outright**
    (`wi.status <> 'done'` in the RPC). A done task is noise in an email about
    what still needs doing; the app stays the place to see history.
  - **Recipients** — three groups, deduped by address: members with an account
    (verified **or** invited-but-unverified temp accounts), account-less
    **family_roster** slots with an email (0123, bucketed by their own house),
    and account-less **committee_roster** slots (0056, always general). Those
    last two are the "not on the app yet but on the family roster" people — added
    by hand by an admin, so already vetted, with no `email_alerts` pref or RSVP
    row to filter on. Default on, switched off with `p_include_roster`.
  - **Recipients are computed in the RPC, NOT via `alert_recipients()`** — that
    one predates the approval gate and doesn't check `profiles.approved` (so it
    would email the family's work-weekend plan to a self-signed-up unapproved
    address, exactly what 0181/0183 exist to prevent), and it has no roster
    UNIONs or bucketing. Otherwise it follows the broadcast-email doctrine:
    honors `email_alerts` for account holders (a mass send that overrides
    someone's own email opt-out is also how a sending domain gets flagged) and
    honors the 0096/0127 event-targeting rule (skip anyone who explicitly RSVP'd
    "Can't make it" — a default-on checkbox). The **sender is included**, like
    the meeting-confirmed email, so they see exactly what went out.
  - **The template is previewable, and the preview can't drift.** It lives in its
    own module (not inline in `alert-mailer.js` like the older emails) so
    `scripts/preview-event-email.js` can render **both variants** to HTML/PDF
    from the very same `buildEventEmail()` the mailer calls — a preview that
    could disagree with the real send would be worthless. Print it with headless
    Chromium (`--print-to-pdf`); no npm dep added.
  - ⚠️ **Needs a mini `git pull` + restart** (Admin → Media server) like all
    mailer changes — until then rows queue in `event_messages` and go out on the
    next restart via the 3-minute sweep.
### Event hosts — who's running it, and therefore who can change it (migration 0209)

Since 0187 any member can create an event, but MANAGING one (edit, delete, assign
work items, email everyone, RSVP other people) was "an app admin OR its creator".
Too narrow for how the family actually works: a Work Weekend belongs to the
**Resort Maintenance committee**, not to whoever typed it in first — and if that
person is away, nobody else can add the cousin who phoned to say she's coming. An
event now carries zero or more **hosts**, each either a **person** or a whole
**committee**.

- **The rule** (`can_manage_event`, recreated host-aware): **no hosts → any
  signed-in member** · **person host(s) → those people** · **committee host, and
  that committee HAS leads → its LEADS only** · **committee host with no leads →
  any member of it** — always plus an app admin and the event's creator. The
  creator is kept deliberately: otherwise naming a committee host would be a
  one-way door locking the author out of their own event.
- ⚠️ **RSVPing YOURSELF is never gated by any of this.** `set_event_attendance`
  (0035) is untouched. Hosts govern acting on OTHER people (`add_event_attendee`,
  0196) and changing the event.
- ⚠️⚠️ **THIS LOOSENED PERMISSIONS ON EVERY EXISTING EVENT.** Nothing had hosts
  when it shipped, so the "no hosts → any member" branch applied to all of them
  immediately: an event only its creator could edit became editable by any member.
  That is the requested behaviour and it matches the member-createable doctrine
  (0187) — but it changed existing rows, not just new ones. **Setting a host is
  what narrows it again.**
- ⚠️ **`can_delete_event` is a SEPARATE, narrower function** — the same rule minus
  the open fallback. Deleting an event destroys every RSVP on it and can't be
  undone; "any member, because nobody set a host" is fine for editing a location,
  not for erasing Labor Day weekend and 30 people's answers. A hostless event
  stays creator-and-admin-only to delete, exactly as before.
- ⚠️⚠️ **The four write RPCs that INLINE the old rule had to be recreated, or the
  feature would have half-worked silently.** 0190 added `can_manage_event()` for
  new callers and deliberately did NOT rewire `update_event` / `delete_event` /
  `sync_event_work_items` / `remove_work_item_from_event`, which each carry their
  own copy of "admin OR creator". Widening only the helper would have let a host
  email about an event and add attendees but **not edit it**. Each body was copied
  **verbatim from its current production definition** (0187 / 0188) with only the
  permission block swapped — the 0160 rule.
- ⚠️ **`event_id` is TEXT with no FK**, matching `event_attendance` (0035): Family
  Fest and the holiday weekends are synthesized in client code with string ids
  (`family-fest-2026`), and a uuid FK would make exactly the events the family
  cares most about the only ones that can't have a host. The price is manual
  cleanup — `delete_event` now clears `event_hosts` alongside `event_attendance`.
- ⚠️ **The client does NOT re-implement the rule.** Resolving it needs the
  viewer's committee memberships, which they lead, AND whether each committee has
  leads at all — three reads and a second copy of a four-branch predicate that
  would drift on the first change to either side. `my_event_permissions(ids[])`
  returns `{can_manage, can_delete}` per event in **one round-trip** for a whole
  calendar, running the same functions the write RPCs enforce (the
  `event_message_preview` doctrine, 0192). `event_hosts_for(ids[])` likewise
  returns hosts with names/emoji already joined.
  - **Pre-migration the seam degrades to the OLD rule**, not to "nothing is
    manageable" — otherwise an unmigrated database would strip Edit from the
    admins and creators who legitimately have it.
  - `useEventHosting(events, fallback)` ([`lib/eventHosts.ts`](lib/eventHosts.ts))
    is shared by every surface that opens an `EventSheet` with management
    affordances (`/events`, Home's `UpcomingEvents`) so they can't disagree about
    who may edit what.
- **Read RLS is members-only**, not public like `events` itself — a host row names
  a PERSON, so it follows the 0081 lockdown. A guest sees no host line rather than
  a partial one. Writes go only through `add_event_host` / `remove_event_host`
  (both gated on `can_manage_event`); ⚠️ removal re-checks it *before* deleting,
  since removing the last host WIDENS the event back to everybody.
- **UI:** hosts render as chips in [`EventSheet`](components/EventSheet.tsx) (a
  committee chip links to its page); [`EventHostEditor`](components/EventHostEditor.tsx)
  is the add/remove editor, shown to managers on real DB events.
  ⚠️ It lives in the SHEET, not `EventComposer`: a brand-new event has no id to
  attach a host row to, which would mean staging hosts and flushing them after the
  first save (the `flushPendingSlots` dance) for no real gain. Create, then hand
  it over. ⚠️ Committee options are filtered to real uuids — `fetchCommittees()`
  falls back to a seed whose `id` is the SLUG, which would fail the uuid cast.
- 📱 **No iOS parity yet** — web-only; shared schema/RPCs.

### Event chats — a room for the people going (migration 0216)

The Family Feed is where you post what everyone should see. Most talk about a
Work Weekend or a holiday weekend concerns only the dozen people who'll be
there, so it either bombards everyone's notifications or never happens. An event
now gets **its own chat**, created the moment the event is, listed in a dedicated
**Events** section of the Feed directly under the Family Feed — with a
deliberately **different border** (`ring-2 ring-accent/45`), so the nudge to use
it is visual, not a paragraph nobody reads.

- **Membership is resolved LIVE, never snapshotted** (`is_event_chat_member`):
  RSVP'd **going or maybe** (per Brian — a Maybe is often exactly the person who
  needs the detail that would settle it), the event's **creator**, or a named
  **host** (person, or committee via 0209's leads-else-members rule). Somebody
  who RSVPs three weeks later simply appears in the room and can read the
  **whole history** from their first visit; someone who switches to "Can't make
  it" drops out.
- ⚠️⚠️ **THERE IS NO APP-ADMIN OVERRIDE — the app's first genuinely admin-blind
  room, and that is the feature.** Per Brian: "you'd only ever see the event if
  you RSVPed that you were going, even for App Admins." This **differs from every
  other chat**: `is_committee_member` (0057) and `is_house_member` (0064) both
  return true for any `is_admin` profile. Do **not** "fix" the inconsistency by
  adding the usual `or is_admin` — it silently deletes the feature.
- ⚠️ **How moderation survives without that override**: an admin can read a
  message **only while it is held** (`status <> 'visible'`), so they see the item
  they must rule on and never the conversation around it. A member sees the
  room's visible messages; an author always sees their own. Chosen over a fully
  blind room, which would strand held messages nobody could ever approve.
- ⚠️ **Hosts are only ever EXPLICIT rows.** `can_manage_event` (0209) has a
  "no hosts named ⇒ any signed-in member may run it" fallback — fine for editing
  a location, catastrophic for room access, since it would put the entire family
  in every hostless event's chat. So the predicate is written from scratch rather
  than delegating to it, and it deliberately avoids `is_committee_member` (admin
  bypass) in favour of a direct `committee_roster` join.
- ⚠️ **Family with no app account can't be in a chat, even when marked going.** A
  manual add (0196) is a member (`user_id`), a rostered person with no account
  (`roster_id`), or an outside **guest** (`guest_name`). Only the first has
  anything to authenticate as; the other two keep getting the event **emails**
  (0190/0197), which is why that path exists. A roster person is picked up
  automatically the moment their account links, since membership reads
  `event_attendance.user_id` live. **Guests are excluded permanently, by design.**
- **Archiving is DERIVED, not swept.** A chat is read-only once its event ended
  more than **7 days** ago (the window for last-minute details), computed at read
  time — no cron, and no second column that can disagree with the first, which is
  exactly the failure mode 0215 had to fix. Archived rooms fold into the existing
  collapsed **"🗄️ Archived chats"** line at the foot of the Feed, alongside
  archived committee/role chats (0112) — one list, since "old chats I can still
  read" is a single idea to the reader. Read-only is enforced in the **insert
  policy**, not just the UI.
- **Admins can reopen one for 1 or 7 days** (`set_event_chat_reopened`) — the
  override expires by going stale too. ⚠️ It lives at **Admin → Event chats**
  (`/admin/event-chats`, [`AdminEventChats`](components/AdminEventChats.tsx)) and
  NOT in the Feed, because an admin who wasn't going never sees an event chat in
  their own Feed — there'd be nothing to tap. ⚠️ **Reopening grants no read
  access**; the screen says so, since "unarchive" naturally reads as "open it to
  me". `admin_archived_event_chats()` is SECURITY DEFINER for the same reason and
  returns **metadata only, never content**.
- **Only events going forward get rooms**, per Brian. An `after insert` trigger on
  `events` creates the row (⚠️ **a trigger, not an edit to `create_event`** — the
  0160 rule: recreating a big function to add one INSERT is how that incident
  happened; a trigger also catches every path that ever creates an event). An
  `after delete` trigger cleans up, since `event_id` is TEXT with no FK and
  nothing cascades. The backfill seeds only events that haven't finished yet.
  - ⚠️ **The two code-seeded events get nothing, and today that needs no special
    case**: `family-fest-2026` (ended 2026-08-01) and `up-north-4th-2026` (ended
    2026-07-05) are both already past, and neither has an `events` row at all
    (`RESORT_EVENTS`, `persisted: false`), so no trigger can fire and no SQL can
    read their dates. **This returns the moment Family Fest 2027's dates land in
    `lib/data.ts`** — a future seeded event needs either a chat created lazily on
    first open, or a deliberate decision to leave the fest to its committee rooms
    (it already has six).
- ⚠️ **"View as" shows the chat NAMES, never the contents.** Per Brian: View As is
  to cross-check a member's UI/UX, not to read their conversations. `my_event_chats()`
  keys on `auth.uid()` — during a preview it would return the **admin's own**
  rooms — and it carries `last_text`/`last_author`, which IS content. So preview
  mode uses **`preview_event_chats(p_user)`**: admin-gated, returning the room's
  identity, unread badge and mute state and **no last message, author or media**.
  Do not "improve" it with a preview line. The tap-through lands on a lock panel;
  RLS would deny the messages anyway, but a silently empty thread reads as a bug
  rather than a boundary.
  - ⚠️ It needs `_is_committee_lead_as` / `_is_committee_member_as` — parameterized
    twins of predicates that key on `auth.uid()` (still the calling admin inside a
    definer function). Two details in 0177's body are easy to get wrong and were
    both gotten wrong on a first pass: the committee-level **`committee_roster.is_lead`
    boolean** counts as lead too, and the role suffix pattern is `'% · Lead'`
    **with a space before the separator**. Keep them in step with 0177.
  - ⚠️ Committee/house rows still show a last-message preview in View As, and
    admins can read those rooms directly by design (the 0057/0064 bypass) — so
    suppressing it there would be cosmetic only. Left alone deliberately; raise
    it with Brian rather than half-fixing it.
- **The room** is [`EventChat`](components/EventChat.tsx) — deliberately **leaner
  than CommitteeChat/HouseChat rather than a third near-copy** (they're ~1,200
  lines each): text, photos/videos/files, replies, tapback reactions, @mentions,
  optimistic send, realtime. **No** chat polls, meeting bar, stickers or GIF
  search — an event room is a short-lived logistics thread, and a third clone is a
  maintenance liability. Lift them in if anyone asks.
  - ⚠️ The roster/@mention query embeds `profiles!event_attendance_user_id_fkey`
    **by name**: `event_attendance` has THREE FKs to `profiles` (0196), and an
    unnamed embed returns PGRST201 rather than data, so the roster silently comes
    back empty.
  - ⚠️ The attach button is a plain button beside a plain always-mounted
    `<input type="file">` — never behind a popup. See the installed-iOS-PWA
    incident under **Quick polls in chat**.
  - It DOES carry `thumbnail_url` through on insert, which committee/house chat
    still doesn't (noted as a gap under **Content safeguards**), and its media
    table includes `'file'` + `file_name` from the start rather than needing
    0074's after-the-fact widening.
- **Client seam** [`lib/eventChats.ts`](lib/eventChats.ts) — degrades to empty on
  a missing table/function so the Feed still renders pre-migration.
  `my_event_chats()` resolves the whole Events section in **one round-trip**
  (previews, unread, mute), and being the same predicate the policies use it
  cannot drift from what the member can open (the `event_message_preview`
  doctrine, 0192). ⚠️ `count(*)` arrives from PostgREST as a **string** — coerce
  it, or the unread badge concatenates instead of adding.
- ⚠️ **Event chats count in the Feed's "no house & no committee → Family Feed"
  fallthrough.** Plenty of family are in no committee and no house but do come to
  the work weekends; without this they'd be dropped into the bare Family Feed,
  hiding their Events section (and the Family Feed's own mute bell, 0214).
- ⚠️ **NOT `event_messages`** — that table is the "email everyone about this
  event" blasts (0190). Two very different things; the names are kept far apart
  on purpose.
- ⚠️⚠️ **SEEING a room and being IN it are two different things (migration
  [`0217`](supabase/migrations/0217_event_chat_rsvp_to_post.sql)).** 0216 used
  one predicate for both, so whoever created a Work Weekend could talk in its
  room without ever saying whether they were coming. Now:
  - **READ** — `is_event_chat_member` (all four arms, unchanged). An organizer
    can watch their own event's thread before deciding; per Brian, "you can
    still see it, I think that's fine."
  - **WRITE** — `can_post_in_event_chat`: RSVP'd **going or maybe**, full stop.
    No creator arm, no host arm, no admin arm. ⚠️ **Reactions are gated the
    same way** — an emoji from someone who hasn't answered still reads to the
    room as a participant. Media/mention inserts require `m.author_id =
    auth.uid()` on the parent, so they inherit the gate for free.
  - ⚠️ **Don't "simplify" these back into one predicate**: collapsing them
    either locks organizers out of their own event's room or lets them post
    without RSVPing. `my_event_chats()`/`preview_event_chats()` both return
    `can_post` so the client never re-derives the rule.
  - ⚠️⚠️ **The Events footnote is built from explicit `{"…"}` STRING EXPRESSIONS,
    not JSX text — don't "tidy" it back.** Interleaving bold `<span>`s with bare
    prose silently ate the space after each `</span>` and shipped
    "RSVP Going or **Maybe**and you're in the chat" / "Switch to **Can't
    make**and you're removed" to the live app. JSX trims whitespace around text
    nodes; a string expression it cannot touch. **This is the third time this
    exact bug has landed in this repo** (see the "MJT House**go**ing to a resort
    event" note under **Houses**, whose recorded fix was likewise "build it as
    one string") — the same treatment is applied to `AdminEventChats`' "It does
    **not** let you read it" line. Grep `'</span> [a-z]'` before shipping any new
    emphasis-inside-a-sentence.
  - **The prompt in a room you can't post in yet asks for GOING only**, even
    though Maybe also works — per Brian, no reason to advertise the Maybe route
    at the moment you're asking someone to commit. ⚠️ The **Feed footnote under
    the Events card states the full rule** (Going or Maybe gets you in, Can't
    make removes you). Two different wordings on purpose; the labels match
    `AttendanceControl`'s exactly.
- ⚠️⚠️ **NOTIFICATIONS GO TO RSVP'd PEOPLE ONLY — not to a hosting committee.**
  Per Brian: "people should NOT get notifications about the chat, even if
  they're in a committee that's hosting, if they haven't RSVPed." So
  `handleEventChatMessage` in **both** senders
  ([`push-sender.js`](media-server/push-sender.js) /
  [`apns-sender.js`](media-server/apns-sender.js)) resolves recipients from
  `event_attendance` (going/maybe) and **must not** use the room's READ
  predicate, which also admits creators and hosts. Reading a room uninvited is
  fine; being buzzed about it is not. Gated on the existing `push_types` **'chat'**
  category (so "chat push on" covers every room), minus the author, minus anyone
  muted via `event_chat_reads`, and it **skips held messages** (`status <>
  'visible'`) since those aren't visible in the room either. Keep all three —
  `can_post_in_event_chat` and the two handlers — in step.
  - ⚠️ **This is what makes the event-chat mute bell mean anything.** 0216
    shipped the bell before any per-message push existed, so for a while it
    muted nothing.
  - ⚠️ Guests and account-less roster people have a null `user_id` and fall out
    for free — they're reached by the event **email** (0190/0197) instead.
  - ⚠️ Needs a mini `git pull` + restart, like every sender change.
- **`/posts?event=<id>[&m=<msg>]` is the deep link** for both the push and the
  @mention notification. ⚠️ It goes through the **Feed**, never a standalone
  chat route — those fail outright in an installed PWA (see the warning under
  **Conventions**). `FeedView` handles it on a warm open (from the cached
  snapshot) *and* on a cold one (an effect that fires when the list lands,
  guarded on `active === "list"` so it can't yank someone out of a room they
  opened themselves); `bootEventId` also holds the loading gate so the list
  doesn't flash on the way in.
- **Moderation is wired** (migration
  [`0218`](supabase/migrations/0218_event_chat_moderation.sql)), closing the gap
  0216 shipped with — the `status` column and the admin-can-read-held RLS existed,
  but nothing ever SET that status and no admin surface could act on it.
  Entity type is **`'event_chat_message'`**.
  - ⚠️ **All FIVE functions were recreated from their CURRENT production bodies**
    — `moderate_content_text` (from 0160), `hold_chat_message_on_flagged_media`
    (0128), `hold_content_on_media_verdict` (0162), `moderation_queue` (0128),
    `set_content_status` (0128) — with the event-chat branch as the only change,
    verified by diffing each body against its source: **additions only, zero
    removed lines**. That is the 0160 rule, and worth repeating mechanically next
    time, since a recreate from the wrong copy is undetectable by Postgres.
  - ⚠️ **Holds and the queue had to ship together.** A held message drops out of
    the room; without the queue arm and the `set_content_status` branch it could
    never be approved or removed again, and an admin acting on one would have hit
    "Unknown content type".
  - ⚠️ Without the `moderate_content_text` branch, its `else` fallback would have
    filed these under `'comment'`, pointing the audit trail at `post_comments`
    rows that don't exist — silent corruption rather than a loud failure.
  - **How it coexists with an admin-blind room:** RLS admits an admin to a message
    only while `status <> 'visible'`, and `moderation_queue()` is SECURITY DEFINER
    so it reads the held text regardless. The queue row is labelled with the
    event's title — an admin learns which room it came from without being able to
    open that room. Net effect: they see the item they must rule on, never the
    conversation around it.
  - ⚠️ **`report_content` still accepts posts/comments only**, so the chat arms of
    the queue filter on `status = 'pending'` and never a report count. Members
    cannot report a chat message — pre-existing for committee/house chat too, and
    its own change if wanted.
- 📱 **No iOS parity yet** — web-only; shared schema/RPCs.

- **Not in v1 (clean follow-ups):** new-event notifications + pre-event reminders
  (reuse `_notify` / `notif_types` / the mini push-sender, like cabin notifs); the
  Google-Calendar ICS feed (see Backend seams); an in-app Activity notification
  alongside the event email above (email-only today — `send_broadcast_notification`
  is admin-only, so a member-created event's ping would need a new kind + push
  wiring).

## Calendar

`/calendar` (a Home tile beside Events, not a tab; [`CalendarView`](components/CalendarView.tsx), model in
[`lib/calendar.ts`](lib/calendar.ts)) puts three **layers** on one labeled month
grid plus a list for the month: **MLR events** (`useEvents`, incl. each Family
Fest year), **the viewer's own house** (`useHouseCalendar` stays + RSVP-derived
housemates) and **birthdays** (`profiles.birthday`). No migration, no data of its
own; every tap opens the existing `EventSheet` / `HouseStaySheet` / `MemberSheet`.

- **Tapping a day shows it inline under the month** (Apple Calendar style), not in
  a sheet: the day is highlighted, today is picked by default, and the add buttons
  pre-fill the picked date. Rows hold two bars so month + day fit one phone screen.
  The House calendar still uses a slide-up `DaySheet`; both render `DayDetails`.
- **Month / List switch** at the top. List is every upcoming item grouped by month
  (each birthday once, its next one; events as far out as they go), honours the same
  filters, and is never the default or remembered.
- **Filters** are chips; the choice is stored per member **on the device**
  (`mlr.calendar.hidden.<uid>`, outside `mlr.cache.*` so sign-out keeps it). It
  stores what's HIDDEN, so a new layer starts visible. "View as" never saves.
- Guests see MLR events only; the house chip hides for anyone not in a house.
- **Shared with the House calendar, don't re-derive:** `DayDetails` (exported from
  [`HouseCalendar`](components/HouseCalendar.tsx)), `useImpliedStays`
  ([`lib/hooks.ts`](lib/hooks.ts)) and the month-grid helpers. `birthdayInYear()`
  is also what Home's `BirthdaysCard` uses (Feb 29 → Feb 28 off leap years).
- Private activities, cabin bookings and meetings are not layers yet.
- 📱 **No iOS parity yet**; web only.

## Ask for Help

A member who's **at the resort** posts a short request for a hand (moving logs,
setting up, a ride, supplies, or the rare 🚨 Urgent); members who opted into
**Willing to Help** *and* are also at the resort right now get an in-app
notification + phone push, can tap **On my way** (the only response), and see open
requests in a shared **log** ([`/help-requests`](app/help-requests/page.tsx) →
[`HelpRequestsView`](components/HelpRequestsView.tsx)). The requester says how many
people they need; once that many are on the way the request reads **✅ Covered** and
everyone eligible is told (so others don't bother). Open to every signed-in member
(the [`WillingToHelpToggle`](components/WillingToHelpToggle.tsx) opt-in lives in
Profile) — it was originally gated behind a `profiles.beta_tester` role, dropped
in migration [`0100`](supabase/migrations/0100_remove_beta_tester.sql) along with
the Beta Tester concept entirely.

- **Schedule ahead for a future event (client-only, no migration).** Beyond
  "right now," you can post a request for an **upcoming event you're RSVP'd going
  to** — e.g. ask now for Labor Day weekend, and everyone attending it gets
  notified today so they can plan. [`AskForHelpSheet`](components/AskForHelpSheet.tsx)
  shows a **"When do you need help?"** selector (Right now · or an upcoming event)
  built from `HelpRequestsView`'s `goingFuture` (events with `startDate > today`
  the viewer is `effectiveStatus === "going"` to). Picking a future event routes
  targeting through `eventTargeting(event, today)` in
  [`lib/helpRequests.ts`](lib/helpRequests.ts) — `eligible = [event.id]`,
  `strict = []` (so it matches anyone going to it on ANY day, not just today) —
  and sets `needed_at` to the event's morning. **No server change was needed:**
  the existing `request_help` requester-gate and `_help_recipients` already key
  off `event_attendance` for whatever event ids they're handed, so a future event
  id reaches exactly that event's going-attendees, and the requester passes the
  gate by being one of them. This keeps help **event-gated** (you can only target
  an event you're going to → never random off-resort asks). The "notify everyone
  willing" escape hatch + the specific-time picker are hidden for a scheduled
  request (it's scoped to the event's crew and anchored to the event date); the
  0039 reminder cron then nudges signed-up helpers before the event.
- **Presence with no geolocation.** A PWA can't track location in the background,
  so "at the resort right now" is derived from data we already have: you're present
  if you're RSVP'd **going** to an event whose window **±2 days**
  (`EVENT_PRESENCE_GRACE_DAYS`, for early arrivals / lingering long weekends)
  includes today, **or** you have an **approved cabin stay** covering today. For
  day-RSVP events (Family Fest) on a real event day the per-day `days[today]` map is
  checked (a Mon–Wed attendee isn't pinged Thursday); on the ±2 grace shoulder days
  it falls back to "going at all" (lenient on purpose — better to over-ask than
  miss someone who's still around).
- **Targeting is client-snapshotted, server-resolved.** The client merges DB + seed
  events (Family Fest's dates live in code) to compute the live-event ids
  ([`helpTargeting`](lib/helpRequests.ts)) and passes them to `request_help`; the
  server resolves recipients via `_help_recipients` (willing + present + the
  `help_request` notif pref) and re-checks the **requester** is present. It *trusts*
  the client's event-window snapshot — recomputing server-side would mean moving
  seed-event dates into the DB. Possible hardening: persist seed event windows +
  re-derive in the RPC (see the 0037 header).
- **Data flow** mirrors the cabin + events features: a public(member)-read table
  written only via SECURITY DEFINER RPCs (`request_help` → `(id, notified)`,
  `respond_to_help`, `withdraw_help`, `set_help_status`), AFTER-INSERT triggers that
  fan out via `_notify` (so it rides the in-app feed + the mini's push-sender once
  `help_request`/`help_response` are in `notif_types`/`push_types`/`PUSHABLE_FEED_TYPES`),
  a realtime [`useHelpRequests`](lib/hooks.ts) hook, and the
  [`AskForHelpSheet`](components/AskForHelpSheet.tsx) form (type · what · **what to
  bring** · how many · where + optional one-tap GPS pin · optional time · "notify
  everyone willing" escape hatch). Fulfillment is **race-safe** (conditional
  `update … where fulfilled_at is null` + `FOUND`). **Data model:** migration
  [`0037`](supabase/migrations/0037_help_requests.sql) (`profiles.willing_to_help`,
  `help_requests`, `help_responses`, the RPCs/triggers, + `help_request`/`help_response`
  added to `notif_types`/`push_types`). An open-request cap (10) is the only
  anti-spam guard for now.
- **"What to bring" checklist** (migration [`0046`](supabase/migrations/0046_help_bring_items_and_urgent_broadcast.sql)):
  a request can carry an optional list of things to bring (e.g. "2 long tables, 6
  chairs, 3 coolers") in `help_request_items`. Each line is a checkbox in the log;
  a helper taps the ones they're bringing (`claim_help_item()`, race-safe, one
  bringer per item), and claiming an item also records an "on my way" response so
  it counts toward the head-count. Shown in [`HelpCard`](components/HelpRequestsView.tsx)
  with a "n/N covered" tally.
- **Admins bypass the requester presence gate** (migration [`0038`](supabase/migrations/0038_help_test_affordances.sql)) —
  they can post from anywhere to test/demo (recipient presence still applies, so
  use "Notify everyone willing" to reach people when off-season). The
  beta-tester-requester self-ping this migration originally added was removed
  along with the Beta Tester concept (migration 0100).
- **Urgent goes to EVERYONE** (migration [`0046`](supabase/migrations/0046_help_bring_items_and_urgent_broadcast.sql)).
  A request with `category = 'urgent'` is an emergency, so it bypasses the
  willing + present filter and alerts **every member app-wide** via a new
  `help_urgent` notification kind (default on, mutable in Profile → Notifications;
  `NotifPrefs`). `notif_on_help_request` branches: urgent fans `help_urgent` out to
  all profiles (gated only by their `help_urgent` pref); everything else still uses
  `_help_recipients` (willing + present). The "✅ covered" fan-out branches the same
  way. The mini's push-sender treats `help_urgent` as an **override push** — anyone
  whose phone push is on (non-empty `push_types`) gets buzzed regardless of their
  per-category picks (so it isn't gated on `push_types` membership like the other
  feed pushes).

## Family polls

A dead-simple voting tool for the questions the family actually argues about
(fest merch designs, meal choices, dates). Unlike events (admin-managed), **any
signed-in member can create a poll** — a question + 2-10 options; every member
gets exactly **one vote per poll** (the primary key on `poll_votes` enforces
it) and can change it any time while the poll is open. A poll closes when its
creator or an admin closes it, or when its optional `closes_on` date has passed
(open *through* that day).

- **Data model:** migration [`0084`](supabase/migrations/0084_polls.sql) —
  `polls` / `poll_options` / `poll_votes`, all **members-only reads**
  (`auth.uid() is not null` — the 0081 doctrine, not public: votes are member
  activity, no reason for a guest/scraper to see them). All writes go through
  SECURITY DEFINER RPCs: `create_poll(question, options[], closes_on)`,
  `cast_poll_vote(poll, option)`, `close_poll(poll)`, `delete_poll(poll)` —
  creator-or-admin gated where it matters, the same shape as events/attendance
  (0034/0035). Realtime-enabled.
- **Client:** [`lib/polls.ts`](lib/polls.ts) (`fetchPolls`, `createPoll`,
  `castVote`, `closePoll`, `deletePoll`) degrades to "no polls" on a missing
  table (42P01, pre-migration) or no Supabase config — never throws.
- **Surfaces:** [`/polls`](app/polls/page.tsx) →
  [`PollsView`](components/PollsView.tsx) (list + vote/results + close/delete
  for the creator or an admin) + [`PollComposer`](components/PollComposer.tsx)
  (question + options form). Home's [`ActivePollCard`](components/ActivePollCard.tsx)
  spotlights the newest open poll (see **Home delight cards**).

## Meeting scheduling (committee/house/family → Google Meet or a real Event)

A built-in Doodle/when2meet-style scheduler pinned to any **committee/house chat
room**, or — since migration 0122 — open to the **whole family** (see below), so
a group stops asking the group chat over and over. An **organizer** proposes
candidate time slots; every member marks **Yes / If-need-be / No** per slot; the
organizer sees live tallies + the best slot, picks the winning option, and either
captures a **Google Meet** link (posts a join-link message + notifies everyone)
or **creates a real Event** on the resort calendar from it (see **Family-wide
polls + creating an Event** below).

- **Who can propose:** app admins (any room) **and**, for a committee, a **Lead**
  of that committee/area (a `committee_roster` role ending in `· Lead`). Houses
  have no lead concept, so house meetings are **admin-only**. Enforced server-side
  by `can_organize_meeting(scope, committee_id, area, house_id)`; the UI asks the
  same RPC (`fetchCanOrganize`) so the button can't drift from the gate.
- **Data model:** migration [`0116`](supabase/migrations/0116_meetings.sql) —
  `meetings` (scope + committee_id/committee_slug/area **or** house_id, title,
  status `open|scheduled|cancelled`, chosen_slot_id, meet_url), `meeting_slots`
  (candidate times, like `poll_options`), and `meeting_availability`
  (**PK (slot_id, user_id)** — one Yes/If-need-be/No per member per slot, like
  `event_attendance`). All **members-only reads scoped to the room** via the
  existing `can_access_committee_area` (0063) / `is_house_member` (0064) gates; all
  writes through SECURITY DEFINER RPCs: `create_meeting` (fans out
  `meeting_proposed`), `set_my_availability(meeting, {slotId:status})` (bulk upsert
  of the caller's own rows), `finalize_meeting(meeting, slot, meet_url)`
  (organizer-or-admin — marks it scheduled, posts a chat message into the room,
  fans out `meeting_scheduled`), `cancel_meeting`, `delete_meeting`. Realtime on
  all three tables so tallies move live.
- **Client:** [`lib/meetings.ts`](lib/meetings.ts) mirrors `lib/polls.ts`
  (42P01/no-config degradation, never throws): `fetchMeetingsForRoom(scope)`
  computes per-slot buckets + best-slot client-side; `applyMyAvailability`
  optimistic transform; `createMeeting`/`setMyAvailability`/`finalizeMeeting`/
  `cancelMeeting`/`deleteMeeting`; `fetchCanOrganize`; and the **Google Meet**
  helpers `googleCalendarCreateUrl` + `looksLikeMeetLink`.
- **Two ways to create (a toggle in [`MeetingComposer`](components/MeetingComposer.tsx)).**
  **"Find a time"** = propose slots → vote (the default, above). **"Set a time
  now"** = one known time, no voting: `create_scheduled_meeting` (migration
  [`0119`](supabase/migrations/0119_create_scheduled_meeting.sql)) inserts the
  meeting + a single slot and immediately `perform`s `finalize_meeting`, so it
  lands `scheduled` with the exact same downstream behavior as picking a winning
  slot — posts the room message, fans out `meeting_scheduled`, and (with a Meet
  link) sends the confirmation email off the status→scheduled UPDATE. The
  composer's set-a-time mode has the same guided "Create Google Meet" button +
  paste field, or you can set the time and add the link later (via the response
  bar's "Add the Meet link"). No `meeting_proposed`/voting happens.
- **Google Meet is guided in-app, one paste (no OAuth).** Finalizing opens a
  step panel *inside the scheduler sheet*: a "Create Google Meet" button opens a
  **fully prefilled** Google Calendar event (chosen time/title/details already
  filled — the same "create externally, paste link back" convention as the admin
  "Create a Google Form" card, `app/admin/page.tsx`), the organizer taps "Add
  Google Meet" → Save, then pastes the link into a field right there. A "Set the
  meeting" with a blank link is allowed (lock the time now, add the link later).
- **Surfaces (two, split by frequency):** Scheduling a *new* meeting is rare but
  important, so it lives **out of the way in the room's ⋯ menu** — the
  `ChatMembersSheet` in [`FeedView`](components/FeedView.tsx) (the sheet that lists
  who's in the chat) grew a **"📅 Schedule a meeting"** button, shown only to
  organizers (`fetchCanOrganize` gate) and hosting
  [`MeetingComposer`](components/MeetingComposer.tsx). Houses previously had no ⋯
  header button — one was added for parity (`openHouseMembers`). *Creating needs no
  member ids* (just title + slots), so it lives fine in FeedView.
  [`MeetingSection`](components/MeetingSection.tsx) is now **only the active-meeting
  response bar**, pinned at the top of the chat body (via
  [`CommitteeChat`](components/CommitteeChat.tsx) live rooms only /
  [`HouseChat`](components/HouseChat.tsx), one line each) — it renders **nothing
  unless a meeting is live** (open, else upcoming scheduled), owns the room's
  meetings fetch + realtime + SWR cache `meetings.<uid>.<roomKey>` + the
  `?meeting=<id>` deep-link, and hosts
  [`MeetingSchedulerSheet`](components/MeetingSchedulerSheet.tsx) (availability +
  tallies + "who's free" + the guided finalize; needs the room roster's ids for
  name resolution, hence it stays in the chat body). A meeting created from the ⋯
  menu shows up in the bar on the next realtime tick — no cross-component wiring.
- **The same ⋯ menu also has an "✉️ Email members" button** — unlike scheduling,
  open to **anyone** viewing the room (no organizer gate: everyone here can
  already see everyone here). It hosts a `ChatEmailSheet` (also in `FeedView.tsx`)
  that reuses the People page's [`EmailMembersComposer`](components/EmailMembersComposer.tsx)
  (see **People** in the tabs table), pre-scoped instead of pool-picked: a
  committee's General channel emails `fetchCommitteeRecipients` for the whole
  roster (`lib/emailBlast.ts`); an area sub-channel (e.g. Family Fest's "Meals")
  client-filters that same roster down to the area's members, mirroring exactly
  who `openMembers()` lists in the roster sheet above it; a house channel calls
  `fetchHouseRecipients`. Composing/sending is unchanged — still a `mailto:`
  hand-off, nothing sent from the app.
- **Activity + push:** two notification kinds `meeting_proposed` (→ every room
  member: "mark when you're free") and `meeting_scheduled` (→ every room member:
  "meeting set", with the join link), fanned out by `_notify_meeting_room` over
  the same recipient predicate as the read gate. Default **on** in
  [`NotifPrefs`](components/NotifPrefs.tsx) (a "Meetings" section, not admin-gated).
  Both are in `PUSHABLE_FEED_TYPES` (push-sender.js + apns-sender.js) + a
  [`PushToggle`](components/PushToggle.tsx) row (off by default → opt in).
- **Two optional/automatic emails via the mac-mini
  [`alert-mailer.js`](media-server/alert-mailer.js)** — both the exact claim-a-row
  pattern as admin alerts. **PRINCIPLE: `profiles.email_alerts` gates ONLY the
  broadcast Alerts/Notifications email channel (`alert_recipients`, 0127). Every
  *transactional* email overrides it** — meeting proposal/confirmation and the cabin
  "message guests" note (migrations
  [`0132`](supabase/migrations/0132_meeting_email_all_members.sql) →
  [`0133`](supabase/migrations/0133_transactional_email_overrides.sql)); cabin
  approve/deny/edit/cancel already ignored it (they go to the single requester via
  `cabin_booking_notification`). So meeting emails reach **every room member with an
  email regardless of `email_alerts`** — verified members, invited-but-unverified
  "temp" accounts (`/admin/invite` creates `auth.users` + a `profiles` row via the
  `on_auth_user_created` trigger; the roster-link trigger stamps
  `committee_roster.linked_user_id` on email match), AND **account-less rostered
  people** (committee_roster / family_roster slots with an email but no account — the
  `UNION`s from 0123, which 0132 accidentally dropped and 0133 restored). Like all
  mini email/push, they need the mini running + restarted.
  - **Proposal email (opt-in, migration
    [`0117`](supabase/migrations/0117_meeting_proposal_email.sql)).** The composer
    has an **"Also email everyone a link to vote"** checkbox, **default OFF** — the
    organizer opts in per meeting. When set, `create_meeting`'s `p_email` stamps
    `meetings.notify_email`; the mailer's `handleMeeting` emails the room a
    heads-up with a button deep-linking into the voting UI (`notify_email` +
    `proposal_email_sent_at`, service-role `meeting_proposal_email(meeting)` RPC,
    excludes the organizer).
  - **Confirmation email (automatic, migration
    [`0118`](supabase/migrations/0118_meeting_confirmed_email.sql)).** When a
    meeting is finalized to a time **with a Meet link**, the mailer's
    `handleMeetingConfirmed` sends the whole group (INCLUDING the organizer) a
    polished email — what it's for, when (Central), and a big "Join the Google
    Meet" button. Always fires on confirmation (it's the payoff), claimed via
    `meetings.confirm_email_sent_at` and **gated on `meet_url`** so a linkless
    finalize waits until the link is added, then fires with it. Service-role
    `meeting_confirmed_email(meeting)` RPC. No change to `finalize_meeting` — the
    mailer watches a `meetings` UPDATE to `status='scheduled'`.
- 📱 **iOS parity is a planned follow-up** — the schema/RPCs are shared, so the
  native app can add the same scheduler against `meetings`/`meeting_slots`/
  `meeting_availability` without a backend change.

### Family-wide polls + creating an Event (migration 0122)

Two extensions on top of the above, for "which weekend can everyone make it for
the Work Weekend?" — a poll open to every signed-in member, whose winning slot
becomes a real row on the resort calendar rather than a Meet link.

- **A third scope, `'family'`** — `committee_id`/`house_id` both null. Reads are
  open to any signed-in member (RLS: `auth.uid() is not null`, same doctrine as
  the generic **Family polls**). Organizing one is **admin-only** — this falls
  straight out of `can_organize_meeting`'s existing "admin, unconditionally" check
  with zero code change to that function. Entry point:
  **Admin → `/events` → "📅 Propose dates"** (`app/events/page.tsx`, gated on
  `fetchCanOrganize({type:"family"})`) opens
  [`MeetingComposer`](components/MeetingComposer.tsx) with `scope={{type:"family"}}`;
  the active poll (any signed-in member can vote) is a card-surface
  [`MeetingSection`](components/MeetingSection.tsx) near the top of `/events`,
  mirroring how `CommitteeDetail` embeds one on a committee page.
- **Date-range slots.** `meeting_slots.ends_at` (nullable) — when set, a slot is
  a **date range** ("Fri Jul 25 – Sun Jul 27"), not a point-in-time call.
  `MeetingComposer` gets a **"Times" vs "Dates"** toggle (defaults to Dates for
  a family scope) that swaps each slot row's time picker for a second date
  picker. Existing call-style slots (`ends_at` null) are untouched.
- **A second finalize outcome: create an Event.** In
  [`MeetingSchedulerSheet`](components/MeetingSchedulerSheet.tsx), finalizing a
  slot now offers **"Schedule a call"** (the existing Meet-link flow, unchanged)
  or **"Create an event"** — title/kind/location, then
  `finalize_meeting_as_event(meeting, slot, kind, title, description, location)`
  inserts a row into `events` (`source = 'meeting'`, `source_meeting_id` back-link;
  `meetings.created_event_id` points the other way) and marks the meeting
  scheduled. Available regardless of scope — a committee/house meeting can
  finalize into an Event too, not just a family one.
- **RSVPs carry over — but UNCONFIRMED.** Every member who voted Yes/If-need-be
  on the winning slot gets an `event_attendance` row (`going`/`maybe`) with the
  new **`confirmed = false`** — carrying the poll vote over as a starting point,
  not a final answer. `set_event_attendance`'s upsert now stamps `confirmed = true`
  on any self-write, so **reconfirming is just tapping your existing Going/Maybe/
  Can't-make control again** — no new button to learn. `EventSheet`'s roster tags
  an unconfirmed name with a quiet "(hasn't confirmed)" — visible to whoever's
  planning, invisible clutter for everyone else.
- **The confirmation nudge reuses the existing reminder scheduler**, it isn't a
  separate system. `finalize_meeting_as_event` auto-queues one
  `scheduled_broadcasts` reminder 14 days before the event (skipped if that's
  already past) with a new payload flag, **`onlyUnconfirmed`** —
  `run_scheduled_broadcasts()` restricts (not excludes) that send to profiles
  with no attendance row or one with `confirmed = false` for the linked event.
  [`ReminderScheduler`](components/ReminderScheduler.tsx) exposes the same flag as
  an "Only remind people who haven't confirmed yet" checkbox (shown whenever it
  has an `eventId`), so an admin can retime, edit, or cancel the auto-queued one,
  or add their own, exactly like any other event reminder.

## The shared chat look (ChatKit)

[`components/ChatKit.tsx`](components/ChatKit.tsx) draws all three chat rooms
([`CommitteeChat`](components/CommitteeChat.tsx), [`HouseChat`](components/HouseChat.tsx),
[`EventChat`](components/EventChat.tsx)) in an iOS Messages style. The rooms keep
their own data, permissions and sending; **change how a chat looks or feels in
ChatKit, never in one room.**

- Bubbles run together per person with one tail and avatar per run; a centered time
  mark appears on a new day or after a 45-minute gap. Tap a bubble for its exact time.
- Press and hold (right-click on a computer) opens reactions + Reply / Copy / Edit /
  Delete. Swipe right to reply. Reactions sit on the bubble's corner; tap for who.
- `canRespond` / `canEdit` / `canDelete` on `ChatRow` are how a room says what's
  allowed (an event room passes `!archived && canPost`). RLS stays the real gate.
- `useStickToBottom` keeps a room at its newest message while photos load and the
  keyboard opens. The scroller's **first child must wrap everything in it**.
- The `+` is a plain button beside a plain always-mounted file input. Keep it so (see
  the installed-iOS-PWA incident below).
- [`LinkedText`](components/LinkedText.tsx) renders @mentions and tappable web links
  for chats, posts and comments. `Avatar`'s `tint` (pass a member id) colors initials.
  Tokens: `--color-bubble` (gray bubbles), `--color-mint` (your own reaction).
- `ChatHeader` owns the top inset (`--safe-top` + `--band-h`); don't pad the room's box as
  well. The installed iOS app paints `.ios-top-band` over the top 12px of the screen, so
  check any full-screen header with `--band-h: 12px`: a normal browser has it at 0.
- ⚠️ Hooks must stay above a room's early returns: both older rooms had a `useMemo`
  below them, which breaks React's hook order when a room goes from loading to open.

The Family Feed ([`PostsView`](components/PostsView.tsx)) has one slim sticky bar
(back, title, filter); `onBack` is passed only when it was opened from the list.

## Quick polls in chat (migration 0149)

An iMessage/Messenger-style poll any member can drop into a **committee or
house chat** (not the Main Feed, which isn't a chat room at all) — a
question, 2–10 options (single- or multi-select), an optional write-in
"Other", and a choice of **anonymous** (counts only) or **attributed**
(counts + little avatar icons of who picked what) results.

- **Entry point is "🗳️ Create a poll" in the room's ⋯ menu** — the
  `ChatMembersSheet` in [`FeedView`](components/FeedView.tsx), alongside
  "📅 Schedule a meeting" and "✉️ Email members", for the same reason meetings
  live there: it's a rare-but-important action, so it stays out of the composer.
  Open to **any room member** (the family-polls doctrine — no organizer gate,
  unlike scheduling). `FeedView` mounts [`ChatPollComposer`](components/ChatPollComposer.tsx)
  itself, reusing the room scope it already resolved for meetings (`MeetingScope`
  is a superset of `ChatPollScope` — just drop the `"family"` case), so nothing
  is drilled into the chat components; a poll created here appears inline in the
  timeline on the next realtime tick, exactly like a meeting shows up in its bar.
  The composer keeps **one clean `+` button** (attach) next to the textarea.
  The **standalone** `/committees/[slug]/chat` route has no ⋯ menu, so it keeps
  an in-composer 🗳️ button gated on `!embedded`.
  - ⚠️⚠️ **Incident: attaching a photo in chat was broken in the installed iOS
    PWA for as long as the `+` POPUP MENU existed. NEVER trigger a file input
    from inside a popup/menu/overlay — copy the Main Feed composer instead.**
    The `+` used to open a small `framer-motion` spring-in menu (Photo Library /
    Take Photo / Document / Poll), and the three file `<input>`s were
    `.click()`ed from inside it. In a **standalone iOS PWA** that never
    delivered the file: the native picker opened, you could select a photo and
    tap the checkmark, and **nothing arrived in the composer, with no error at
    all** — it read as "sending photos just doesn't work". Non-standalone Safari
    was fine, and so was the Main Feed's post composer
    ([`PostsView`](components/PostsView.tsx)), whose trigger button is plain and
    always-mounted.
    **Three attempts to keep the menu and fix it around the edges all failed
    on-device** (recorded so nobody retries them): (1) mounting the inputs
    unconditionally at the composer root, outside the menu, so nothing unmounted
    them mid-pick; (2) removing `setAttachMenuOpen(false)` from the tap so the
    menu only closed after the picker resolved (via `pickFiles` or the input's
    native `cancel`); (3) `sr-only` instead of `hidden`, on the theory a
    laid-out input receives the selection more reliably.
    **What was actually removed is the POPUP, not the `+`** — the glyph was
    never the problem, and it's still the button. Its `onClick` is now nothing
    but `fileRef.current?.click()`, with one plain
    `<input type="file" multiple className="hidden">` as its immediate sibling:
    no popup, no `framer-motion`, no `fixed inset-0` overlay, and nothing
    conditionally rendered anywhere in the path — i.e. `PostsView`'s shape
    exactly. The input is deliberately **unfiltered (no `accept`)**, so the one
    button covers all three of the menu's old file items: iOS's own action sheet
    offers "Photo Library / Take Photo or Video / Choose File", keeping camera
    and documents one tap away through the same native path the Main Feed relies
    on. `pendingFromFile` still classifies each pick as image/video/file by MIME,
    so nothing downstream changed. The one deliberate regression is losing the
    one-tap `capture="environment"` camera shortcut — iOS's "Take Photo or
    Video" in its own sheet replaces it.
    **Takeaway:** a file input and its trigger must both be plain,
    always-mounted siblings. If an action needs to live behind a menu or sheet,
    it must not be a file picker — move the *other* actions there instead (which
    is exactly where Poll went) and leave the picker as a direct button.
- **Data model:** `chat_polls` / `chat_poll_options` / `chat_poll_votes`,
  scoped and read-gated exactly like `meetings` (0116) —
  `can_access_committee_area()` (0063) / `is_house_member()` (0064). All
  writes go through `SECURITY DEFINER` RPCs: `create_chat_poll` (any room
  member — the family-polls doctrine, not the meeting-organizer one; refuses
  in an archived committee area), `set_chat_poll_votes` (full-replace of the
  caller's own votes in one call — handles single/multi/"Other" text),
  `close_chat_poll` / `delete_chat_poll` (creator or admin).
- **Anonymity is enforced in SQL, not trusted to the client.**
  `chat_poll_votes` gets **no select grant at all** — RLS is enabled with
  zero policies, so nobody (including the voter's own devtools) can read a
  raw vote row, the same "deny-all" doctrine as `content_embeddings` (0129).
  Live tallies instead come from denormalized `chat_poll_options.vote_count`
  / `chat_polls.respondent_count`, kept current by an insert/delete trigger —
  both safely readable + realtime-able. `fetch_chat_polls_for_room()` returns
  a room's polls with counts + the caller's OWN selections (safe — it's
  their own vote); `chat_poll_voters()` is the one place identity is ever
  revealed, and it returns nothing at all when `chat_polls.anonymous` is
  true — enforced server-side, called only when a poll's results sheet
  opens.
- **Renders INLINE in the message timeline, not a pinned bar.** A first cut
  pinned open polls in a top bar (mirroring `MeetingSection`) — too easy to
  miss, since it doesn't sit where anyone's actually looking. Instead,
  `CommitteeChat`/`HouseChat` merge `chat_polls` in with `messages` client-side
  into one `TimelineItem[]` (sorted by `ts`/`createdAt`, then run through the
  existing `groupByDay`), so a poll shows up exactly where it happened in the
  conversation, like a rich message — not attached to any one sender's
  bubble (it's a room-wide card, full width), interactive on the spot: tap an
  option to vote immediately, no sheet to open first.
- **Client:** [`lib/chatPolls.ts`](lib/chatPolls.ts) (mirrors
  `lib/meetings.ts`'s degrade-to-empty-on-missing-table idiom) exports
  **`useChatPolls(scope)`** — the realtime (`chat_polls` + `chat_poll_options`,
  not `chat_poll_votes`) + SWR-cached (`chatPolls.<uid>.<roomKey>`) hook both
  chat components call directly (mirrors how `useTypingChannel` is a shared
  hook, not a mounted component) — called unconditionally per the rules of
  hooks even before the room/committee id resolves; `scope` itself is null
  until then and the hook just no-ops. [`ChatPollComposer`](components/ChatPollComposer.tsx)
  is the creation sheet (mounted from the "+" menu, not `FeedView`'s
  `ChatMembersSheet`). [`ChatPollCard`](components/ChatPollCard.tsx) is the
  inline card itself — option rows reuse `PollsView.tsx`'s `PollCard`
  bar-fill visual, extended for multi-select and an inline "Other" text
  field, with a row of `Avatar`s per option (from `chat_poll_voters`, fetched
  once per card mount) when the poll isn't anonymous, plus Close/Delete for
  the creator or an admin right on the card.
- **Notifications:** one kind, `chat_poll_created` (mirrors
  `meeting_proposed`) — default on, off by default for phone push (opt in via
  `PushToggle`, same as meetings). No notification on vote/close, mirroring
  family polls.
- 📱 **No iOS parity yet** — web-only; shared schema/RPCs if the native app
  adds it later.

## Venmo QR codes on a member's contact card

`MemberSheet`'s Pay section can show a **QR code for a member's Venmo**, right
below their Venmo row — a collapsed **"Show QR code"** disclosure so it never
adds visual weight for the common case (tapping the button). It encodes the
**exact same** `venmo.com/<handle>?txn=pay` deep link the button already opens
(`lib/contact.ts` `payActions()` now also sets `qr` on the Venmo `Action`) — a
QR code is just a container for that URL/text, not a signed or
Venmo-issued token, so a self-generated code scanning to the same link behaves
identically to the one in Venmo's own app; the built-in Reed–Solomon error
correction (a property of the QR standard itself, not anything Venmo does) is
also why a slightly worn or imperfectly printed code still scans.
- **Generated on-device** via the `qrcode` npm package
  ([`components/PayQRCode.tsx`](components/PayQRCode.tsx),
  `QRCode.toDataURL()`) — no third-party QR API, so a handle/link is never
  sent off-device just to render a code.
- **Who it's paying is unambiguous** — the disclosure/card always renders
  directly under that person's own name + Venmo row (never a bare code with
  no context), labels it "Scan to pay **{name}** on Venmo", repeats the
  `@handle` below the image, and reminds the scanner that Venmo will show the
  name again before sending, to double-check it matches.

## Cabin stays

"Request a Cabin Stay" (`/request-stay`) — members request a room in one of
the resort's bookable **places to stay** (`cabins` — started as just Cabin 1 +
Red & White House, now an open-ended admin-managed roster, see **Places to
stay: kind + a per-place approver** below) for any date range, defaulting to
Family Fest week; admins (or that place's designated approver) approve/deny
from Admin → Cabin requests. Same shape as events/attendance: public-read
tables, all writes through SECURITY DEFINER RPCs. Data model: migration
[`0032`](supabase/migrations/0032_cabin_bookings.sql) (`cabins`,
`cabin_bookings`, `request_cabin_stay`/`review_cabin_stay`/`cancel_cabin_stay`/
`cabin_availability`). Client seam [`lib/cabins.ts`](lib/cabins.ts); surfaces
[`app/request-stay/page.tsx`](app/request-stay/page.tsx),
[`CabinRequestSheet`](components/CabinRequestSheet.tsx),
[`AdminCabinBookings`](components/AdminCabinBookings.tsx).

### Places to stay: kind + a per-place approver (migration 0114)

Admins can now **add new places** from Admin → Cabin requests → Places to
stay ([`AdminCabinDetails`](components/AdminCabinDetails.tsx), "＋ Add a
place") instead of the roster being fixed at the original two houses — e.g. a
family member's own house with spare bedrooms. Each place carries:

- **`kind`** (`'cabin' | 'house'`, default `'cabin'`) — a label only (a
  shared resort structure vs. someone's private house); no booking/capacity
  behavior differs by kind. Shown as a badge on the member-facing card
  (`CabinCard` in `app/request-stay/page.tsx`) when `kind = 'house'`.
- **Bedrooms + beds-per-bedroom** — unchanged, this is just the existing
  named-room model (`cabin_rooms`, migration 0092) an admin fills in via
  `CabinRoomsEditor`. "Extra beds outside bedrooms" (a fold-out couch,
  sleeping bags, etc.) reuses the existing informational `cabins.bed_count`
  (0089) rather than a new column — the label in `AdminCabinDetails` and the
  copy in `CabinRequestSheet` just switch to "extra beds" once the place has
  named bedrooms, since at that point `bed_count` no longer means "beds
  overall" (the room-based beds_total/beds_available from `cabin_availability`
  cover that).
- **`approver_user_id`** — null (the default) means "all app admins review
  this place's requests," unchanged from before. Set it to a specific member
  via the new `ApproverPicker`/`ApproverPickerSheet` in `AdminCabinDetails` to
  make **that one person** the reviewer instead — critically, they do **not**
  need to be an app admin (e.g. the owner of a private house that's bookable
  through the app but who otherwise has no admin access). A new
  `is_cabin_approver(cabin_id)` SQL helper (admin OR that specific person) is
  the widened gate on `review_cabin_stay`/`cancel_cabin_stay`/
  `admin_update_cabin_booking`/`set_booking_rooms` and on `cabin_bookings`'/
  `cabin_booking_rooms`' read RLS, so a non-admin approver can see and act on
  requests for their own place(s) only — nothing else in the app opens up for
  them. `notif_on_cabin_request` also notifies that approver (in addition to
  admins, if they aren't one already) so they actually learn a request came
  in; the mini's `push-sender.js` `handleCabinRequest` mirrors the same
  widened recipient list for the phone push.
- **Where a non-admin approver reviews requests** — `/admin/cabins` stays
  admin-only (unchanged `AdminGuard`), so a non-admin approver instead sees a
  self-hiding **"Requests to approve"** section right on `/request-stay`
  itself (`app/request-stay/page.tsx` mounts `AdminCabinBookings` for
  non-admins; the component now computes its own `canManage` — app admin OR
  approver of at least one place, via `fetchMyApproverCabinIds()` — instead of
  gating on `isAdmin` alone, and renders nothing for anyone else). An app
  admin still only sees the queue at Admin → Cabin requests (all places, not
  just ones they're the named approver for).
- `create_cabin()` (admin-only RPC, mirrors `create_committee`'s auto-slug
  pattern) is the one write path for adding a place — client seam
  `createCabin()` in `lib/cabins.ts`.
- **`request_cabin_stay()` overload cleanup (migration 0115).** Migrations
  0092 and 0108 had each independently grown a 7-arg version of this function
  (ending in `p_room_ids uuid[]` vs. `p_notify boolean`, respectively) —
  0108 only dropped the older 6-arg signature, not 0092's, so both 7-arg
  overloads silently coexisted. Since the client always sends `p_room_ids`
  and never `p_notify`, every call resolved to 0092's overload — meaning any
  `request_notify = false` intent had never actually taken effect (that
  overload's INSERT doesn't mention the column, so it always fell back to the
  column default of `true`). 0115 merges both feature sets into one canonical
  8-arg function and drops the two superseded 7-arg ones; no client change
  was needed since the existing call now just resolves unambiguously.

### Message the guests staying at a place (migration 0120)

Whoever runs a bookable place — its designated **approver**, or an app admin
(the same `is_cabin_approver(cabin)` gate from 0114) — can send a note to
**everyone currently or soon staying there** ("water's off this weekend", "gate
code changed"). Recipients are the **distinct members with an approved booking
whose stay hasn't ended** (`check_out >= today`). Surfaced as a **"📣 Message
guests"** button at the top of [`AdminCabinBookings`](components/AdminCabinBookings.tsx)
(so both admins at `/admin/cabins` and non-admin approvers on `/request-stay`
get it) → [`CabinMessageSheet`](components/CabinMessageSheet.tsx) (pick the place —
auto-selected if you run only one — subject + body + an optional "Also email
them"). Client seam `sendCabinMessage()` / `fetchManageableCabins()` in
[`lib/cabins.ts`](lib/cabins.ts).

- **Data model:** `cabin_messages` (log row: cabin, sender, subject, body,
  `notify_email` + claimed `email_sent_at`), members-only read for the place's
  approver. `send_cabin_message(cabin, subject, body, email)` RPC — approver/
  admin gated — inserts the row and fans out a new **`cabin_message`**
  notification kind (default on, deep-links `/request-stay`) to the guests via
  `_notify` (so it honors each member's pref + skips the sender), returning the
  recipient count. It's a `PushType` (in `DEFAULT_PUSH_TYPES` + `PushToggle` +
  both mini senders' `PUSHABLE_FEED_TYPES`) so it also rides a phone push.
- **Optional email:** the mailer's `handleCabinMessage` (claim-a-row like the
  rest) uses the service-role `cabin_message_recipients(message)` RPC (approved
  not-yet-ended guests with `email_alerts` on, minus the sender) and BCCs them.
  Needs the mini restarted, like all mini email/push.

- **Admin-editable cabin details** (migration
  [`0089`](supabase/migrations/0089_cabin_editable_details.sql)): name, room
  count, an overall `bed_count`, a free-form `notes` line shown to members
  (e.g. "water not hooked up yet"), and an `active` toggle to pull a cabin out
  of the bookable list without losing its booking history. Edited via
  [`AdminCabinDetails`](components/AdminCabinDetails.tsx) (Admin → Cabin
  requests → Cabins).
- **Admin books on behalf of a member** (migration
  [`0087`](supabase/migrations/0087_cabin_booking_for_member.sql)) — for family
  who don't use the app themselves. `request_cabin_stay` takes an optional
  admin-only `p_for_user`; the booking lands under that member's id with
  `booked_by` stamped to the admin, shown in the admin queue as "booked by
  {admin}". The `/request-stay` "Booking for" picker (admin-only) sets this,
  and the request auto-approves right after creation (`reviewStay`) instead of
  sitting in the pending queue for the same admin to approve a second time.
- **Named rooms/areas within a cabin** (migration
  [`0092`](supabase/migrations/0092_cabin_rooms.sql); room `description` added
  in [`0094`](supabase/migrations/0094_cabin_room_description.sql)) — a cabin
  can be broken into specific, pickable rooms (`cabin_rooms`: name, `beds`, a
  free-form `description` shown to members in the picker e.g. "small room, no
  closet", `active`) instead of a bare room count, e.g. Red & White House's
  "Upstairs South Room", "Upstairs East Room", "Upstairs Open Area",
  "Downstairs Near Bathroom", "Downstairs Near Stairs" (seeded closed). **A
  cabin with zero `cabin_rooms` rows keeps the original plain-room-count flow
  untouched** — this is additive, not a replacement. Once a cabin has rooms:
  - Booking requires picking specific room(s) — one room per bed needed — via
    the shared [`CabinRoomPicker`](components/CabinRoomPicker.tsx) (used in
    both `CabinRequestSheet` and the admin's edit sheet), backed
    by `cabin_room_availability(cabin, check_in, check_out)` and
    `cabin_booking_rooms` (which room(s) a booking reserves — a booking can
    reserve more than one).
  - `review_cabin_stay`'s capacity check branches: a booking with rooms
    attached is checked per-room against other approved bookings of the same
    room; one with none (legacy, or a cabin with no rooms) keeps the original
    cabin-wide `room_count` math.
  - `cabin_availability`'s "X of Y rooms left" derives Y/X from the active
    `cabin_rooms` count/per-room overlap instead of the manually-set
    `room_count` field, so the two can't drift out of sync once rooms exist.
  - **Toggling a room (or a whole cabin) closed only blocks NEW picks** —
    `cabin_room_availability`/`request_cabin_stay`/`set_booking_rooms` all gate
    on `active`, but none of them touch `cabin_booking_rooms` rows already tied
    to existing reservations, so a room/cabin can be closed to future bookings
    without disturbing anyone already booked into it.
  - **`set_booking_rooms(booking, room_ids)`** is a standalone admin-only RPC
    to (re)assign rooms on **any** existing booking, any time — not just at
    creation. This is how reservations made before rooms existed get their
    room assignments filled in by hand, via "Edit" on each row in
    [`AdminCabinBookings`](components/AdminCabinBookings.tsx) →
    [`EditBookingSheet`](components/EditBookingSheet.tsx). Room CRUD itself
    (add/rename/set beds/description/open-close/delete) is inline in
    [`AdminCabinDetails`](components/AdminCabinDetails.tsx)'s edit sheet.
  - **`admin_update_cabin_booking(booking, check_in, check_out, guests, notes)`**
    (migration [`0095`](supabase/migrations/0095_admin_edit_booking.sql)) is the
    matching admin-only RPC for the request's other fields — dates, guest
    count, and notes — for corrections after the fact (e.g. "2 beds" → "1
    bed"). Works on a pending or already-approved booking; the capacity guard
    still runs at `review_cabin_stay()` time, not here. `EditBookingSheet`
    calls this alongside `set_booking_rooms` so the whole request — dates,
    headcount, notes, and room picks — is editable in one sheet.

- **Room pick is optional; decision + edit emails are opt-in per action**
  (migrations [`0104`](supabase/migrations/0104_cabin_review_email_toggle.sql)–
  [`0107`](supabase/migrations/0107_cabin_notification_room_status.sql)) —
  for booking (incl. on behalf of someone who doesn't use the app),
  [`CabinRequestSheet`](components/CabinRequestSheet.tsx) has a **"Not sure
  yet"** checkbox that skips the room pick entirely instead of forcing one; a
  request/booking can sit with zero rooms attached indefinitely.
  - **`review_cabin_stay`** grew `p_notify` (default true): unchecking "Email
    them a confirmation" in [`AdminCabinBookings`](components/AdminCabinBookings.tsx)
    (or the `forUser` auto-approve flow in `CabinRequestSheet`) pre-stamps
    `decision_email_sent_at` at review time, which "claims" the row the same
    way the mini's alert-mailer does — so it silently skips the send. No new
    column needed.
  - **`admin_update_cabin_booking`** grew `p_notify` (default **false** — most
    edits are small corrections that don't warrant a new email): checking
    "Email them about this update" in `EditBookingSheet` stamps
    `edit_notify_requested_at`; the mailer claims by advancing the sibling
    `edit_email_sent_at` column to match, so each edit can independently
    trigger (or skip) its own notice.
  - **`request_cabin_stay`** grew `p_notify` (default true, migration
    [`0108`](supabase/migrations/0108_cabin_request_notify_toggle.sql)) —
    stamped onto a new `request_notify` column (unlike the claim-a-row tricks
    above, `notif_on_cabin_request` fires synchronously in the same INSERT, so
    there's no later row to claim). When false, admins get **no** in-app
    notification and **no** phone push for that request — `push-sender.js`'s
    `handleCabinRequest` checks the same column. No UI wired to this yet
    (there's no "don't notify admins" checkbox in `CabinRequestSheet`); it's a
    plumbing-only escape hatch for testing the booking flow (e.g. a real SQL/
    RPC test booking) without spamming every admin.
  - **Cancellation email** (migration
    [`0109`](supabase/migrations/0109_cabin_cancel_notify.sql)) —
    `cancel_cabin_stay` grew `p_notify` (default true) + `cancelled_by`/
    `cancel_email_sent_at` columns, same claim-a-row shape as the decision/edit
    emails: cancelling pre-stamps `cancel_email_sent_at` (skipping the mailer)
    whenever the **requester cancels their own** booking or `p_notify` is
    false — an admin cancelling someone else's stay is the only case that
    leaves it null for the mailer's new `handleCabinCancel` to pick up.
    `cancelStay()` in [`lib/cabins.ts`](lib/cabins.ts) takes an optional
    `notify` (default true); no UI checkbox wired yet (both call sites —
    `AdminCabinBookings`, `request-stay`'s `BookingRow` — just use the
    default).
  - **Mailer reliability.** The mini's Supabase Realtime channel can silently
    drop (`CHANNEL_ERROR`/`TIMED_OUT`) with no built-in recovery, which
    previously meant a decision/edit/cancel could sit unsent until someone
    noticed and restarted the mini. `alert-mailer.js` now (1) resubscribes
    5s after a dropped channel instead of staying dead, and (2) re-runs its
    startup sweep (alerts + cabin decisions/edits/cancellations) on a
    recurring 3-minute timer, not just once at boot — so a missed realtime
    event self-heals within a few minutes either way.
  - **Self-service room pick.** `set_booking_rooms` was admin-only; it now
    also allows the booking's own requester (`user_id = auth.uid()`), so
    someone booked without a room (by themselves or by an admin on their
    behalf) can come back to **Cabin Bookings → Your requests** and pick
    their own room once they know, via the new
    [`PickMyRoomSheet`](components/PickMyRoomSheet.tsx) (`app/request-stay/page.tsx`'s
    `BookingRow` shows a "Choose your room" affordance whenever the booking
    has no room and its cabin uses named rooms). Picking a room blocks it off
    from other bookings the same way the admin flow does — same RPC, same
    overlap check.
  - **`cabin_booking_notification`** (the mini's service-role-only info
    fetcher) now also returns `room_names` + `cabin_has_rooms`, so the
    approval-confirmation and edit-notice emails can nudge an unassigned
    requester: "No room picked yet — open the app… and tap Choose your room."
  - **An unassigned approved booking still counts against availability**
    (migration [`0108`](supabase/migrations/0108_cabin_availability_unassigned_bookings.sql)) —
    `cabin_availability()`'s room-based branch previously only subtracted
    rooms reserved via `cabin_booking_rooms`, so an approved "Not sure yet"
    booking was invisible to the "X of Y rooms left" card (a cabin could
    read 4/4 free with a real guest already coming). It now also subtracts
    one slot per approved, room-less booking overlapping the range —
    mirroring the cabin-wide capacity math `review_cabin_stay()` already
    used for a room-less booking's own approval check.

## Content safeguards (feed moderation)

Layered safeguards on the social surfaces (Posts + comments, **committee/house
chat**, and uploaded media) so sensitive/inappropriate/illegal content doesn't
sit in front of the family. Full writeup in
[`docs/content-moderation.md`](docs/content-moderation.md). Posts stay
**post-moderated** (still go live instantly) but anything a filter trips is
**held for admin review** — a `status` of `visible | pending | hidden` on
`posts`/`post_comments` **and `committee_messages`/`house_messages` (migration
[`0128`](supabase/migrations/0128_chat_moderation.sql))**; RLS only returns
non-`visible` rows to the author + admins, so held/removed content drops out of
the feed/room without being destroyed. **Live now (Tiers 0+1+2):**
- **Tier 0 (deterministic):** the mini's `/upload` sniffs **magic bytes** and
  rejects anything that isn't really an image/video ([`media-server/server.js`](media-server/server.js)
  `sniffMediaKind`); text length caps + an admin-managed **blocklist** auto-hold
  matching captions/comments (a Postgres trigger — the always-on "language" floor,
  no mini needed); client pre-checks in [`lib/moderation.ts`](lib/moderation.ts).
- **Tier 1 (human):** members **Report** posts/comments
  ([`ReportButton`](components/ReportButton.tsx) → `report_content` RPC); ≥2
  distinct reports auto-hold an item; admins work a review queue
  ([`AdminModeration`](components/AdminModeration.tsx) in Profile → Admin →
  Content review) with Approve/Remove (`set_content_status`). Members can't change
  their own item's status (a `BEFORE UPDATE` guard), so editing can't un-hide.
  Every action is audited in `content_moderation_events`.
- **Tier 2 (AI, on the mini — LIVE):** every uploaded photo/video is graded by
  Apple's models through the mini's local `fm serve`
  ([`media-server/moderation.js`](media-server/moderation.js)) — **Private Cloud
  Compute preferred** (it works via the Login-Item `fm serve`, no entitlement),
  on-device fallback. It grades a **downscaled copy** (walks 1024→768→512, drops
  a rung on a 413) and **retries** transient PCC/fm-serve blips before failing
  open, so checks actually run; anything that couldn't be checked during an
  outage is re-queued and re-checked once the model is back
  ([`media-server/moderation-backfill.js`](media-server/moderation-backfill.js)).
  A flagged verdict is written to `media_moderation` (keyed by the media URL); a
  trigger then holds the parent **post** (0043), **chat message/comment/work
  item** (0128), or **drop-box item** (0171).
  **Every category is now optimistic (perf pass, media-server/server.js's
  `/upload`)** — this used to moderate posts/work/drop-box media INLINE
  (blocking the upload response on the full `fm serve` round-trip) and only
  chat was fire-and-forget; ALL categories now respond immediately and
  moderate in the BACKGROUND, so a flagged verdict *retroactively* holds the
  already-posted content a few seconds later (the same media_moderation
  trigger, 0128/0171) instead of the uploader waiting on it. A model-
  unavailable fail-open is re-queued for every category now too (
  [`media-server/moderation-backfill.js`](media-server/moderation-backfill.js)) —
  drop boxes used to skip the re-check on the theory that a slow inline check
  was the whole point of allowing it through; that tradeoff is gone now that
  nothing is inline. Chat text also rides the deterministic blocklist floor. A
  dedicated `SensitiveContentAnalysis` nudity/CSAM signal is still a possible
  future add (see the doc) — **no third-party CSAM API exists**.
  - **Video transcoding is also off the request path** now
    ([`media-server/transcode.js`](media-server/transcode.js)'s `maybeTranscode`
    gained a `deleteOriginal` option) — the upload response carries the
    ORIGINAL file's url immediately (photos and videos alike return near-
    instantly), and `ffmpeg` re-encodes in the background. A same-extension
    re-encode (already `uuid.mp4`) swaps in place atomically, so the url never
    changes. A cross-extension transcode (`.mov` → `.mp4`) keeps the original
    file — and its url fully playable — until every `*_media` row referencing
    it has been repointed at the new url (`swapMediaStoragePath`, a best-effort
    `PATCH` across all six `_media` tables keyed by `storage_path`), only then
    deleting the original. So a viewer never sees a broken link; for a short
    window after upload they just see the original (larger, possibly-HEVC)
    file until the swap lands.
  - **Every upload also gets a small preview thumbnail**
    ([`media-server/thumbnail.js`](media-server/thumbnail.js) — sharp resize
    for photos, one ffmpeg frame grab for videos, ~400px, generated inline
    since it's fast) stored alongside the original under the same `/f` tree
    and returned as `thumbnailUrl` in the `/upload` response.
    - ⚠️ **Generated INLINE at upload means it covers only NEW uploads** — at
      the time [`thumbnail-backfill.js`](media-server/thumbnail-backfill.js)
      was added, **every** row in every `*_media` table still had
      `thumbnail_url = null` (0/48 album items, 0/45 post media), so grids were
      universally falling back to the full-res file. The sweep generates the
      missing previews from the files already on disk, across the four tables
      whose UI actually reads the column, and only ever fills a NULL. Same
      lesson as the `captured_at` sweep below: *an enrichment that only runs at
      upload time silently covers none of the content already there.*
    - **A video's poster frame is seeked, not frame 0.** Real phone video
      routinely opens on a black or half-exposed frame while the camera
      settles, so grabbing frame 0 gave a whole album of black tiles.
      `makeVideoThumb` probes the duration and grabs ~10% in (capped at 3s,
      always kept inside the clip), falling back to frame 0 if that seek yields
      nothing — a seek past the last keyframe can produce an empty file
      *without* erroring, so the output is size-checked rather than trusted.
    - **A video tile still needs a ▶ badge** (the Drop Box grid's `Thumb`):
      with a poster frame it's otherwise indistinguishable from a photo, and
      without one it's a black box. `MediaGrid`/`PostsView` don't need it —
      they render videos with native `controls`, which carries its own
      affordance. Every `*_media`
    table has a nullable `thumbnail_url` column (migration
    [`0173`](supabase/migrations/0173_media_thumbnail_url.sql)) — grids/albums
    ([`MediaGrid`](components/MediaGrid.tsx), the Drop Box `Thumb()` in
    [`DropBoxes.tsx`](components/DropBoxes.tsx), PostsView's own inline
    carousel) render this instead of the full-res file, only loading the full
    file once someone taps through to the Lightbox/carousel — this is what
    makes scrolling a big album fast. `lib/media.ts`'s `uploadToMini()` now
    returns `{ url, thumbnailUrl, type, path }` instead of a bare url string;
    every caller threads `thumbnailUrl` through to its `*_media` insert
    (`post_media`/`post_comment_media`/`work_item_media` direct inserts,
    `add_work_item_media`/`add_drop_box_media` RPCs widened with a trailing
    `p_thumbnail_url` param). **Not yet wired for chat bubbles**
    (`committee_message_media`/`house_message_media` have the column, but
    `CommitteeChat`/`HouseChat` don't pass a thumbnail through yet or render
    one) — a chat bubble's media is small/inline already, so this was lower
    priority than Feed/Drop Box; a clean follow-up.

⚠️ **Wording is judged IN CONTEXT by Apple Intelligence — the keyword blocklist is
RETIRED (migration [`0222`](supabase/migrations/0222_ai_text_moderation_no_blocklist.sql)).**
A Feed post about dead mice on the sticky traps ("…the death and decay of 100 mice")
was held for ~5h by the AI text screen, and Brian asked that nothing be blocked on
keywords without context. So: `moderate_content_text()` no longer holds on a
`moderation_blocklist` match (it keeps the length cap + the member status pin; the
table and its ~400 rows are left in place, unread), and Admin → Content review no
longer shows a "Blocked words" editor. Every post, comment and committee/house/event
chat message is now read by
[`media-server/text-moderation-watcher.js`](media-server/text-moderation-watcher.js)
(realtime INSERT/UPDATE + a 10-min sweep of the last 48h) using the same
`moderateText()` the post composer's pre-check uses — before this, comments and chat
had ONLY the word list. Flagged → service-role `ai_hold_content()` holds it and logs
the model's category + reason, which `moderation_queue()` now returns in `reasons`.
- It is **post-moderation** for comments/chat, like photos: visible for the seconds
  the check takes (no send latency). New Feed posts keep the blocking pre-check so a
  flagged post never fans out its `new_post` notification.
- ⚠️ `ai_text_checks` stores the hash of the text each item was judged on. That is
  what stops an admin's **Approve** (an UPDATE) from being re-held on the next
  realtime event — don't drop it. An edit changes the hash and is re-judged.
- Fail-open: if the model is unreachable nothing is recorded and the sweep retries.
  `TEXT_MODERATION=off` in the mini's `.env` disables just this watcher.
- The model's instructions (`TEXT_PROMPT` in `moderation.js`) tell it this is a
  fishing/hunting lake resort — pests, traps, dead animals, hunting, illness and
  funerals are ordinary; threats count only when aimed at a person.

**The full-screen photo viewer swipes between a group's photos**
([`Lightbox`](components/Lightbox.tsx)). Opening a photo used to be a
dead-end — one photo, and you had to close and reopen to see the next one on
the same post. It now takes an optional **`photos`** prop (every photo url in
that group, in display order) and, when there's more than one, renders a
scroll-snap **swipe carousel** starting on the tapped photo, with a `n / total`
counter, edge arrows + ←/→ on desktop, and Escape/tap-the-backdrop to close.
Same mechanism as the Drop Box's own `FolderCarousel`
([`DropBoxes.tsx`](components/DropBoxes.tsx)), which predates it and is
unchanged. With one photo (or no `photos` passed) it renders exactly as before,
`pop-panel` animation and all — so the prop is purely additive.
- Wired on **all four** surfaces that mount a Lightbox: the Feed's posts AND
  its comment attachments ([`PostsView`](components/PostsView.tsx)), the shared
  [`MediaGrid`](components/MediaGrid.tsx) (work items), and both chat rooms
  ([`CommitteeChat`](components/CommitteeChat.tsx) /
  [`HouseChat`](components/HouseChat.tsx) — a multi-photo message swipes too).
  Each holds `{ url, photos }` in its lightbox state instead of a bare url
  string, and still keys the Lightbox by `url` so tapping straight from one
  group to another remounts cleanly.
- The group comes from **`photoUrls(media)`** in [`lib/media.ts`](lib/media.ts)
  — deliberately `type === "image"`, not `!== "video"`: chat media also carries
  `file`/`gif`/`sticker` kinds, and only real photos belong in a photo
  carousel. A video in a post is skipped entirely (it plays inline in the grid
  and would render as a broken `<img>` in the viewer), so swiping moves photo →
  photo past it.
- Two details worth keeping: the carousel deliberately does **not** use
  `pop-panel` (it animates a transform, which fights the scroller's initial
  `scrollLeft` positioning — the scrim fade carries the open instead), and
  tap-to-dismiss is guarded by a <10px pointer-movement check, since a
  scroll-snap swipe can still fire a `click` and would otherwise close the
  viewer mid-swipe.

Data model: migrations [`0040`](supabase/migrations/0040_content_moderation.sql)
(`status` columns + status-aware RLS, `moderation_blocklist`, `content_reports`,
`content_moderation_events`, the `moderate_content_text`/`apply_content_report`
triggers, and the `report_content`/`set_content_status`/`moderation_queue` RPCs),
[`0043`](supabase/migrations/0043_media_moderation.sql) (`media_moderation` +
the post-media hold trigger), and [`0128`](supabase/migrations/0128_chat_moderation.sql)
(chat `status` + read RLS + the media_moderation retroactive-hold trigger +
extending the queue/blocklist/set-status to chat; also fixes a latent post bug
where the member-edit status pin reverted the automated holds).

⚠️ **Incident: 0128 silently regressed whole-word blocklist matching (fixed by
[`0160`](supabase/migrations/0160_restore_blocklist_whole_word.sql)).**
[`0044`](supabase/migrations/0044_blocklist_whole_word.sql) had fixed
`moderate_content_text()` to match single-word blocklist terms as **whole
words**, not substrings — otherwise a public profanity seed list
(`media-server/seed-blocklist.js`) over-flags ordinary fishing-resort words
that merely *contain* a blocked fragment ("bass"/"class"/"glass"/"assist"
all contain "ass", "hello"/"shell" contain "hell", etc). 0128 recreated the
same function (to extend it to committee/house chat) directly off the
**original 0040 version**, not 0044 — silently reintroducing plain substring
matching (`ilike '%pattern%'`). Live impact: one post got auto-held as a
false positive, and — since it's the same regressed matcher, not something
specific to that post — every post/comment/chat message containing an
ordinary word with a blocked fragment inside it kept getting silently
auto-held afterward, for everyone, with the composer's success toast still
claiming "Posted — everyone can see it now" (see the `PostsView.tsx` fix
below), so it looked like posting itself had broken rather than one specific
row being held. 0160 re-recreates `moderate_content_text()` with 0128's
structure (chat branches + the `mlr.mod_bypass` GUC) but restores 0044's
tokenized whole-word matching. **Takeaway for future edits to this
function:** always `create or replace` it starting from the CURRENT
production definition (or diff against the previous migration that touched
it), never from an older migration's copy-pasted body — Postgres has no way
to detect that a "recreate" silently dropped an unrelated prior fix.
[`PostsView.tsx`](components/PostsView.tsx)'s post composer was also fixed to
stop always showing "Posted — everyone can see it now ✓" — it now re-reads
the created row's actual `status` and shows a "held for admin review" message
when the trigger auto-holds it, so a future legitimate (or erroneous) hold is
immediately visible to the poster instead of looking like silent failure.

## Conversation search (semantic, on-device)

A search box at the **top of the Feed conversation list**, under the title, ([`FeedView`](components/FeedView.tsx))
lets a member **search every conversation they can see — by meaning, not exact
words** ("the plumbing problem upstairs" finds "leak in the second-floor
bathroom"). It spans the resort **Family Feed** (posts + comments), their
**committee/area chats**, and their **house chat**, and each result taps through
to the source message (reusing the existing `?c/&area/&m`, `?house/&m`, `?post`
deep-links, so the room scrolls to + flashes the message like an Activity
deep-link).

**The RLS guarantee.** Content is embedded **once** into a single **locked**
table (`content_embeddings`, migration [`0129`](supabase/migrations/0129_semantic_search.sql) —
no anon/authenticated grant, deny-all RLS). Search is a `SECURITY DEFINER` RPC
**`search_conversations(query_embedding, match_count)`** that re-applies the
**exact same visibility rules** the Feed/chat screens use — reusing
`can_access_committee_area` (0063) and `is_house_member` (0064) plus the
members-only / `status='visible'` / not-`deleted_at` gates. Because `auth.uid()`
inside a DEFINER function still resolves to the **calling** member, each person
searches exactly their own slice — join a committee and its history is instantly
searchable; leave and it's gone — **with no per-user index to maintain**. The
mini's `/search` endpoint forwards the caller's own Supabase token so the RPC
runs *as them*; it never uses the service-role key for search.

**All on-device / on the mini** (no cloud AI, tied to the author's Apple-only
constraint via the mini):
- **`media-server/embed-service/`** — a small Swift/Vapor microservice
  (`POST /embed`, loopback :8786, launchd `com.mlr.embed-service`) that turns
  text into 512-d L2-normalized vectors with Apple's **NaturalLanguage**
  `NLContextualEmbedding`. Deliberately **separate from `fm-service`** and does
  NOT import FoundationModels — so the FM-generation SIGTRAP on the current beta
  can't take search down. (Apple's FM LLM / `fm serve` has **no** embeddings
  endpoint; NaturalLanguage is the right on-device tool.) Build/deploy:
  `embed-service/scripts/build-restart.sh`. Its shared secret + URL live in
  `media-server/.env` (`EMBED_SHARED_SECRET`, `EMBED_URL`).
- **[`media-server/search-indexer.js`](media-server/search-indexer.js)** — reconciles
  `content_embeddings`: embeds new/edited posts + chat (service-role → embed-service →
  upsert) and prunes orphans (deleted/soft-deleted). It indexes *all* statuses;
  search-time RLS is the only scoping. Tolerates embed-service down / migration
  not yet run (logs + retries).
  - ⚠️ **IT DOES NOT POLL.** It used to sweep every 2 minutes forever — four table
    reads per pass whether anything had changed or not, and whether or not anyone
    ever searched. It now runs in exactly two situations: **(1) content actually
    changed** — a debounced (5s) Realtime event on `posts` / `post_comments` /
    `committee_messages` / `house_messages`; **(2) somebody searched** — `/search`
    awaits `ensureFresh()` first. Idle cost is one already-open websocket and
    nothing else. There is deliberately **no boot sweep**: realtime covers
    everything from startup, and whatever was missed while the mini was down gets
    picked up by the next search.
  - `ensureFresh()` waits at most ~6s (`SEARCH_INDEX_SEARCH_WAIT_MS`) and skips
    entirely if a reconcile finished in the last 30s, so a big backfill can never
    hold a search open and a flurry of searches costs one pass. It never throws —
    a failed reconcile must not fail the search. Concurrent callers share one
    in-flight pass.
  - The realtime channel **resubscribes on drop** like the push/mail senders. That
    matters more here than it looks: without polling, a dead channel would mean new
    content isn't indexed until someone happens to search.
  - If a source table were ever missing from the `supabase_realtime` publication,
    it degrades to "indexed on search only" rather than never — the search-time
    reconcile is the backstop for the whole design.
- **`POST /search`** in [`media-server/server.js`](media-server/server.js) —
  `requireUser` → **`ensureFresh()`** → embed the query on the mini → call
  `search_conversations` as the caller (RLS) → return results. Client seam
  [`lib/search.ts`](lib/search.ts); UI [`ConversationSearch`](components/ConversationSearch.tsx).
- ⚠️ **`logs/server.err.log` has no rotation, so a tail of it is NOT current state.**
  828 `[search-index] … delayed connect error: 111` lines accumulated during a past
  outage and read as an ongoing failure long after the indexer was healthy — that
  error text is Envoy/Kong phrasing with a *Linux* errno (111 = ECONNREFUSED; macOS
  would be 61), i.e. it came from Supabase's gateway, not the local embed-service.
  Before diagnosing from this file, check whether the error count is still
  *increasing*.

**Ranking is keyword-precise (migrations [`0130`](supabase/migrations/0130_search_hybrid.sql)
+ [`0131`](supabase/migrations/0131_search_keyword_precision.sql)).**
Apple's mean-pooled vectors are anisotropic (cosine sims bunch in a narrow
~0.85–0.92 band), so pure semantic can't separate relevant from irrelevant and
read as "everything, unfiltered". `search_conversations` now filters strictly by
**Postgres full-text match** (`to_tsvector @@ websearch_to_tsquery`), ordering by
`ts_rank` then embedding similarity. `query_text` was added to the RPC (with a
default, so the call is backward-compatible); media-server's `/search` passes it.
- ⚠️ **Filter with `@@`, never `ts_rank(...) > 0`** — ts_rank returns a tiny
  non-zero (~1e-20) for NON-matching multi-word queries, so `> 0` leaks the whole
  corpus in under the real hits (the 0130 bug; single-word queries returned exactly
  0 and hid it). No keyword match ⇒ zero rows ⇒ the UI shows "No matching messages".
- The embedding vectors now only **break ties** among keyword matches. The "find
  it without the exact words" semantic behavior is intentionally OFF (the vectors
  are too anisotropic to threshold). Restoring it cleanly would need **mean-centering**
  the embeddings so a similarity cutoff becomes meaningful — a future enhancement,
  not wired.

**Go-live order** (search shows an error state until all three are done):
(1) run migration 0129 in Supabase; (2) build + launchd-install embed-service on
the mini; (3) `git pull` + restart media-server (indexer backfills, `/search`
works). The web UI degrades to a clean "Search is unavailable" until then.

## Backend seams (planned, not yet wired)

These are built UI-first with the swap point isolated to one module each:

| Feature | Seam today | Becomes |
|---|---|---|
| Google-Drive-fed announcements | [`lib/announcements.ts`](lib/announcements.ts) `getAnnouncements()` | server route reading a Drive file (API or published CSV/JSON), revalidated / webhook-pushed |
| Google-Calendar events feed | [`lib/events.ts`](lib/events.ts) `fetchGcalEvents()` (returns `[]`) | fetch + parse a **published Google Calendar ICS** (`NEXT_PUBLIC_GOOGLE_CALENDAR_ICS_URL`, no OAuth) → `ResortEvent[]` (`source: "gcal"`), merged in `fetchEvents()` |
| Admin alerts → broadcast | [`lib/localAnnouncements.ts`](lib/localAnnouncements.ts) | server validates admin, broadcasts, **emails opted-in guests**, web-push for Android |
| Email alerts opt-in | `user.emailAlerts` flag | mail provider (Resend/SendGrid) sends on alert |

A single backend (e.g. Supabase: email OTP auth + Postgres + realtime, or
Vercel Postgres/KV + Resend + web-push) can cover all of these.

**Push notifications (shipped).** Web push for chat messages + broadcast alerts,
on Android *and* iOS (iOS requires the app added to the Home Screen / standalone
PWA — iOS 16.4+). Pieces: a minimal [`public/sw.js`](public/sw.js) service worker
(push + notificationclick only, no caching), client helpers in
[`lib/push.ts`](lib/push.ts) (permission + `pushManager.subscribe` →
`push_subscriptions`), a per-user level in Profile → Notifications
([`PushToggle`](components/PushToggle.tsx): all / mentions / alerts / off, stored
as `profiles.push_level`), and the sender on the mini
([`media-server/push-sender.js`](media-server/push-sender.js)) that listens to
Supabase realtime and delivers via the `web-push` lib. **Env:**
`NEXT_PUBLIC_VAPID_PUBLIC_KEY` in the app; `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY`
/ `VAPID_SUBJECT` (+ existing `SUPABASE_SERVICE_ROLE_KEY`, `APP_URL`) on the mini.
**Data model:** migration [`0019`](supabase/migrations/0019_push_notifications.sql)
adds `profiles.push_level` + the `push_subscriptions` table (RLS: own-rows). All
of it is dormant/no-op until the VAPID keys are set, so the app builds and runs
without them.

**Tapping a push must land on its deep link ([`PushDeepLink`](components/PushDeepLink.tsx)).**
`sw.js`'s `notificationclick` called `client.navigate(url)` inside a `try/catch`
that swallowed the failure and then `return client.focus()`ed regardless — so
wherever `navigate()` is unsupported and rejects (an **installed PWA**, iOS
especially — which is how most of the family runs this) a tap merely focused the
app on whatever page it was already showing and the deep link was silently
dropped. "Cass shared a new post" left you hunting the feed by hand. Three
routing paths now, in reliability order: (1) `navigate()` — spec'd, guaranteed
correct where supported; (2) **`postMessage` → the app routes with its own
router**, the new `PushDeepLink` client component mounted in `layout.tsx` — the
path that actually works in an installed iOS PWA, and it stays a client-side
transition instead of a reload; (3) `openWindow()` when nothing suitable is
open. `matchAll` results are also filtered to **same-origin** windows first
(only those can be navigated/messaged, and it can return others), and
`PushDeepLink` re-resolves the url against `window.location.origin` and drops
anything cross-origin before routing. Because it routes via `router.push()`,
the patched `history.pushState` fires `mlr:locationchange` → `useUrlParam`
re-reads `?post=` / `&m=` → `useDeepLinkFlash` scrolls to + flashes the item,
identical to tapping the row in the Activity tab.

**...and land on the specific COMMENT, not just the post (migration
[`0164`](supabase/migrations/0164_comment_notification_deep_link.sql)).**
`PushDeepLink` getting a tap to the right *post* still left a `post_comment`/
`post_reply`/`post_mention` notification dropping you at the top of a
(possibly long) comment thread to hunt for the one being talked about — the
same "find it yourself" problem, one level down. `notif_on_post_comment()`/
`notif_on_post_mention()` now append `&comment=<comment id>` to the url they
already build; `PostsView.tsx` reads it with a **second, independent**
`useDeepLinkFlash("comment-", …)` instance (alongside the existing
`"post-"` one — the hook has no shared state, so both run side by side) and
scrolls to + flashes that specific comment bubble once it's in the DOM.
Comments render unpaginated (every comment for a loaded post is always in the
DOM), so there's no "expand thread first" step needed. Existing/older
notification rows keep their post-only url — a harmless degrade, not a
migration-time backfill.

**Realtime reconnect hardening.** `push-sender.js` and `apns-sender.js`
(the APNs counterpart) each ran a single `.subscribe()` with no recovery —
the same silent-drop failure mode documented in **Cabin stays**' "Mailer
reliability" (`alert-mailer.js`'s Supabase Realtime channel can go
`CHANNEL_ERROR`/`TIMED_OUT`/`CLOSED` with no built-in reconnect). The mailer
was hardened for this; the two push senders were not, so a dropped channel
meant **every push silently stopped** — chat, alerts, feed-mirrored
notifications, all of it — until someone noticed and restarted the mini,
with nothing in the logs pointing at why (posts/comments/etc. still work
fine, since those are plain Supabase writes from the browser that never
touch the mini). Both senders now resubscribe 5s after a dropped channel,
matching `alert-mailer.js`'s pattern (there's no per-push "unsent row" to
sweep as a backstop the way email has, so reconnect-on-drop is the whole
fix here, not just the fast path).

**In-app Notifications (the Activity tab).** A durable, Facebook-style feed of
everything that happened involving you — comments & reactions on your posts,
@mentions in posts/comments, @mentions in committee chat, new Feed posts,
committee approve/decline, **committee join *requests* (to that committee's leads
+ every app admin — migration [`0042`](supabase/migrations/0042_committee_join_request_notif.sql))**,
**new members joining the resort (admins, feed-durable — migration
[`0062`](supabase/migrations/0062_new_member_notification_feed.sql); previously
push-only via the mini, so a missed realtime window left no trace)**,
**cabin-stay requests (admins) & decisions (requester)**, and admin broadcasts.
Every kind has its own on/off toggle in Profile → Notifications
(`profiles.notif_types`); the mini's push-sender checks the same `notif_types`
for cabin pushes, so one switch controls feed + push. The join-request kind
(`committee_join_request`) and the new-cabin-request kind are **admin-gated in the
prefs UI** (only admins see the toggle, since they're the audience); admins can
additionally opt the join-request into a **phone push** (it's in
`PUSHABLE_FEED_TYPES` + the admin-only `PushToggle` row, off by default).
**A new Main Feed post rides a phone push too** — `new_post` is a `PushType`
(in `PUSHABLE_FEED_TYPES`/`PUSHABLE` on both mini senders + a
[`PushToggle`](components/PushToggle.tsx) row, "New posts in the Feed") and is
**ON by default**: it's in `DEFAULT_PUSH_TYPES` for new opt-ins, and existing
push-on members were backfilled by migration
[`0161`](supabase/migrations/0161_new_post_push_default.sql) (mirroring 0159's
`signup_reminder` / 0037's `help_request` backfill — only members with push on
at all; a fully-push-off member stays off). It shipped opt-in/off-by-default
first, on the theory that it's the highest-frequency category — **reversed by
product decision**: the family feed is the app's town square, and during a live
fest a post ("dinner is ready!") is exactly what people need to hear
immediately, so an in-app-only Activity row nobody sees until they open the app
defeats the purpose. Still individually opt-OUT-able, so anyone who doesn't
want it unticks that one row rather than killing push entirely. The in-app
`new_post` Activity row is unchanged (also on by default, in `NotifPrefs`).
No schema change was ever needed — `push_types` is a plain `text[]` with no
allow-list constraint, so 0161 is a pure data backfill.

**A comment on YOUR post rides a phone push too** — `post_comment` is a
`PushType` (same wiring as `new_post`: both mini senders + a `PushToggle` row,
"Comments on my posts") and is **ON by default**, backfilled by migration
[`0163`](supabase/migrations/0163_post_comment_push_default.sql). The gap this
closed: `post_reply` (notifying every OTHER member who'd already commented on a
post) was already pushable, but `post_comment` — notifying the post's OWN
AUTHOR — was in-app only, so the one person most invested in a post's comments
was the one not getting pinged. Still individually opt-OUT-able.

⚠️ **Audit finding, fixed: `help_request`/`help_response` had no `PushToggle`
row.** Both are real `PushType` values, default-on (`DEFAULT_PUSH_TYPES`), and
correctly gated in both mini senders' pushable sets — but
[`PushToggle`](components/PushToggle.tsx)'s `TYPES` list never had a row for
either, so a member had no way to see or opt OUT of these two specifically
(only the blunt "turn off push entirely" master switch). Fixed by adding both
rows (mirroring `NotifPrefs.tsx`'s existing wording). Every `PushType` now has
an exactly-matching `PushToggle` row — verified by diffing the `PushType` union
against `TYPES`' `value`s; keep them in sync when adding a new push category.

### Muting the Family Feed, and the timed-mute bug (migrations 0214 / 0215)

The pinned **Family Feed** row in the Feed tab now carries **the same bell** as
every committee/house chat below it, with the same 1/3/7-day/permanent choices
([`FeedView`](components/FeedView.tsx), `FEED_KEY`).

- **Why a table** (`feed_mutes`, migration
  [`0214`](supabase/migrations/0214_feed_mute.sql)): muting the feed already
  existed, but only as two array-membership prefs on `profiles` —
  `notif_types ∋ 'new_post'` (Activity tab) and `push_types ∋ 'new_post'`
  (phone) — **neither of which can express an expiry**, which is the whole point
  of the bell. `set_feed_mute(p_muted, p_muted_until)` mirrors `set_house_mute`.
- ⚠️ **Two controls, and they compose as AND.** The bell means "don't buzz me
  about new posts (maybe just for a while)"; the Profile → Notifications toggle
  means "do I ever want this category at all". **The bell never rewrites the
  settings row** behind the member's back.
- ⚠️ **Muting silences the PUSH ONLY — the `new_post` Activity row still
  lands** (product decision: "stop interrupting me" is not "hide things from
  me"). Both mini senders gate on it (`feedMuted()` in
  [`push-sender.js`](media-server/push-sender.js) /
  [`apns-sender.js`](media-server/apns-sender.js)), **fail-open** on a
  pre-migration table — swallowing every new-post push would be the worse
  failure. Needs a mini restart like all sender changes.
- ⚠️ **A member in no house and no committee never sees this list** (FeedView
  drops them straight into the Family Feed), so for them the bell is unreachable
  and Profile → Notifications is still the only control. Pre-existing behavior,
  not introduced here.
- **Named `feed_mutes`, not `feed_reads`** — the committee/house tables are
  `*_reads` because they track `last_read_at` and only later grew mute columns;
  the Family Feed row has no unread state, so a `*_reads` name would promise a
  column that isn't there.
- ⚠️ **New table ⇒ attach 0213's `require_approved_member_trg` by hand.** That
  migration's DO block only looped over the tables existing at the time.

⚠️⚠️ **BUG FOUND AND FIXED: "Mute for 1 day" muted FOREVER — every timed mute
anyone ever set was still in effect** (migration
[`0215`](supabase/migrations/0215_fix_timed_mutes_never_expire.sql)). 0155's own
header states the intended rule — muted when `muted` is true **OR** `muted_until`
is still in the future, so "a timer just auto-clears itself by going stale, no
cron needed" — and **every reader implements it faithfully** (FeedView's
`(read.muted) || timedActive`; both senders' `.or('muted.eq.true,muted_until.gt.<now>')`).
The **writers** broke it: `set_area_mute`/`set_house_mute` stored `muted = p_muted`,
and the only caller always passes `true` (it passes the duration *separately* as
`p_muted_until`) — so a timed mute set **both** columns, the `muted = true` arm of
every OR matched unconditionally, and the timestamp beside it never got a chance
to go stale. The expiry half of the feature had never once fired.
- **Invisible by construction:** the UI still rendered "Muted until \<date\>"
  (derived from `muted_until`), so the app actively promised an expiry it would
  sail past.
- **Fix:** let each column mean what 0155 said — `muted` = permanent,
  `muted_until` = the timer, **never both** (`p_muted and p_muted_until is null`).
  **No reader changed**, since they were all already correct. Both bodies were
  recreated from 0155 (verified as their current definitions — the 0160 rule),
  and existing both-set rows are handed back to their timers by a backfill that
  can only ever *un*-stick a mute.
- **Left alone:** 0063's older 3-arg `set_area_mute(uuid, text, boolean)` overload
  — no duration param, so `muted = p_muted` is already right there, and iOS may
  still call that signature. (It is also one of the seven stale overloads flagged
  in the 0210 audit note above.)
- ⚠️ **Takeaway: when a feature's readers all agree and the behavior is still
  wrong, check the writer.** Three independent readers implementing the documented
  rule correctly is exactly what made this survive so long.

**Independent of push** (it
works even if the mini is down; the chat firehose stays out — only chat
@mentions land here). Pieces: the [`/notifications`](app/notifications/page.tsx)
route → [`NotificationsView`](components/NotificationsView.tsx); the bell tab +
live unread **badge** in [`TabBar`](components/TabBar.tsx) via
[`useUnreadNotifications`](lib/hooks.ts); per-member kind prefs
([`NotifPrefs`](components/NotifPrefs.tsx) → `profiles.notif_types`); and an admin
sender (the "🔔 Activity tab" channel of
[`AdminBroadcastComposer`](components/AdminBroadcastComposer.tsx), see **Reach
everyone** → `send_broadcast_notification`) that targets **Everyone / Admins**.
**Read model:** `seen_at` drives
the badge (opening the tab clears it), `read_at` drives per-item bold, `expires_at`
drops an item from the badge while keeping it in the list.
**Data model:** [`0029`](supabase/migrations/0029_beta_tester_and_notif_prefs.sql)
(`notif_types`) +
[`0030`](supabase/migrations/0030_notifications_feed.sql) (the `notifications`
table, fan-out triggers on the source tables, and the `mark_*` /
`send_broadcast_notification` RPCs). Rows are written **only** by SECURITY DEFINER
triggers/RPCs (no client insert); members can read/dismiss their own. (The
former **Beta Tester** admin-assigned role/audience — `profiles.beta_tester`,
`set_beta_tester` — was removed in migration
[`0100`](supabase/migrations/0100_remove_beta_tester.sql).)

**Mac-mini media server** ([`media-server/`](media-server/)) also now
**transcodes uploaded videos** to web-friendly ≤1080p H.264 MP4 via `ffmpeg`
([`transcode.js`](media-server/transcode.js)) — photos are left full quality,
**and it now happens in the background** (see **Content safeguards** above for
the full perf-pass writeup: async moderation everywhere, async transcode with a
retroactive `storage_path` swap, and inline-generated thumbnails). `/upload`'s
`req.setTimeout` dropped from 20 to 10 minutes accordingly — it only has to
cover the multipart transfer now, not a multi-minute inline `ffmpeg` run — and
hosts the optional [`alert-mailer.js`](media-server/alert-mailer.js) +
[`push-sender.js`](media-server/push-sender.js) side jobs alongside uploads.
The AI moderation path ([`moderation.js`](media-server/moderation.js)) uses
`sharp` to downscale a **copy** of each image/sampled video frame to ≤1024px
before base64 — the local `fm serve` classifier caps the request body at 1 MB, so
full-res phone photos would otherwise 413. The stored/served media is untouched.
It's also been **hardened**: CORS fails closed (an unset/empty
`ALLOWED_ORIGINS` no longer means "allow everything"), per-endpoint rate limits
(`/upload` 30/hour, `/moderate/text` 60/min, `/geocode` 30/min, `trust proxy`
aware), `/geocode` now requires sign-in (same `requireUser` check as
`/upload`), `helmet` adds baseline security headers (CSP intentionally off —
see the README), and the `MAX_MB` upload cap default dropped to **256** (was
1024). See [`media-server/README.md`](media-server/README.md) for the full
list and the `npm install` + restart needed on the mini.

⚠️ **The server binds LOOPBACK (`127.0.0.1`), not `0.0.0.0`** — Caddy is the only
thing that should reach it and proxies from `127.0.0.1:8790`. It used to bind every
interface, which meant any device on the house WiFi could reach the whole API
(`/f`, `/upload`, `/admin/*`) over **plain HTTP**, bypassing Caddy's TLS — and
would have been publicly exposed with no cert if a second port were ever forwarded
on the router. `BIND_HOST` overrides it for a deliberate LAN test; unset is the
secure default. **The public surface is exactly one port**: `443 → 9443 → Caddy →
loopback`. Verify after any change to this with `lsof -nP -iTCP -sTCP:LISTEN` —
nothing but `caddy` should appear on a non-loopback address.

**Every route is auth-gated except five, all deliberate:** `/health`, `/assets`,
`/privacy`, `/media-load` (an aggregate throughput + viewer count, so the client
can cap `hls.js` mid-playback — nothing about who is watching what), and **`/f`
itself** — which is now token-gated (see **Signed media reads** below). `requireUser`
(any verified member) / `requireAdmin` / `requireOwner` (one verified email —
restart + moderation delete) are the three tiers.

**Dependency patches are scanned on a schedule** — `scripts/patch-scan.sh` via the
`com.mlr.patchscan` launchd agent, writing `logs/patch-status.json` plus a
one-line-per-run summary to `logs/patch-scan.log` (`N outdated, audit high/crit
H/C`). ⚠️ Build that summary with a heredoc, never an inline `python3 -c "…"`
nested inside `$(…)` inside `"…"` — that mangled the f-string's quotes and
word-split the output on the commas in `.get('high',0)`, so for a while every run
logged four fragments of literal Python source instead of a summary. A scanner
whose output nobody can read is not a working scanner.

### Signed media reads (`MEDIA_AUTH`, ON since 2026-08-10)

Every `/f` read requires a signed token, so a photo URL that leaves the app stops
working. Turned on once the mini answered on a **public IP + DuckDNS hostname** —
before that, `/f` was protected only by unguessable UUIDs, which stops crawlers but
not a forwarded link. Server half:
[`media-server/media-auth.js`](media-server/media-auth.js), client half:
[`lib/mediaToken.ts`](lib/mediaToken.ts).

- **The token is an HMAC over a rounded 24h window** (`MEDIA_TOKEN_SECRET`), and is
  **identical for every member** within that window. That sameness is deliberate and
  load-bearing: a per-request token would change every URL on every render, so
  nothing would ever hit the browser cache — the app would get slower for no security
  gain. `verifyToken` accepts the current **and previous** window, so a link works
  24–48h and a member crossing the boundary mid-session isn't cut off.
- **It rides the QUERY STRING (`?t=`), not a header** — `<img src>`/`<video src>`
  cannot send `Authorization`, and a cookie would have to be third-party, which
  Safari/iOS blocks outright. `mediaSrc()` is the ONE place URLs get signed; it is a
  no-op for non-mini URLs (Supabase avatars, `data:`, `blob:`, `/assets`) and
  idempotent, which is what made a scripted sweep across ~18 components safe.
- ⚠️ **`GET /media-token` refuses an unapproved caller**, so the verified-member gate
  (0181/0183) governs media too — an unverified signup gets no token and therefore no
  photos, matching what the DB already shows them.
- ⚠️⚠️ **The signing key is `MEDIA_TOKEN_SECRET` OR — falling back — `SUPABASE_SERVICE_ROLE_KEY`.**
  Read that line in `media-auth.js` before touching either. Because of the fallback,
  an unset `MEDIA_TOKEN_SECRET` does **not** mean "no signing key": tokens are being
  signed with the service-role key, and **setting `MEDIA_TOKEN_SECRET` for the first
  time is a KEY ROTATION, not a fix.** This is exactly how the day-one outage
  happened — a check that looked only at `MEDIA_TOKEN_SECRET` reported it "missing,
  would fail open", so a fresh secret was generated, which rotated away from the key
  every already-issued token was signed with, and every photo in the app 403'd. The
  dedicated secret is now **parked as a comment** in the mini's `.env`, adoptable once
  every client is known to be on the self-healing build. The genuine fail-open (warn +
  serve publicly) needs BOTH vars unset, which won't happen while Supabase is
  configured.
- ⚠️ **Rotating the key invalidates every cached client token at once.** Survivable
  now — `IdentityProvider` refetches on every app open (see below) — so a rotation
  heals on the next open rather than stranding people for up to 24h. Still, do it
  deliberately and verify with a token issued by the module itself.
- ⚠️ **Test tokens with `require("./media-auth").issueToken()`, never a hand-rolled
  HMAC.** The message is `` `media:${window}` `` and the digest is base64url sliced to
  **43** chars; a reimplementation that signs the bare index (or slices to 32) 403s
  and looks exactly like a real enforcement failure. That sent one diagnosis down the
  wrong path.
- ⚠️⚠️ **`mediaSrc()` reads the token SYNCHRONOUSLY during render and returns the URL
  UNSIGNED when there isn't one** — so anything that obtains a token must also force a
  re-render, or already-painted `<img>`s stay unsigned and 403 forever.
  `IdentityProvider` was a bare `void ensureMediaToken()` for exactly this reason and
  it was a latent screen-of-broken-photos: the cache is dropped a minute before its
  24h expiry, so it would have hit **everyone about daily**, plus every first open on
  a new device. It now bumps state when a token lands on an open that began without
  one (guarded, so a warm open costs no extra render). The in-memory copy also
  carries its expiry — it used to be returned forever once set, so a PWA left open
  past 24h signed every URL with a dead token.
- ⚠️⚠️ **`IdentityProvider` refetches the token on EVERY app open (`ensureMediaToken(true)`),
  cached or not — don't "optimize" that away.** A cached token is only a *guess* about
  what the server will accept. It carries its own 24h expiry, so if the signing key
  changes the client keeps confidently signing URLs with a dead key and every photo
  403s until that expiry lapses — up to a full day, with **no self-healing**, which is
  what turned the key rotation above from a blip into an outage. Reconciling once per
  open costs one small authenticated request and makes any future rotation heal on the
  next open, which is how people already use the app.
- **Guest-visible imagery is unaffected** because none of it is on the mini: `/f`
  holds only `posts/`, `chat/` and `dropbox/` (all members-only by RLS), while the
  fest cover and callout fliers live in Supabase Storage's `site-assets` bucket.
  `/privacy` and `/assets/` are explicitly exempt (`isAlwaysPublic`) — the privacy
  policy is an App Store requirement and `/assets` holds pay-method logos that render
  on the sign-in screen itself.
- **Reverting is one line**: `MEDIA_AUTH=off` in the mini's `.env` + restart.
- ⚠️⚠️ **CURRENTLY `MEDIA_AUTH=report`, NOT `on` — because the NATIVE iOS APP CANNOT SIGN
  YET.** Enforcement was verified working on web (220/220 signed requests) and then
  deliberately backed off to `report`, because `apns_subscriptions` shows 3 registered
  iOS devices across 2 members (Brian, Annette) and the native app has no
  `/media-token` support — enforcement 403s every photo in it. Promote to `on` only
  after iOS ships the token, verified via `report` mode's WOULD-BLOCK log. Full iOS
  handoff spec: [`docs/ios-parity-2026-08/`](docs/ios-parity-2026-08/) (media server +
  signed reads are §15) — **`docs/IOS_PARITY.md` does not exist**; that filename was
  referenced here for a while and led nowhere.
- **A cookie would be simpler and was DECLINED (2026-08-10).** Same-origin it isn't —
  app on `vercel.app`, media on `duckdns.org` are different *sites*, so the cookie
  would be third-party and Safari/iOS blocks it. Making it work needs a real domain
  (`app.<d>` + `media.<d>` = same site, first-party cookie, and this whole layer could
  be deleted). Brian chose to keep the token and teach iOS to send it instead — ~30
  lines, no cost. Don't re-pitch without a domain.

**Remote restart, from the app — owner-only.** Shipping a media-server
change still needs a `git pull` + process restart on the mini, but that no
longer requires someone at the machine: Admin → **Media server**
(`/admin/system`, [`AdminMediaServer`](components/AdminMediaServer.tsx))
shows the running commit + how far behind `origin/main` it is and a "Pull
latest & restart" button. Deliberately **narrower than every other admin
tool** — restarting the process is an infrastructure control, not app
content, so it's gated to exactly one account by verified email
([`lib/owner.ts`](lib/owner.ts) `OWNER_EMAIL`/`isOwner()`) rather than the
broader `profiles.is_admin` flag every app admin has: the dashboard card
(`app/admin/page.tsx`'s `ownerOnly` card flag) and the `/admin/system` page
itself both hide it from a non-owner admin, and the mini's own
`requireOwner` middleware (media-server/server.js — checks the caller's
GoTrue-verified email directly, no `profiles` lookup needed) re-enforces the
same restriction server-side regardless of what the client shows. It calls
`POST /admin/restart-media-server` — a fast-forward-only `git merge` (409s
rather than force-pushing over a diverged checkout), a conditional
`npm install` only if `media-server/package.json`/`package-lock.json`
changed, then `process.exit(0)`. No `launchctl` call needed: the launchd
plist (`com.mlr.media-server.plist`) already sets `KeepAlive`, so it
relaunches on its own within the 10s `ThrottleInterval`, on the new code.
`GET /admin/media-server-status` (same `requireOwner` gate) backs the status
line the card shows before you tap anything. Beyond git state it returns
**`storage`** — one block per volume (see **Two-volume media storage** below),
each with a `disk` (total/free/used + whether it's an external `/Volumes/…`
volume) → a **Drive storage** bar split into MLR-app (green) vs other/personal
non-app (grey, = `disk.used − usage.total`) vs free; and a `usage`
(photos/videos/other) → an **MLR App storage** breakdown bar + per-type
count/size. Each object's auto-generated `<uuid>_thumb.jpg` thumbnail is folded
into its parent object's bytes (a photo's size includes its thumbnail) and is NOT
counted as a separate item. The legacy top-level `disk`/`usage` fields are still
sent (the primary volume's), so an app build that predates tiering keeps
rendering its single meter; all of them are optional, so an older *mini* degrades
to no meter at all.

### Two-volume media storage (SSD primary + external backup)

Media lives on two drives sharing one URL space. **`MEDIA_DIR` is the mini's
internal SSD** (primary — every upload lands there, every read is served from
there first) and **`MEDIA_COLD_DIR` is the external drive** (a full backup mirror,
plus the only home for files over the per-file SSD limit). Full writeup in
[`media-server/README.md`](media-server/README.md).

**Why this is cheap:** the app stores media as `<PUBLIC_URL>/f/<rel>` and never
records which disk the bytes are on, so `/f` is just a chain of four
`express.static` roots (hot, hot-legacy, cold, cold-legacy) and a file found on
either volume serves at the same URL. **No database row changes when a file
moves between volumes** — that property is the whole design.

- **Where a new upload goes** is decided once, before any bytes are written, by
  `pickUploadRoot()` in [`media-server/media-tiers.js`](media-server/media-tiers.js):
  external drive if the file is **over `MEDIA_HOT_MAX_FILE_MB` (250 MB)**, or
  would breach the **15 GB boot-disk reserve**, or would exceed the **25 GB SSD
  allowance**; SSD otherwise. Deliberately **no rule about file type** — the size
  limit already routes video where it belongs. With no external drive, the size
  and allowance rules degrade to "SSD anyway" (they're policy) but the reserve is
  a hard floor: an upload that would fill the boot disk gets a **507**.
  `Content-Length` is the size input because multer must pick a destination
  before the bytes arrive; `/upload` is `upload.single("file")`, so that's
  effectively the one file's size.
- **`MAX_MB` is 50 GB** and `UPLOAD_TIMEOUT_MS` is 4h. ⚠️ Neither means a 50 GB
  upload succeeds — **bandwidth** and **the tunnel's own body-size cap** bind
  first. Raising the cap without the timeout just converts a clean 413 into a
  mid-transfer timeout.
- **[`mirror-sweep.js`](media-server/mirror-sweep.js)** reconciles hot→cold every
  10 min (atomic temp-then-rename, size-verified). It **never prunes cold on its
  own** (a backup that decides what to drop isn't a backup — and once eviction
  ships, the cold copy is exactly what a request falls through to) and **never
  evicts from hot** (no unlink-from-hot code exists yet, on purpose). Removing
  *deleted* media is a separate job with its own safeguards — see **Deleted
  media** below. The moderation delete additionally uses `deleteFileEverywhere`
  to unlink from **both** volumes immediately — cold is a live read root, so
  removing only the hot copy would leave the file served off the external drive.

### Deleted media: quarantine, then purge after 7 days

⚠️ **Deleting a photo in the app removed its `*_media` ROW but never the FILE**, so
every photo ever deleted was still on disk. A hard-deleted drop box had left **438
photos (~558 MB)** behind; the first cleanup quarantined **899 paths / 919 MB**
(1,798 files across both volumes).

[`orphan-sweep.js`](media-server/orphan-sweep.js) reconciles disk against the DB
every 6h and moves anything unreferenced into
[`media-trash.js`](media-server/media-trash.js)'s quarantine
(`<COLD_DIR>/_trash/<batch>/<rel>`), purged permanently after 7 days.
**Reconciling rather than hooking each delete path** is deliberate: a deletion
from any surface (member remove, admin remove, RPC, a cascade from deleting a
whole box, iOS) is picked up, and a missed event just means the next pass gets it
— the same idiom as `search-indexer.js` and the backfills.

Quarantine sits **inside** the media folder, so `_trash` must be excluded from
**four** things and each one matters: `/f` serving (else deleted media stays
downloadable for its whole hold), the usage walk (else the meter grows on every
delete), the mirror sweep (else trash is mirrored as live media), and the orphan
sweep itself (else it quarantines the quarantine, forever).

⚠️⚠️ **This is the most dangerous job in the server** — it decides irreplaceable
family photos are unreferenced and removes them. Every safeguard is load-bearing:
quarantine-not-delete; **fail closed** (any table read error aborts the entire
sweep, since a partial reference set is indistinguishable from "these are
orphans"); a **25% sanity floor** on how many files matched a row; **basename
matching** as well as path, because the flat legacy `/f/<uuid>.<ext>` URLs resolve
to `posts/legacy/…` and a path-only match would quarantine the app's *oldest*
photos; a **thumbnail parent check**; a **48h grace period** (the client inserts
its `*_media` row *after* `/upload` returns, so a fresh file legitimately has no
row); `assertInsideMediaRoot()` on **every** mutation, because the external drive
holds ~180 GB of the owner's unrelated personal files; and **bytes reach trash
before any unlink**, so a crash mid-move can't destroy the only copy.

**If you add a table that stores a `/f/` URL, add it to `REF_TABLES`** — a missing
table orphans that whole feature's media. It mirrors `MEDIA_URL_TABLES` in
`server.js` and was verified against every `uploadToMini()` caller.
`sweepOnce({ admin, dryRun: true })` reports without touching anything; a
hand-renamed batch folder inside `_trash` is never auto-purged.
- ⚠️ **A missing external drive is no longer fatal.** It used to `process.exit(1)`,
  which took photos, chat, push and email down over a missing *video* drive. Now
  the server serves what the SSD has, writes no backups, and 404s cold-only
  files; `coldReady()` re-checks at runtime so **replugging needs no restart**.
  `MEDIA_DIR` on an unmounted `/Volumes` path is still fatal — that's where we
  write, and silently recreating it on the boot disk 404s the whole library.
- ⚠️ **Every path-resolution site must be tier-aware.**
  [`media-paths.js`](media-server/media-paths.js)'s `localPathFor()` now accepts
  an array of roots and returns the first that *has* the file (falling back to
  the hot path so callers get a plain ENOENT), which covers the thumbnail,
  captured-at and moderation backfills — they pass `tiers.mediaRoots()`,
  evaluated per row so a drive plugged in mid-sweep is picked up. Anything that
  builds a URL from an absolute path uses `tiers.relFromAbs()` rather than
  `path.relative(MEDIA_DIR, …)`, because the transcode and thumbnail writers put
  their output *beside the source file*, which may be on either volume.
  `/dropbox-zip` resolves each entry per-volume and passes **absolute** paths to
  `zip -j` (no `cwd`), unioning both volumes for the whole-folder mode so a
  partially-mirrored album still downloads whole.
- ⚠️ **The `usage` walk is async and cached
  ([`media-usage.js`](media-server/media-usage.js)), and must stay that way.** It
  used to be a synchronous `readdirSync(recursive) + statSync`-per-file executed
  *inside* the status request handler — so for the whole walk the entire media
  server stopped (no `/f`, no uploads, no push, no mailer). Invisible at ~1k
  files, linear in file count, and triggered by opening the admin card, i.e. what
  you'd do while investigating why the app felt slow. Two volumes made fixing it
  mandatory: it would otherwise be two blocking walks, one on a possibly-parked
  external disk. Thumbnails now pair to their parent by **uuid alone**, not
  `dir + uuid`, since an object and its thumbnail can legitimately sit on
  different volumes.
- **Known follow-ups:** (1) hot-tier **eviction** (oldest-upload-first once the
  allowance is approached — key it on *upload* time, not `captured_at`: the point
  is "people haven't seen it yet", and a scanned 1987 heritage photo is new to
  everyone); (2) a **thumbnail for a cold-stored video stays on the external
  drive**, since `makeThumbnail` writes beside its source — fine today (nothing
  is cold-only yet) but it means a grid of big videos would seek on the HDD;
  (3) **no off-site copy** — both drives are in the same room, and files over the
  per-file limit have no second copy at all.

## Loading stability & the SWR cache

The app's anti-flash layer — why cards don't pop in on cold open and why the
first paint is the correct member view. Two small modules:

- [`lib/swrCache.ts`](lib/swrCache.ts) — **`useCachedResource(key, empty,
  fetcher, { persist?, ttlMs? })`**, the shared stale-while-revalidate
  primitive that replaced the ~20 hand-rolled per-component cache Maps. Two
  layers: a module **memory Map** (survives the per-tab-switch remounts caused
  by `app/template.tsx`) and an optional **persisted copy**
  (`localStorage`/`sessionStorage`, key prefix `mlr.cache.v1.`, `{ts, data}`
  envelope, default 24h TTL, 200KB per-entry cap) so the *next app open*
  paints the last known data instantly and revalidates in the background.
  In-flight fetches are deduped per key; `mutate()` writes state + memory +
  storage in one call (optimistic updates); `reload()` forces a fresh fetch
  (realtime callbacks use it). Also exports `readPersisted`/`writePersisted`
  (used directly where a hook doesn't fit — IdentityProvider, FeedView,
  useEvents) and `clearAllCaches()`.
- [`lib/appReady.ts`](lib/appReady.ts) — the first-paint readiness registry
  behind the splash hold (see the splash paragraph up top): `markPending(key)`
  on a cold load, `onQuietOnce(capMs, cb)` in `SplashIntro`.

**The four rules** (break any of them and you get hydration mismatches or
cross-account bleed):

1. **Memory seeds sync, storage seeds post-mount.** The prerendered HTML is
   always the guest/empty view, so the first client render must match it.
   Module memory is empty at cold boot (safe to read in a `useState`
   initializer); persisted snapshots are read **only inside effects** — never
   move one into an initializer "because it's faster".
2. **User-scoped keys embed the auth uid** (`myHouse.<uid>`, `feed.<uid>`,
   `events.<uid|guest>`, `calloutsDone.<uid>`, `unread.<uid>`,
   `workChecklist.<uid>`, `activePoll.<uid>`, `polls.<uid>`, `people.<uid>`,
   `notifFeed.<uid>`, `helpRequests.<uid>`, `festMember.<uid>`,
   `postsFeed.<uid>` (a TRIMMED top-of-feed snapshot — see PostsView),
   `resolvedHouse.<uid>.…`, `chatEntry.<uid>.<slug>`,
   `managedCommittee.<uid>.<slug>.<admin>`,
   `meetings.<uid>.<roomKey>` (roomKey = `c:<slug>|<area>` or `h:<houseId>`),
   `houseCalendar.<houseId>`; day-fresh data also embeds the local date —
   `whosUpNorth.<uid>.<date>`, `birthdays.<uid>.<date>`,
   `onThisDay.<uid>.<date>`). Pass `key = null` while the uid is unresolved —
   the hook stays inert. Public data uses unscoped keys (`festContent`,
   `appImages`, `weather`).
3. **Preview mode never persists.** While an admin is viewing-as, pass
   `persist: undefined` and put the preview id in the (memory-only) key.
4. **`signOut()` calls `clearAllCaches()`** — every `mlr.cache.*` key in both
   storages plus the memory map, so nothing outlives an account switch on a
   shared device. Uid-scoped keys are the backstop for the token-expiry path
   where signOut never runs (leftover entries are inert without a session).

Everything is stale-while-revalidate: a seed **always** gets a background
refetch, so revoked access / deleted rows self-correct, and realtime
subscriptions keep writing through `reload`/`mutate`. Migrated so far:
useFestContent, useAppImages, useEvents, useUnreadNotifications,
useHelpRequests, useResolvedHouse, useHouseCalendar, FeedView, HouseHubCard,
HomeSpotlight (callout completions), WeatherCard, ActivePollCard,
WorkChecklist, WhosUpNorth/Birthdays/OnThisDay, PollsView, PeopleDirectory,
NotificationsView, FestStatus + FamilyFestSpotlight (one shared
`festMember.<uid>` key — a deduped fetch across both), ChatEntryButton,
useManagedCommittee, PostsView (the Main Feed: a trimmed `postsFeed.<uid>`
snapshot of the top ~15 posts + their comments/reactions/members — never the
full history, which would blow the 200KB cap), the chat rooms
(CommitteeChat `chatRoom.<uid>.<slug>|<area>` / HouseChat
`houseChatRoom.<uid>.<slug>` — the last ~30 messages + access/roster per
room, trimmed like the Main Feed; an owner-approved trade-off since members
can see those rooms anyway, uid-scoped and wiped on signOut like everything
else), plus the identity snapshot. Still on bespoke memory-only caches
(fine — behind navigations, adopt opportunistically): CommitteeRoster,
CommitteeJoin, CommitteeEmailMembers, and the `Admin*` caches.

## Conventions

- **Theme** — all colors are CSS variables in the `@theme` block of
  [`app/globals.css`](app/globals.css). Tailwind v4 turns each `--color-*` into
  `bg-*` / `text-*` / `ring-*` / `border-*` utilities. Never hard-code hex in
  components; add or edit a token. Palette: `--color-primary` = forest green
  (`#15503a`, the logo), `--color-accent` = vintage chestnut, on a near-white
  page. The resort wordmark uses `.font-script` (Yellowtail, via next/font).
  `--color-fest` is the Family Fest heraldic wine for fest-branded accents
  *outside* `.ff-section` (e.g. the TabBar's Family Fest tab + live dot).
  `--color-muted` / `--color-faint` are the readability floor for
  secondary/caption text (timestamps, subtitles, helper text) — use these
  instead of an opacity modifier on `text-foreground` (e.g. `text-foreground/40`
  reads too faint for older eyes); swept across ~40 components. `--color-venmo`
  / `--color-paypal` tokenize the third-party pay-button brand colors
  (`PayView`) so no hex is hard-coded there either.
  - ⚠️ **LIGHT MODE ONLY — never add a dark theme.** And **never** use a dark
    translucent surface tint (`bg-black/NN`, `bg-zinc-*/NN`) as a card/panel bg —
    it goes muddy grey on light (a recurring issue across the author's apps).
    Translucent layers stack LIGHT; `bg-black/NN` is OK only as a modal scrim.
- **Cross-nav** — the **Family Fest** bottom tab → `/family-fest` overview, then
  the in-section [`FamilyFestNav`](components/FamilyFestNav.tsx) sub-nav switches
  between Dinners / Pay / **Past Years** (photos live only on the Feed tab). The
  pill set is **season-aware**: once the current fest is `concluded` it drops to
  **Overview + Past Years**, because a menu for a dinner served three weeks ago
  and a dues calculator for a fest nobody can still attend are exactly the stale
  surfaces that made the section read as though it hadn't noticed the fest was
  over. Both return the moment a new year's dates exist — derived, never toggled
  by hand (each route still works if linked directly). There's no
  "Schedule" pill — the Overview already renders the full week via `FestWeek`,
  so a separate Schedule tab was just showing that same accordion a second
  time; the standalone `/family-fest/schedule` route is still there for any
  direct link but nothing points at it anymore. All internal routes — no
  external hop. (The §0b merge is now done; identity stays per-app localStorage
  until the Supabase phase.)
- **Family Fest theme scoping** — the FF section's parchment/Renaissance palette
  + Cinzel serif are scoped to `.ff-section` (see `app/globals.css` and
  [`app/family-fest/layout.tsx`](app/family-fest/layout.tsx)): the wrapper
  re-declares the `--color-*` / `--font-display` variables that Tailwind's
  utilities read, so only that subtree changes. Don't hard-code hex.
- **Sheets/overlays** — build on [`components/Sheet.tsx`](components/Sheet.tsx)
  (scrim + slide-up panel + grab handle + close button + safe-area footer; also
  exports `SectionLabel` and the `FIELD` input class) paired with
  `useSheetDismiss` in [`lib/hooks.ts`](lib/hooks.ts) (close animation + Escape
  + reduce-motion). `EventSheet` / `CabinRequestSheet` / `EventComposer` are the
  reference consumers; `Lightbox` / `AvatarCropper` use just the hook
  (`MemberSheet` keeps its own drag-to-dismiss physics). **Any full-viewport
  overlay that isn't a `Sheet`** (a full-screen viewer / editor / lightbox)
  must still portal to `<body>` via [`ModalPortal`](components/ModalPortal.tsx).
  ⚠️ Rendering a bare `fixed inset-0` inline inside route content gets it
  trapped UNDER the fixed TabBar on iOS — clipped to the page box AND its
  z-index confined below `z-40` — because `.page-enter`'s slide-in transform
  (app/template.tsx) makes that element a **permanent** containing block /
  stacking context on iOS Safari (the `backwards` fill removes the transform at
  rest, so desktop is fine and it looks correct in dev; this is a mobile-only
  bug). Both `Sheet` and `ModalPortal` portal to body AND re-apply the
  `.ff-section` theme by route. Never hand-roll a `fixed inset-0` page overlay
  again — the whole app was swept onto these two (PRs #471/#472).
- ⚠️⚠️ **Open a committee/house chat through the FEED (`/posts?c=<slug>[&area=]`),
  never the standalone `/committees/<slug>/chat` route.** In the **installed
  PWA** (macOS dock / iOS home screen) navigating to that route fails with
  WebKit's own **"This page couldn't load"** page: the navigation dies in the app
  container *before React runs*, so nothing in-app can catch or report it and the
  screen isn't one the app renders. Opening the **same room** from the Feed works,
  because the Feed renders [`CommitteeChat`](components/CommitteeChat.tsx)
  **`embedded`** (a plain inline column) while the route renders it inside
  `ChatShell`'s `fixed inset-0` full-screen overlay + visualViewport handler —
  the only structural difference. **Every server-side check comes back healthy**
  (HTML 200, RSC payload 200, clean console, in-scope manifest, no redirect), so
  this is invisible outside a real installed PWA — don't "verify" it with curl or
  a headless browser and conclude it's fine. Three fixes failed before the cause
  was found (PR #492 moved to `?area=`, #494 added a `/leads` path, both still
  failed on-device; #495 routed through the Feed). The Feed path's two old
  drawbacks are both already handled: `FeedView`'s **`bootChannelKey`** gate holds
  a "Loading…" instead of flashing the chats list while a `?c=` deep-link
  resolves, and **`&from=<slug>`** makes its Back button return to the committee
  page. Notification deep-links already use the Feed form (migration 0063
  superseded 0030's `/chat?m=`) — keep it that way. The standalone `/chat` +
  `/leads` routes still exist and work as typed URLs; just don't link to them.
- **Loading states** — async pages show pulsing card placeholders
  ([`components/Skeleton.tsx`](components/Skeleton.tsx) `SkeletonList`), not a
  bare "Loading…" line.
- **Formatting** — dates/numbers/currency go through
  [`lib/format.ts`](lib/format.ts). Add new formatters there.
- **`@/*`** path alias maps to repo root (see `tsconfig.json`).
- **`npm install`** relies on `.npmrc` (`legacy-peer-deps=true`).
- **`npm run typecheck`** (`tsc --noEmit`) is the static check — there's no
  ESLint setup (`next lint` was removed in Next 16).
- Client components (`TabBar`, `InstallHint`) carry `"use client"`.
- **App version / update nudge** — each build stamps `NEXT_PUBLIC_BUILD_ID`
  (commit SHA via `VERCEL_GIT_COMMIT_SHA`/`GITHUB_SHA`, a timestamp locally)
  into the bundle **and** writes `public/version.json` — both from one source
  in [`next.config.ts`](next.config.ts) so they can't disagree (`version.json`
  is gitignored — it's a build artifact). [`UpdateBanner`](components/UpdateBanner.tsx)
  (mounted in [`layout.tsx`](app/layout.tsx)) polls `version.json` (on focus +
  every 5 min, `no-store`) and shows a one-tap **Refresh** bar when it differs
  from the running id — so a Home-Screen PWA stuck on an old build gets nudged
  instead of going silently stale, without a manual close/reopen. Refresh clears
  Cache Storage then reloads (the shell is served `must-revalidate`; `sw.js`
  doesn't cache).

## Keep this current

When you add a route, dependency, env var, or change the data model, update
this file and `README.md` in the same commit. Doc drift is the only failure
mode that makes these files harmful.

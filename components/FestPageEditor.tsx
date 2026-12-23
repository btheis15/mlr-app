"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FestCustomCard } from "@/components/FestSections";
import { ColorRow } from "@/components/FestLookEditor";
import { FIELD } from "@/components/Sheet";
import { uploadSiteImage } from "@/lib/appImages";
import { saveFestLayout } from "@/lib/festContent";
import {
  FEST_PAGES,
  FEST_SECTIONS,
  MAX_FEST_CARDS,
  orderedSections,
  safeCardLink,
  type FestCard,
  type FestLayout,
  type FestPageSettings,
  type FestSectionSettings,
} from "@/lib/festLayout";
import { FEST_LOOK_DEFAULTS, sectionColorStyle } from "@/lib/festTheme";
import { useSaveStatus } from "@/lib/hooks";
import type { FestConfigContent } from "@/lib/types";

/**
 * **Page** — the Planner section where organizers arrange the Family Fest pages:
 * move, hide, rename and colour each section, add their own cards, and rename or
 * hide the tabs. Saved as `fest_config.layout` (migration 0230); the shape and its
 * validation live in lib/festLayout.ts.
 *
 * Nothing changes for the family until Save, so half an idea is never live.
 */
export function FestPageEditor({ config, onChanged }: { config: FestConfigContent; onChanged: () => void }) {
  const save = useSaveStatus(5000);
  const saved = JSON.stringify(config.layout);
  const [draft, setDraft] = useState<FestLayout>(config.layout);
  const [open, setOpen] = useState<string | null>(null);
  // The saved copy this draft started from. A reload (someone else saving, or the
  // schedule editor next door) must not wipe edits in progress.
  const base = useRef(saved);
  useEffect(() => {
    setDraft((d) => (JSON.stringify(d) === base.current ? (JSON.parse(saved) as FestLayout) : d));
    base.current = saved;
  }, [saved]);
  const dirty = JSON.stringify(draft) !== saved;

  const order = useMemo(() => orderedSections(draft), [draft]);
  const cards = draft.cards ?? [];

  const move = (key: string, by: -1 | 1) => {
    const next = [...order];
    const i = next.indexOf(key);
    const j = i + by;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    setDraft((d) => ({ ...d, order: next }));
  };
  const setSection = (key: string, patch: FestSectionSettings) =>
    setDraft((d) => ({ ...d, sections: { ...d.sections, [key]: { ...d.sections?.[key], ...patch } } }));
  const setPage = (key: keyof NonNullable<FestLayout["pages"]>, patch: FestPageSettings) =>
    setDraft((d) => ({ ...d, pages: { ...d.pages, [key]: { ...d.pages?.[key], ...patch } } }));
  const setCard = (id: string, patch: Partial<FestCard>) =>
    setDraft((d) => ({ ...d, cards: (d.cards ?? []).map((c) => (c.id === id ? { ...c, ...patch } : c)) }));
  const addCard = () => {
    const id = crypto.randomUUID().slice(0, 8);
    setDraft((d) => ({
      ...d,
      // New cards start near the top, where someone adding one will see it.
      order: [order[0], `card:${id}`, ...order.slice(1)].filter(Boolean),
      cards: [...(d.cards ?? []), { id, title: "" }],
    }));
    setOpen(`card:${id}`);
  };
  const removeCard = (id: string) => {
    const c = cards.find((x) => x.id === id);
    if ((c?.title || c?.body || c?.imageUrl) && !window.confirm(`Remove “${c.title || "this card"}”?`)) return;
    setDraft((d) => {
      const sections = { ...d.sections };
      delete sections[`card:${id}`];
      return { ...d, sections, cards: (d.cards ?? []).filter((x) => x.id !== id), order: order.filter((k) => k !== `card:${id}`) };
    });
  };

  const badLink = cards.find((c) => c.linkUrl?.trim() && !safeCardLink(c.linkUrl));
  const emptyCard = cards.find((c) => !c.title.trim() && !c.body?.trim() && !c.imageUrl);
  const problem = badLink
    ? `The link on “${badLink.title || "your card"}” should start with https://, or / for a page in this app.`
    : emptyCard
      ? "One of your cards is empty. Add a title, some words or a photo, or remove it."
      : null;

  const submit = () =>
    save.run(async () => {
      const { error } = await saveFestLayout({ ...draft, order });
      if (error) return error;
      base.current = JSON.stringify(draft);
      onChanged();
      return "Saved. Everyone sees the new page now.";
    });

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-2xl bg-card p-4 ring-1 ring-border">
        <div>
          <p className="text-sm font-semibold">Sections on the main page</p>
          <p className="mt-0.5 text-xs text-muted">
            Use the arrows to move a section. Tap its name to rename it, add a note or give it a colour.
          </p>
        </div>
        <ul className="space-y-2">
          {order.map((key, i) => {
            const meta = FEST_SECTIONS.find((s) => s.key === key);
            const card = key.startsWith("card:") ? cards.find((c) => `card:${c.id}` === key) : undefined;
            const s = draft.sections?.[key] ?? {};
            const name = card ? card.title || "New card" : (s.title ?? meta?.label ?? key);
            return (
              <li key={key} className="rounded-xl bg-background ring-1 ring-border">
                <div className="flex items-center gap-1 p-1.5">
                  <div className="flex shrink-0">
                    <IconButton label={`Move ${name} up`} disabled={i === 0} onClick={() => move(key, -1)}>↑</IconButton>
                    <IconButton label={`Move ${name} down`} disabled={i === order.length - 1} onClick={() => move(key, 1)}>↓</IconButton>
                  </div>
                  <button
                    type="button"
                    aria-expanded={open === key}
                    onClick={() => setOpen(open === key ? null : key)}
                    className={`press flex min-h-11 min-w-0 flex-1 items-center gap-2 px-1 text-left ${s.hidden ? "opacity-50" : ""}`}
                  >
                    <span aria-hidden>{card ? card.emoji || "📌" : meta?.emoji}</span>
                    <span className="min-w-0 flex-1 break-words text-sm font-semibold leading-tight">{name}</span>
                    {s.color && (
                      <span aria-hidden className="h-4 w-4 shrink-0 rounded-full ring-1 ring-black/20" style={{ backgroundColor: s.color }} />
                    )}
                  </button>
                  <button
                    type="button"
                    aria-label={`${name}: ${s.hidden ? "hidden, tap to show" : "showing, tap to hide"}`}
                    onClick={() => setSection(key, { hidden: s.hidden ? undefined : true })}
                    className={`press min-h-11 shrink-0 rounded-lg px-2 text-xs font-semibold ${s.hidden ? "text-muted" : "text-primary"}`}
                  >
                    {s.hidden ? "Hidden" : "Showing"}
                  </button>
                </div>
                {open === key && (
                  <div className="space-y-3 border-t border-border p-3">
                    {card ? (
                      <CardFields card={card} year={config.year} onChange={(p) => setCard(card.id, p)} onRemove={() => removeCard(card.id)} />
                    ) : (
                      <>
                        {meta && (
                          <p className="text-xs text-muted">
                            {meta.about}
                            {meta.keepWhenLive ? " Hiding it only hides the countdown." : ""}
                          </p>
                        )}
                        {meta?.title && (
                          <TextField label="Title" value={s.title} placeholder={meta.title} max={80} onChange={(title) => setSection(key, { title })} />
                        )}
                        {meta?.note && (
                          <TextField label="Your own note (optional)" value={s.note} max={400} rows={2} onChange={(note) => setSection(key, { note })} />
                        )}
                      </>
                    )}
                    <ColorRow
                      label="Colour"
                      note="Text adjusts itself to stay readable."
                      value={s.color ?? null}
                      fallback={config.look.card ?? FEST_LOOK_DEFAULTS.card}
                      onChange={(v) => setSection(key, { color: v ?? undefined })}
                    />
                    {(card || s.color) && (
                      <div>
                        <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-faint">Preview</p>
                        <div style={sectionColorStyle(config.look, s.color)}>
                        <FestCustomCard card={card ? { ...card, linkUrl: safeCardLink(card.linkUrl) } : { id: "x", emoji: meta?.emoji, title: name, body: s.note ?? meta?.about }} />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <button
          type="button"
          onClick={addCard}
          disabled={cards.length >= MAX_FEST_CARDS}
          className="press w-full rounded-xl border border-dashed border-primary/40 bg-primary/5 py-3 text-sm font-semibold text-primary disabled:opacity-50"
        >
          ＋ Add your own card
        </button>
        <p className="text-xs text-muted">
          A card can hold anything: a packing list, a flyer, a link to buy shirts. Anyone who opens the app can read
          these pages, even signed out, so keep phone numbers and addresses out of them.
        </p>
      </div>

      <div className="space-y-3 rounded-2xl bg-card p-4 ring-1 ring-border">
        <div>
          <p className="text-sm font-semibold">Tabs and page intros</p>
          <p className="mt-0.5 text-xs text-muted">Rename the tabs across the top, hide one, or change what each page says first.</p>
        </div>
        {FEST_PAGES.map((p) => {
          const s = draft.pages?.[p.key] ?? {};
          return (
            <div key={p.key} className="space-y-2 rounded-xl bg-background p-3 ring-1 ring-border">
              <div className="flex items-end gap-2">
                <div className="min-w-0 flex-1">
                  <TextField label={`${p.label} tab`} value={s.label} placeholder={p.label} max={18} onChange={(label) => setPage(p.key, { label })} />
                </div>
                {p.key !== "overview" && (
                  <button
                    type="button"
                    aria-label={`${p.label} tab: ${s.hidden ? "hidden, tap to show" : "showing, tap to hide"}`}
                    onClick={() => setPage(p.key, { hidden: s.hidden ? undefined : true })}
                    className={`press min-h-11 rounded-lg px-2 text-xs font-semibold ${s.hidden ? "text-muted" : "text-primary"}`}
                  >
                    {s.hidden ? "Hidden" : "Showing"}
                  </button>
                )}
              </div>
              {p.title && <TextField label="Page title" value={s.title} placeholder={p.title} max={80} onChange={(title) => setPage(p.key, { title })} />}
              {p.note && <TextField label="Intro" value={s.note} placeholder={p.note} max={400} rows={2} onChange={(note) => setPage(p.key, { note })} />}
            </div>
          );
        })}
      </div>

      <div className="space-y-2 rounded-2xl bg-card p-4 ring-1 ring-border">
        {problem && <p className="text-xs font-medium text-accent">{problem}</p>}
        <p role="status" className="text-center text-xs font-medium text-primary empty:hidden">
          {save.status ?? (dirty && !problem ? "You have changes that aren't saved yet." : null)}
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={submit}
            disabled={!dirty || Boolean(problem) || save.pending}
            className="press min-h-11 flex-1 rounded-xl bg-primary text-sm font-semibold text-white disabled:opacity-50"
          >
            {save.pending ? "Saving…" : "Save page"}
          </button>
          <button
            type="button"
            onClick={() => setDraft(JSON.parse(saved) as FestLayout)}
            disabled={!dirty || save.pending}
            className="press min-h-11 rounded-xl bg-card px-4 text-sm font-semibold text-primary ring-1 ring-border disabled:opacity-40"
          >
            Undo
          </button>
        </div>
      </div>
    </div>
  );
}

function IconButton({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="press flex h-11 w-9 items-center justify-center rounded-lg text-lg font-semibold text-primary disabled:opacity-25"
    >
      {children}
    </button>
  );
}

function TextField({
  label,
  value,
  placeholder,
  max,
  rows,
  onChange,
}: {
  label: string;
  value?: string;
  placeholder?: string;
  max: number;
  rows?: number;
  onChange: (v: string | undefined) => void;
}) {
  const props = {
    value: value ?? "",
    placeholder,
    maxLength: max,
    onChange: (e: { target: { value: string } }) => onChange(e.target.value || undefined),
    className: `${FIELD} w-full`,
  };
  return (
    <label className="block space-y-1">
      <span className="text-xs font-semibold text-muted">{label}</span>
      {rows ? <textarea rows={rows} {...props} /> : <input {...props} />}
    </label>
  );
}

function CardFields({
  card,
  year,
  onChange,
  onRemove,
}: {
  card: FestCard;
  year: number;
  onChange: (p: Partial<FestCard>) => void;
  onRemove: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      onChange({ imageUrl: await uploadSiteImage(file, `fest-card/${year}`) });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <div className="grid grid-cols-[4.5rem_1fr] gap-2">
        <TextField label="Emoji" value={card.emoji} placeholder="📌" max={16} onChange={(emoji) => onChange({ emoji })} />
        <TextField label="Title" value={card.title} placeholder="What to pack" max={120} onChange={(v) => onChange({ title: v ?? "" })} />
      </div>
      <TextField label="Words" value={card.body} max={2000} rows={4} onChange={(body) => onChange({ body })} />
      <input ref={fileRef} type="file" accept="image/*" onChange={pick} className="hidden" />
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={busy}
          className="press min-h-11 rounded-xl bg-primary/10 px-3 text-xs font-semibold text-primary disabled:opacity-50"
        >
          {busy ? "Uploading…" : card.imageUrl ? "Replace photo" : "📷 Add a photo"}
        </button>
        {card.imageUrl && (
          <button type="button" onClick={() => onChange({ imageUrl: undefined })} className="press min-h-11 px-2 text-xs font-semibold text-muted">
            Remove photo
          </button>
        )}
      </div>
      {error && <p className="text-xs font-medium text-accent">{error}</p>}
      <TextField label="Button link (optional)" value={card.linkUrl} placeholder="https://…" max={500} onChange={(linkUrl) => onChange({ linkUrl })} />
      {card.linkUrl && (
        <TextField label="Button words" value={card.linkLabel} placeholder="Open" max={60} onChange={(linkLabel) => onChange({ linkLabel })} />
      )}
      <button type="button" onClick={onRemove} className="press min-h-11 text-xs font-semibold text-accent">
        🗑 Remove this card
      </button>
    </>
  );
}

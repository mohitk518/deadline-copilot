import { useEffect, useMemo, useState } from "react";
import type { Draft, Item, ItemType } from "./lib/types";
import { parseFallback } from "./lib/fallbackParser";
import { downloadIcs } from "./lib/ics";

const KEY = "deadline-copilot.items";
const MAX = 5000;
const TYPES: ItemType[] = ["registration", "submission", "event", "other"];
const SAMPLE = `Hackday Dec by TrishulX: Registration closes 11 Dec 2026 at 11:59 PM. Register at https://unstop.com/hackday
Hackathon submission deadline is 12 Dec 2026, 9:00 PM. Submit at https://unstop.com/submit
Campus Tech Fest kickoff event on 15/01/2027 at 10:00 AM. Details: https://college.example.edu/fest`;

const btn = "rounded-sm bg-ink px-4 py-2 text-paper hover:bg-accent disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent";
const ghost = "rounded-sm border border-ink px-4 py-2 hover:bg-rule focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent";
const inp = "w-full rounded-sm border border-rule bg-paper px-3 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent";

const newId = () => crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;

function daysLeft(date: string) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const [y, m, d] = date.split("-").map(Number);
  const diff = Math.round((new Date(y, m - 1, d).getTime() - today.getTime()) / 86400000);
  if (diff < 0) return { n: -diff, status: "overdue" as const };
  if (diff === 0) return { n: 0, status: "today" as const };
  return { n: diff, status: "upcoming" as const };
}

const fmt = (date: string, time: string | null) => {
  const [y, m, d] = date.split("-").map(Number);
  const day = new Date(y, m - 1, d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  return time ? `${day}, ${time}` : day;
};

function Row({ item, onSave, onDelete }: { item: Item; onSave: (i: Item) => void; onDelete: () => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Item>(item);
  const left = daysLeft(item.date);

  if (editing) {
    return (
      <li className="grid gap-3 border-b border-rule py-5 sm:grid-cols-2">
        <input className={inp} aria-label="Title" value={draft.title}
          onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
        <select className={inp} aria-label="Type" value={draft.type}
          onChange={(e) => setDraft({ ...draft, type: e.target.value as ItemType })}>
          {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <input type="date" className={inp} aria-label="Date" value={draft.date}
          onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
        <input type="time" className={inp} aria-label="Time" value={draft.time ?? ""}
          onChange={(e) => setDraft({ ...draft, time: e.target.value || null })} />
        <input className={`${inp} sm:col-span-2`} aria-label="Link" placeholder="https://" value={draft.link ?? ""}
          onChange={(e) => setDraft({ ...draft, link: e.target.value || null })} />
        <div className="flex gap-3 sm:col-span-2">
          <button className={btn} disabled={!draft.title.trim() || !draft.date}
            onClick={() => { onSave(draft); setEditing(false); }}>Save changes</button>
          <button className={ghost} onClick={() => { setDraft(item); setEditing(false); }}>Cancel</button>
        </div>
      </li>
    );
  }

  return (
    <li className="grid grid-cols-[5.5rem_1fr] gap-4 border-b border-rule py-5 sm:grid-cols-[7rem_1fr_auto]">
      <div>
        <p className="font-serif text-4xl leading-none text-accent">{left.n}</p>
        <p className="mt-1 text-sm text-muted">
          {left.status === "overdue" ? "overdue" : left.status === "today" ? "aaj" : "din baaki"}
        </p>
      </div>
      <div className="min-w-0">
        <h3 className="font-serif text-xl">{item.title}</h3>
        <p className="mt-1 text-sm text-muted">{fmt(item.date, item.time)} · {item.type}</p>
        {item.link && (
          <a href={item.link} target="_blank" rel="noreferrer"
            className="mt-1 inline-block break-all text-sm underline underline-offset-4 hover:text-accent">
            Open link
          </a>
        )}
      </div>
      <div className="col-span-2 flex gap-3 sm:col-span-1 sm:flex-col sm:items-end">
        <button className={ghost} onClick={() => downloadIcs(item)} aria-label={`Download calendar file for ${item.title}`}>.ics</button>
        <button className={ghost} onClick={() => setEditing(true)} aria-label={`Edit ${item.title}`}>Edit</button>
        <button className={ghost} onClick={onDelete} aria-label={`Delete ${item.title}`}>Delete</button>
      </div>
    </li>
  );
}

export default function App() {
  const [text, setText] = useState("");
  const [items, setItems] = useState<Item[]>(() => {
    try { return JSON.parse(localStorage.getItem(KEY) ?? "[]"); } catch { return []; }
  });
  const [filter, setFilter] = useState<"all" | ItemType>("all");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: "error" | "warn" | "info"; msg: string } | null>(null);

  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(items)); }, [items]);

  const visible = useMemo(
    () => items
      .filter((i) => filter === "all" || i.type === filter)
      .sort((a, b) => `${a.date} ${a.time ?? "99:99"}`.localeCompare(`${b.date} ${b.time ?? "99:99"}`)),
    [items, filter]
  );

  async function extract() {
    const t = text.trim();
    if (!t) { setNotice({ kind: "error", msg: "Pehle mail ya text paste karo." }); return; }
    setBusy(true);
    setNotice(null);
    try {
      let found: Draft[];
      let warn: string | undefined;
      try {
        const res = await fetch("/api/extract", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: t }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.status === 400) { setNotice({ kind: "error", msg: data.error ?? "Input galat hai." }); return; }
        if (!res.ok) throw new Error("server");
        found = data.items ?? [];
        warn = data.warning;
      } catch {
        found = parseFallback(t);
        warn = "Server tak nahi pahunch paya. Fallback mode mein extract hua.";
      }
      const fresh = found.map((f) => ({ ...f, id: newId() }));
      setItems((prev) => [...fresh, ...prev]);
      if (fresh.length === 0) setNotice({ kind: "info", msg: "Koi deadline nahi mili, mail paste karo." });
      else if (warn) setNotice({ kind: "warn", msg: warn });
      else setNotice({ kind: "info", msg: `${fresh.length} deadline mili.` });
    } finally {
      setBusy(false);
    }
  }

  const update = (u: Item) => setItems((p) => p.map((i) => (i.id === u.id ? u : i)));
  const remove = (id: string) => setItems((p) => p.filter((i) => i.id !== id));

  return (
    <main className="mx-auto max-w-3xl px-5 py-10 sm:py-16">
      <header>
        <h1 className="font-serif text-5xl">Deadline Copilot</h1>
        <p className="mt-3 text-muted">Mail ya text paste karo. Deadlines, links aur calendar entries ready.</p>
      </header>

      <section className="mt-10">
        <label htmlFor="src" className="block text-sm font-medium">Mail ya text</label>
        <textarea id="src" rows={8} maxLength={MAX} value={text}
          onChange={(e) => setText(e.target.value)}
          className={`${inp} mt-2 p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent`} />
        <p className="mt-1 text-right text-xs text-muted">{text.length}/{MAX}</p>
        <div className="mt-3 flex flex-wrap gap-3">
          <button className={btn} onClick={extract} disabled={busy}>{busy ? "Extract ho raha hai..." : "Extract"}</button>
          <button className={ghost} onClick={() => setText(SAMPLE)}>Load sample mail</button>
        </div>
      </section>

      {notice && (
        <p role="status"
          className={`mt-6 border-l-4 px-4 py-3 text-sm ${
            notice.kind === "error" ? "border-accent bg-rule" :
            notice.kind === "warn" ? "border-warn bg-warnbg text-warn" : "border-ink"}`}>
          {notice.msg}
        </p>
      )}

      <section className="mt-12">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-ink pb-2">
          <h2 className="font-serif text-2xl">Deadlines</h2>
          <label className="text-sm">
            Type{" "}
            <select className="ml-2 rounded-sm border border-rule bg-paper px-2 py-1" value={filter}
              onChange={(e) => setFilter(e.target.value as "all" | ItemType)}>
              <option value="all">All</option>
              {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
        </div>
        {visible.length === 0 ? (
          <p className="py-10 text-muted">
            {items.length === 0 ? "Koi deadline nahi mili, mail paste karo." : "Is filter mein koi item nahi hai."}
          </p>
        ) : (
          <ul>
            {visible.map((i) => (
              <Row key={i.id} item={i} onSave={update} onDelete={() => remove(i.id)} />
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}

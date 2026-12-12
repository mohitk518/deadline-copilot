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
            onClick={() => { onSave(draft); setEditing(false); }}>Save

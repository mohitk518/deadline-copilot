import type { Draft } from "./types";

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

const pad = (n: number) => String(n).padStart(2, "0");

function iso(y: number, m: number, d: number): string | null {
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

const thisYear = () => new Date().getFullYear();

export function findDate(s: string): string | null {
  let m: RegExpMatchArray | null;
  if ((m = s.match(/\b(\d{4})-(\d{2})-(\d{2})\b/))) return iso(+m[1], +m[2], +m[3]);
  if ((m = s.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\b/))) return iso(+m[3], +m[2], +m[1]);
  if ((m = s.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?,?\s*(\d{4})?\b/))) {
    const mo = MONTHS[m[2].slice(0, 3).toLowerCase()];
    if (mo) return iso(+(m[3] ?? thisYear()), mo, +m[1]);
  }
  if ((m = s.match(/\b([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s*(\d{4})?\b/))) {
    const mo = MONTHS[m[1].slice(0, 3).toLowerCase()];
    if (mo) return iso(+(m[3] ?? thisYear()), mo, +m[2]);
  }
  return null;
}

export function findTime(s: string): string | null {
  let m: RegExpMatchArray | null;
  if ((m = s.match(/\b(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\b/i))) {
    let h = +m[1] % 12;
    if (m[3].toLowerCase() === "p") h += 12;
    return `${pad(h)}:${m[2] ?? "00"}`;
  }
  if ((m = s.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/))) return `${pad(+m[1])}:${m[2]}`;
  return null;
}

function classify(line: string): Draft["type"] {
  const l = line.toLowerCase();
  if (/submi|deadline|\bdue\b/.test(l)) return "submission";
  if (/regist|sign ?up|apply/.test(l)) return "registration";
  if (/event|hackathon|workshop|webinar|fest|competition|kickoff|meetup/.test(l)) return "event";
  return "other";
}

/** Regex-based extraction that works without any LLM. Each line/sentence with a date becomes one item. */
export function parseFallback(text: string): Draft[] {
  const seen = new Map<string, Draft>();
  for (const raw of text.split(/\n+|(?<=[.!?])\s+/)) {
    const line = raw.trim();
    const date = findDate(line);
    if (!date) continue;
    const url = line.match(/https?:\/\/[^\s)>\]]+/)?.[0] ?? null;
    const title =
      line.replace(/https?:\/\/[^\s)>\]]+/g, "").replace(/\s+/g, " ").trim()
        .replace(/[,;:\-–\s]+$/, "").slice(0, 120) || "Deadline";
    const key = `${date}|${title.toLowerCase()}`;
    if (!seen.has(key)) {
      seen.set(key, { title, type: classify(line), date, time: findTime(line), link: url, source: "fallback" });
    }
  }
  return [...seen.values()];
}

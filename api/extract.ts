import type { VercelRequest, VercelResponse } from "@vercel/node";

type ItemType = "registration" | "submission" | "event" | "other";
type Draft = {
  title: string;
  type: ItemType;
  date: string;
  time: string | null;
  link: string | null;
  source: "llm" | "fallback";
};

const MAX = 5000;
const TYPES = ["registration", "submission", "event", "other"];
const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};
const SYSTEM = `Return ONLY valid JSON matching the schema. No prose.
Schema: {"items":[{"title":string,"type":"registration"|"submission"|"event"|"other","date":"YYYY-MM-DD","time":"HH:mm" or null,"link":string or null}]}
Extract every registration, submission or event deadline from the user's text. Skip anything without a date.`;

const pad = (n: number) => String(n).padStart(2, "0");

function iso(y: number, m: number, d: number): string | null {
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

function findDate(s: string): string | null {
  const thisYear = new Date().getFullYear();
  let m: RegExpMatchArray | null;
  if ((m = s.match(/\b(\d{4})-(\d{2})-(\d{2})\b/))) return iso(+m[1], +m[2], +m[3]);
  if ((m = s.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\b/))) return iso(+m[3], +m[2], +m[1]);
  if ((m = s.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?,?\s*(\d{4})?\b/))) {
    const mo = MONTHS[m[2].slice(0, 3).toLowerCase()];
    if (mo) return iso(+(m[3] ?? thisYear), mo, +m[1]);
  }
  if ((m = s.match(/\b([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s*(\d{4})?\b/))) {
    const mo = MONTHS[m[1].slice(0, 3).toLowerCase()];
    if (mo) return iso(+(m[3] ?? thisYear), mo, +m[2]);
  }
  return null;
}

function findTime(s: string): string | null {
  let m: RegExpMatchArray | null;
  if ((m = s.match(/\b(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\b/i))) {
    let h = +m[1] % 12;
    if (m[3].toLowerCase() === "p") h += 12;
    return `${pad(h)}:${m[2] ?? "00"}`;
  }
  if ((m = s.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/))) return `${pad(+m[1])}:${m[2]}`;
  return null;
}

function classify(line: string): ItemType {
  const l = line.toLowerCase();
  if (/submi|deadline|\bdue\b/.test(l)) return "submission";
  if (/regist|sign ?up|apply/.test(l)) return "registration";
  if (/event|hackathon|workshop|webinar|fest|competition|kickoff|meetup/.test(l)) return "event";
  return "other";
}

function parseFallback(text: string): Draft[] {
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

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const isValid = (i: any) =>
  typeof i?.title === "string" && TYPES.includes(i?.type) && /^\d{4}-\d{2}-\d{2}$/.test(i?.date);

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "Sirf POST allowed hai." });

  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  if (!text) return res.status(400).json({ error: "Text khali hai." });
  if (text.length > MAX) return res.status(400).json({ error: `Text ${MAX} characters se zyada nahi ho sakta.` });

  const key = process.env.LLM_API_KEY;
  if (!key) {
    return res.status(200).json({
      items: parseFallback(text),
      warning: "LLM key set nahi hai. Fallback mode mein extract hua.",
    });
  }

  try {
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content: text },
        ],
      }),
    });
    if (!r.ok) {
      const errText = await r.text();
      console.error("GROQ_ERROR", r.status, errText);
      throw new Error(`LLM ${r.status}`);
    }
    const data = await r.json();
    const parsed = JSON.parse(data.choices[0].message.content);
    const items = (parsed.items ?? []).filter(isValid).map((i: any) => ({
      title: i.title.slice(0, 120),
      type: i.type,
      date: i.date,
      time: /^\d{2}:\d{2}$/.test(i.time) ? i.time : null,
      link: typeof i.link === "string" ? i.link : null,
      source: "llm" as const,
    }));
    return res.status(200).json({ items });
  } catch (e) {
    console.error("LLM_CATCH", e);
    return res.status(200).json({
      items: parseFallback(text),
      warning: "LLM fail hua. Fallback mode mein extract hua.",
    });
  }
}

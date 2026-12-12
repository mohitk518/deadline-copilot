import type { VercelRequest, VercelResponse } from "@vercel/node";
import { parseFallback } from "../src/lib/fallbackParser";

const MAX = 5000;
const TYPES = ["registration", "submission", "event", "other"];
const SYSTEM = `Return ONLY valid JSON matching the schema. No prose.
Schema: {"items":[{"title":string,"type":"registration"|"submission"|"event"|"other","date":"YYYY-MM-DD","time":"HH:mm" or null,"link":string or null}]}
Extract every registration, submission or event deadline from the user's text. Skip anything without a date.`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const isValid = (i: any) =>
  typeof i?.title === "string" && TYPES.includes(i?.type) && /^\d{4}-\d{2}-\d{2}$/.test(i?.date);

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "Sirf POST allowed hai." });

  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  if (!text) return res.status(400).json({ error: "Text khali hai." });
  if (text.length > MAX) return res.status(400).json({ error: `Text ${MAX} characters se zyada nahi ho sakta.` });

  const key = process.env.LLM_API_KEY; // server-side only, never shipped to the browser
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
    if (!r.ok) throw new Error(`LLM ${r.status}`);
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
  } catch {
    return res.status(200).json({
      items: parseFallback(text),
      warning: "LLM fail hua. Fallback mode mein extract hua.",
    });
  }
}

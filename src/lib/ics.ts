import type { Item } from "./types";

const esc = (s: string) =>
  s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");

// RFC 5545 line folding: lines longer than 75 chars continue with a leading space.
const fold = (line: string) =>
  (line.match(/.{1,73}/g) ?? [""]).join("\r\n ");

const utc = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

export function buildIcs(item: Item): string {
  let start: string;
  let end: string;
  if (item.time) {
    const s = new Date(`${item.date}T${item.time}:00+05:30`).getTime(); // IST
    start = `DTSTART:${utc(s)}`;
    end = `DTEND:${utc(s + 3600_000)}`;
  } else {
    const next = new Date(`${item.date}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    start = `DTSTART;VALUE=DATE:${item.date.replace(/-/g, "")}`;
    end = `DTEND;VALUE=DATE:${next.toISOString().slice(0, 10).replace(/-/g, "")}`;
  }
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Deadline Copilot//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${item.id}@deadline-copilot`,
    `DTSTAMP:${utc(Date.now())}`,
    start,
    end,
    `SUMMARY:${esc(item.title)}`,
    `DESCRIPTION:${esc(`Type: ${item.type}${item.link ? `\nLink: ${item.link}` : ""}`)}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "DESCRIPTION:Deadline kal hai",
    "TRIGGER:-P1D",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}

export function downloadIcs(item: Item) {
  const blob = new Blob([buildIcs(item)], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${item.title.replace(/[^\w]+/g, "-").slice(0, 60) || "deadline"}.ics`;
  a.click();
  URL.revokeObjectURL(url);
}

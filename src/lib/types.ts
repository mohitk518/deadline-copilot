export type ItemType = "registration" | "submission" | "event" | "other";

export interface Item {
  id: string;
  title: string;
  type: ItemType;
  date: string; // YYYY-MM-DD
  time: string | null; // HH:mm
  link: string | null;
  source: "llm" | "fallback";
}

export type Draft = Omit<Item, "id">;

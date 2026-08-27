export type RepeatKind = "daily" | "weekly" | "biweekly" | "monthly";

export const REPEAT_KINDS: RepeatKind[] = [
  "weekly",
  "biweekly",
  "monthly",
  "daily",
];

export const REPEAT_COUNT_MIN = 2;
export const REPEAT_COUNT_MAX = 12;

export function parseRepeatKind(raw: unknown): RepeatKind | null {
  const value = String(raw ?? "").trim().toLowerCase();
  if (value === "daily") return "daily";
  if (value === "weekly") return "weekly";
  if (value === "biweekly") return "biweekly";
  if (value === "monthly") return "monthly";
  return null;
}

export function parseRepeatCount(raw: unknown) {
  const n = Number(raw);
  if (!Number.isInteger(n)) return 1;
  return Math.min(REPEAT_COUNT_MAX, Math.max(1, n));
}

export function isRepeating(kind: RepeatKind | null | undefined, count: number) {
  return Boolean(kind) && count >= REPEAT_COUNT_MIN;
}

export function repeatPhrase(kind: RepeatKind | null | undefined) {
  if (kind === "daily") return "Every day";
  if (kind === "biweekly") return "Every 2 weeks";
  if (kind === "monthly") return "Every month";
  if (kind === "weekly") return "Every week";
  return "";
}

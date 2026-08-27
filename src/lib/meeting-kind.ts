export type MeetingKind = "meet" | "zoom";

export function parseMeetingKind(raw: unknown): MeetingKind | null {
  const value = String(raw ?? "").trim().toLowerCase();
  if (value === "meet" || value === "zoom") return value;
  return null;
}

export function meetingPlace(
  kind: MeetingKind | null | undefined,
  location?: string | null,
) {
  const place = (location ?? "").trim();
  if (place) return place;
  if (kind === "meet") return "Google Meet";
  if (kind === "zoom") return "Zoom";
  return "";
}

export function meetingMailLines(
  url?: string | null,
  passcode?: string | null,
) {
  const href = (url ?? "").trim();
  if (!href) return [] as string[];
  const lines = ["", `Join: ${href}`];
  const code = (passcode ?? "").trim();
  if (code) lines.push(`Passcode: ${code}`);
  return lines;
}

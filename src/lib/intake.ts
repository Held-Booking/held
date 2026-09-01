export const MAX_INTAKE_FIELDS = 8;
export const INTAKE_LABEL_MAX = 80;
export const INTAKE_OPTION_MAX = 60;
export const INTAKE_TEXT_MAX = 400;
export const INTAKE_TEXTAREA_MAX = 2000;
export const MIN_CHOICE_OPTIONS = 2;
export const MAX_CHOICE_OPTIONS = 8;

export type IntakeType = "text" | "textarea" | "choice" | "address" | "checkbox";

export type IntakeField = {
  id: string;
  label: string;
  type: IntakeType;
  required: boolean;
  options: string[];
  /** Shown under checkbox labels. */
  confirmText?: string;
};

export type IntakeAnswer = {
  id: string;
  label: string;
  value: string;
};

const ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;

function isType(value: unknown): value is IntakeType {
  return (
    value === "text" ||
    value === "textarea" ||
    value === "choice" ||
    value === "address" ||
    value === "checkbox"
  );
}

function choiceOptions(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const uniq: string[] = [];
  for (const item of raw) {
    const option = String(item ?? "")
      .trim()
      .slice(0, INTAKE_OPTION_MAX);
    if (option && !uniq.includes(option)) uniq.push(option);
    if (uniq.length >= MAX_CHOICE_OPTIONS) break;
  }
  return uniq;
}

export function parseIntakeFields(raw: unknown): IntakeField[] {
  let value = raw;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(value)) return [];
  const out: IntakeField[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (out.length >= MAX_INTAKE_FIELDS) break;
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const id = String(rec.id ?? "").trim();
    const label = String(rec.label ?? "")
      .trim()
      .slice(0, INTAKE_LABEL_MAX);
    const type = isType(rec.type) ? rec.type : "text";
    if (!ID_RE.test(id) || seen.has(id) || !label) continue;
    seen.add(id);
    const options = type === "choice" ? choiceOptions(rec.options) : [];
    if (type === "choice" && options.length < MIN_CHOICE_OPTIONS) continue;
    const confirmText =
      type === "checkbox"
        ? String(rec.confirmText ?? rec.confirm_text ?? "")
            .trim()
            .slice(0, INTAKE_LABEL_MAX)
        : undefined;
    out.push({
      id,
      label,
      type,
      required: Boolean(rec.required),
      options,
      ...(confirmText ? { confirmText } : {}),
    });
  }
  return out;
}

export function intakeFieldsFromForm(raw: string): {
  error: string | null;
  fields: IntakeField[];
} {
  const text = raw.trim();
  if (!text || text === "[]") return { error: null, fields: [] };
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { error: "Could not save questions.", fields: [] };
  }
  if (!Array.isArray(parsed)) {
    return { error: "Could not save questions.", fields: [] };
  }
  const labeled = parsed.filter(
    (item) =>
      item &&
      typeof item === "object" &&
      String((item as { label?: unknown }).label ?? "").trim(),
  );
  if (labeled.length > MAX_INTAKE_FIELDS) {
    return { error: "Keep questions to 8.", fields: [] };
  }
  for (const item of labeled) {
    const rec = item as Record<string, unknown>;
    const label = String(rec.label ?? "").trim();
    if (label.length > INTAKE_LABEL_MAX) {
      return { error: "Keep each question under 80 characters.", fields: [] };
    }
    if (rec.type === "choice") {
      const options = choiceOptions(rec.options);
      if (options.length < MIN_CHOICE_OPTIONS) {
        return {
          error: `"${label}" needs 2 to 8 options.`,
          fields: [],
        };
      }
    }
  }
  return { error: null, fields: parseIntakeFields(parsed) };
}

export function parseIntakeAnswers(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!ID_RE.test(key)) continue;
    out[key] = String(value ?? "");
  }
  return out;
}

export function intakeReady(
  fields: IntakeField[],
  answers: Record<string, string>,
) {
  return fields.every((field) => {
    if (!field.required) return true;
    if (field.type === "checkbox") return answers[field.id] === "yes";
    return Boolean((answers[field.id] ?? "").trim());
  });
}

export function collectIntake(
  fields: IntakeField[],
  answers: Record<string, string>,
): { error: string | null; rows: IntakeAnswer[] } {
  const rows: IntakeAnswer[] = [];
  for (const field of fields) {
    const value = (answers[field.id] ?? "").trim();
    const max =
      field.type === "textarea" || field.type === "address"
        ? INTAKE_TEXTAREA_MAX
        : INTAKE_TEXT_MAX;
    if (field.type === "checkbox") {
      if (field.required && value !== "yes") {
        return { error: `Confirm ${field.label}.`, rows: [] };
      }
      if (value === "yes") {
        rows.push({
          id: field.id,
          label: field.label,
          value: field.confirmText || "Confirmed",
        });
      }
      continue;
    }
    if (value.length > max) {
      return {
        error: `Keep "${field.label}" under ${max} characters.`,
        rows: [],
      };
    }
    if (field.required && !value) {
      return { error: `Add ${field.label}.`, rows: [] };
    }
    if (field.type === "choice" && value && !field.options.includes(value)) {
      return { error: `Pick an option for ${field.label}.`, rows: [] };
    }
    if (value) {
      rows.push({ id: field.id, label: field.label, value });
    }
  }
  return { error: null, rows };
}

export function parseStoredIntake(raw: unknown): IntakeAnswer[] {
  if (!Array.isArray(raw)) return [];
  const out: IntakeAnswer[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const label = String(rec.label ?? "").trim();
    const value = String(rec.value ?? "").trim();
    if (!label || !value) continue;
    out.push({
      id: String(rec.id ?? ""),
      label,
      value,
    });
  }
  return out;
}

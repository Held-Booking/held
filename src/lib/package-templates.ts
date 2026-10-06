import type { IntakeField } from "@/lib/intake";
import type { ListingKind } from "@/lib/listing-kind";
import type { RepeatKind } from "@/lib/series-kind";

export type PackageTemplateId =
  | "single"
  | "pack"
  | "repeat"
  | "callout"
  | "discovery";

export type PackageTemplateSeed = {
  name: string;
  durationMin: number;
  price: number;
  depositPercent: number;
  note: string;
  location: string;
  sessionCount: number;
  listingKind: ListingKind;
  repeating: boolean;
  repeatKind: RepeatKind | null;
  repeatCount: number;
  virtual: boolean;
  intake: IntakeField[];
};

export const PACKAGE_TEMPLATES: Array<{
  id: PackageTemplateId;
  title: string;
  hint: string;
  growth?: boolean;
}> = [
  {
    id: "single",
    title: "Single appointment",
    hint: "Timed slot, one price.",
  },
  {
    id: "discovery",
    title: "Discovery call",
    hint: "Short intro appointment.",
  },
  {
    id: "callout",
    title: "Service / call-out",
    hint: "Deliverable or on-site job with a held date.",
  },
  {
    id: "pack",
    title: "Multi-visit pack",
    hint: "Prepaid appointment sessions.",
    growth: true,
  },
  {
    id: "repeat",
    title: "Repeating visits",
    hint: "Weekly or monthly appointment series.",
    growth: true,
  },
];

function field(
  label: string,
  type: IntakeField["type"],
  required = true,
  options: string[] = [],
): IntakeField {
  return {
    id: crypto.randomUUID(),
    label,
    type,
    required,
    options,
  };
}

export function packageTemplateSeed(
  id: PackageTemplateId,
  growth: boolean,
): PackageTemplateSeed {
  if (id === "discovery") {
    return {
      name: "Discovery call",
      durationMin: 20,
      price: 0,
      depositPercent: 100,
      note: "A short call to see if you are a fit.",
      location: "",
      sessionCount: 1,
      listingKind: "appointment",
      repeating: false,
      repeatKind: null,
      repeatCount: 1,
      virtual: growth,
      intake: [
        field("What do you want to cover?", "textarea", true),
      ],
    };
  }
  if (id === "callout") {
    return {
      name: "Call-out",
      durationMin: 90,
      price: 150,
      depositPercent: 40,
      note: "Travel and the first hour on site.",
      location: "At your address",
      sessionCount: 1,
      listingKind: "service",
      repeating: false,
      repeatKind: null,
      repeatCount: 1,
      virtual: false,
      intake: [
        field("Job address", "address", true),
        field("Describe the job", "textarea", true),
      ],
    };
  }
  if (id === "pack" && growth) {
    return {
      name: "5-pack",
      durationMin: 60,
      price: 250,
      depositPercent: 30,
      note: "Five visits at this rate.",
      location: "",
      sessionCount: 5,
      listingKind: "appointment",
      repeating: false,
      repeatKind: null,
      repeatCount: 1,
      virtual: false,
      intake: [],
    };
  }
  if (id === "repeat" && growth) {
    return {
      name: "Weekly slot",
      durationMin: 60,
      price: 80,
      depositPercent: 30,
      note: "Same time each week.",
      location: "",
      sessionCount: 1,
      listingKind: "appointment",
      repeating: true,
      repeatKind: "weekly",
      repeatCount: 4,
      virtual: false,
      intake: [],
    };
  }
  return {
    name: "Standard",
    durationMin: 60,
    price: 50,
    depositPercent: 30,
    note: "",
    location: "",
    sessionCount: 1,
    listingKind: "appointment",
    repeating: false,
    repeatKind: null,
    repeatCount: 1,
    virtual: false,
    intake: [field("Anything we should know?", "text", false)],
  };
}

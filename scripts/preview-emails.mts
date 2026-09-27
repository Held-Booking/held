import { writeFileSync, mkdirSync } from "node:fs";
import { heldEmail, welcomeMail } from "../src/lib/email.ts";

mkdirSync("/opt/cursor/artifacts/email-previews", { recursive: true });

const sample = heldEmail({
  subject: "Booking confirmed: Kade",
  preview: "Your deposit is in. The date is held.",
  heading: "Booking confirmed",
  intro:
    "Ada, your visit with Kade is confirmed. The deposit is paid and the date is held.",
  details: [
    { label: "Service", value: "Session" },
    { label: "When", value: "Saturday, 4 Oct 2026, 10:00 WAT" },
    { label: "Deposit", value: "NGN 4,500" },
    { label: "Location", value: "Ikeja, Lagos" },
  ],
  cta: {
    label: "Manage booking",
    href: "https://www.bookheld.app/book/kade/manage/demo",
  },
  note: "Need to move the date? Use Manage booking while that is still allowed.",
});

writeFileSync(
  "/opt/cursor/artifacts/email-previews/booking-confirmed.html",
  sample.html,
);
writeFileSync(
  "/opt/cursor/artifacts/email-previews/welcome.html",
  welcomeMail({
    name: "Ada",
    pageUrl: "https://www.bookheld.app/book/ada",
    dashboardUrl: "https://www.bookheld.app/dashboard",
  }).html,
);

console.log("wrote email previews", sample.html.length);

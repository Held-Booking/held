import { heldEmail, welcomeMail } from "@/lib/email";

export const EMAIL_SAMPLES = {
  welcome: welcomeMail({
    name: "Ada",
    pageUrl: "https://www.bookheld.app/book/ada",
    dashboardUrl: "https://www.bookheld.app/dashboard",
  }),
  confirmed: heldEmail({
    subject: "Booking confirmed: Kade",
    preview: "Your booking with Kade is confirmed. The deposit holds the date.",
    heading: "Booking confirmed",
    intro:
      "Ada, your deposit has been received. Your booking with Kade is confirmed.",
    details: [
      { label: "Professional", value: "Kade" },
      { label: "Service", value: "Portrait session" },
      { label: "When", value: "Saturday, 4 October 2026, 10:00 WAT" },
      { label: "Deposit", value: "NGN 15,000" },
      { label: "WhatsApp", value: "https://wa.me/2348000000000" },
    ],
    cta: {
      label: "Reschedule or cancel",
      href: "https://www.bookheld.app/book/kade/manage/demo",
    },
    note: "Please arrive on time. Use the button above if you need to change or cancel.",
  }),
  reminder: heldEmail({
    subject: "Reminder: Portrait session with Kade",
    preview: "Portrait session with Kade is scheduled for Saturday.",
    heading: "Upcoming booking",
    intro:
      "Ada, this is a reminder for your upcoming booking with Kade. The deposit already holds the date.",
    details: [
      { label: "Professional", value: "Kade" },
      { label: "Service", value: "Portrait session" },
      { label: "When", value: "Saturday, 4 October 2026, 10:00 WAT" },
      { label: "Deposit", value: "NGN 15,000" },
    ],
    cta: {
      label: "Reschedule or cancel",
      href: "https://www.bookheld.app/book/kade/manage/demo",
    },
    note: "If you can no longer attend, please reschedule or cancel in advance.",
  }),
} as const;

export type EmailSampleId = keyof typeof EMAIL_SAMPLES;

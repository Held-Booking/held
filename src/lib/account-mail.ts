import { heldEmail } from "@/lib/email";
import { sendMail } from "@/lib/mail";
import { publicAppUrl } from "@/lib/origin";

export type AccountChangeKind = "password" | "bank" | "whatsapp";

function copy(kind: AccountChangeKind, detail?: string) {
  const settings = `${publicAppUrl()}/dashboard/settings?panel=login`;
  if (kind === "password") {
    return heldEmail({
      subject: "Your Held password changed",
      preview: "If this was not you, reset the password now.",
      heading: "Your password changed.",
      intro: "Someone saved a new password on this Held account.",
      cta: { label: "Open settings", href: settings },
      note: "If this was not you, reset the password from the login page and sign out other devices in Settings.",
    });
  }
  if (kind === "bank") {
    return heldEmail({
      subject: "Your Held payout bank changed",
      preview: "Deposits will go to the bank now on file.",
      heading: "Your payout bank changed.",
      intro: "The bank that receives client deposits on this Held page was updated.",
      details: detail ? [{ label: "Account", value: detail }] : undefined,
      cta: { label: "Review bank", href: `${publicAppUrl()}/dashboard/settings?panel=bank` },
      note: "If this was not you, sign in, check the bank, and change the password.",
    });
  }
  return heldEmail({
    subject: "Your Held WhatsApp number changed",
    preview: "Clients will see the number now on file.",
    heading: "Your WhatsApp number changed.",
    intro: "The WhatsApp number on this Held page was updated.",
    details: [{ label: "WhatsApp", value: detail || "Removed" }],
    cta: { label: "Review WhatsApp", href: `${publicAppUrl()}/dashboard/settings?panel=account` },
    note: "If this was not you, sign in and put your number back, then change the password.",
  });
}

export async function notifyAccountChange(input: {
  to: string | null | undefined;
  kind: AccountChangeKind;
  detail?: string;
}) {
  const to = input.to?.trim() ?? "";
  if (!to.includes("@")) return;
  try {
    await sendMail({ to, ...copy(input.kind, input.detail) });
  } catch {
    // The save still stands if mail does not send.
  }
}

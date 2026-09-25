import { heldEmail } from "@/lib/email";
import { sendMail } from "@/lib/mail";
import { publicAppUrl } from "@/lib/origin";

export type AccountChangeKind = "password" | "bank" | "whatsapp";

function copy(kind: AccountChangeKind, detail?: string) {
  const settings = `${publicAppUrl()}/dashboard/settings?panel=login`;
  if (kind === "password") {
    return heldEmail({
      subject: "Password changed on Held",
      preview: "Your Held account password was changed. If this was not you, reset it now.",
      heading: "Password changed",
      intro: "The password on this Held account was updated successfully.",
      cta: { label: "Open settings", href: settings },
      note: "If you did not make this change, reset your password from the login page and review signed-in devices in Settings.",
    });
  }
  if (kind === "bank") {
    return heldEmail({
      subject: "Payout bank updated on Held",
      preview: "Client deposits will be sent to the bank account now on file.",
      heading: "Payout bank updated",
      intro: "The bank account that receives client deposits for this Held page was updated.",
      details: detail ? [{ label: "Account", value: detail }] : undefined,
      cta: {
        label: "Review bank details",
        href: `${publicAppUrl()}/dashboard/settings?panel=bank`,
      },
      note: "If you did not make this change, sign in, verify the bank details, and change your password.",
    });
  }
  return heldEmail({
    subject: "WhatsApp number updated on Held",
    preview: "Clients will see the WhatsApp number now on file.",
    heading: "WhatsApp number updated",
    intro: "The WhatsApp number on this Held page was updated.",
    details: [{ label: "WhatsApp", value: detail || "Removed" }],
    cta: {
      label: "Review WhatsApp",
      href: `${publicAppUrl()}/dashboard/settings?panel=account`,
    },
    note: "If you did not make this change, sign in, restore your number, and change your password.",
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

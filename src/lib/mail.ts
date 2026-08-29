import { Resend } from "resend";
import { CONTACT } from "@/lib/constants";
import { heldEmail } from "@/lib/email";
import { isResendConfigured } from "@/lib/supabase/config";

function fromAddress() {
  return process.env.RESEND_FROM?.trim() || "Held <onboarding@resend.dev>";
}

function mailFooter() {
  return [
    "",
    CONTACT.legalName,
    CONTACT.addressShort,
    CONTACT.email,
    "https://www.bookheld.app",
  ].join("\n");
}

export async function sendMail(input: {
  to: string;
  subject: string;
  text: string;
  html?: string;
}) {
  if (!isResendConfigured() || !input.to.includes("@")) return false;
  const wrapped = input.html
    ? { html: input.html, text: input.text }
    : heldEmail({
        subject: input.subject,
        preview: input.subject,
        heading: input.subject,
        intro: input.text,
      });
  const resend = new Resend(process.env.RESEND_API_KEY);
  const { error } = await resend.emails.send({
    from: fromAddress(),
    to: input.to,
    subject: input.subject,
    text: `${wrapped.text}${mailFooter()}`,
    html: wrapped.html,
  });
  if (error) throw new Error(error.message);
  return true;
}

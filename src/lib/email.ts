import { BRAND, CONTACT, PRICE, visibleSocials, type SocialId } from "@/lib/constants";
import { publicAppUrl } from "@/lib/origin";

/** Brand tokens aligned with product UI (Apple / Calendly-grade transactional mail). */
const T = {
  ink: "#071a31",
  dim: "#5f6d77",
  line: "rgba(7,26,49,0.10)",
  lineSoft: "rgba(7,26,49,0.07)",
  paper: "#ffffff",
  mist: "#f5f3ee",
  signal: "#0b63f6",
  onPill: "#ffffff",
} as const;

export type MailBlock = {
  subject: string;
  preview: string;
  heading: string;
  intro: string;
  details?: Array<{ label: string; value: string }>;
  paragraphs?: string[];
  cta?: { label: string; href: string };
  note?: string;
};

function esc(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function textParts(block: MailBlock) {
  const lines = [block.heading, "", block.intro];
  if (block.details?.length) {
    lines.push("");
    for (const row of block.details) {
      lines.push(`${row.label}: ${row.value}`);
    }
  }
  if (block.paragraphs?.length) {
    lines.push("", ...block.paragraphs);
  }
  if (block.cta) {
    lines.push("", block.cta.label, block.cta.href);
  }
  if (block.note) {
    lines.push("", block.note);
  }
  return lines.join("\n");
}

/** Absolute icon URLs for email clients (icons only — no network names in the footer). */
function socialIconUrl(id: SocialId) {
  const origin = publicAppUrl().replace(/\/$/, "");
  return `${origin}/email/${id}.svg`;
}

/** Plain-text footer. Socials listed as bare URLs (no network labels). */
export function emailFooterText() {
  const socials = visibleSocials();
  const lines = [
    "",
    "—",
    CONTACT.legalName,
    CONTACT.addressShort,
    CONTACT.email,
    "https://www.bookheld.app",
  ];
  if (socials.length) {
    lines.push("");
    for (const item of socials) {
      lines.push(item.href);
    }
  }
  return lines.join("\n");
}

function emailFooterHtml() {
  const socials = visibleSocials();
  const iconRow = socials.length
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:18px auto 0;">
        <tr>
          ${socials
            .map(
              (item) => `
            <td align="center" style="padding:0 8px;">
              <a href="${esc(item.href)}" style="display:inline-block;line-height:0;" target="_blank" rel="noopener noreferrer">
                <img src="${esc(socialIconUrl(item.id))}" width="22" height="22" alt="" style="display:block;border:0;outline:none;width:22px;height:22px;" />
              </a>
            </td>`,
            )
            .join("")}
        </tr>
      </table>`
    : "";

  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;">
      <tr>
        <td align="center" style="padding:28px 16px 8px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;font-size:12px;line-height:1.65;color:${T.dim};">
          <p style="margin:0 0 4px;color:${T.dim};">${esc(CONTACT.legalName)}</p>
          <p style="margin:0 0 4px;color:${T.dim};">${esc(CONTACT.addressShort)}</p>
          <p style="margin:0;">
            <a href="mailto:${esc(CONTACT.email)}" style="color:${T.dim};text-decoration:none;">${esc(CONTACT.email)}</a>
            <span style="color:${T.line};"> · </span>
            <a href="https://www.bookheld.app" style="color:${T.dim};text-decoration:none;">bookheld.app</a>
          </p>
          ${iconRow}
        </td>
      </tr>
    </table>`;
}

/**
 * Held transactional shell — single-column, mobile-first, Calendly/Apple clarity:
 * wordmark, one headline, short intro, structured details, one CTA, quiet footer with icons.
 */
export function heldEmail(block: MailBlock): {
  subject: string;
  text: string;
  html: string;
} {
  const details = (block.details ?? []).filter((row) => row.value.trim().length > 0);
  const paragraphs = (block.paragraphs ?? []).filter((row) => row.trim().length > 0);

  const detailRows = details
    .map(
      (row) => `
        <tr>
          <td style="padding:14px 0;font-size:13px;line-height:1.4;color:${T.dim};width:38%;vertical-align:top;border-top:1px solid ${T.lineSoft};">${esc(row.label)}</td>
          <td style="padding:14px 0;font-size:15px;line-height:1.45;color:${T.ink};vertical-align:top;border-top:1px solid ${T.lineSoft};font-weight:500;">${esc(row.value)}</td>
        </tr>`,
    )
    .join("");

  const paraHtml = paragraphs
    .map(
      (row) =>
        `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:${T.ink};">${esc(row)}</p>`,
    )
    .join("");

  const ctaHtml = block.cta
    ? `
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin:32px 0 4px;">
        <tr>
          <td align="left" bgcolor="${T.signal}" style="border-radius:10px;">
            <a href="${esc(block.cta.href)}" style="display:inline-block;padding:14px 24px;font-size:15px;font-weight:600;letter-spacing:-0.01em;color:${T.onPill};text-decoration:none;">${esc(block.cta.label)}</a>
          </td>
        </tr>
      </table>`
    : "";

  const noteHtml = block.note
    ? `<p style="margin:28px 0 0;font-size:13px;line-height:1.55;color:${T.dim};">${esc(block.note)}</p>`
    : "";

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="color-scheme" content="light only" />
  <title>${esc(block.subject)}</title>
</head>
<body style="margin:0;padding:0;background:${T.mist};">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(block.preview)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${T.mist};padding:40px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
          <tr>
            <td align="left" style="padding:0 4px 20px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;">
              <p style="margin:0;font-size:20px;font-weight:800;letter-spacing:-0.045em;line-height:1;color:${T.ink};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;">
                <span style="display:inline-block;background:${T.signal};color:${T.ink};border-radius:8px;padding:3px 8px 4px;margin-right:2px;">He</span><span>ld</span><span style="color:${T.signal};">.</span>
              </p>
            </td>
          </tr>
          <tr>
            <td style="background:${T.paper};border:1px solid ${T.line};border-radius:16px;overflow:hidden;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="padding:36px 32px 40px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:${T.ink};">
                    <h1 style="margin:0 0 14px;font-size:24px;line-height:1.25;letter-spacing:-0.03em;font-weight:600;color:${T.ink};">${esc(block.heading)}</h1>
                    <p style="margin:0 0 28px;font-size:16px;line-height:1.6;color:${T.ink};">${esc(block.intro)}</p>
                    ${
                      details.length
                        ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 8px;">${detailRows}</table>`
                        : ""
                    }
                    ${paraHtml ? `<div style="margin:20px 0 0;">${paraHtml}</div>` : ""}
                    ${ctaHtml}
                    ${noteHtml}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td>
              ${emailFooterHtml()}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return {
    subject: block.subject,
    text: textParts(block),
    html,
  };
}

export function trialWarningMail(input: {
  name: string;
  daysLeft: number;
  billingUrl: string;
}) {
  const days = `${input.daysLeft} day${input.daysLeft === 1 ? "" : "s"}`;
  return heldEmail({
    subject: `${days} left on your Held trial`,
    preview: "New deposits pause when the trial ends until Held is paid.",
    heading: `${days} remaining on your trial`,
    intro: `${input.name}, this is your scheduled trial notice. Your dashboard stays available after the trial. Your public page pauses new client deposits until Held is paid.`,
    details: [
      { label: "Time remaining", value: days },
      {
        label: "Starter",
        value: `$${PRICE.monthly}/month or $${PRICE.yearly}/year`,
      },
      {
        label: "Growth",
        value: `$${PRICE.growthMonthly}/month or $${PRICE.growthYearly}/year`,
      },
    ],
    cta: { label: "Choose a plan", href: input.billingUrl },
    note: "Held is a flat subscription. We never take a percentage of your bookings.",
  });
}

export function planPastDueMail(input: { name: string; billingUrl: string }) {
  return heldEmail({
    subject: "Action required · Held payment failed",
    preview: "Your public page has paused new deposits until billing is current.",
    heading: "Payment unsuccessful",
    intro: `${input.name}, we could not collect your Held subscription. Your dashboard remains available. Your public booking page has paused new deposits until payment succeeds.`,
    cta: { label: "Update billing", href: input.billingUrl },
    note: "Existing confirmed bookings are unchanged. Only new deposits are paused.",
  });
}

export function welcomeMail(input: {
  name: string;
  pageUrl: string;
  dashboardUrl: string;
}) {
  return heldEmail({
    subject: "Welcome to Held",
    preview: "Your booking page is ready. Share it when you want clients to book.",
    heading: "Welcome to Held",
    intro: `${input.name}, your booking page is ready. Share your link when you want clients to choose a service, pick a time, and pay a deposit to hold the date.`,
    details: [{ label: "Your page", value: input.pageUrl }],
    cta: { label: "Open dashboard", href: input.dashboardUrl },
    note: "Add services and hours first. Client deposits are sent to your payout bank.",
  });
}

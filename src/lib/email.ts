import { BRAND, CONTACT, PRICE, visibleSocials, type SocialId } from "@/lib/constants";
import { publicAppUrl } from "@/lib/origin";

/**
 * Calendly-grade transactional tokens.
 * Single column, fluid to 600px, tested patterns for Gmail / Apple Mail / Outlook.
 */
const T = {
  ink: "#1a1a1a",
  body: "#333333",
  dim: "#6b7280",
  line: "#e5e7eb",
  paper: "#ffffff",
  mist: "#f3f4f6",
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

function socialIconUrl(id: SocialId) {
  const origin = publicAppUrl().replace(/\/$/, "");
  return `${origin}/email/${id}.svg`;
}

/** Plain text footer for email clients. */
export function emailFooterText() {
  const socials = visibleSocials();
  const lines = [
    "",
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
    ? `<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:16px auto 0;">
        <tr>
          ${socials
            .map(
              (item) => `
            <td align="center" style="padding:0 8px;">
              <a href="${esc(item.href)}" style="display:inline-block;line-height:0;" target="_blank" rel="noopener noreferrer">
                <img src="${esc(socialIconUrl(item.id))}" width="20" height="20" alt="" style="display:block;border:0;outline:none;width:20px;height:20px;" />
              </a>
            </td>`,
            )
            .join("")}
        </tr>
      </table>`
    : "";

  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;">
      <tr>
        <td align="center" class="held-pad" style="padding:24px 24px 8px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;font-size:12px;line-height:1.7;color:${T.dim};">
          <p style="margin:0 0 2px;color:${T.dim};">${esc(CONTACT.legalName)}</p>
          <p style="margin:0 0 8px;color:${T.dim};">${esc(CONTACT.addressShort)}</p>
          <p style="margin:0;">
            <a href="mailto:${esc(CONTACT.email)}" style="color:${T.dim};text-decoration:underline;">${esc(CONTACT.email)}</a>
          </p>
          <p style="margin:6px 0 0;">
            <a href="https://www.bookheld.app" style="color:${T.dim};text-decoration:underline;">bookheld.app</a>
          </p>
          ${iconRow}
        </td>
      </tr>
    </table>`;
}

/**
 * Held transactional shell — Calendly-style: fluid 600px, single column,
 * large tap targets, stacked details, Outlook-safe tables.
 * Edit copy in welcomeMail / notify / booking-mail / remind / account-mail.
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
      (row, index) => `
        <tr>
          <td style="padding:${index === 0 ? "0" : "14px"} 0 0;font-size:13px;line-height:1.4;color:${T.dim};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;">
            ${esc(row.label)}
          </td>
        </tr>
        <tr>
          <td style="padding:4px 0 ${index === details.length - 1 ? "0" : "2px"};font-size:16px;line-height:1.45;color:${T.ink};font-weight:600;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;">
            ${esc(row.value)}
          </td>
        </tr>`,
    )
    .join("");

  const paraHtml = paragraphs
    .map(
      (row) =>
        `<p style="margin:0 0 14px;font-size:16px;line-height:1.6;color:${T.body};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;">${esc(row)}</p>`,
    )
    .join("");

  const ctaHtml = block.cta
    ? `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:28px 0 0;">
        <tr>
          <td align="center">
            <!--[if mso]>
            <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${esc(block.cta.href)}" style="height:48px;v-text-anchor:middle;width:280px;" arcsize="17%" stroke="f" fillcolor="${T.signal}">
              <w:anchorlock/>
              <center style="color:${T.onPill};font-family:Arial,sans-serif;font-size:16px;font-weight:bold;">${esc(block.cta.label)}</center>
            </v:roundrect>
            <![endif]-->
            <!--[if !mso]><!-- -->
            <a href="${esc(block.cta.href)}" style="display:block;width:100%;max-width:100%;box-sizing:border-box;background:${T.signal};border-radius:8px;padding:16px 24px;font-size:16px;font-weight:700;line-height:1.25;letter-spacing:-0.01em;color:${T.onPill};text-decoration:none;text-align:center;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;">${esc(block.cta.label)}</a>
            <!--<![endif]-->
          </td>
        </tr>
      </table>
      <p style="margin:12px 0 0;font-size:13px;line-height:1.5;color:${T.dim};word-break:break-all;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;">
        <a href="${esc(block.cta.href)}" style="color:${T.dim};text-decoration:underline;">${esc(block.cta.href)}</a>
      </p>`
    : "";

  const noteHtml = block.note
    ? `<p style="margin:24px 0 0;font-size:13px;line-height:1.55;color:${T.dim};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;">${esc(block.note)}</p>`
    : "";

  const detailsHtml = details.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 8px;background:${T.mist};border-radius:8px;">
        <tr>
          <td class="held-pad" style="padding:20px 20px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${detailRows}</table>
          </td>
        </tr>
      </table>`
    : "";

  const html = `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="x-apple-disable-message-reformatting" />
  <meta name="color-scheme" content="light only" />
  <meta name="supported-color-schemes" content="light only" />
  <title>${esc(block.subject)}</title>
  <!--[if mso]>
  <noscript>
    <xml>
      <o:OfficeDocumentSettings>
        <o:PixelsPerInch>96</o:PixelsPerInch>
      </o:OfficeDocumentSettings>
    </xml>
  </noscript>
  <style type="text/css">
    table, td, div, h1, p { font-family: Arial, Helvetica, sans-serif !important; }
  </style>
  <![endif]-->
  <style type="text/css">
    html, body { margin: 0 !important; padding: 0 !important; }
    * { -ms-text-size-adjust: 100%; -webkit-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; border-collapse: collapse !important; }
    img { -ms-interpolation-mode: bicubic; border: 0; outline: none; text-decoration: none; }
    a { text-decoration: none; }
    @media only screen and (max-width: 620px) {
      .held-shell { width: 100% !important; max-width: 100% !important; }
      .held-pad { padding-left: 20px !important; padding-right: 20px !important; }
      .held-outer { padding-left: 12px !important; padding-right: 12px !important; }
      .held-h1 { font-size: 22px !important; line-height: 1.3 !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background:${T.mist};width:100%;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;mso-hide:all;">${esc(block.preview)}${"\u00A0".repeat(80)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${T.mist};width:100%;">
    <tr>
      <td align="center" class="held-outer" style="padding:32px 16px;">
        <!--[if mso]>
        <table role="presentation" width="600" cellpadding="0" cellspacing="0"><tr><td>
        <![endif]-->
        <table role="presentation" class="held-shell" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;margin:0 auto;">
          <tr>
            <td align="left" class="held-pad" style="padding:0 8px 20px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;">
              <a href="https://www.bookheld.app" style="text-decoration:none;">
                <img
                  src="${publicAppUrl()}/brand/held-lockup.png"
                  alt="${esc(BRAND.name)}"
                  width="120"
                  height="54"
                  style="display:block;width:120px;max-width:36%;height:auto;border:0;outline:none;"
                />
              </a>
            </td>
          </tr>
          <tr>
            <td style="background:${T.paper};border:1px solid ${T.line};border-radius:12px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td class="held-pad" style="padding:32px 32px 36px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:${T.ink};">
                    <h1 class="held-h1" style="margin:0 0 12px;font-size:26px;line-height:1.25;letter-spacing:-0.02em;font-weight:700;color:${T.ink};">${esc(block.heading)}</h1>
                    <p style="margin:0 0 24px;font-size:16px;line-height:1.6;color:${T.body};">${esc(block.intro)}</p>
                    ${detailsHtml}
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
        <!--[if mso]>
        </td></tr></table>
        <![endif]-->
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
    subject: `${days} left on your Held notice`,
    preview: "Free stays open with a 5% Held fee. Upgrade to Pro for 0% Held fee.",
    heading: `${days} remaining`,
    intro: `${input.name}, your account can stay on Free with a 5% Held fee on successful payments, or upgrade to Pro for $${PRICE.proMonthly}/month and 0% Held fee. Payment processor fees are separate.`,
    details: [
      { label: "Time remaining", value: days },
      {
        label: "Free",
        value: `$0/month, 5% Held fee on successful payments`,
      },
      {
        label: "Pro",
        value: `$${PRICE.proMonthly}/month or $${PRICE.proYearly}/year, 0% Held fee`,
      },
    ],
    cta: { label: "View billing", href: input.billingUrl },
    note: "Payment processor fees are separate from Held’s platform fee.",
  });
}

export function planPastDueMail(input: { name: string; billingUrl: string }) {
  return heldEmail({
    subject: "Action required: Held payment failed",
    preview: "Your account is back on Free with a 5% Held fee until Pro is paid.",
    heading: "Payment unsuccessful",
    intro: `${input.name}, we could not collect your Held Pro subscription. Your dashboard remains available. New successful payments use Free pricing: a 5% Held fee. Upgrade again for 0% Held fee.`,
    cta: { label: "Update billing", href: input.billingUrl },
    note: "Existing confirmed bookings are unchanged. Historical fees are not recalculated. Payment processor fees are separate.",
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
    note: "Add services and availability first. Client deposits are sent to your payout bank.",
  });
}

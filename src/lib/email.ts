import { BRAND, CONTACT, PRICE, visibleSocials } from "@/lib/constants";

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

/** Plain text footer for every outbound message. Social rows appear only when URLs are set in constants. */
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
    lines.push("", "Follow Held");
    for (const item of socials) {
      lines.push(`${item.label}: ${item.href}`);
    }
  }
  return lines.join("\n");
}

function emailFooterHtml() {
  const socials = visibleSocials();
  const socialLinks = socials
    .map(
      (item) =>
        `<a href="${esc(item.href)}" style="color:#0b63f6;text-decoration:none;margin:0 10px 0 0;">${esc(item.label)}</a>`,
    )
    .join("");
  const socialBlock = socials.length
    ? `<p style="margin:14px 0 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.6;color:#5f6d77;">Follow Held<br />${socialLinks}</p>`
    : "";
  return `<p style="margin:18px 8px 0;max-width:560px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.6;color:#5f6d77;">
          ${esc(CONTACT.legalName)} · ${esc(CONTACT.addressShort)}<br />
          <a href="mailto:${esc(CONTACT.email)}" style="color:#0b63f6;text-decoration:none;">${esc(CONTACT.email)}</a>
          · <a href="https://www.bookheld.app" style="color:#0b63f6;text-decoration:none;">bookheld.app</a>
        </p>${socialBlock}`;
}

export function heldEmail(block: MailBlock): { subject: string; text: string; html: string } {
  const details = (block.details ?? []).filter((row) => row.value.trim().length > 0);
  const paragraphs = (block.paragraphs ?? []).filter((row) => row.trim().length > 0);
  const detailRows = details
    .map(
      (row) => `
        <tr>
          <td style="padding:8px 0;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#5f6d77;width:34%;vertical-align:top;">${esc(row.label)}</td>
          <td style="padding:8px 0;font-size:15px;line-height:1.45;color:#071a31;vertical-align:top;">${esc(row.value)}</td>
        </tr>`,
    )
    .join("");

  const paraHtml = paragraphs
    .map(
      (row) =>
        `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:#071a31;">${esc(row)}</p>`,
    )
    .join("");

  const ctaHtml = block.cta
    ? `
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin:28px 0 8px;">
        <tr>
          <td align="left" bgcolor="#0b63f6" style="border-radius:999px;">
            <a href="${esc(block.cta.href)}" style="display:inline-block;padding:13px 22px;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none;">${esc(block.cta.label)}</a>
          </td>
        </tr>
      </table>`
    : "";

  const noteHtml = block.note
    ? `<p style="margin:20px 0 0;font-size:13px;line-height:1.55;color:#5f6d77;">${esc(block.note)}</p>`
    : "";

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${esc(block.subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f4f5f7;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(block.preview)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f5f7;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid rgba(7,26,49,0.1);border-radius:16px;overflow:hidden;">
          <tr>
            <td style="padding:28px 28px 12px;border-bottom:1px solid rgba(7,26,49,0.08);">
              <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:22px;font-weight:800;letter-spacing:-0.04em;color:#071a31;">
                ${esc(BRAND.name)}<span style="color:#0b63f6;">.</span>
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;font-family:Arial,Helvetica,sans-serif;color:#071a31;">
              <h1 style="margin:0 0 12px;font-size:26px;line-height:1.2;letter-spacing:-0.03em;font-weight:600;">${esc(block.heading)}</h1>
              <p style="margin:0 0 20px;font-size:16px;line-height:1.55;color:#071a31;">${esc(block.intro)}</p>
              ${
                details.length
                  ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 8px;border-top:1px solid rgba(7,26,49,0.08);">${detailRows}</table>`
                  : ""
              }
              ${paraHtml}
              ${ctaHtml}
              ${noteHtml}
            </td>
          </tr>
        </table>
        ${emailFooterHtml()}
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
    preview: "New deposits pause when the trial ends, until Held is paid.",
    heading: `${days} remain on the trial.`,
    intro: `${input.name}, this is the midpoint notice. Growth features stay on until the trial ends. After that, the dashboard stays open and the public link pauses new deposits until you pay Held.`,
    details: [
      { label: "Time left", value: days },
      { label: "Starter", value: `$${PRICE.monthly} a month, or $${PRICE.yearly} a year` },
      { label: "Growth", value: `$${PRICE.growthMonthly} a month, or $${PRICE.growthYearly} a year` },
    ],
    cta: { label: "Continue with Held", href: input.billingUrl },
    note: "Held never takes a percentage of your bookings. The subscription is separate from client deposits.",
  });
}

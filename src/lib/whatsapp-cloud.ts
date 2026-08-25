import { whatsappDigits } from "@/lib/whatsapp";

export function isWhatsAppCloudConfigured() {
  const token = (process.env.WHATSAPP_ACCESS_TOKEN ?? "").trim();
  const phoneId = (process.env.WHATSAPP_PHONE_NUMBER_ID ?? "").trim();
  return token.length > 20 && phoneId.length > 5;
}

type CloudResult = { ok: boolean; error?: string };

async function graphSend(payload: Record<string, unknown>): Promise<CloudResult> {
  const token = (process.env.WHATSAPP_ACCESS_TOKEN ?? "").trim();
  const phoneId = (process.env.WHATSAPP_PHONE_NUMBER_ID ?? "").trim();
  if (!token || !phoneId) return { ok: false, error: "WhatsApp Cloud is not configured." };

  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const text = await res.text();
      console.error("WhatsApp Cloud send failed", res.status, text.slice(0, 500));
      return { ok: false, error: text.slice(0, 200) };
    }
    return { ok: true };
  } catch (error) {
    console.error("WhatsApp Cloud send error", error);
    return { ok: false, error: "network" };
  }
}

export async function sendWhatsAppText(to: string, body: string, country = "NG"): Promise<CloudResult> {
  if (!isWhatsAppCloudConfigured()) return { ok: false, error: "not configured" };
  const digits = whatsappDigits(to, country);
  if (digits.length < 10) return { ok: false, error: "bad number" };
  return graphSend({
    messaging_product: "whatsapp",
    to: digits,
    type: "text",
    text: { body, preview_url: true },
  });
}

/** Template must have a single body variable {{1}}. See the ops guide. */
export async function sendWhatsAppTemplate(input: {
  to: string;
  country?: string;
  templateName: string;
  language?: string;
  bodyText: string;
}): Promise<CloudResult> {
  if (!isWhatsAppCloudConfigured()) return { ok: false, error: "not configured" };
  const digits = whatsappDigits(input.to, input.country ?? "NG");
  if (digits.length < 10) return { ok: false, error: "bad number" };
  const name = input.templateName.trim();
  if (!name) return sendWhatsAppText(input.to, input.bodyText, input.country);

  const templated = await graphSend({
    messaging_product: "whatsapp",
    to: digits,
    type: "template",
    template: {
      name,
      language: { code: input.language ?? "en" },
      components: [
        {
          type: "body",
          parameters: [{ type: "text", text: input.bodyText.slice(0, 1024) }],
        },
      ],
    },
  });
  if (templated.ok) return templated;
  return sendWhatsAppText(input.to, input.bodyText, input.country);
}

export async function sendWhatsAppNotice(input: {
  to: string | null | undefined;
  country?: string;
  text: string;
  kind: "booking" | "reminder";
}): Promise<CloudResult> {
  if (!input.to) return { ok: false, error: "no number" };
  const templateName =
    input.kind === "reminder"
      ? (process.env.WHATSAPP_TEMPLATE_REMINDER ?? "").trim()
      : (process.env.WHATSAPP_TEMPLATE_BOOKING ?? "").trim();
  if (templateName) {
    return sendWhatsAppTemplate({
      to: input.to,
      country: input.country,
      templateName,
      bodyText: input.text,
    });
  }
  return sendWhatsAppText(input.to, input.text, input.country);
}

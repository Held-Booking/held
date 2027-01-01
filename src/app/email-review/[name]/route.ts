import { EMAIL_SAMPLES, type EmailSampleId } from "../samples";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ name: string }> },
) {
  if (process.env.VERCEL_ENV === "production") {
    return new Response("Not found", { status: 404 });
  }
  const { name } = await context.params;
  const sample = EMAIL_SAMPLES[name as EmailSampleId];
  if (!sample) {
    return new Response("Not found", { status: 404 });
  }
  return new Response(sample.html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}

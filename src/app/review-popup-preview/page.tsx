import { notFound } from "next/navigation";
import { ReviewPrompt } from "@/components/dashboard/ReviewPrompt";
import { NOINDEX } from "@/lib/seo";

export const metadata = { robots: NOINDEX, title: "Review popup" };

export default async function ReviewPopupPreview({
  searchParams,
}: {
  searchParams: Promise<{ theme?: string }>;
}) {
  if (process.env.NODE_ENV === "production") notFound();

  const query = await searchParams;
  const theme = query.theme === "dark" ? "dark" : "light";

  return (
    <div
      id="dash-app"
      data-theme={theme}
      className="min-h-dvh bg-void p-8 text-paper"
    >
      <p className="text-sm text-dim">Today</p>
      <h1 className="mt-2 font-display text-3xl">Bookings</h1>
      <p className="mt-2 max-w-sm text-sm text-dim">
        Preview only. The card must stay off every edge.
      </p>
      <ReviewPrompt displayName="" />
    </div>
  );
}

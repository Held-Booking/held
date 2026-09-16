import type { Metadata } from "next";
import { StorefrontEditor } from "@/components/dashboard/StorefrontEditor";
import { requireVendor } from "@/lib/supabase/vendor";

export const metadata: Metadata = { title: "Page" };
export const dynamic = "force-dynamic";

export default async function StorefrontPage() {
  const { supabase, user } = await requireVendor();

  const profileSelects = [
    "hero_line, about_body, cancel_policy, expect_body",
    "hero_line, about_body",
    "id",
  ];
  let heroLine = "";
  let about = "";
  let cancelPolicy = "";
  let expectBody = "";
  for (const select of profileSelects) {
    const result = await supabase
      .from("profiles")
      .select(select)
      .eq("id", user.id)
      .maybeSingle();
    if (!result.error) {
      const row = result.data as Record<string, unknown> | null;
      heroLine = (row?.hero_line as string) || "";
      about = (row?.about_body as string) || "";
      cancelPolicy = (row?.cancel_policy as string) || "";
      expectBody = (row?.expect_body as string) || "";
      break;
    }
  }

  const [{ data: quotes }, { data: faqs }] = await Promise.all([
    supabase
      .from("page_testimonials")
      .select("id, quote, attribution, detail")
      .eq("vendor_id", user.id)
      .order("sort_order", { ascending: true }),
    supabase
      .from("page_faqs")
      .select("id, question, answer")
      .eq("vendor_id", user.id)
      .order("sort_order", { ascending: true }),
  ]);

  return (
    <StorefrontEditor
      heroLine={heroLine}
      about={about}
      expectBody={expectBody}
      cancelPolicy={cancelPolicy}
      quotes={(quotes ?? []).map((row) => ({
        id: row.id as string,
        quote: row.quote as string,
        attribution: row.attribution as string,
        detail: (row.detail as string) || "",
      }))}
      faqs={(faqs ?? []).map((row) => ({
        id: row.id as string,
        q: row.question as string,
        a: row.answer as string,
      }))}
    />
  );
}

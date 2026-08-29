import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Hours" };

export default function AvailabilityPage() {
  redirect("/dashboard/settings?panel=hours");
}

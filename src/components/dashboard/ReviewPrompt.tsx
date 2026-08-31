"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";
import { SocialLinks } from "@/components/brand/SocialLinks";
import { DashDialog } from "@/components/dashboard/DashDialog";
import { ReviewAsk } from "@/components/dashboard/ReviewAsk";
import { hideReviewPrompt } from "@/app/dashboard/actions";
import { visibleSocials } from "@/lib/constants";

export function ReviewPrompt({ displayName }: { displayName: string }) {
  const path = usePathname();
  const [open, setOpen] = useState(true);
  const socials = visibleSocials();

  if (!open) return null;
  if (path.startsWith("/dashboard/settings")) return null;

  async function dismiss() {
    setOpen(false);
    await hideReviewPrompt();
  }

  return (
    <DashDialog
      open={open}
      title="A date just landed."
      description="One sentence, if the page did the work. Skip if now is not the time. Held will ask again after the next booking."
      onClose={() => {
        void dismiss();
      }}
    >
      <ReviewAsk
        displayName={displayName}
        allowDismiss
        compact
        onDismissed={() => setOpen(false)}
        onSaved={() => setOpen(false)}
      />
      {socials.length > 0 ? (
        <div className="mt-6 border-t border-line pt-4">
          <p className="text-[10px] uppercase tracking-[0.28em] text-signal">Held elsewhere</p>
          <p className="mt-2 text-sm text-dim">
            Public profiles. Not a booking inbox.
          </p>
          <SocialLinks className="mt-2" muted />
        </div>
      ) : null}
    </DashDialog>
  );
}

"use client";

import { useEffect } from "react";

export function ConfirmRefresh({ paid }: { paid: boolean }) {
  useEffect(() => {
    if (paid) return;
    const key = `held_confirm_${window.location.pathname}${window.location.search}`;
    const tries = Number(sessionStorage.getItem(key) ?? "0");
    if (tries >= 3) return;
    const timer = window.setTimeout(() => {
      sessionStorage.setItem(key, String(tries + 1));
      window.location.reload();
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [paid]);
  return null;
}

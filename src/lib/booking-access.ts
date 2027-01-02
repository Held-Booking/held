import { timingSafeEqual } from "node:crypto";

/** HttpOnly cookie set when checkout creates a hold. Not a management token. */
export const HOLD_COOKIE = "held_hold";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const HOLD_TOKEN_RE = /^[0-9a-f]{36}$/i;

export type HoldCookie = {
  bookingId: string;
  holdToken: string;
};

export function holdCookieValue(bookingId: string, holdToken: string) {
  return `${bookingId}.${holdToken}`;
}

export function parseHoldCookie(raw: string | null | undefined): HoldCookie | null {
  const value = String(raw ?? "").trim();
  const dot = value.indexOf(".");
  if (dot < 1) return null;
  const bookingId = value.slice(0, dot);
  const holdToken = value.slice(dot + 1);
  if (!UUID_RE.test(bookingId) || !HOLD_TOKEN_RE.test(holdToken)) return null;
  return { bookingId, holdToken };
}

export function manageTokenLooksValid(token: string) {
  return UUID_RE.test(token.trim());
}

function sameSecret(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * The success page may reveal the manage link only to the browser that
 * created the hold, or to a portal session for the same customer email.
 * A booking id or payment reference is not enough.
 */
export function customerMaySeeManageLink(input: {
  bookingId: string;
  holdToken: string | null | undefined;
  customerEmail: string | null | undefined;
  holdCookie: HoldCookie | null;
  portalEmail: string | null | undefined;
}) {
  const holdToken = String(input.holdToken ?? "").trim();
  if (
    input.holdCookie &&
    holdToken &&
    input.holdCookie.bookingId === input.bookingId &&
    sameSecret(input.holdCookie.holdToken, holdToken)
  ) {
    return true;
  }

  const customer = String(input.customerEmail ?? "")
    .trim()
    .toLowerCase();
  const portal = String(input.portalEmail ?? "")
    .trim()
    .toLowerCase();
  return Boolean(customer && portal && customer === portal);
}

export function holdCookieOptions(secure: boolean) {
  return {
    httpOnly: true,
    secure,
    sameSite: "lax" as const,
    path: "/",
    maxAge: 2 * 60 * 60,
  };
}

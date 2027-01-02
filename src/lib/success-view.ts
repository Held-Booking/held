import {
  customerMaySeeManageLink,
  type HoldCookie,
} from "@/lib/booking-access";

export type SuccessBookingState = {
  bookingId: string;
  vendorId: string;
  status: string;
  holdToken?: string | null;
  customerEmail?: string | null;
  seriesStatuses?: string[];
  fulfillmentStatus?: string | null;
};

export function bookingBelongsToVendor(
  bookingVendorId: string | null | undefined,
  slugVendorId: string | null | undefined,
) {
  return Boolean(
    bookingVendorId && slugVendorId && bookingVendorId === slugVendorId,
  );
}

export function bookingGroupConfirmed(booking: SuccessBookingState) {
  if (
    booking.fulfillmentStatus &&
    booking.fulfillmentStatus !== "allocated"
  ) {
    return false;
  }
  if (booking.status !== "confirmed") return false;
  const members = booking.seriesStatuses ?? [];
  if (members.some((status) => status === "pending")) return false;
  if (booking.fulfillmentStatus === "allocated") return true;
  if (members.length === 0) return true;
  return members.every(
    (status) => status === "confirmed" || status === "completed",
  );
}

export function customerMaySeePrivateBookingDetails(input: {
  bookingId: string;
  holdToken: string | null | undefined;
  customerEmail: string | null | undefined;
  holdCookie: HoldCookie | null;
  portalEmail: string | null | undefined;
}) {
  return customerMaySeeManageLink(input);
}

export function successPageDisclosure(input: {
  vendorMatch: boolean;
  bookingConfirmed: boolean;
  paymentRecorded: boolean;
  authorized: boolean;
  bookingCancelled?: boolean;
}) {
  if (!input.vendorMatch) {
    return {
      showBooked: false,
      showPrivateDetails: false,
      showManageLink: false,
      unallocated: false,
      cancelled: false,
      rejected: true,
    };
  }

  const confirmed = input.paymentRecorded && input.bookingConfirmed;
  const cancelled = Boolean(input.bookingCancelled) && !confirmed;
  return {
    showBooked: confirmed,
    showPrivateDetails: confirmed && input.authorized,
    showManageLink: confirmed && input.authorized,
    unallocated: input.paymentRecorded && !input.bookingConfirmed && !cancelled,
    cancelled,
    rejected: false,
  };
}

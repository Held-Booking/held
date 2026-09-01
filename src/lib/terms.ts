export type BookingTerms =
  | "service"
  | "session"
  | "appointment"
  | "job"
  | "consultation"
  | "lesson";

export const BOOKING_TERMS_OPTIONS: Array<{
  id: BookingTerms;
  label: string;
  hint: string;
}> = [
  { id: "service", label: "Service", hint: "Barbers, cleaners, trades" },
  { id: "session", label: "Session", hint: "Photographers, coaches" },
  { id: "appointment", label: "Appointment", hint: "Clinics, salons" },
  { id: "job", label: "Job", hint: "Call-outs, repairs" },
  { id: "consultation", label: "Consultation", hint: "Lawyers, advisors" },
  { id: "lesson", label: "Lesson", hint: "Tutors, teachers" },
];

const SET = new Set<string>(BOOKING_TERMS_OPTIONS.map((item) => item.id));

export function parseBookingTerms(raw: unknown): BookingTerms {
  const value = String(raw ?? "").trim().toLowerCase();
  return SET.has(value) ? (value as BookingTerms) : "service";
}

export type ProTerms = {
  package: string;
  packages: string;
  booking: string;
  bookings: string;
  complete: string;
  noShow: string;
  visit: string;
  visits: string;
  create: string;
};

const LABELS: Record<BookingTerms, ProTerms> = {
  service: {
    package: "Service",
    packages: "Services",
    booking: "Booking",
    bookings: "Bookings",
    complete: "Done",
    noShow: "Did not show",
    visit: "Visit",
    visits: "Visits",
    create: "Add service",
  },
  session: {
    package: "Package",
    packages: "Packages",
    booking: "Booking",
    bookings: "Bookings",
    complete: "Complete",
    noShow: "Did not show",
    visit: "Session",
    visits: "Sessions",
    create: "Add package",
  },
  appointment: {
    package: "Appointment type",
    packages: "Appointment types",
    booking: "Appointment",
    bookings: "Appointments",
    complete: "Seen",
    noShow: "Did not show",
    visit: "Visit",
    visits: "Visits",
    create: "Add type",
  },
  job: {
    package: "Job type",
    packages: "Job types",
    booking: "Job",
    bookings: "Jobs",
    complete: "Finished",
    noShow: "Did not show",
    visit: "Job",
    visits: "Jobs",
    create: "Add job type",
  },
  consultation: {
    package: "Consultation",
    packages: "Consultations",
    booking: "Consultation",
    bookings: "Consultations",
    complete: "Held",
    noShow: "Did not show",
    visit: "Consult",
    visits: "Consults",
    create: "Add consultation",
  },
  lesson: {
    package: "Lesson",
    packages: "Lessons",
    booking: "Lesson",
    bookings: "Lessons",
    complete: "Taught",
    noShow: "Did not show",
    visit: "Lesson",
    visits: "Lessons",
    create: "Add lesson",
  },
};

export function proTerms(raw: unknown): ProTerms {
  return LABELS[parseBookingTerms(raw)];
}

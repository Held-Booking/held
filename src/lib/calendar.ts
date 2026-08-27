function stamp(date: Date) {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

function icsEscape(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}

export function googleCalendarUrl(input: {
  title: string;
  start: Date;
  end: Date;
  details?: string;
  location?: string;
}) {
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: input.title,
    dates: `${stamp(input.start)}/${stamp(input.end)}`,
  });
  if (input.details) params.set("details", input.details);
  if (input.location) params.set("location", input.location);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function icsCalendar(input: {
  uid: string;
  title: string;
  start: Date;
  end: Date;
  details?: string;
  location?: string;
}) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Held//Booking//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${icsEscape(input.uid)}`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(input.start)}`,
    `DTEND:${stamp(input.end)}`,
    `SUMMARY:${icsEscape(input.title)}`,
  ];
  if (input.details) lines.push(`DESCRIPTION:${icsEscape(input.details)}`);
  if (input.location) lines.push(`LOCATION:${icsEscape(input.location)}`);
  lines.push("END:VEVENT", "END:VCALENDAR");
  return `${lines.join("\r\n")}\r\n`;
}

export function icsHref(input: {
  title: string;
  start: Date;
  end: Date;
  details?: string;
  location?: string;
}) {
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(
    icsCalendar({
      ...input,
      uid: `${stamp(input.start)}-held@held`,
    }),
  )}`;
}

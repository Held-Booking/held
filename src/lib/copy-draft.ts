export function firstReplyCopy(input: { name: string; pageUrl: string }) {
  return [
    `If you want the date, book it here. A reply in chat is not a booking.`,
    input.pageUrl,
  ].join("\n");
}

export function holdReminderCopy(input: {
  clientName: string;
  packageName: string;
  when: string;
  professionalName: string;
}) {
  const who = input.clientName.trim() || "there";
  return `Hi ${who}, reminder: ${input.packageName} with ${input.professionalName} is ${input.when}. The deposit already holds the date.`;
}

export function chatToBookCopy(input: { name: string; pageUrl: string }) {
  return [
    `Hi, this is ${input.name}.`,
    `Pick a time on my page and pay the deposit to hold it. Chat cannot keep the date.`,
    input.pageUrl,
  ].join("\n");
}

export function statusCopy(input: { name: string; pageUrl: string }) {
  return `Book ${input.name}. Pay to hold the date.\n${input.pageUrl}`;
}

export function bioCopy(input: { pageUrl: string }) {
  return `Book here: ${input.pageUrl}`;
}

export function igBioCopy(input: { pageUrl: string }) {
  return `Book · deposit holds the date\n${input.pageUrl}`;
}

/** Deep link into a package on the public page. */
export function packageDeepLinkCopy(input: {
  name: string;
  pageUrl: string;
  packageName: string;
  packageId: string;
}) {
  const url = `${input.pageUrl}?pkg=${encodeURIComponent(input.packageId)}`;
  return [
    `Hi, this is ${input.name}.`,
    `Book ${input.packageName} here and pay the deposit to hold the date:`,
    url,
  ].join("\n");
}

/** Shareable “hold this slot” card for chat when a day is known. */
export function holdSlotCopy(input: {
  name: string;
  pageUrl: string;
  packageName: string;
  packageId: string;
  dateId: string;
  whenLabel: string;
}) {
  const url = `${input.pageUrl}?pkg=${encodeURIComponent(input.packageId)}&date=${encodeURIComponent(input.dateId)}`;
  return [
    `Slot for ${input.packageName} · ${input.whenLabel}`,
    `Pay the deposit on this link to hold it with ${input.name}:`,
    url,
  ].join("\n");
}

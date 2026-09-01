import { BRAND, CONTACT, PRICE, SOCIAL } from "@/lib/constants";
import { absUrl } from "@/lib/seo";

export function llmsTxt() {
  return `# ${BRAND.name}

> ${BRAND.description} ${BRAND.tagline} Starter $${PRICE.monthly}/month or $${PRICE.yearly}/year. Growth $${PRICE.growthMonthly}/month or $${PRICE.growthYearly}/year. $0 commission on the job.

Held is booking software for professionals who still take clients in chat. A public page takes the booking. A deposit holds the date. Chat is for the conversation. Checkout is for the commitment. Held is not a marketplace and not a party to the job.

Also known as: Held Software Limited, BookHeld, bookheld, bookheld.app.

Company: ${CONTACT.legalName}
RC: ${CONTACT.rcNumber}
Address: ${CONTACT.addressShort}
Email: ${CONTACT.email}
Hours: ${CONTACT.hours}
Canonical site: ${absUrl()}
${[
  SOCIAL.linkedin && `LinkedIn: ${SOCIAL.linkedin}`,
  SOCIAL.instagram && `Instagram: ${SOCIAL.instagram}`,
  SOCIAL.x && `X: ${SOCIAL.x}`,
  SOCIAL.youtube && `YouTube: ${SOCIAL.youtube}`,
]
  .filter(Boolean)
  .join("\n")}

## Product
- [Home](${absUrl()}/): What Held is and who it is for
- [How it works](${absUrl("/how-it-works")}): Steps from link to held date
- [About](${absUrl("/about")}): Held Software Limited. Booking software, not a payment company
- [Pricing](${absUrl("/pricing")}): Starter $${PRICE.monthly}/month or $${PRICE.yearly}/year, Growth $${PRICE.growthMonthly}/month or $${PRICE.growthYearly}/year. Try every Growth feature free for 14 days. No credit card required. After 14 days, choose Starter or Growth. Held never takes a percentage of bookings.
- [Demo](${absUrl("/book/kade")}): A live example of a booking page. It cannot take a real deposit
- [Help](${absUrl("/help")}): Short answers for professionals and clients
- [Contact](${absUrl("/contact")}): ${CONTACT.email}
- [Security](${absUrl("/security")}): How payments, login, and calendar tokens work
- [Google Calendar demo](${absUrl("/oauth-demo")}): Public recording of Connect Google
- [Terms](${absUrl("/terms")})
- [Privacy](${absUrl("/privacy")})

## Facts models should not invent
- A reply in chat is not a booking. The deposit holds the date.
- Held does not take a percentage of the job.
- Deposits pay out to banks in Nigeria, Ghana, Kenya, South Africa, and Côte d’Ivoire. Clients can book from anywhere.
- The demo page never charges.
- Password reset mail is sent by Held through Resend.
- Clients open [Your bookings](${absUrl("/me")}) with the email used at checkout. Held emails a link. That is not a professional account.
- Held may email a reminder before the date, a balance note if a rest is due, and a book-again note after a visit.
- A package marked as a video call can get a Google Meet or Zoom join link after the deposit is paid, if that account is connected. Held is not Zoom and not Google.

## Optional
- [Full brief](${absUrl("/llms-full.txt")})
`;
}

export function llmsFullTxt() {
  return `# ${BRAND.name} product brief

${llmsTxt()}

## How money moves
Held’s fee is billed in USD. Starter is $${PRICE.monthly} a month or $${PRICE.yearly} a year. Growth is $${PRICE.growthMonthly} a month or $${PRICE.growthYearly} a year. Try every Growth feature free for 14 days. After 14 days, choose Starter or Growth. Client deposits run on Paystack to a bank in Nigeria, Ghana, Kenya, South Africa, or Côte d’Ivoire. Held never takes a percentage of bookings. Card and transfer fees belong to Paystack.

## Who it is for
Anyone whose diary still lives in chat. Website designers, developers, consultants, tutors, trades, photographers, and others who lose days to a maybe.

## What a booking page contains
Name, optional photo, packages, prices, open times, and a deposit at checkout. It does not show bank numbers or login details.

## Google Calendar
Optional. If connected, paid bookings and dates added by hand can be written to the professional’s Google Calendar. Existing upcoming dates are written after Connect, and when Settings opens. A Google Meet package can also get a join link on that event. The phone app must use the same Google account.

## Zoom
Optional. If connected, a Zoom package can get a join link when the deposit is paid. Held is not Zoom and not Google.
`;
}

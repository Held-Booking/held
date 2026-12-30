import { NextRequest, NextResponse } from "next/server";
import { clientCountryFromRequest, quoteForStudio } from "@/lib/fx";

export async function GET(request: NextRequest) {
  const studioCurrency = (
    request.nextUrl.searchParams.get("currency") ?? "NGN"
  ).toUpperCase();
  const quote = await quoteForStudio({
    studioCurrency,
    clientCountry: clientCountryFromRequest(request),
  });
  return NextResponse.json(quote);
}

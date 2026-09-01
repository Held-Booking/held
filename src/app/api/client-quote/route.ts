import { NextRequest, NextResponse } from "next/server";
import {
  chargeCurrencyForClient,
  clientCountryFromRequest,
  displayCurrencyForClient,
  fxRates,
} from "@/lib/fx";

export async function GET(request: NextRequest) {
  const studioCurrency = (
    request.nextUrl.searchParams.get("currency") ?? "NGN"
  ).toUpperCase();
  const clientCountry = clientCountryFromRequest(request);
  const display = displayCurrencyForClient({
    studioCurrency,
    clientCountry,
  });
  const charge = chargeCurrencyForClient({
    studioCurrency,
    clientCountry,
  });
  const rates =
    display !== studioCurrency || charge !== studioCurrency
      ? await fxRates(studioCurrency)
      : null;

  return NextResponse.json({
    studio: studioCurrency,
    display,
    charge,
    rates,
  });
}

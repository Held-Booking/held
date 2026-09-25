"use client";

import { useEffect, useState, useTransition } from "react";
import { disconnectGoogle, disconnectZoom, pushLastBookingToGoogle, removePhoto, resolveBank, saveBank, saveBio, saveDisplayName, savePhoto, savePayout, saveWhatsapp } from "@/app/dashboard/actions";
import {
  COUNTRIES,
  countryMeta,
  NO_PAYOUT_MESSAGE,
  PAYOUT_BANK_COUNTRIES,
  PAYSTACK_COUNTRIES,
} from "@/lib/gateways";
import { PasswordSettings } from "@/components/dashboard/PasswordSettings";
import { SecuritySettings } from "@/components/dashboard/SecuritySettings";
import { DashPageHeader } from "@/components/dashboard/DashPageHeader";
import { squarePagePhoto } from "@/lib/page-photo";
import type { Messages } from "@/lib/i18n";

type Bank = { name: string; code: string };

function SectionStatus({
  error,
  saved,
  okLabel,
}: {
  error?: string | null;
  saved?: boolean;
  okLabel: string;
}) {
  if (!error && !saved) return null;
  return error ? (
    <p className="rounded-xl border border-line bg-void-2 px-4 py-3 text-sm">{error}</p>
  ) : (
    <p className="rounded-xl border border-signal/40 bg-signal/10 px-4 py-3 text-sm">{okLabel}</p>
  );
}

export function PayoutSettings({
  email,
  displayName,
  slug,
  country,
  currency,
  bio,
  whatsapp,
  bankCode,
  accountNumber,
  accountName,
  connected,
  photo,
  googleOn = false,
  googleReady = false,
  googleTitle = "Google Calendar",
  googleOnCopy = "New bookings land on your Google Calendar.",
  googleOffCopy = "Connect Google to put bookings on your calendar.",
  googleRedirectUri = "https://bookheld.app/api/google/callback",
  appUrl = "https://bookheld.app",
  connectGoogle = "Connect Google",
  googlePush = "Write last booking to Google",
  googleOpenEvent = "Open the last Held event in Google Calendar",
  googleEventUrl = null,
  googleSyncNote = null,
  zoomOn = false,
  zoomReady = false,
  zoomTitle = "Zoom",
  zoomOnCopy = "Zoom packages get a join link when the booking is paid.",
  zoomOffCopy = "Connect Zoom to make a join link for Zoom packages.",
  connectZoom = "Connect Zoom",
  zoomRedirectUri = "https://www.bookheld.app/api/zoom/callback",
  passwordCopy,
  hideChrome = false,
  only,
  mfaOn = false,
}: {
  country: string;
  currency: string;
  bio: string;
  whatsapp: string;
  bankCode: string;
  accountNumber: string;
  accountName: string;
  connected: boolean;
  photo: string;
  googleOn?: boolean;
  googleReady?: boolean;
  googleTitle?: string;
  googleOnCopy?: string;
  googleOffCopy?: string;
  googleRedirectUri?: string;
  appUrl?: string;
  connectGoogle?: string;
  googlePush?: string;
  googleOpenEvent?: string;
  googleEventUrl?: string | null;
  googleSyncNote?: string | null;
  zoomOn?: boolean;
  zoomReady?: boolean;
  zoomTitle?: string;
  zoomOnCopy?: string;
  zoomOffCopy?: string;
  connectZoom?: string;
  zoomRedirectUri?: string;
  passwordCopy?: Messages["auth"];
  email: string;
  displayName: string;
  slug: string;
  hideChrome?: boolean;
  only?: "profile" | "login" | "calendars" | "bank";
  mfaOn?: boolean;
}) {
  const paystackCountry = PAYSTACK_COUNTRIES.has(country.toUpperCase());
  const countryChoices = COUNTRIES.some((item) => item.id === country)
    ? COUNTRIES
    : [countryMeta(country), ...COUNTRIES];
  const [sectionError, setSectionError] = useState<Record<string, string | null>>({});
  const [sectionSaved, setSectionSaved] = useState<Record<string, boolean>>({});
  const [pending, startTransition] = useTransition();

  function markError(section: string, message: string | null) {
    setSectionError((prev) => ({ ...prev, [section]: message }));
    if (message) setSectionSaved((prev) => ({ ...prev, [section]: false }));
  }
  function markSaved(section: string) {
    setSectionError((prev) => ({ ...prev, [section]: null }));
    setSectionSaved((prev) => ({ ...prev, [section]: true }));
  }
  function clearSection(section: string) {
    setSectionError((prev) => ({ ...prev, [section]: null }));
    setSectionSaved((prev) => ({ ...prev, [section]: false }));
  }
  const [banks, setBanks] = useState<Bank[]>([]);
  const [banksLoading, setBanksLoading] = useState(paystackCountry);
  const [banksError, setBanksError] = useState<string | null>(null);
  const [verifiedName, setVerifiedName] = useState(accountName);
  const [googleHint, setGoogleHint] = useState<string | null>(null);
  const [zoomHint, setZoomHint] = useState<string | null>(null);
  const [photoUrl, setPhotoUrl] = useState(photo);
  const [photoReady, setPhotoReady] = useState<File | null>(null);
  useEffect(() => {
    setPhotoUrl(photo);
  }, [photo]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const err = params.get("google");
    const reasonRaw = params.get("reason") ?? "";
    const reason = reasonRaw.toLowerCase();
    if (!err) return;
    if (err === "ok") {
      setGoogleHint("Google Calendar is connected. New bookings will land on it.");
      return;
    }
    if (err === "access_denied") {
      setGoogleHint(
        "Google blocked connect. Add this Gmail as a test user in Google Cloud, or try again if you tapped Cancel.",
      );
      return;
    }
    if (err === "redirect_uri_mismatch" || reason.includes("redirect_uri")) {
      setGoogleHint(
        `Google rejected the return address. In Google Cloud → Credentials → your Web client, Authorized redirect URI must be exactly: ${googleRedirectUri}`,
      );
      return;
    }
    if (err === "state") {
      setGoogleHint(
        "Connect was interrupted. Open Settings on https://www.bookheld.app and tap Connect Google again.",
      );
      return;
    }
    if (reason.includes("refresh token")) {
      setGoogleHint(
        "Google connected but did not keep access. Turn on the Google Calendar API, add your Gmail as a test user, remove Held from Google Account → Security → Third-party access, then connect again.",
      );
      return;
    }
    if (err === "token" && reasonRaw) {
      setGoogleHint(`Google could not finish connect: ${reasonRaw}`);
      return;
    }
    setGoogleHint(
      "Google could not finish connect. Try again from https://www.bookheld.app/dashboard/settings",
    );
  }, [googleRedirectUri]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const err = params.get("zoom");
    const reasonRaw = params.get("reason") ?? "";
    const reason = reasonRaw.toLowerCase();
    if (!err) return;
    if (err === "ok") {
      setZoomHint("Zoom is connected. Zoom packages will get a join link after a paid booking.");
      return;
    }
    if (err === "not_configured") {
      setZoomHint(
        `Zoom is not on this deploy. Add ZOOM_CLIENT_ID and ZOOM_CLIENT_SECRET on Vercel. In Zoom Marketplace → your app → Redirect URL for OAuth, add exactly: ${zoomRedirectUri}`,
      );
      return;
    }
    if (err === "access_denied") {
      setZoomHint("Zoom blocked connect. Try again if you tapped Cancel.");
      return;
    }
    if (err === "state") {
      setZoomHint(
        "Connect was interrupted. Open Settings on https://www.bookheld.app and tap Connect Zoom again.",
      );
      return;
    }
    if (reason.includes("redirect") || err === "redirect_uri_mismatch") {
      setZoomHint(
        `Zoom rejected the return address. Redirect URL for OAuth must be exactly: ${zoomRedirectUri}`,
      );
      return;
    }
    if (err === "token" && reasonRaw) {
      setZoomHint(`Zoom could not finish connect: ${reasonRaw}`);
      return;
    }
    setZoomHint("Zoom could not finish connect. Try again from Settings.");
  }, [zoomRedirectUri]);

  useEffect(() => {
    if (!paystackCountry) return;
    let alive = true;
    setBanksLoading(true);
    setBanksError(null);
    fetch(`/api/banks?country=${encodeURIComponent(country)}`, {
      credentials: "same-origin",
      cache: "no-store",
    })
      .then(async (res) => {
        const data = (await res.json()) as { banks?: Bank[]; error?: string };
        if (!alive) return;
        setBanks(data.banks ?? []);
        if (data.error && (data.banks ?? []).length === 0) {
          setBanksError(data.error);
        }
      })
      .catch(() => {
        if (alive) {
          setBanks([]);
          setBanksError("Could not load banks. Refresh and try again.");
        }
      })
      .finally(() => {
        if (alive) setBanksLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [country, paystackCountry]);

  const show = (section: "profile" | "login" | "calendars" | "bank") =>
    !only || only === section;
  const card = hideChrome
    ? "space-y-4 overflow-hidden rounded-2xl border border-line bg-void p-4"
    : "mt-8 space-y-4 overflow-hidden rounded-2xl border border-line bg-void-2 p-5";

  return (
    <div>
      {hideChrome ? null : (
        <DashPageHeader
          title="Settings"
          description="Account, page, payout, and calendar. Clients never pick a gateway."
        />
      )}

      {show("profile") ? (
      <>
      <form
        id="account"
        className={`${hideChrome ? "" : "mt-8"} scroll-mt-6 ${card}`}
        action={(formData) => {
          clearSection("name");
          startTransition(async () => {
            const result = await saveDisplayName(formData);
            if (result?.error) markError("name", result.error);
            else markSaved("name");
          });
        }}
      >
        <h2 className={hideChrome ? "text-base font-medium" : "text-xl font-semibold tracking-tight lg:text-2xl"}>
          Account
        </h2>
        <p className="text-sm text-dim">
          Login email cannot be changed here. The name is what clients see.
        </p>
        <label className="block text-sm text-dim">
          Email
          <input
            type="email"
            value={email}
            readOnly
            className="mt-2 min-h-12 w-full rounded-xl border border-line bg-void-2 px-4 text-base text-paper"
          />
        </label>
        <label className="block text-sm text-dim">
          Page name
          <input
            name="displayName"
            defaultValue={displayName}
            required
            minLength={2}
            placeholder="Chinedu Okafor"
            className="mt-2 min-h-12 w-full rounded-xl border border-line bg-void px-4 text-base text-paper"
          />
        </label>
        {slug ? (
          <p className="rounded-xl border border-line bg-void-2 px-4 py-3 text-sm">
            <span className="text-dim">Your link </span>
            <span className="text-signal">
              {`${appUrl.replace(/^https?:\/\//, "")}/book/${slug}`}
            </span>
          </p>
        ) : null}
        <button
          type="submit"
          disabled={pending}
          className="min-h-12 w-full rounded-full bg-paper text-sm font-medium text-void disabled:opacity-40"
        >
          {pending ? "Saving..." : "Save name"}
        </button>
      </form>

      <SectionStatus error={sectionError["name"]} saved={sectionSaved["name"]} okLabel="Page name saved." />

      {hideChrome ? null : <div className="mt-10 h-px w-full bg-line" />}

      <form
        className={`${hideChrome ? "mt-4" : "mt-8"} ${card}`}
        action={(formData) => {
          clearSection("country");
          startTransition(async () => {
            const result = await savePayout(formData);
            if (result?.error) markError("country", result.error);
            else markSaved("country");
          });
        }}
      >
        <label className="block text-sm text-dim">
          Country
          <select
            name="country"
            defaultValue={country}
            className="mt-2 min-h-12 w-full rounded-xl border border-line bg-void-2 px-3 text-base text-paper"
          >
            {countryChoices.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label} · {item.currency}
              </option>
            ))}
          </select>
        </label>
        <p className="text-sm text-dim">
          Deposits pay out to banks in {PAYOUT_BANK_COUNTRIES}. Clients can book from anywhere.
        </p>
        <button
          type="submit"
          disabled={pending}
          className="min-h-12 w-full rounded-full bg-paper text-sm font-medium text-void disabled:opacity-40"
        >
          {pending ? "Saving..." : "Save country"}
        </button>
      </form>
      <div className="mt-4"><SectionStatus error={sectionError["country"]} saved={sectionSaved["country"]} okLabel="Country saved." /></div>

      {hideChrome ? null : <div className="mt-10 h-px w-full bg-line" />}

      <form
        className={`${hideChrome ? "mt-4" : "mt-8"} ${card}`}
        action={(formData) => {
          clearSection("bio");
          startTransition(async () => {
            const result = await saveBio(formData);
            if (result?.error) markError("bio", result.error);
            else markSaved("bio");
          });
        }}
      >
        {hideChrome ? null : <h2 className="font-display text-xl lg:text-2xl">Your page</h2>}
        <p className="text-sm text-dim">
          A short intro clients read before they book. Leave it blank if the name is enough.
        </p>
        <label className="block text-sm text-dim">
          Intro
          <textarea
            name="bio"
            defaultValue={bio}
            maxLength={280}
            rows={3}
            placeholder="What you do, in one or two lines"
            className="mt-2 w-full rounded-xl border border-line bg-void px-4 py-3 text-base text-paper placeholder:text-dim/60"
          />
        </label>
        <button
          type="submit"
          disabled={pending}
          className="min-h-12 w-full rounded-full bg-paper text-sm font-medium text-void disabled:opacity-40"
        >
          {pending ? "Saving..." : "Save intro"}
        </button>
      </form>
      <div className="mt-4"><SectionStatus error={sectionError["bio"]} saved={sectionSaved["bio"]} okLabel="Intro saved." /></div>

      {hideChrome ? null : <div className="mt-10 h-px w-full bg-line" />}

      <form
        className={`${hideChrome ? "mt-4" : "mt-8"} ${card}`}
        action={() => {
          clearSection("photo");
          if (!photoReady) {
            markError("photo", "Pick a photo to save.");
            return;
          }
          const formData = new FormData();
          formData.set("photo", photoReady);
          startTransition(async () => {
            const result = await savePhoto(formData);
            if (result?.error) markError("photo", result.error);
            else {
              markSaved("photo");
              setPhotoUrl(URL.createObjectURL(photoReady));
              setPhotoReady(null);
            }
          });
        }}
      >
        <h2 className={hideChrome ? "text-base font-medium" : "font-display text-xl lg:text-2xl"}>Photo</h2>
        <p className="text-sm leading-relaxed text-dim">
          One face or mark on your booking page. Use JPG, PNG, or WebP. Held crops it to a square and shrinks it under 1.5 MB so the page stays fast. You can replace or remove it any time.
        </p>
        {photoUrl ? (
          <img src={photoUrl} alt={displayName} className="mx-auto h-20 w-20 rounded-2xl object-cover lg:mx-0" />
        ) : null}
        <label className="block text-sm text-dim">
          {photoUrl ? "Replace photo" : "Add photo"}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="mt-2 block w-full max-w-full text-sm text-dim file:mr-3 file:rounded-full file:border-0 file:bg-paper file:px-4 file:py-2 file:text-sm file:text-void"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              clearSection("photo");
              startTransition(async () => {
                try {
                  const ready = await squarePagePhoto(file);
                  setPhotoReady(ready);
                  setPhotoUrl(URL.createObjectURL(ready));
                } catch (err) {
                  setPhotoReady(null);
                  event.target.value = "";
                  markError("photo", err instanceof Error ? err.message : "Could not prepare that photo.");
                }
              });
            }}
          />
        </label>
        {photoReady ? (
          <p className="text-xs text-dim">Ready to save. Square crop, JPEG, {(photoReady.size / 1000).toFixed(0)} KB.</p>
        ) : null}
        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            type="submit"
            disabled={pending || !photoReady}
            className="min-h-12 w-full rounded-full bg-paper text-sm font-medium text-void disabled:opacity-40"
          >
            {pending ? "Saving..." : photoUrl ? "Save new photo" : "Save photo"}
          </button>
          {photoUrl ? (
            <button
              type="button"
              disabled={pending}
              className="min-h-12 w-full rounded-full border border-line text-sm text-paper disabled:opacity-40"
              onClick={() => {
                clearSection("photo");
                startTransition(async () => {
                  const result = await removePhoto();
                  if (result?.error) markError("photo", result.error);
                  else {
                    setPhotoUrl("");
                    setPhotoReady(null);
                    markSaved("photo");
                  }
                });
              }}
            >
              Remove photo
            </button>
          ) : null}
        </div>
      </form>
      <div className="mt-4"><SectionStatus error={sectionError["photo"]} saved={sectionSaved["photo"]} okLabel="Photo updated." /></div>

      {hideChrome ? null : <div className="mt-10 h-px w-full bg-line" />}

      <form
        className={`${hideChrome ? "mt-4" : "mt-8"} ${card}`}
        action={(formData) => {
          clearSection("whatsapp");
          startTransition(async () => {
            const result = await saveWhatsapp(formData);
            if (result?.error) markError("whatsapp", result.error);
            else markSaved("whatsapp");
          });
        }}
      >
        <h2 className={hideChrome ? "text-base font-medium" : "font-display text-xl lg:text-2xl"}>WhatsApp</h2>
        <p className="text-sm text-dim">
          Clients tap this after they pay. You get a chat link on each booking too.
        </p>
        <label className="block text-sm text-dim">
          Your WhatsApp
          <input
            name="whatsapp"
            defaultValue={whatsapp}
            inputMode="tel"
            autoComplete="tel"
            placeholder="08012345678"
            className="mt-2 min-h-12 w-full rounded-xl border border-line bg-void px-4 text-base text-paper placeholder:text-dim/60"
          />
        </label>
        <button
          type="submit"
          disabled={pending}
          className="min-h-12 w-full rounded-full bg-paper text-sm font-medium text-void disabled:opacity-40"
        >
          {pending ? "Saving..." : "Save WhatsApp"}
        </button>
      </form>
      <div className="mt-4"><SectionStatus error={sectionError["whatsapp"]} saved={sectionSaved["whatsapp"]} okLabel="WhatsApp saved." /></div>
      </>
      ) : null}

      {show("login") && passwordCopy ? (
        <div id="login" className={hideChrome ? "" : "mt-8 scroll-mt-6"}>
          <PasswordSettings copy={passwordCopy} />
          <SecuritySettings slug={slug} mfaOn={mfaOn} />
        </div>
      ) : null}

      {show("bank") ? (
      <div id="bank" className="scroll-mt-6">
      {paystackCountry ? (
        <>
        <form
          className={`${hideChrome ? "" : "mt-8"} ${card}`}
          action={(formData) => {
            clearSection("bank");
            startTransition(async () => {
              const result = await saveBank(formData);
              if (result?.error) markError("bank", result.error);
              else {
                markSaved("bank");
                if (result.name) setVerifiedName(result.name);
              }
            });
          }}
        >
          <h2 className="font-display text-xl lg:text-2xl">Payout bank</h2>
          <p className="text-sm text-dim">
            {connected
              ? `Deposits go to ${accountName || "this account"}. Free: 5% Held fee on successful payments. Pro: 0% Held fee. Processor fees are separate.`
              : "Add your bank. Deposits then land with you, not with Held."}
          </p>
          {verifiedName ? (
            <p className="rounded-xl border border-signal/40 bg-signal/10 px-4 py-3 text-sm">
              {verifiedName}
            </p>
          ) : null}
          <label className="block text-sm text-dim">
            Bank
            <select
              name="bankCode"
              defaultValue={bankCode}
              required
              className="mt-2 min-h-12 w-full rounded-xl border border-line bg-void-2 px-3 text-base text-paper"
            >
              <option value="">Pick a bank</option>
              {banks.map((bank) => (
                <option key={`${bank.code}-${bank.name}`} value={bank.code}>
                  {bank.name}
                </option>
              ))}
            </select>
          </label>
          {banksLoading ? (
            <p className="text-sm text-dim">Loading banks...</p>
          ) : banks.length === 0 ? (
            <p className="text-sm text-dim">
              {banksError ??
                "No banks loaded. Refresh this page. If it stays empty, the Paystack key on the server is missing or invalid."}
            </p>
          ) : null}
          <label className="block text-sm text-dim">
            Account number
            <input
              name="accountNumber"
              defaultValue={accountNumber}
              inputMode="numeric"
              autoComplete="off"
              required
              className="mt-2 min-h-12 w-full rounded-xl border border-line bg-void px-4 text-base text-paper placeholder:text-dim/60"
              placeholder="0123456789"
            />
          </label>
          <div className="flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              disabled={pending}
              className="min-h-12 flex-1 rounded-full border border-line text-sm disabled:opacity-40"
              onClick={(event) => {
                const form = event.currentTarget.form;
                if (!form) return;
                const formData = new FormData(form);
                clearSection("bank");
                startTransition(async () => {
                  const result = await resolveBank(formData);
                  if (result?.error) {
                    setVerifiedName("");
                    markError("bank", result.error);
                  } else {
                    setVerifiedName(result.name ?? "");
                  }
                });
              }}
            >
              {pending ? "Checking..." : "Verify name"}
            </button>
            <button
              type="submit"
              disabled={pending}
              className="min-h-12 flex-1 rounded-full bg-paper text-sm font-medium text-void disabled:opacity-40"
            >
              {pending ? "Saving..." : "Save bank"}
            </button>
          </div>
        </form>
        <div className="mt-4"><SectionStatus error={sectionError["bank"]} saved={sectionSaved["bank"]} okLabel="Payout bank saved." /></div>
        </>
      ) : (
        <div className="mt-8">
          <h2 className="font-display text-xl lg:text-2xl">Payout bank</h2>
          <p className="mt-3 text-sm text-dim">
            {NO_PAYOUT_MESSAGE} Switch country above if you work in one of those places. You can finish the rest of this page now. This page cannot take a card deposit until then.
          </p>
        </div>
      )}
      </div>
      ) : null}

      {show("calendars") ? (
      <div id="calendars" className={hideChrome ? "space-y-8" : "mt-10 scroll-mt-6"}>
      {hideChrome ? null : <div className="h-px w-full bg-line" />}
      <div className={hideChrome ? "" : "mt-8"}>
        <h2 className="font-display text-xl lg:text-2xl">{googleTitle}</h2>
        <p className="mt-3 text-sm text-dim">
          {googleOn ? googleOnCopy : googleOffCopy}
        </p>
        {googleSyncNote ? (
          <p className="mt-3 rounded-xl border border-line bg-void-2 px-4 py-3 text-sm text-paper">
            {googleSyncNote}
          </p>
        ) : null}
        {googleHint ? (
          <p className="mt-3 rounded-xl border border-line bg-void-2 px-4 py-3 text-sm">
            {googleHint}
          </p>
        ) : null}
        {googleReady ? (
          googleOn ? (
            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              {googleEventUrl ? (
                <a
                  href={googleEventUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-12 items-center justify-center rounded-full bg-paper px-5 text-sm font-medium text-void"
                >
                  {googleOpenEvent}
                </a>
              ) : null}
              <form
                action={() => {
                  clearSection("google");
                  startTransition(async () => {
                    const result = await pushLastBookingToGoogle();
                    if (result?.error) markError("google", result.error);
                    else if (result?.url) window.location.assign(result.url);
                    else markSaved("google");
                  });
                }}
              >
                <button
                  type="submit"
                  disabled={pending}
                  className="min-h-12 w-full rounded-full border border-line px-5 text-sm disabled:opacity-40 sm:w-auto"
                >
                  {pending ? "Writing..." : googlePush}
                </button>
              </form>
              <form
                action={() => {
                  clearSection("google");
                  startTransition(async () => {
                    const result = await disconnectGoogle();
                    if (result?.error) markError("google", result.error);
                    else markSaved("google");
                  });
                }}
              >
                <button
                  type="submit"
                  disabled={pending}
                  className="min-h-12 w-full rounded-full border border-line px-5 text-sm disabled:opacity-40 sm:w-auto"
                >
                  Disconnect
                </button>
              </form>
            </div>
          ) : (
            <a
              href="/api/google/start"
              className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-paper px-5 text-sm font-medium text-void sm:w-auto"
            >
              {connectGoogle}
            </a>
          )
        ) : (
          <p className="mt-3 text-sm text-dim">Calendar connect is not on yet.</p>
        )}
        <div className="mt-4"><SectionStatus error={sectionError["google"]} saved={sectionSaved["google"]} okLabel="Calendar settings saved." /></div>
      </div>

      <div className="mt-10 h-px w-full bg-line" />
      <div className="mt-8">
        <h2 className="font-display text-xl lg:text-2xl">{zoomTitle}</h2>
        <p className="mt-3 text-sm text-dim">
          {zoomOn ? zoomOnCopy : zoomOffCopy}
        </p>
        {zoomHint ? (
          <p className="mt-3 rounded-xl border border-line bg-void-2 px-4 py-3 text-sm">
            {zoomHint}
          </p>
        ) : null}
        {zoomReady ? (
          zoomOn ? (
            <form
              className="mt-4"
              action={() => {
                clearSection("zoom");
                startTransition(async () => {
                  const result = await disconnectZoom();
                  if (result?.error) markError("zoom", result.error);
                  else markSaved("zoom");
                });
              }}
            >
              <button
                type="submit"
                disabled={pending}
                className="min-h-12 w-full rounded-full border border-line px-5 text-sm disabled:opacity-40 sm:w-auto"
              >
                Disconnect
              </button>
            </form>
          ) : (
            <a
              href="/api/zoom/start"
              className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-paper px-5 text-sm font-medium text-void sm:w-auto"
            >
              {connectZoom}
            </a>
          )
        ) : (
          <p className="mt-3 text-sm text-dim">
            Zoom connect is not on yet. Add ZOOM_CLIENT_ID and ZOOM_CLIENT_SECRET on Vercel. In the Zoom app, Redirect URL for OAuth must be exactly: {zoomRedirectUri}
          </p>
        )}
        <div className="mt-4"><SectionStatus error={sectionError["zoom"]} saved={sectionSaved["zoom"]} okLabel="Zoom settings saved." /></div>
      </div>
      </div>
      ) : null}
    </div>
  );
}

"use client";

import { useState, useTransition } from "react";
import {
  confirmMfaEnroll,
  deleteHeldAccount,
  disableMfa,
  exportAccountData,
  newRecoveryCodes,
  signOutOtherSessions,
  startMfaEnroll,
} from "@/app/auth/mfa-actions";

function RecoveryList({ codes }: { codes: string[] }) {
  return (
    <div className="rounded-xl border border-line bg-void px-4 py-3">
      <p className="text-sm text-paper">Save these now. Each works once. Held will not show them again.</p>
      <ul className="mt-3 grid grid-cols-1 gap-1 font-mono text-sm sm:grid-cols-2">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
    </div>
  );
}

export function SecuritySettings({
  slug,
  mfaOn,
}: {
  slug: string;
  mfaOn: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [enroll, setEnroll] = useState<{ factorId: string; qr: string; secret: string } | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [on, setOn] = useState(mfaOn);
  const [closing, setClosing] = useState(false);
  const field =
    "mt-1.5 min-h-12 w-full rounded-xl border border-line bg-void px-3 text-base text-paper placeholder:text-dim/60";

  return (
    <div className="mt-8 space-y-8">
      {error ? (
        <p className="rounded-xl border border-line bg-void-2 px-4 py-3 text-sm">{error}</p>
      ) : null}
      {saved ? (
        <p className="rounded-xl border border-signal/40 bg-signal/10 px-4 py-3 text-sm">{saved}</p>
      ) : null}

      <section className="space-y-4">
        <h2 className="font-display text-xl lg:text-2xl">Two factor authentication</h2>
        <p className="text-sm leading-relaxed text-dim">
          Optional. A code from an authenticator app on your phone, on top of your password or Google. Recovery codes let you in if you lose the phone.
        </p>
        {on && !enroll ? (
          <>
            <p className="text-sm text-paper">Two factor authentication is on.</p>
            {codes ? <RecoveryList codes={codes} /> : null}
            <form
              className="space-y-3"
              action={(formData) => {
                setError(null);
                setSaved(null);
                startTransition(async () => {
                  const result = await disableMfa(formData);
                  if (result.error) setError(result.error);
                  else {
                    setOn(false);
                    setCodes(null);
                    setSaved("Two factor authentication is off.");
                  }
                });
              }}
            >
              <label className="block text-sm text-dim">
                Authenticator code to turn it off
                <input name="code" required inputMode="numeric" autoComplete="one-time-code" maxLength={6} className={field} />
              </label>
              <button
                type="submit"
                disabled={pending}
                className="min-h-12 w-full rounded-full border border-line text-sm text-paper disabled:opacity-40"
              >
                {pending ? "Saving..." : "Turn off two factor authentication"}
              </button>
            </form>
            <form
              className="space-y-3"
              action={(formData) => {
                setError(null);
                setSaved(null);
                startTransition(async () => {
                  const result = await newRecoveryCodes(formData);
                  if (result.error) setError(result.error);
                  else setCodes(result.codes ?? []);
                });
              }}
            >
              <label className="block text-sm text-dim">
                Authenticator code for new recovery codes
                <input name="code" required inputMode="numeric" autoComplete="one-time-code" maxLength={6} className={field} />
              </label>
              <button
                type="submit"
                disabled={pending}
                className="min-h-12 w-full rounded-full border border-line text-sm text-paper disabled:opacity-40"
              >
                {pending ? "Saving..." : "Make new recovery codes"}
              </button>
            </form>
          </>
        ) : enroll ? (
          <form
            className="space-y-3"
            action={(formData) => {
              setError(null);
              setSaved(null);
              startTransition(async () => {
                const result = await confirmMfaEnroll(formData);
                if (result.error) setError(result.error);
                else {
                  setOn(true);
                  setEnroll(null);
                  setCodes(result.codes ?? []);
                  setSaved(
                    result.codes?.length
                      ? "Two factor authentication is on. Save the recovery codes."
                      : "Two factor authentication is on.",
                  );
                }
              });
            }}
          >
            <input type="hidden" name="factorId" value={enroll.factorId} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={enroll.qr} alt="Authenticator QR code" className="mx-auto h-44 w-44 rounded-xl bg-white p-2" />
            <p className="break-all text-center font-mono text-sm text-dim">{enroll.secret}</p>
            <p className="text-sm text-dim">
              Scan the square in Google Authenticator, Authy, or 1Password. Or type the key by hand. Then enter the Six digit code.
            </p>
            <label className="block text-sm text-dim">
              Six digit code
              <input name="code" required inputMode="numeric" autoComplete="one-time-code" maxLength={6} className={field} />
            </label>
            <button
              type="submit"
              disabled={pending}
              className="min-h-12 w-full rounded-full bg-paper text-sm font-medium text-void disabled:opacity-40"
            >
              {pending ? "Checking..." : "Turn on two factor authentication"}
            </button>
          </form>
        ) : (
          <button
            type="button"
            disabled={pending}
            className="min-h-12 w-full rounded-full bg-paper text-sm font-medium text-void disabled:opacity-40"
            onClick={() => {
              setError(null);
              setSaved(null);
              startTransition(async () => {
                const result = await startMfaEnroll();
                if (result.error) setError(result.error);
                else if (result.factorId && result.qr && result.secret) {
                  setEnroll({
                    factorId: result.factorId,
                    qr: result.qr,
                    secret: result.secret,
                  });
                }
              });
            }}
          >
            {pending ? "Hold on..." : "Turn on two factor authentication"}
          </button>
        )}
      </section>

      <div className="h-px w-full bg-line" />

      <section className="space-y-4">
        <h2 className="font-display text-xl lg:text-2xl">Other devices</h2>
        <p className="text-sm leading-relaxed text-dim">
          Sign out of Held on every other phone, tablet, or computer. Stay signed in here.
        </p>
        <button
          type="button"
          disabled={pending}
          className="min-h-12 w-full rounded-full border border-line text-sm text-paper disabled:opacity-40"
          onClick={() => {
            setError(null);
            setSaved(null);
            startTransition(async () => {
              const result = await signOutOtherSessions();
              if (result.error) setError(result.error);
              else setSaved("Other devices are signed out.");
            });
          }}
        >
          {pending ? "Saving..." : "Sign out other devices"}
        </button>
      </section>

      <div className="h-px w-full bg-line" />

      <section className="space-y-4">
        <h2 className="font-display text-xl lg:text-2xl">Your data</h2>
        <p className="text-sm leading-relaxed text-dim">
          Download a copy of your page, packages, hours, and bookings. Login secrets and calendar tokens stay out of the file.
        </p>
        <button
          type="button"
          disabled={pending}
          className="min-h-12 w-full rounded-full border border-line text-sm text-paper disabled:opacity-40"
          onClick={() => {
            setError(null);
            setSaved(null);
            startTransition(async () => {
              const result = await exportAccountData();
              if (result.error || !result.json || !result.filename) {
                setError(result.error ?? "Could not prepare the file.");
                return;
              }
              const blob = new Blob([result.json], { type: "application/json" });
              const url = URL.createObjectURL(blob);
              const link = document.createElement("a");
              link.href = url;
              link.download = result.filename;
              link.click();
              URL.revokeObjectURL(url);
              setSaved("Download started.");
            });
          }}
        >
          {pending ? "Preparing..." : "Download my data"}
        </button>
      </section>

      <div className="h-px w-full bg-line" />

      <section className="space-y-4">
        <h2 className="font-display text-xl lg:text-2xl">Close account</h2>
        <p className="text-sm leading-relaxed text-dim">
          This removes your page, bookings, photo, and login. It cannot be undone. Type your page link to confirm.
        </p>
        {closing ? (
          <form
            className="space-y-3"
            action={(formData) => {
              setError(null);
              setSaved(null);
              startTransition(async () => {
                const result = await deleteHeldAccount(formData);
                if (result?.error) setError(result.error);
              });
            }}
          >
            <label className="block text-sm text-dim">
              Type {slug}
              <input name="slug" required autoComplete="off" placeholder={slug} className={field} />
            </label>
            {on ? (
              <label className="block text-sm text-dim">
                Authenticator code
                <input name="code" required inputMode="numeric" autoComplete="one-time-code" maxLength={6} className={field} />
              </label>
            ) : null}
            <button
              type="submit"
              disabled={pending}
              className="min-h-12 w-full rounded-full bg-paper text-sm font-medium text-void disabled:opacity-40"
            >
              {pending ? "Closing..." : "Close this Held account"}
            </button>
            <button
              type="button"
              className="min-h-12 w-full text-sm text-dim"
              onClick={() => setClosing(false)}
            >
              Keep the account
            </button>
          </form>
        ) : (
          <button
            type="button"
            className="min-h-12 w-full rounded-full border border-line text-sm text-paper"
            onClick={() => {
              setError(null);
              setClosing(true);
            }}
          >
            Close this Held account
          </button>
        )}
      </section>
    </div>
  );
}

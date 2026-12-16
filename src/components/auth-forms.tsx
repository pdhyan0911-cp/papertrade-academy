"use client";

import Link from "next/link";
import { useActionState, useState, type ReactNode } from "react";
import {
  completeOnboardingAction,
  googleAction,
  magicLinkAction,
  signInAction,
  signUpAction,
  type FormState,
} from "@/lib/auth/actions";
import { useLocale, useT, type MsgKey } from "@/lib/i18n";
import { Alert, Button, Field, Input, PaperStamp } from "./ui";
import { cn } from "@/lib/cn";

function AuthCard({ title, subtitle, children }: { title: MsgKey; subtitle: MsgKey; children: ReactNode }) {
  const t = useT();
  return (
    <section className="rounded-lg border border-line bg-panel p-6 shadow-[var(--shadow)] sm:p-8">
      <h1 className="text-2xl font-semibold tracking-tight">{t(title)}</h1>
      <p className="mt-1.5 text-sm text-muted">{t(subtitle)}</p>
      <div className="mt-6 flex flex-col gap-4">{children}</div>
    </section>
  );
}

function Notice({ state }: { state: FormState }) {
  if (!state) return null;
  if (state.error) return <Alert tone="error">{state.error}</Alert>;
  if (state.message) return <Alert tone="success">{state.message}</Alert>;
  return null;
}

function Divider() {
  const t = useT();
  return (
    <div className="flex items-center gap-3 text-xs text-faint" aria-hidden="true">
      <span className="h-px flex-1 bg-line" />
      {t("auth.or")}
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}

function GoogleButton({ next }: { next?: string }) {
  const t = useT();
  return (
    <form action={googleAction}>
      {next && <input type="hidden" name="next" value={next} />}
      <Button type="submit" variant="secondary" className="w-full">
        <svg width="16" height="16" viewBox="0 0 18 18" aria-hidden="true">
          <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.9c1.7-1.56 2.7-3.87 2.7-6.62Z" />
          <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.9-2.26c-.8.54-1.84.86-3.06.86-2.35 0-4.34-1.58-5.05-3.71H.96v2.33A9 9 0 0 0 9 18Z" />
          <path fill="#FBBC05" d="M3.95 10.71A5.4 5.4 0 0 1 3.66 9c0-.6.1-1.17.29-1.71V4.96H.96A9 9 0 0 0 0 9c0 1.45.35 2.83.96 4.04l2.99-2.33Z" />
          <path fill="#EA4335" d="M9 3.58c1.32 0 2.51.45 3.44 1.35l2.58-2.58A8.65 8.65 0 0 0 9 0 9 9 0 0 0 .96 4.96l2.99 2.33C4.66 5.16 6.65 3.58 9 3.58Z" />
        </svg>
        {t("auth.google")}
      </Button>
    </form>
  );
}

export function LoginForm({
  next,
  googleEnabled,
  magicEnabled,
  devMode,
  error,
}: {
  next: string;
  googleEnabled: boolean;
  magicEnabled: boolean;
  devMode: boolean;
  error?: string;
}) {
  const t = useT();
  const [mode, setMode] = useState<"password" | "magic">("password");
  const [state, action, pending] = useActionState<FormState, FormData>(signInAction, null);
  const [mstate, maction, mpending] = useActionState<FormState, FormData>(magicLinkAction, null);

  const urlError =
    error === "link" ? t("auth.error.link") : error === "google" ? t("auth.error.google") : null;

  return (
    <AuthCard title="auth.login.title" subtitle="auth.login.subtitle">
      {urlError && <Alert tone="error">{urlError}</Alert>}

      {mode === "password" ? (
        <form action={action} className="flex flex-col gap-4">
          <input type="hidden" name="next" value={next} />
          <Field label={t("auth.email")} htmlFor="email">
            <Input id="email" name="email" type="email" autoComplete="email" defaultValue={state?.email ?? ""} required />
          </Field>
          <Field label={t("auth.password")} htmlFor="password">
            <Input id="password" name="password" type="password" autoComplete="current-password" required />
          </Field>
          <Notice state={state} />
          <Button type="submit" disabled={pending}>
            {t("auth.login.submit")}
          </Button>
        </form>
      ) : (
        <form action={maction} className="flex flex-col gap-4">
          <input type="hidden" name="next" value={next} />
          <Field label={t("auth.email")} htmlFor="email-magic">
            <Input id="email-magic" name="email" type="email" autoComplete="email" defaultValue={mstate?.email ?? ""} required />
          </Field>
          <Notice state={mstate} />
          <Button type="submit" disabled={mpending}>
            {t("auth.magic.submit")}
          </Button>
        </form>
      )}

      {magicEnabled && (
        <button
          type="button"
          onClick={() => setMode(mode === "password" ? "magic" : "password")}
          className="self-start text-sm text-accent underline-offset-4 hover:underline"
        >
          {mode === "password" ? t("auth.magic.switch") : t("auth.magic.back")}
        </button>
      )}

      {googleEnabled && (
        <>
          <Divider />
          <GoogleButton next={next} />
        </>
      )}
      {devMode && <p className="text-xs text-muted">{t("auth.dev.note")}</p>}

      <p className="text-sm text-muted">
        {t("auth.newHere")}{" "}
        <Link href="/signup" className="text-accent underline-offset-4 hover:underline">
          {t("nav.signup")}
        </Link>
      </p>
    </AuthCard>
  );
}

export function SignupForm({ googleEnabled, devMode }: { googleEnabled: boolean; devMode: boolean }) {
  const t = useT();
  const [state, action, pending] = useActionState<FormState, FormData>(signUpAction, null);
  return (
    <AuthCard title="auth.signup.title" subtitle="auth.signup.subtitle">
      <form action={action} className="flex flex-col gap-4">
        <Field label={t("auth.email")} htmlFor="email">
          <Input id="email" name="email" type="email" autoComplete="email" defaultValue={state?.email ?? ""} required />
        </Field>
        <Field label={t("auth.password")} hint={t("auth.password.hint")} htmlFor="password">
          <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} maxLength={72} required />
        </Field>
        <Notice state={state} />
        <Button type="submit" disabled={pending}>
          {t("auth.signup.submit")}
        </Button>
        <p className="text-xs text-muted">{t("auth.signup.age")}</p>
      </form>

      {googleEnabled && (
        <>
          <Divider />
          <GoogleButton next="/onboarding" />
        </>
      )}
      {devMode && <p className="text-xs text-muted">{t("auth.dev.note")}</p>}

      <p className="text-sm text-muted">
        {t("auth.haveAccount")}{" "}
        <Link href="/login" className="text-accent underline-offset-4 hover:underline">
          {t("nav.login")}
        </Link>
      </p>
    </AuthCard>
  );
}

export function OnboardingForm({ defaultName }: { defaultName: string }) {
  const t = useT();
  const { locale } = useLocale();
  const [state, action, pending] = useActionState<FormState, FormData>(completeOnboardingAction, null);
  const [picked, setPicked] = useState<"USD" | "INR" | null>(null);
  const currency = picked ?? (locale === "hi" ? "INR" : "USD");

  const option = (value: "USD" | "INR", label: MsgKey, amount: MsgKey) => (
    <label
      key={value}
      className={cn(
        "relative flex cursor-pointer flex-col gap-1 rounded-md border p-3 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent",
        currency === value ? "border-accent bg-raised" : "border-line hover:bg-raised",
      )}
    >
      <input
        type="radio"
        name="currency"
        value={value}
        checked={currency === value}
        onChange={() => setPicked(value)}
        className="sr-only"
      />
      <span className="text-sm font-medium">{t(label)}</span>
      <span className="num text-[13px] text-muted">{t(amount)}</span>
    </label>
  );

  return (
    <AuthCard title="onboarding.title" subtitle="onboarding.subtitle">
      <form action={action} className="flex flex-col gap-5">
        <Field label={t("onboarding.name")} hint={t("onboarding.name.hint")} htmlFor="displayName">
          <Input id="displayName" name="displayName" defaultValue={state?.displayName ?? defaultName} minLength={2} maxLength={24} required />
        </Field>

        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 flex items-center gap-2 text-[13px] font-medium">
            {t("onboarding.currency")}
            <PaperStamp>{t("onboarding.stamp")}</PaperStamp>
          </legend>
          <div className="grid grid-cols-2 gap-3">
            {option("USD", "onboarding.usd", "onboarding.usd.amount")}
            {option("INR", "onboarding.inr", "onboarding.inr.amount")}
          </div>
          <p className="text-xs text-muted">{t("onboarding.currency.hint")}</p>
        </fieldset>

        <div className="flex flex-col gap-3 text-sm">
          <label className="flex items-start gap-2.5">
            <input type="checkbox" name="age18" required className="mt-0.5 h-4 w-4 accent-[var(--accent)]" />
            <span>{t("onboarding.age")}</span>
          </label>
          <label className="flex items-start gap-2.5">
            <input type="checkbox" name="terms" required className="mt-0.5 h-4 w-4 accent-[var(--accent)]" />
            <span>
              {t("onboarding.terms")}{" "}
              <Link href="/terms" target="_blank" className="text-accent underline-offset-4 hover:underline">
                {t("footer.terms")}
              </Link>
              {" · "}
              <Link href="/privacy" target="_blank" className="text-accent underline-offset-4 hover:underline">
                {t("footer.privacy")}
              </Link>
            </span>
          </label>
        </div>

        <Notice state={state} />
        <Button type="submit" size="lg" disabled={pending}>
          {t("onboarding.submit")}
        </Button>
      </form>
    </AuthCard>
  );
}

"use client";

import Link from "next/link";
import { useActionState } from "react";
import { resetPassword, type ResetPasswordState } from "@/actions/auth";
import { Button, LinkButton } from "@/components/ui/button";
import { Card, Spinner } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";

const initial: ResetPasswordState = {};

/** `token` is null when the link is missing, expired or already used. */
export function ResetPasswordForm({ token }: { token: string | null }) {
  const [state, action, pending] = useActionState(resetPassword, initial);
  const errors = state.errors ?? {};
  const dead = !token || Boolean(errors.form);

  if (state.done) {
    return (
      <div className="text-center">
        <h1 className="display text-[2.6rem]">Password updated</h1>
        <p className="mt-3 text-[0.9375rem] text-ink-2">You&apos;ve been signed out everywhere. Sign in with your new password.</p>
        <LinkButton href="/login" size="lg" className="mt-8 w-full">
          Sign in
        </LinkButton>
      </div>
    );
  }

  if (dead) {
    return (
      <div className="text-center">
        <h1 className="display text-[2.6rem]">This link won&apos;t work</h1>
        <p className="mt-3 text-[0.9375rem] text-ink-2">Reset links work once and expire after 30 minutes. Ask for a fresh one.</p>
        <LinkButton href="/forgot-password" size="lg" className="mt-8 w-full">
          Send a new link
        </LinkButton>
      </div>
    );
  }

  return (
    <>
      <div className="text-center">
        <h1 className="display text-[2.6rem]">Choose a new password</h1>
        <p className="mt-3 text-[0.9375rem] text-ink-2">You&apos;ll use it the next time you sign in.</p>
      </div>

      <Card className="mt-8 p-6 shadow-lift sm:p-7">
        <form action={action} className="space-y-4" noValidate>
          <input type="hidden" name="token" value={token} />
          <Field label="New password" htmlFor="password" error={errors.password} hint="At least 8 characters.">
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete="new-password"
              aria-invalid={Boolean(errors.password)}
              required
              autoFocus
            />
          </Field>
          <Button type="submit" size="lg" className="w-full" disabled={pending}>
            {pending && <Spinner />}
            Update password
          </Button>
        </form>
      </Card>

      <p className="mt-6 text-center text-sm text-ink-2">
        <Link href="/login" className="font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink">
          Back to sign in
        </Link>
      </p>
    </>
  );
}

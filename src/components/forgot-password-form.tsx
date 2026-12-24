"use client";

import Link from "next/link";
import { useActionState } from "react";
import { requestPasswordReset, type ForgotPasswordState } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { Card, Spinner } from "@/components/ui/card";
import { Field, FormError, Input } from "@/components/ui/field";

const initial: ForgotPasswordState = {};
const link = "font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink";

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, initial);
  const errors = state.errors ?? {};

  return (
    <>
      <div className="text-center">
        <h1 className="display text-[2.6rem]">{state.sent ? "Check your email" : "Reset your password"}</h1>
        <p className="mt-3 text-[0.9375rem] text-ink-2">
          {state.sent
            ? "If that email has an account, we sent a link to choose a new password. It works once and expires in 30 minutes."
            : "Enter your email and we'll send you a link to choose a new one."}
        </p>
      </div>

      {!state.sent && (
        <Card className="mt-8 p-6 shadow-lift sm:p-7">
          <form action={action} className="space-y-4" noValidate>
            <FormError message={errors.form} />
            <Field label="Email" htmlFor="email" error={errors.email}>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@school.edu"
                defaultValue={state.values?.email}
                aria-invalid={Boolean(errors.email)}
                required
                autoFocus
              />
            </Field>
            <Button type="submit" size="lg" className="w-full" disabled={pending}>
              {pending && <Spinner />}
              Send reset link
            </Button>
          </form>
        </Card>
      )}

      <p className="mt-6 text-center text-sm text-ink-2">
        {state.sent ? "Nothing arrived? Check spam, or " : "Remembered it? "}
        {state.sent ? (
          <a href="/forgot-password" className={link}>
            try again
          </a>
        ) : (
          <Link href="/login" className={link}>
            Sign in
          </Link>
        )}
      </p>
    </>
  );
}

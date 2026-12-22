"use client";

import Link from "next/link";
import { useActionState } from "react";
import { logIn, signUp, type AuthFormState } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { Card, Spinner } from "@/components/ui/card";
import { Field, FormError, Input } from "@/components/ui/field";

const initial: AuthFormState = {};

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const signup = mode === "signup";
  const [state, action, pending] = useActionState(signup ? signUp : logIn, initial);
  const errors = state.errors ?? {};

  return (
    <>
      <div className="text-center">
        <h1 className="display text-[2.6rem]">{signup ? "Build your first tutor" : "Welcome back"}</h1>
        <p className="mt-3 text-[0.9375rem] text-ink-2">
          {signup ? "Create an account. It takes about a minute." : "Sign in to pick up where you left off."}
        </p>
      </div>

      <Card className="mt-8 p-6 shadow-lift sm:p-7">
        <form action={action} className="space-y-4" noValidate>
          <FormError message={errors.form} />
          {signup && (
            <Field label="Your name" htmlFor="name" error={errors.name}>
              <Input
                id="name"
                name="name"
                autoComplete="name"
                placeholder="Ada Lovelace"
                defaultValue={state.values?.name}
                aria-invalid={Boolean(errors.name)}
                required
                autoFocus
              />
            </Field>
          )}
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
              autoFocus={!signup}
            />
          </Field>
          <Field label="Password" htmlFor="password" error={errors.password} hint={signup ? "At least 8 characters." : undefined}>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete={signup ? "new-password" : "current-password"}
              aria-invalid={Boolean(errors.password)}
              required
            />
          </Field>
          {!signup && (
            <p className="-mt-1 text-right text-[0.8125rem]">
              <Link href="/forgot-password" className="text-ink-2 underline decoration-line-strong underline-offset-4 hover:text-ink hover:decoration-ink">
                Forgot password?
              </Link>
            </p>
          )}
          <Button type="submit" size="lg" className="w-full" disabled={pending}>
            {pending && <Spinner />}
            {signup ? "Create account" : "Sign in"}
          </Button>
        </form>
      </Card>

      <p className="mt-6 text-center text-sm text-ink-2">
        {signup ? "Already have an account? " : "New here? "}
        <Link href={signup ? "/login" : "/signup"} className="font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink">
          {signup ? "Sign in" : "Create an account"}
        </Link>
      </p>
    </>
  );
}

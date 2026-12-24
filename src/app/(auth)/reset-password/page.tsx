import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";
import { ResetPasswordForm } from "@/components/reset-password-form";
import { Skeleton } from "@/components/ui/card";
import { resetTokenIsLive } from "@/lib/password-reset";

export const metadata: Metadata = {
  title: "Choose a new password",
  // The token is in the address: keep it out of Referer headers and search results.
  referrer: "no-referrer",
  robots: { index: false },
};

type Props = { searchParams: Promise<{ token?: string | string[] }> };

export default function ResetPasswordPage(props: Props) {
  return (
    <Suspense fallback={<Skeleton className="h-72 rounded-2xl" />}>
      <Reset {...props} />
    </Suspense>
  );
}

async function Reset({ searchParams }: Props) {
  const { token } = await searchParams;
  // Whether a link is still good depends on the clock and the database: decided per request, never prerendered.
  await io();
  const live = typeof token === "string" && (await resetTokenIsLive(token));
  return <ResetPasswordForm token={live ? token : null} />;
}

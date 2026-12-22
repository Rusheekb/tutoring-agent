import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { getUser } from "@/lib/auth";

/** Anyone already signed in has no business on the auth pages. */
async function SkipIfSignedIn() {
  if (await getUser()) redirect("/app");
  return null;
}

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex flex-1 flex-col">
      <div aria-hidden className="dot-grid pointer-events-none absolute inset-x-0 top-0 h-[32rem]" />
      <Suspense fallback={null}>
        <SkipIfSignedIn />
      </Suspense>
      <header className="relative z-10 flex items-center justify-between px-5 py-5 sm:px-8">
        <Logo />
        <ThemeToggle />
      </header>
      <main className="relative z-10 flex flex-1 items-start justify-center px-5 pt-8 pb-20 sm:items-center sm:pt-0">
        <div className="w-full max-w-[25rem]">{children}</div>
      </main>
    </div>
  );
}

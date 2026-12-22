import { Sparkles } from "lucide-react";
import { Suspense } from "react";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { UserMenu } from "@/components/user-menu";
import { requireUser } from "@/lib/auth";
import { isLive } from "@/lib/tutor/model";

async function Account() {
  const user = await requireUser();
  return <UserMenu name={user.name} email={user.email} />;
}

/** Shown until an API key is configured, so scripted replies are never mistaken for the real thing. */
async function DemoNotice() {
  await requireUser();
  if (isLive()) return null;
  return (
    <div className="border-b border-warn/25 bg-warn-soft px-5 py-2 text-center text-[0.8125rem] text-warn">
      <Sparkles className="mr-1.5 inline size-3.5 -translate-y-px" />
      <span className="font-medium">Demo mode.</span> Tutor replies are scripted. Set <code className="font-mono">ANTHROPIC_API_KEY</code> on
      the server to switch on real tutoring.
    </div>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-1 flex-col">
      <Suspense fallback={null}>
        <DemoNotice />
      </Suspense>
      <header className="sticky top-0 z-40 border-b border-line bg-paper/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between px-5 sm:px-8">
          <Logo href="/app" />
          <div className="flex items-center gap-1.5">
            <ThemeToggle />
            <Suspense fallback={<span className="size-9 rounded-full border border-line bg-sunken" />}>
              <Account />
            </Suspense>
          </div>
        </div>
      </header>
      {children}
    </div>
  );
}

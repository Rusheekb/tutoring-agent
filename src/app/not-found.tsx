import { Logo } from "@/components/logo";
import { LinkButton } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="px-5 py-5 sm:px-8">
        <Logo />
      </header>
      <main className="flex flex-1 flex-col items-center justify-center px-5 pb-24 text-center">
        <p className="eyebrow">404</p>
        <h1 className="display mt-3 text-5xl">Not yet.</h1>
        <p className="mt-4 max-w-sm text-ink-2">That page doesn&rsquo;t exist, or it belongs to someone else.</p>
        <LinkButton href="/app" className="mt-8">
          Back to your tutors
        </LinkButton>
      </main>
    </div>
  );
}

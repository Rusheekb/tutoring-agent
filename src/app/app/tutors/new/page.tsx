import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { TutorForm } from "@/components/tutor-form";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "New tutor" };

async function Gate() {
  await requireUser();
  return null;
}

export default function NewTutorPage() {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-10 sm:px-8 sm:py-12">
      <Suspense fallback={null}>
        <Gate />
      </Suspense>
      <Link href="/app" className="inline-flex items-center gap-1.5 text-sm text-ink-3 transition-colors hover:text-ink">
        <ArrowLeft className="size-4" /> Your tutors
      </Link>
      <h1 className="display mt-4 text-4xl sm:text-5xl">Build a tutor</h1>
      <p className="mt-3 max-w-xl text-[1.0625rem] text-ink-2">One tutor per class works best. It keeps what it learns about you in that subject.</p>
      <div className="mt-10">
        <TutorForm />
      </div>
    </main>
  );
}

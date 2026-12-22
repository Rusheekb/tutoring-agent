import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { TutorMark, tint } from "@/components/tutor-mark";
import { TutorTabs } from "@/components/tutor-tabs";
import { Badge, Skeleton } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { STRICTNESS, TEACHING_STYLES } from "@/lib/catalog";
import { findTutor } from "@/lib/data";

type Params = Promise<{ tutorId: string }>;

async function Header({ params }: { params: Params }) {
  const [{ tutorId }, user] = await Promise.all([params, requireUser()]);
  const tutor = await findTutor(user.id, tutorId);
  if (!tutor) notFound();
  return (
    <div style={tint(tutor.color)} className="tint animate-fade">
      <div className="flex items-center gap-5">
        <TutorMark icon={tutor.icon} color={tutor.color} size="xl" />
        <div className="min-w-0">
          <h1 className="display truncate text-4xl sm:text-5xl">{tutor.name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-ink-2">
            <span className="truncate">{[tutor.course || tutor.subject, tutor.level].filter(Boolean).join(" · ")}</span>
            <Badge tone="accent">{TEACHING_STYLES[tutor.style].label}</Badge>
            <Badge>{STRICTNESS[tutor.strictness].label} grading</Badge>
          </div>
        </div>
      </div>
      <div className="mt-8 border-b border-line">
        <TutorTabs tutorId={tutor.id} name={tutor.name} />
      </div>
    </div>
  );
}

export default function TutorHubLayout({ children, params }: { children: React.ReactNode; params: Params }) {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-8 sm:px-8 sm:py-10">
      <Link href="/app" className="inline-flex items-center gap-1.5 text-sm text-ink-3 transition-colors hover:text-ink">
        <ArrowLeft className="size-4" /> Your tutors
      </Link>
      <div className="mt-6">
        <Suspense
          fallback={
            <div>
              <div className="flex items-center gap-5">
                <Skeleton className="size-[4.5rem] rounded-[22px]" />
                <div className="space-y-3">
                  <Skeleton className="h-10 w-48" />
                  <Skeleton className="h-5 w-64" />
                </div>
              </div>
              <div className="mt-8 h-9 border-b border-line" />
            </div>
          }
        >
          <Header params={params} />
        </Suspense>
      </div>
      <div className="mt-8">{children}</div>
    </main>
  );
}

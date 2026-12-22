import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DeleteTutor } from "@/components/delete-tutor";
import { TutorForm } from "@/components/tutor-form";
import { Skeleton } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { LEVELS } from "@/lib/catalog";
import { findTutor } from "@/lib/data";

type Params = Promise<{ tutorId: string }>;

export default function TutorSettingsPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-2xl lg:max-w-[calc(100%-23.5rem)]" />}>
      <Settings params={params} />
    </Suspense>
  );
}

async function Settings({ params }: { params: Params }) {
  const [{ tutorId }, user] = await Promise.all([params, requireUser()]);
  const tutor = await findTutor(user.id, tutorId);
  if (!tutor) notFound();
  const level = LEVELS.find((item) => item === tutor.level) ?? "";
  return (
    <div className="animate-fade space-y-10">
      <TutorForm
        tutorId={tutor.id}
        initial={{
          name: tutor.name,
          subject: tutor.subject,
          course: tutor.course,
          level,
          icon: tutor.icon,
          color: tutor.color,
          style: tutor.style,
          strictness: tutor.strictness,
          instructions: tutor.instructions,
        }}
      />
      <p className="text-[0.8125rem] text-ink-3 lg:max-w-[calc(100%-23.5rem)]">
        Changes to teaching style and grading apply to sessions you start from now on. Sessions already in progress keep the tutor they began with.
      </p>
      <div className="lg:max-w-[calc(100%-23.5rem)]">
        <DeleteTutor tutorId={tutor.id} tutorName={tutor.name} />
      </div>
    </div>
  );
}

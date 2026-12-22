import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProfileEditor } from "@/components/profile-editor";
import { tint } from "@/components/tutor-mark";
import { Skeleton } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { findTutor } from "@/lib/data";

type Params = Promise<{ tutorId: string }>;

export default function TutorProfilePage({ params }: { params: Params }) {
  return (
    <Suspense
      fallback={
        <div className="space-y-6 lg:max-w-[calc(100%-22rem)]">
          <Skeleton className="h-56 rounded-2xl" />
          <Skeleton className="h-40 rounded-2xl" />
        </div>
      }
    >
      <Profile params={params} />
    </Suspense>
  );
}

async function Profile({ params }: { params: Params }) {
  const [{ tutorId }, user] = await Promise.all([params, requireUser()]);
  const tutor = await findTutor(user.id, tutorId);
  if (!tutor) notFound();
  return (
    <div style={tint(tutor.color)} className="tint animate-fade">
      <ProfileEditor tutorId={tutor.id} tutorName={tutor.name} initial={tutor.profile} />
    </div>
  );
}

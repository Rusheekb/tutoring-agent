import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SessionRoom } from "@/components/session/session-room";
import { Skeleton } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { findSession } from "@/lib/data";
import { loadTranscript } from "@/lib/tutor/engine";
import { isLive } from "@/lib/tutor/model";
import { awaitingReply, toChat } from "@/lib/tutor/transcript";

export const metadata: Metadata = { title: "Study session" };

type Params = Promise<{ tutorId: string; sessionId: string }>;

export default function SessionPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<Loading />}>
      <Session params={params} />
    </Suspense>
  );
}

async function Session({ params }: { params: Params }) {
  const [{ tutorId, sessionId }, user] = await Promise.all([params, requireUser()]);
  const found = await findSession(user.id, sessionId);
  if (!found || found.tutor.id !== tutorId) notFound();
  const { session, tutor } = found;
  const rows = await loadTranscript(session.id);

  return (
    <SessionRoom
      // Whenever the stored conversation moves on without us (another tab, a lost connection), start from it afresh.
      key={`${rows.at(-1)?.id ?? 0}:${session.status}`}
      sessionId={session.id}
      mode={session.mode}
      topic={session.topic}
      tutor={{ id: tutor.id, name: tutor.name, subject: tutor.subject, icon: tutor.icon, color: tutor.color, strictness: tutor.strictness }}
      initialMessages={toChat(rows)}
      initialView={{ status: session.status, progress: session.progress }}
      awaiting={awaitingReply(rows)}
      live={isLive()}
    />
  );
}

function Loading() {
  return (
    <div className="flex flex-1 flex-col">
      <div className="h-14 border-b border-line" />
      <div className="mx-auto grid w-full max-w-6xl flex-1 gap-12 px-5 pt-8 sm:px-8 lg:grid-cols-[minmax(0,1fr)_17.5rem]">
        <div className="mx-auto w-full max-w-[44rem] space-y-7">
          <Skeleton className="ml-auto h-11 w-2/5 rounded-[1.25rem]" />
          <Skeleton className="h-24 w-4/5" />
        </div>
        <div className="hidden space-y-4 lg:block">
          <Skeleton className="h-16" />
          <Skeleton className="h-48" />
        </div>
      </div>
    </div>
  );
}

"use client";

import { useState, useTransition } from "react";
import { deleteTutor } from "@/actions/tutors";
import { Button } from "@/components/ui/button";
import { Card, Spinner } from "@/components/ui/card";

export function DeleteTutor({ tutorId, tutorName }: { tutorId: string; tutorName: string }) {
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();
  return (
    <Card className="flex flex-wrap items-center justify-between gap-4 border-bad/20 p-6">
      <div>
        <h2 className="text-[0.9375rem] font-semibold">Delete {tutorName}</h2>
        <p className="mt-0.5 text-sm text-ink-2">Removes this tutor, everything it knows about you and all of its sessions. This can&rsquo;t be undone.</p>
      </div>
      {confirming ? (
        <div className="flex items-center gap-2">
          <Button variant="danger" disabled={pending} onClick={() => startTransition(() => deleteTutor(tutorId))}>
            {pending && <Spinner />} Yes, delete {tutorName}
          </Button>
          <Button variant="ghost" onClick={() => setConfirming(false)} disabled={pending}>
            Cancel
          </Button>
        </div>
      ) : (
        <Button variant="danger" onClick={() => setConfirming(true)}>
          Delete tutor
        </Button>
      )}
    </Card>
  );
}

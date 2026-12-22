import { getUser } from "@/lib/auth";
import { bump, dailyMessageLimit, messageKey, utcDay } from "@/lib/limits";
import { prepareTurn, runTurn, TurnRefused, type TurnEvent } from "@/lib/tutor/engine";
import { chatMessageSchema } from "@/lib/validation";

// Long enough for a thinking model to finish a turn with a couple of tool calls.
export const maxDuration = 120;

const json = (status: number, message: string, code?: string) => Response.json({ error: message, code }, { status });

/**
 * POST { text? } sends a message (or, with no text, asks for the reply the
 * conversation is still waiting on) and streams the tutor's turn back as
 * newline-delimited JSON events.
 */
export async function POST(request: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  // Cookies are SameSite=Lax; this closes the remaining cross-site POST gap.
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== (request.headers.get("x-forwarded-host") ?? request.headers.get("host"))) {
    return json(403, "Cross-site request refused.");
  }

  const user = await getUser();
  if (!user) return json(401, "Sign in to continue.");

  const body = chatMessageSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return json(400, "Messages need to be between 1 and 4,000 characters.");

  const { sessionId } = await params;
  const limit = dailyMessageLimit();
  if ((await bump(messageKey(user.id), utcDay())) > limit) {
    return json(429, `You've reached today's limit of ${limit} messages. It resets at midnight UTC.`);
  }

  let prepared;
  try {
    prepared = await prepareTurn(user.id, sessionId, body.data.text);
  } catch (error) {
    if (error instanceof TurnRefused) return json(error.status, error.message, error.code);
    throw error;
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const emit = (event: TurnEvent | { t: "sent"; message: NonNullable<typeof prepared.sent> }) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          // The reader went away. Keep generating so the reply is saved for when they return.
          open = false;
        }
      };
      if (prepared.sent) emit({ t: "sent", message: prepared.sent });
      await runTurn(prepared, emit);
      if (open) controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}

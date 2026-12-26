# Lyceum

[![CI](https://github.com/Rusheekb/tutoring-agent/actions/workflows/ci.yml/badge.svg)](https://github.com/Rusheekb/tutoring-agent/actions/workflows/ci.yml)

**Personal AI tutors, one per class.** Each tutor knows your grades, your weak spots and your exam dates, and it teaches by testing you: it won't move on until your answer is right.

**[Live demo](https://tutoring-agent-zeta.vercel.app)** · Next.js 16 · React 19 · TypeScript · Claude · Drizzle · Turso (libSQL) · Tailwind CSS 4

![A mastery session in progress: the tutor grades an answer, re-explains after a miss, and the plan and score update alongside](docs/screenshots/session.png)

## What it does

- **A tutor for every subject.** Give each one a name, an icon, a colour, a teaching style (strict coach, Socratic guide, patient mentor, exam sprinter) and a grading standard (exact, standard, forgiving), plus any standing instructions of your own.
- **A learner profile per tutor.** Current and target grade, what you're struggling with, what's going well, exam dates, recent scores and free-form notes. Every session is built on it, and edits reach sessions already in progress.
- **Tutors that learn about you.** When a tutor sees you miss the same idea twice, or nail something hard, it adds that to your profile itself. Those notes are labelled as the tutor's and you can remove them.
- **Three ways to study.**
  - **Mastery**: 3 diagnostic questions, a 5-step plan, one exact-answer test after every step, no skipping, then a 5-question final test and a list of steps to review.
  - **Drill**: rapid exam-style questions, graded on the spot, with a running score and streak.
  - **Ask**: bring a question; get a short explanation and a check that it landed.
- **Progress the app actually tracks.** The plan, the current step, attempts, final-test results, accuracy and streaks are recorded by the app through tool calls, not inferred from chat text, so the sidebar and dashboard are always right and a mastery session can't be marked complete before the final test is done.
- **Memory across sessions.** Each new session starts with a summary of the last few, so the tutor builds on them instead of starting cold.

## Screenshots

| | |
| --- | --- |
| ![Dashboard with streak, sessions in progress, tutors and upcoming exams](docs/screenshots/dashboard.png) | ![A tutor's home: start a session, see where you stand](docs/screenshots/tutor.png) |
| **Dashboard.** Streak, accuracy, sessions to pick back up, upcoming exams and topics worth a session. | **Tutor home.** Start a Mastery, Drill or Ask session; suggested topics come from your profile. |
| ![Building a tutor with a live preview](docs/screenshots/builder.png) | ![The learner profile editor in dark mode](docs/screenshots/profile.png) |
| **Tutor builder.** Name, icon, colour, teaching style and grading standard, with a live preview. | **Learner profile.** Grades, struggles, strengths, exams and scores. Notes the tutor added itself are labelled. |

<p align="center"><img src="docs/screenshots/session-dark.png" alt="The same session in dark mode" width="820"></p>

Screenshots use sample data.

## Run it locally

Requires Node 22 or newer.

```bash
npm install
```

```bash
cp .env.example .env.local
```

```bash
npm run dev
```

Open http://localhost:3000. With no configuration the app uses a local SQLite file (`./local.db`) and runs in **demo mode**: tutor replies are scripted (and labelled as such) so you can click through the whole flow without an API key.

To switch on real tutoring, give the server Claude credentials:

```bash
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

If you sign in with `ant`, also add `ANTHROPIC_PROFILE=default` to `.env.local` so the app knows to leave demo mode. If you use an API key, put `ANTHROPIC_API_KEY=...` in `.env.local`.

## Configuration

| Variable | Required | What it does |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | for real tutoring | Claude API key. Without credentials the app stays in demo mode. |
| `TURSO_DATABASE_URL` | in production | `libsql://…` URL of your Turso database. Unset means `file:./local.db`. |
| `TURSO_AUTH_TOKEN` | in production | Token for that database. |
| `RESEND_API_KEY` | for password reset emails | [Resend](https://resend.com) API key. Without it no email is sent; in development the email is printed to the terminal instead. |
| `EMAIL_FROM` | no | Sender, such as `Lyceum <hello@yourdomain.com>`. Defaults to Resend's test sender, which only delivers to the address that owns the Resend account. Verify a domain in Resend to email anyone else. |
| `APP_URL` | no | Origin used in emailed links. Vercel deployments detect it; set it if you use a custom domain or another host. |
| `ANTHROPIC_MODEL` | no | Defaults to `claude-opus-5-6`. |
| `TUTOR_EFFORT` | no | `low`, `medium` (default), `high`, `xhigh` or `max`. Higher is slower and costs more. |
| `DAILY_MESSAGE_LIMIT` | no | Messages per user per UTC day. Default 150. |
| `DISABLE_SIGNUPS` | no | Set to `true` to close registration. |

## Deploying

The app needs a server (streaming responses, sessions, a database), so it can't be hosted on GitHub Pages. Vercel is the shortest path:

1. **Database.** Create a free database at [turso.tech](https://turso.tech), then copy its URL and create a token.
2. **Host.** Import this repository into Vercel.
3. **Environment variables.** Add `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` and `ANTHROPIC_API_KEY`. Add `RESEND_API_KEY` to turn on password reset emails.
4. **Deploy.** `npm run build` applies database migrations before building, so the schema is created on the first deploy and kept current after that.

Things to know before you share the link:

- Sign-ups are open. Set `DISABLE_SIGNUPS=true` once your accounts exist, or keep an eye on usage: every message costs API tokens. `DAILY_MESSAGE_LIMIT` caps each account.
- `claude-opus-5-6` requires 30-day data retention on your Anthropic organisation. Under zero data retention, set `ANTHROPIC_MODEL=claude-opus-5-5`.
- A turn can run for a while on a thinking model. The route allows 120 seconds; make sure your hosting plan does too.

## How it works

```
src/
  app/                    pages, layouts and the streaming API route
    api/sessions/[id]/messages   POST a message, get the tutor's turn back as NDJSON
  actions/                server actions: auth, tutors, sessions
  components/             UI (session/ holds the chat room)
  db/                     Drizzle schema and client
  lib/
    tutor/
      prompt.ts           the tutoring protocol, built per tutor, student and mode
      tools.ts            the tools Claude uses to record progress, and the reducer behind them
      engine.ts           one turn: call the model, apply tool calls, store, repeat
      model.ts            Claude (streaming, adaptive thinking) or the scripted demo model
      transcript.ts       stored rows -> what the student sees / what Claude sees
drizzle/                  SQL migrations
```

A few decisions worth knowing about:

- **The app, not the model, owns session state.** Claude grades an answer and then calls `record_answer`; a pure reducer (`applyTool`) decides what that means for the plan and refuses anything out of order, such as completing a mastery session before the final test. The reducer is fully unit-tested.
- **Conversations are stored exactly as Claude produced them** and replayed unchanged, which keeps Claude's reasoning valid across turns and makes prompt caching effective. A session's system prompt is frozen when it starts; later profile edits are appended to the conversation as notes instead of rewriting it.
- **Every round of a turn is written in one batch**, so a dropped connection or a reload never leaves a half-recorded answer. The browser picks an interrupted reply back up by itself.
- **If Claude's safety classifiers decline a request**, the API retries it once on a fallback model, server-side. If that is declined too, the message is left out of the session so it can't jam it.
- **Auth is built in**: scrypt password hashes, database-backed sessions in an httpOnly cookie, and login throttling. Password reset emails a single-use link that expires in 30 minutes; only a hash of the token is stored, requests are throttled, and the form never says whether an address has an account. There is no email verification yet.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Apply migrations, start the dev server |
| `npm run build` | Apply migrations, build for production |
| `npm test` | Unit tests (Vitest) |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript |
| `npm run db:generate` | Create a migration after editing `src/db/schema.ts` |
| `npm run db:studio` | Browse the database |

## License

[MIT](LICENSE)

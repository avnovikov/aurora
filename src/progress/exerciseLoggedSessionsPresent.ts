import { escapeHtml } from "../library/present";
import type { ExerciseLoggedSession } from "./exerciseLoggedSessions";
import { averageBpmLabel } from "./historyFeedPresent";

/** Library detail list: last sessions with reps by set (#381). */
export function exerciseLoggedSessionsListHtml(
  sessions: readonly ExerciseLoggedSession[],
): string {
  if (sessions.length === 0) {
    return emptyLoggedSessionsHtml();
  }
  return `<ol class="history-feed ex-logged-sessions">${sessions
    .map(sessionRowHtml)
    .join("")}</ol>`;
}

function emptyLoggedSessionsHtml(): string {
  return `
      <section class="progress-empty">
        <p class="tagline">No logged sets for this move yet.</p>
        <p class="hint">Sets you log in a session appear here.</p>
      </section>
    `;
}

function sessionRowHtml(session: ExerciseLoggedSession): string {
  return `
    <li class="history-row">
      <p class="history-ex">${escapeHtml(formatSessionWhen(session.when))}</p>
      <p class="history-meta">${escapeHtml(sessionMeta(session))}</p>
    </li>
  `;
}

/** History-style meta line for one logged session (reps by set, or legacy summary). */
export function sessionMeta(session: ExerciseLoggedSession): string {
  if (session.legacy) {
    return legacySessionMeta(session.sessionSetCount ?? 0);
  }
  return modernSessionMeta(session);
}

function legacySessionMeta(setCount: number): string {
  const noun = setCount === 1 ? "set" : "sets";
  return `${setCount} ${noun} that session (summary)`;
}

function modernSessionMeta(session: ExerciseLoggedSession): string {
  const reps = session.completedRepsBySet.join(" / ");
  if (session.averageBpm === undefined) {
    return reps;
  }
  return `${reps} · ${averageBpmLabel(session.averageBpm)}`;
}

function formatSessionWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

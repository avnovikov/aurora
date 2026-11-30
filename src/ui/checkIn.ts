import type { JointId, SessionTemplate } from "../domain/program";
import type { Readiness, SleepQuality } from "../domain/types";
import { escapeHtml } from "../library/present";
import { chipHtml, setChipPressed, toggleChipHtml } from "../library/chips";
import { dayTitle } from "../plan/dayKinds";
import { JOINT_IDS, JOINT_LABEL } from "../settings/jointHistory";

const SLEEP: ReadonlyArray<{ id: SleepQuality; label: string }> = [
  { id: "good", label: "Good" },
  { id: "fair", label: "Fair" },
  { id: "poor", label: "Poor" },
];
/** The "pick how you slept" hint describes Start until a sleep chip is picked. */
const START_HINT_ID = "today-start-hint";
/** Every button that begins a session; all stay disabled until sleep is picked. */
const START_BUTTON_SELECTOR = "[data-start], [data-start-light], [data-start-later]";

/** How the athlete chose to begin today's session from the check-in. */
export interface CheckInStartChoice {
  /** Force light-day dose after planning (same moves, fewer sets / +1 RIR). */
  light: boolean;
  /** When set, train this template today (schedule override) before planning. */
  templateId?: string;
}

export interface CheckInLaterStart {
  templateId: string;
  /** Full button label, e.g. "Then 2 · Pull · B". */
  label: string;
}

export interface CheckInModel {
  /** Accent primary, e.g. "Start Upper body · A". */
  startLabel: string;
  /** Quiet secondary that starts the same day light, e.g. "Upper body · A Light day". */
  lightLabel: string;
  /** Next planned queue days as quiet start buttons (0–2). */
  later: readonly CheckInLaterStart[];
}

export interface CheckInHandlers {
  onStart: (readiness: Readiness, choice: CheckInStartChoice) => void;
}

/** Labels for the four-start Today check-in from the session shown as next and the forecast. */
export function checkInModelFor(
  next: SessionTemplate,
  upcoming: readonly SessionTemplate[],
): CheckInModel {
  const title = dayTitle(next);
  const later = upcoming.slice(1, 3).map((template, index) => ({
    templateId: template.id,
    label: `Then ${index + 2} · ${dayTitle(template)}`,
  }));
  return {
    startLabel: `Start ${title}`,
    lightLabel: `${title} Light day`,
    later,
  };
}

function laterStartButtonHtml(item: CheckInLaterStart): string {
  return `<button type="button" class="today-start-quiet" data-start-later="${escapeHtml(item.templateId)}" disabled>${escapeHtml(item.label)}</button>`;
}

/**
 * The morning check-in: sleep (required), pain (optional), then start actions.
 * It sits in the Today panel, so it has no heading or branding of its own.
 */
export function checkInHtml(model: CheckInModel): string {
  const sleep = SLEEP.map((item) => chipHtml("sleep-value", item.id, item.label, false)).join("");
  const pain = JOINT_IDS.map((joint) => toggleChipHtml("joint", joint, JOINT_LABEL[joint], false)).join("");
  const later = model.later.map(laterStartButtonHtml).join("");
  return `
    <p class="chip-row-label">How did you sleep?</p>
    <div class="today-sleep" role="group" aria-label="How did you sleep?">${sleep}</div>
    <p class="chip-row-label">Any pain today? <span class="optional">Optional</span></p>
    <div class="today-pain" role="group" aria-label="Any pain today?">${pain}</div>
    <div class="today-starts" role="group" aria-label="Start today's session">
      <button type="button" class="today-start" aria-describedby="${START_HINT_ID}" data-start disabled>${escapeHtml(model.startLabel)}</button>
      <button type="button" class="today-start-quiet" data-start-light disabled>${escapeHtml(model.lightLabel)}</button>
      ${later}
    </div>
    <div class="today-hints">
      <p class="hint" id="${START_HINT_ID}" data-start-hint>Pick how you slept to start.</p>
      <p class="hint">Starting turns on the coach's voice, so keep the sound up.</p>
    </div>
  `;
}

export function renderCheckIn(
  root: HTMLElement,
  handlers: CheckInHandlers,
  model: CheckInModel,
): void {
  root.innerHTML = checkInHtml(model);
  const readSleep = wireSleepChips(root);
  const readPain = wirePainChips(root);
  wireStartButtons(root, (choice) => {
    const sleepQuality = readSleep();
    if (!sleepQuality) {
      return;
    }
    handlers.onStart({ sleepQuality, painJoints: readPain() }, choice);
  });
}

/** Sleep chips enable every start button; returns a reader for the picked value. */
function wireSleepChips(root: HTMLElement): () => SleepQuality | undefined {
  let sleep: SleepQuality | undefined;
  const sleepChips = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-sleep-value]"));
  sleepChips.forEach((button) => {
    button.addEventListener("click", () => {
      sleep = button.dataset.sleepValue as SleepQuality;
      sleepChips.forEach((chip) => setChipPressed(chip, chip === button));
      enableStartButtons(root);
      root.querySelector("[data-start-hint]")?.remove();
      root.querySelector("[data-start]")?.removeAttribute("aria-describedby");
    });
  });
  return () => sleep;
}

function enableStartButtons(root: HTMLElement): void {
  root
    .querySelectorAll<HTMLButtonElement>(START_BUTTON_SELECTOR)
    .forEach((button) => {
      button.disabled = false;
    });
}

/** Pain chips toggle; returns a reader for the joints currently pressed. */
function wirePainChips(root: HTMLElement): () => JointId[] {
  const pain = new Set<JointId>();
  root.querySelectorAll<HTMLButtonElement>("[data-joint]").forEach((button) => {
    button.addEventListener("click", () => {
      const joint = button.dataset.joint as JointId;
      const on = !pain.has(joint);
      if (on) {
        pain.add(joint);
      } else {
        pain.delete(joint);
      }
      setChipPressed(button, on);
    });
  });
  return () => [...pain];
}

function wireStartButtons(
  root: HTMLElement,
  begin: (choice: CheckInStartChoice) => void,
): void {
  root.querySelector("[data-start]")?.addEventListener("click", () => {
    begin({ light: false });
  });
  root.querySelector("[data-start-light]")?.addEventListener("click", () => {
    begin({ light: true });
  });
  root.querySelectorAll<HTMLButtonElement>("[data-start-later]").forEach((button) => {
    button.addEventListener("click", () => {
      const templateId = button.dataset.startLater;
      if (!templateId) {
        return;
      }
      begin({ light: false, templateId });
    });
  });
}

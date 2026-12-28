import type { SessionTemplate, TemplateSlot } from "../domain/program";
import { createKeyValueStore } from "../storage/keyValueStore";

const store = createKeyValueStore("aurora.poc.planDays.v1");

type DayMap = Record<string, SessionTemplate>;

/** Generated days live under ids with this prefix; seed templates never do. */
export const GENERATED_DAY_PREFIX = "day_";

/** A fresh id for a generated day (or block of days). */
export function newDayId(): string {
  return globalThis.crypto.randomUUID().replaceAll("-", "").slice(0, 10);
}

function isGeneratedDayId(templateId: string): boolean {
  return templateId.startsWith(GENERATED_DAY_PREFIX);
}

function isDay(value: unknown): value is SessionTemplate {
  const day = value as Partial<SessionTemplate> | null;
  return (
    typeof day === "object" &&
    day !== null &&
    typeof day.id === "string" &&
    typeof day.name === "string" &&
    Array.isArray(day.slots)
  );
}

function loadDays(): DayMap {
  const raw = store.read();
  if (!raw) {
    return {};
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const days = parsed as Record<string, unknown>;
    return Object.fromEntries(Object.entries(days).filter(([, value]) => isDay(value))) as DayMap;
  } catch {
    return {};
  }
}

function saveDays(days: DayMap): void {
  if (Object.keys(days).length === 0) {
    store.clear();
    return;
  }
  store.write(JSON.stringify(days));
}

export function getPlanDay(templateId: string): SessionTemplate | undefined {
  const day = loadDays()[templateId];
  return day ? structuredClone(day) : undefined;
}

export function listPlanDays(): SessionTemplate[] {
  return Object.values(loadDays()).map((day) => structuredClone(day));
}

/** Add or replace generated days (by id). */
export function savePlanDays(days: readonly SessionTemplate[]): void {
  const current = loadDays();
  for (const day of days) {
    if (!isGeneratedDayId(day.id)) {
      throw new Error(`Generated day ids must start with "${GENERATED_DAY_PREFIX}": ${day.id}`);
    }
    current[day.id] = structuredClone(day);
  }
  saveDays(current);
}

function requireGeneratedDay(
  templateId: string,
  slotId: string,
): { days: Record<string, SessionTemplate>; day: SessionTemplate } {
  const days = loadDays();
  const day = days[templateId];
  if (!day) {
    throw new Error(`Unknown generated day: ${templateId}`);
  }
  if (!day.slots.some((slot) => slot.id === slotId)) {
    throw new Error(`Unknown slot ${slotId} in ${templateId}`);
  }
  return { days, day };
}

function saveGeneratedDay(
  days: Record<string, SessionTemplate>,
  templateId: string,
  next: SessionTemplate,
): SessionTemplate {
  days[templateId] = next;
  saveDays(days);
  return structuredClone(next);
}

function mapDaySlot(
  day: SessionTemplate,
  slotId: string,
  update: (slot: SessionTemplate["slots"][number]) => SessionTemplate["slots"][number],
): SessionTemplate {
  return {
    ...day,
    slots: day.slots.map((slot) => (slot.id === slotId ? update(slot) : slot)),
  };
}

/** Point one slot of a generated day at a different exercise. */
export function replaceDaySlotExercise(
  templateId: string,
  slotId: string,
  exerciseId: string,
): SessionTemplate {
  const { days, day } = requireGeneratedDay(templateId, slotId);
  return saveGeneratedDay(days, templateId, mapDaySlot(day, slotId, (slot) => ({ ...slot, exerciseId })));
}

function withoutConsecutiveRepeat(slot: SessionTemplate["slots"][number]): SessionTemplate["slots"][number] {
  const next = { ...slot };
  delete next.allowConsecutiveRepeat;
  return next;
}

function heldOrReleasedSlot(
  slot: SessionTemplate["slots"][number],
  allow: boolean | undefined,
): SessionTemplate["slots"][number] {
  if (allow === undefined) {
    return withoutConsecutiveRepeat(slot);
  }
  return { ...slot, allowConsecutiveRepeat: allow };
}

/** On a goal slot, "below" keeps the planner from advancing the move there (#443). */
export function setDaySlotGoalStep(
  templateId: string,
  slotId: string,
  goalStep: TemplateSlot["goalStep"],
): SessionTemplate {
  const { days, day } = requireGeneratedDay(templateId, slotId);
  return saveGeneratedDay(days, templateId, mapDaySlot(day, slotId, (slot) => ({ ...slot, goalStep })));
}

/** Hold or release one generated-day slot so a same-day duplicate swap cannot remap the stored move. */
export function setDaySlotAllowConsecutiveRepeat(
  templateId: string,
  slotId: string,
  allow: boolean | undefined,
): SessionTemplate {
  const { days, day } = requireGeneratedDay(templateId, slotId);
  return saveGeneratedDay(
    days,
    templateId,
    mapDaySlot(day, slotId, (slot) => heldOrReleasedSlot(slot, allow)),
  );
}

/** Drop generated days nothing refers to any more (queue items, override). */
export function prunePlanDays(keepIds: Iterable<string | undefined>): void {
  const keep = new Set(keepIds);
  const days = loadDays();
  const kept = Object.fromEntries(Object.entries(days).filter(([id]) => keep.has(id)));
  if (Object.keys(kept).length !== Object.keys(days).length) {
    saveDays(kept);
  }
}

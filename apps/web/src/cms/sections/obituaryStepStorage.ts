const KEY_PREFIX = 'gg.obituaryStep.v1.';

function keyFor(personId: string): string {
  return `${KEY_PREFIX}${personId}`;
}

/**
 * The step to open on, as an index from 0. Kept per person on this device only; it never syncs.
 * Anything unusable (nothing saved, not a whole number, out of range, or storage that is blocked or broken) gives step 1.
 */
export function readObituaryStep(personId: string, stepCount: number): number {
  try {
    const raw = window.localStorage.getItem(keyFor(personId));
    if (raw === null || !/^\d+$/.test(raw)) {
      return 0;
    }
    const index = Number(raw);
    return index < stepCount ? index : 0;
  } catch {
    return 0;
  }
}

/** Saves the step index. A failure is ignored: the wizard still works, it just opens on step 1 next time. */
export function writeObituaryStep(personId: string, index: number): void {
  try {
    window.localStorage.setItem(keyFor(personId), String(index));
  } catch {
    // Blocked or full storage: nothing to do.
  }
}

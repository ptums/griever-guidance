const KEY_PREFIX = 'gg.obituaryStep.v2.';

function keyFor(personId: string): string {
  return `${KEY_PREFIX}${personId}`;
}

/**
 * The index of the step to open on, from 0. The step is kept by its key, per person on this device only; it never syncs.
 * Anything unusable (nothing saved, a key not in the list, or storage that is blocked or broken) gives step 1.
 */
export function readObituaryStep(personId: string, stepKeys: readonly string[]): number {
  try {
    const raw = window.localStorage.getItem(keyFor(personId));
    const index = raw === null ? -1 : stepKeys.indexOf(raw);
    return index === -1 ? 0 : index;
  } catch {
    return 0;
  }
}

/** Saves the step key. A failure is ignored: the wizard still works, it just opens on step 1 next time. */
export function writeObituaryStep(personId: string, stepKey: string): void {
  try {
    window.localStorage.setItem(keyFor(personId), stepKey);
  } catch {
    // Blocked or full storage: nothing to do.
  }
}

/** Forgets the step for one person (Remove a person). A failure is ignored. */
export function clearObituaryStep(personId: string): void {
  try {
    window.localStorage.removeItem(keyFor(personId));
  } catch {
    // Blocked storage: nothing to do.
  }
}

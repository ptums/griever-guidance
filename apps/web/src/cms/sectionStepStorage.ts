function keyFor(prefix: string, personId: string): string {
  return `${prefix}.${personId}`;
}

/**
 * The index of the step to open on, from 0. The step is kept by its key, per person on this device only; it never syncs.
 * Anything unusable (nothing saved, a key not in the list, or storage that is blocked or broken) gives step 1.
 */
export function readStep(prefix: string, personId: string, validKeys: readonly string[]): number {
  try {
    const raw = window.localStorage.getItem(keyFor(prefix, personId));
    const index = raw === null ? -1 : validKeys.indexOf(raw);
    return index === -1 ? 0 : index;
  } catch {
    return 0;
  }
}

/** Saves the step key. A failure is ignored: the wizard still works, it just opens on step 1 next time. */
export function writeStep(prefix: string, personId: string, stepKey: string): void {
  try {
    window.localStorage.setItem(keyFor(prefix, personId), stepKey);
  } catch {
    // Blocked or full storage: nothing to do.
  }
}

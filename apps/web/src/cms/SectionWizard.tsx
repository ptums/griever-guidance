import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { fill } from '@griever/copy';
import { readStep, writeStep } from './sectionStepStorage';

export interface WizardStep {
  key: string;
  name: string;
  body: () => ReactNode;
}

export interface WizardCopy {
  /** A template with {n}, {total} and {name}. */
  stepOf: string;
  back: string;
  next: string;
  /** The accessible name of the progress bar. */
  progressLabel: string;
}

/**
 * Props for the wizard.
 * - The last step is treated as the review: it has no intro, no Next, and its heading is hidden when printing.
 * - The step heading is an h2, so step bodies use h3 and below.
 * - Step bodies unmount on every step change, so keep any UI state above the wizard.
 */
interface Props {
  steps: readonly WizardStep[];
  copy: WizardCopy;
  /** The step is kept on this device for this person, under `<storageKeyPrefix>.<personId>`. */
  personId: string;
  storageKeyPrefix: string;
  /** Shown above the progress on every step except the last. */
  intro?: ReactNode;
  /**
   * Controlled mode, for the journey: the key of the step to show. The wizard then draws only the intro, the
   * step heading and the step body. The journey draws the one progress bar and the one Back/Next bar, and
   * keeps the step, so nothing is read or written in storage here.
   */
  activeKey?: string;
}

/** A list of steps one at a time, with progress, Back and Next. The last step has Back only. Each section supplies its steps and copy. */
export function SectionWizard(props: Props) {
  // A new person or key prefix remounts the wizard, so it re-reads that person's step and never writes under another's key.
  return <WizardInner key={`${props.storageKeyPrefix}.${props.personId}`} {...props} />;
}

function WizardInner({ steps, copy, personId, storageKeyPrefix, intro, activeKey }: Props) {
  const controlled = activeKey !== undefined;
  const id = useId();
  const [stepKey, setStepKey] = useState(() => {
    if (activeKey !== undefined) {
      return activeKey;
    }
    const keys = steps.map((s) => s.key);
    return keys[readStep(storageKeyPrefix, personId, keys)];
  });
  // If the saved step is no longer in the list (the steps changed), show step 1.
  const index = Math.max(
    0,
    steps.findIndex((s) => s.key === (activeKey ?? stepKey)),
  );
  const headingRef = useRef<HTMLHeadingElement>(null);
  // Focus moves only after the person changes the step, never on first load.
  const moved = useRef(false);
  useEffect(() => {
    if (moved.current && !controlled) {
      const heading = headingRef.current;
      // Focus without a jump, then bring the heading to the top. jsdom has no scrollIntoView.
      heading?.focus({ preventScroll: true });
      heading?.scrollIntoView?.({ block: 'start' });
    }
  }, [index, controlled]);

  function go(next: number) {
    moved.current = true;
    setStepKey(steps[next].key);
    writeStep(storageKeyPrefix, personId, steps[next].key);
  }

  const step = steps[index];
  const label = fill(copy.stepOf, { n: index + 1, total: steps.length, name: step.name });
  const last = index === steps.length - 1;

  if (controlled) {
    // The journey moves focus to this heading (data-journey-heading) when its step changes.
    return (
      <div className="flex flex-col gap-6">
        {!last && intro}
        <section aria-labelledby={`${id}-step-heading`} className="flex flex-col gap-4">
          <h2 id={`${id}-step-heading`} data-journey-heading="" tabIndex={-1} className={`m-0 ${last ? 'gg-print-hide' : ''}`}>
            {step.name}
          </h2>
          {step.body()}
        </section>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {!last && intro}
      <div className="flex flex-col gap-2 gg-print-hide">
        {/* The step heading points at this line (aria-describedby), so the position is read when focus moves to it. */}
        <p id={`${id}-step-label`} className="m-0">
          {label}
        </p>
        <div
          role="progressbar"
          aria-label={copy.progressLabel}
          aria-valuemin={1}
          aria-valuemax={steps.length}
          aria-valuenow={index + 1}
          aria-valuetext={label}
          className="h-2 w-full overflow-hidden rounded-full border border-v2-field-edge bg-black/10"
        >
          <div className="h-full bg-v2-link" style={{ width: `${((index + 1) / steps.length) * 100}%` }} />
        </div>
      </div>
      <section aria-labelledby={`${id}-step-heading`} className="flex flex-col gap-4">
        <h2 id={`${id}-step-heading`} ref={headingRef} tabIndex={-1} aria-describedby={`${id}-step-label`} className={`m-0 ${last ? 'gg-print-hide' : ''}`}>
          {step.name}
        </h2>
        {step.body()}
      </section>
      <div className="flex flex-wrap gap-3">
        {index > 0 && (
          <button type="button" className="gg-btn gg-btn-secondary min-h-[44px]" onClick={() => go(index - 1)}>
            {copy.back}
          </button>
        )}
        {!last && (
          <button type="button" className="gg-btn gg-btn-primary min-h-[44px]" onClick={() => go(index + 1)}>
            {copy.next}
          </button>
        )}
      </div>
    </div>
  );
}

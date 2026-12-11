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

interface Props {
  steps: readonly WizardStep[];
  copy: WizardCopy;
  /** The step is kept on this device for this person, under `<storageKeyPrefix>.<personId>`. */
  personId: string;
  storageKeyPrefix: string;
  /** Shown above the progress on every step except the last. */
  intro?: ReactNode;
}

/** A list of steps one at a time, with progress, Back and Next. The last step has Back only. Each section supplies its steps and copy. */
export function SectionWizard({ steps, copy, personId, storageKeyPrefix, intro }: Props) {
  const id = useId();
  const [index, setIndex] = useState(() =>
    readStep(
      storageKeyPrefix,
      personId,
      steps.map((s) => s.key),
    ),
  );
  const headingRef = useRef<HTMLHeadingElement>(null);
  // Focus moves only after the person changes the step, never on first load.
  const moved = useRef(false);
  useEffect(() => {
    if (moved.current) {
      const heading = headingRef.current;
      // Focus without a jump, then bring the heading to the top. jsdom has no scrollIntoView.
      heading?.focus({ preventScroll: true });
      heading?.scrollIntoView?.({ block: 'start' });
    }
  }, [index]);

  function go(next: number) {
    moved.current = true;
    setIndex(next);
    writeStep(storageKeyPrefix, personId, steps[next].key);
  }

  const step = steps[index];
  const label = fill(copy.stepOf, { n: index + 1, total: steps.length, name: step.name });
  const last = index === steps.length - 1;

  return (
    <div className="flex flex-col gap-6">
      {!last && intro}
      <div className="flex flex-col gap-2 gg-print-hide">
        {/* The progressbar announces the same words, so this is hidden from screen readers. */}
        <p aria-hidden="true" className="m-0">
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
        <h2 id={`${id}-step-heading`} ref={headingRef} tabIndex={-1} className={`m-0 ${last ? 'gg-print-hide' : ''}`}>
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

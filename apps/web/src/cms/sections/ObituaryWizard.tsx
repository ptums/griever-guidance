import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { fill, screenCopy } from '@griever/copy';
import { PRECEDED_RELATIONS, SURVIVOR_RELATIONS } from '@griever/shared';
import {
  ObituaryLifeFields,
  useNameEdited,
  type ObituaryLifeGroup,
  type ObituaryLifePatch,
  type ObituaryLifeValues,
  type PersonSharedPatch,
  type ServiceSharedPatch,
} from './ObituaryLifeFields';
import { ObituaryPeople } from './ObituaryPeople';
import { readObituaryStep, writeObituaryStep } from './obituaryStepStorage';

const copy = screenCopy('cmsObituary');

type StepKey = ObituaryLifeGroup | 'survivedBy' | 'precededBy' | 'review';

/** In the order the family goes through them. Review is last. */
const STEPS: { key: StepKey; name: string }[] = [
  { key: 'name', name: copy.stepNameName },
  { key: 'life', name: copy.stepLife },
  { key: 'family', name: copy.stepFamily },
  { key: 'survivedBy', name: copy.stepSurvivedBy },
  { key: 'precededBy', name: copy.stepPrecededBy },
  { key: 'events', name: copy.stepEvents },
  { key: 'service', name: copy.stepService },
  { key: 'review', name: copy.stepReview },
];

const STEP_KEYS = STEPS.map((s) => s.key);

interface Props {
  /** The step is kept on this device for this person. */
  personId: string;
  values: ObituaryLifeValues & { obituarySurvivorList?: string; obituaryPrecededList?: string };
  onChange: (patch: ObituaryLifePatch & { obituarySurvivorList?: string; obituaryPrecededList?: string }) => void;
  onServiceChange: (patch: ServiceSharedPatch) => void;
  onPersonChange: (patch: PersonSharedPatch) => void;
  /** What the Review step shows. */
  review: ReactNode;
  /** Shown above the progress on every step except Review. */
  intro?: ReactNode;
}

/** The obituary fields one step at a time. Every field saves as typed through the same props as before; only the step is kept here. */
export function ObituaryWizard({ personId, values, onChange, onServiceChange, onPersonChange, review, intro }: Props) {
  const id = useId();
  const [index, setIndex] = useState(() => readObituaryStep(personId, STEP_KEYS));
  const headingRef = useRef<HTMLHeadingElement>(null);
  // Focus moves only after the person changes the step, never on first load.
  const moved = useRef(false);
  // The name boxes are kept here: the name step unmounts on every step change, and a cleared box must stay cleared.
  const nameEdit = useNameEdited(values.personName?.trim() ?? '');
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
    writeObituaryStep(personId, STEPS[next].key);
  }

  const step = STEPS[index];
  const label = fill(copy.stepOf, { n: index + 1, total: STEPS.length, name: step.name });
  const last = index === STEPS.length - 1;

  function body() {
    if (step.key === 'survivedBy') {
      return (
        <ObituaryPeople
          bare
          heading={copy.stepSurvivedBy}
          relations={SURVIVOR_RELATIONS}
          value={values.obituarySurvivorList ?? ''}
          onChange={(text) => onChange({ obituarySurvivorList: text })}
        />
      );
    }
    if (step.key === 'precededBy') {
      return (
        <ObituaryPeople
          bare
          heading={copy.stepPrecededBy}
          relations={PRECEDED_RELATIONS}
          value={values.obituaryPrecededList ?? ''}
          onChange={(text) => onChange({ obituaryPrecededList: text })}
        />
      );
    }
    if (step.key === 'review') {
      return review;
    }
    return (
      <ObituaryLifeFields
        only={step.key}
        values={values}
        nameEdit={nameEdit}
        onChange={onChange}
        onServiceChange={onServiceChange}
        onPersonChange={onPersonChange}
      />
    );
  }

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
          aria-valuemax={STEPS.length}
          aria-valuenow={index + 1}
          aria-valuetext={label}
          className="h-2 w-full overflow-hidden rounded-full border border-v2-field-edge bg-black/10"
        >
          <div className="h-full bg-v2-link" style={{ width: `${((index + 1) / STEPS.length) * 100}%` }} />
        </div>
      </div>
      <section aria-labelledby={`${id}-step-heading`} className="flex flex-col gap-4">
        <h2 id={`${id}-step-heading`} ref={headingRef} tabIndex={-1} className={`m-0 ${last ? 'gg-print-hide' : ''}`}>
          {step.name}
        </h2>
        {body()}
      </section>
      <div className="flex flex-wrap gap-3">
        {index > 0 && (
          <button type="button" className="gg-btn gg-btn-secondary min-h-[44px]" onClick={() => go(index - 1)}>
            {copy.stepBack}
          </button>
        )}
        {!last && (
          <button type="button" className="gg-btn gg-btn-primary min-h-[44px]" onClick={() => go(index + 1)}>
            {copy.stepNext}
          </button>
        )}
      </div>
    </div>
  );
}

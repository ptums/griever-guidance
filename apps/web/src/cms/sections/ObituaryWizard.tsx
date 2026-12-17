import type { ReactNode } from 'react';
import { screenCopy } from '@griever/copy';
import { PRECEDED_RELATIONS, SURVIVOR_RELATIONS } from '@griever/shared';
import {
  ObituaryLifeFields,
  lifeParts,
  useNameEdited,
  type ObituaryLifeGroup,
  type ObituaryLifePatch,
  type ObituaryLifeValues,
  type PersonSharedPatch,
  type ServiceSharedPatch,
} from './ObituaryLifeFields';
import { ObituaryPeople } from './ObituaryPeople';
import { SectionWizard, type WizardStep } from '../SectionWizard';

const copy = screenCopy('cmsObituary');

type StepKey = ObituaryLifeGroup | 'survivedBy' | 'precededBy' | 'review';

/** The obituary's step is kept under this key prefix; the saved key must not change. */
const STORAGE_PREFIX = 'gg.obituaryStep.v2';

const WIZARD_COPY = {
  stepOf: copy.stepOf,
  back: copy.stepBack,
  next: copy.stepNext,
  progressLabel: copy.progressLabel,
};

/** In the order the family goes through them. Review is last. */
export const OBITUARY_STEPS: { key: StepKey; name: string }[] = [
  { key: 'name', name: copy.stepNameName },
  { key: 'life', name: copy.stepLife },
  { key: 'family', name: copy.stepFamily },
  { key: 'survivedBy', name: copy.stepSurvivedBy },
  { key: 'precededBy', name: copy.stepPrecededBy },
  { key: 'events', name: copy.stepEvents },
  { key: 'service', name: copy.stepService },
  { key: 'review', name: copy.stepReview },
];

type JourneyKey = StepKey | `life:${string}`;

/**
 * The journey's pages. Their life is one page per part: fifteen fields on one page is more than one
 * tired sitting holds. Service and visitation is left out: the journey's Service part already asked
 * for those same values, and asking twice makes a person wonder which answer counts.
 */
export const OBITUARY_JOURNEY_STEPS = OBITUARY_STEPS.flatMap((step): { key: JourneyKey; name: string }[] => {
  if (step.key === 'life') {
    return lifeParts.map((part) => ({ key: `life:${part.key}`, name: part.heading }));
  }
  return step.key === 'events' ? [] : [step];
});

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
  /** Journey mode: the wizard step to show. The journey owns the progress and the Back and Next buttons. */
  journeyStep?: string;
}

/** The obituary fields one step at a time. Every field saves as typed through the same props as before; only the step is kept here. */
export function ObituaryWizard({ personId, values, onChange, onServiceChange, onPersonChange, review, intro, journeyStep }: Props) {
  // The name boxes are kept here: the name step unmounts on every step change, and a cleared box must stay cleared.
  const nameEdit = useNameEdited(values.personName?.trim() ?? '');

  function body(key: JourneyKey) {
    if (key === 'survivedBy') {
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
    if (key === 'precededBy') {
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
    if (key === 'review') {
      return review;
    }
    const lifePart = key.startsWith('life:') ? key.slice(5) : undefined;
    return (
      <ObituaryLifeFields
        only={lifePart ? 'life' : (key as ObituaryLifeGroup)}
        lifePart={lifePart}
        values={values}
        nameEdit={nameEdit}
        onChange={onChange}
        onServiceChange={onServiceChange}
        onPersonChange={onPersonChange}
      />
    );
  }

  const list = journeyStep === undefined ? OBITUARY_STEPS : OBITUARY_JOURNEY_STEPS;
  const steps: WizardStep[] = list.map((step) => ({ ...step, body: () => body(step.key) }));

  return (
    <SectionWizard
      steps={steps}
      copy={WIZARD_COPY}
      personId={personId}
      storageKeyPrefix={STORAGE_PREFIX}
      intro={intro}
      activeKey={journeyStep}
    />
  );
}

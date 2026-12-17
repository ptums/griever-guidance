import { buildObituaryDraft, screenCopy } from '@griever/copy';
import type { ServiceEventFields, SectionFields, SectionKey, SessionDetails } from '@griever/shared';
import {
  type ObituaryLifeKey,
  type ObituaryLifeValues,
  type PersonSharedPatch,
  type ServiceSharedPatch,
} from './ObituaryLifeFields';
import { ObituaryReview } from './ObituaryReview';
import { ObituaryActions } from './ObituaryActions';
import { ObituaryWizard } from './ObituaryWizard';

const copy = screenCopy('cmsObituary');
const draftCopy = screenCopy('obituaryDraft');

/** The Service fields fill the template. Officiant, burial, and the service and visitation place, date and time (plus serviceAddress) are also written here, through onServiceChange; birth date and date of passing through onPersonChange. */
type ObituaryValues = ObituaryLifeValues &
  Partial<Pick<SessionDetails, 'serviceDate'>> &
  Partial<ServiceEventFields> &
  Pick<
    SectionFields,
    | 'obituaryText'
    | 'obituaryMemorial'
    | 'obituaryCareer'
    | 'obituarySurvivors'
    | 'obituaryNote'
    | 'obituarySurvivorList'
    | 'obituaryPrecededList'
    | 'sectionStatus'
    | 'servicePlace'
    | 'serviceTime'
  >;

/** The name is edited in The person, and the dates go through onPersonChange, so they are not in the patch. */
export type ObituaryPatch = Partial<
  Pick<SectionFields, 'obituaryText' | 'obituaryMemorial' | 'obituarySurvivorList' | 'obituaryPrecededList' | ObituaryLifeKey>
>;

interface Props {
  /** Who the obituary is for. The wizard keeps its step per person on this device. */
  personId: string;
  values: ObituaryValues;
  /** Gets only the field that changed. There is no Save button; the editor saves as you go. */
  onChange: (patch: ObituaryPatch) => void;
  /** Gets only the Service field that changed (cemetery, private burial, officiant). Service shows the same values. */
  onServiceChange: (patch: ServiceSharedPatch) => void;
  onReadyChange: (ready: boolean) => void;
  /** The next section still to do, or null when none is left. */
  nextSection?: SectionKey | null;
  onNext?: () => void;
  /** Gets only the date that changed (birth, passing). The person shows the same values. */
  onPersonChange: (patch: PersonSharedPatch) => void;
  /** Journey mode: the wizard step to show. The journey owns the progress and the Back and Next buttons. */
  journeyStep?: string;
}

/** The obituary template fields, and the obituary text. The text follows the fields until edited. */
export function ObituarySection({ personId, values, onChange, onServiceChange, onReadyChange, nextSection, onNext, onPersonChange, journeyStep }: Props) {
  const prefill = buildObituaryDraft(
    { ...values, dateOfPassing: values.dateOfPassing ?? undefined },
    draftCopy,
  );
  const review = (
    <ObituaryReview
      personName={values.personName}
      draft={prefill}
      text={values.obituaryText}
      memorial={values.obituaryMemorial ?? ''}
      ready={values.sectionStatus?.obituary === 'ready'}
      onChange={onChange}
      onReadyChange={onReadyChange}
      nextSection={nextSection}
      onNext={onNext}
      actions={
        <ObituaryActions
          personName={values.personName ?? ''}
          text={values.obituaryText ?? prefill}
          memorial={values.obituaryMemorial ?? ''}
        />
      }
    />
  );
  return (
    <div className="flex flex-col gap-6">
      <ObituaryWizard
        personId={personId}
        values={values}
        onChange={onChange}
        onServiceChange={onServiceChange}
        onPersonChange={onPersonChange}
        review={review}
        journeyStep={journeyStep}
        intro={<p className="m-0">{copy.intro}</p>}
      />
    </div>
  );
}

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { screenCopy } from '@griever/copy';
import {
  defaultServiceEventsMessage,
  type SectionFields,
  type SectionKey,
  type ServiceEventFields,
  type SessionDetails,
} from '@griever/shared';
import { ANY_PLACE_TYPES, BURIAL_PLACE_TYPES, SERVICE_PLACE_TYPES } from '../../lib/places/placesClient';
import { EventFields } from './EventFields';
import { MarkReady } from './MarkReady';
import { SectionWizard, type WizardStep } from '../SectionWizard';

const copy = screenCopy('cmsService');

/** The step is kept under this key prefix, per person on this device. */
const STORAGE_PREFIX = 'gg.serviceStep.v1';

const WIZARD_COPY = {
  stepOf: copy.stepOf,
  back: copy.stepBack,
  next: copy.stepNext,
  progressLabel: copy.progressLabel,
};

export type StepKey = 'visitation' | 'funeral' | 'burial' | 'reception' | 'notes' | 'review';

/** In the order the family goes through them. Review is last. */
export const SERVICE_STEPS: { key: StepKey; name: string }[] = [
  { key: 'visitation', name: copy.stepVisitation },
  { key: 'funeral', name: copy.stepFuneral },
  { key: 'burial', name: copy.stepBurial },
  { key: 'reception', name: copy.stepReception },
  { key: 'notes', name: copy.stepNotes },
  { key: 'review', name: copy.stepReview },
];

type ServiceValues = Partial<
  Pick<SessionDetails, 'personName' | 'serviceDate' | 'obituaryUrl' | 'dateOfPassing'> &
    Omit<SectionFields, 'sectionStatus'> &
    ServiceEventFields
> &
  Pick<SectionFields, 'sectionStatus'>;

export type ServicePatch = Partial<Omit<ServiceValues, 'sectionStatus' | 'personName' | 'obituaryUrl' | 'dateOfPassing'>>;

interface Props {
  /** Who the service is for. The wizard keeps its step per person on this device. */
  personId: string;
  values: ServiceValues;
  /** Gets only the field that changed. There is no Save button; the editor saves as you go. */
  onChange: (patch: ServicePatch) => void;
  onReadyChange: (ready: boolean) => void;
  /** The next section still to do, or null when none is left. */
  nextSection?: SectionKey | null;
  onNext?: () => void;
  /** Journey mode: the wizard step to show. The journey owns the progress and the Back and Next buttons. */
  journeyStep?: string;
}

/** A text field named "legend label" like the base fields of an event group. */
function GroupText({
  id,
  legendId,
  label,
  placeholder,
  autoComplete = 'off',
  value,
  onChange,
}: {
  id: string;
  legendId: string;
  label: string;
  placeholder?: string;
  autoComplete?: string;
  value: string | undefined;
  onChange: (value: string) => void;
}) {
  return (
    <div className="gg-field">
      <label id={`${id}-label`} htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        aria-labelledby={`${legendId} ${id}-label`}
        type="text"
        className="gg-input"
        autoComplete={autoComplete}
        placeholder={placeholder}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

/** Offers the funeral service's value for an empty group field, when the service has one. */
const sameAs = (serviceValue: string | undefined, label: string, use: (v: string) => void) =>
  serviceValue ? { label, onUse: () => use(serviceValue) } : undefined;

/** Service events, notes and the message, one step at a time. The message follows the details until the family edits it. */
export function ServiceSection({ personId, values, onChange, onReadyChange, nextSection, onNext, journeyStep }: Props) {
  const id = useId();
  const prefill = defaultServiceEventsMessage({
    personName: values.personName ?? '',
    serviceDate: values.serviceDate,
    obituaryUrl: values.obituaryUrl ?? '',
    serviceTime: values.serviceTime,
    servicePlace: values.servicePlace,
    serviceAddress: values.serviceAddress,
    serviceNotes: values.serviceNotes,
    visitationDate: values.visitationDate,
    visitationTime: values.visitationTime,
    visitationPlace: values.visitationPlace,
    burialDate: values.burialDate,
    burialTime: values.burialTime,
    burialPlace: values.burialPlace,
    burialPrivate: values.burialPrivate,
    receptionDate: values.receptionDate,
    receptionTime: values.receptionTime,
    receptionPlace: values.receptionPlace,
  });
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const changeRef = useRef<HTMLButtonElement>(null);
  // The textarea only shows while the family changes the words; otherwise the preview does.
  const [editing, setEditing] = useState(false);
  // Each request bumps the counter, so focus moves even when `editing` does not change.
  const [focusRequest, setFocusRequest] = useState<{ n: number; to: 'textarea' | 'change' } | null>(null);
  const requestFocus = (to: 'textarea' | 'change') => setFocusRequest((r) => ({ n: (r?.n ?? 0) + 1, to }));
  useEffect(() => {
    if (focusRequest?.to === 'textarea') {
      messageRef.current?.focus();
    } else if (focusRequest?.to === 'change') {
      changeRef.current?.focus();
    }
  }, [focusRequest]);
  const edited = values.serviceMessage !== undefined;
  const panel = 'gg-panel gg-enter';
  const messageText = (values.serviceMessage ?? prefill).trim();
  const hintId = `${id}-message-hint`;
  const useDetails = () => {
    onChange({ serviceMessage: undefined });
    requestFocus('change');
    setEditing(false);
  };

  const funeral = (
    <EventFields
      legend={copy.eventFuneral}
      legendHidden
      keys={{ date: 'serviceDate', time: 'serviceTime', place: 'servicePlace' }}
      values={values}
      onChange={onChange}
      dateOfPassing={values.dateOfPassing}
      placeTypes={SERVICE_PLACE_TYPES}
      // This step has a street address field too, so the place field says it wants the name.
      placeLabel={copy.placeNameLabel}
      addressKey="serviceAddress"
      placeSuggestion={sameAs(values.visitationPlace, copy.sameAsVisitation, (servicePlace) => onChange({ servicePlace }))}
      extra={(legendId) => (
        <>
          {/* The street address sits right under the name of the place: the two say where. */}
          <GroupText
            id={`${id}-address`}
            legendId={legendId}
            label={copy.addressLabel}
            autoComplete="street-address"
            value={values.serviceAddress}
            onChange={(serviceAddress) => onChange({ serviceAddress })}
          />
          <GroupText
            id={`${id}-type`}
            legendId={legendId}
            label={copy.typeLabel}
            placeholder={copy.typePlaceholder}
            value={values.serviceType}
            onChange={(serviceType) => onChange({ serviceType })}
          />
          <GroupText
            id={`${id}-officiant`}
            legendId={legendId}
            label={copy.eventOfficiant}
            value={values.serviceOfficiant}
            onChange={(serviceOfficiant) => onChange({ serviceOfficiant })}
          />
        </>
      )}
    />
  );

  // The suggestions read the funeral service's values, which are saved, so they work from any step.
  const visitation = (
    <EventFields
      legend={copy.eventVisitation}
      legendHidden
      keys={{ date: 'visitationDate', time: 'visitationTime', place: 'visitationPlace' }}
      values={values}
      onChange={onChange}
      dateOfPassing={values.dateOfPassing}
      placeTypes={ANY_PLACE_TYPES}
      dateSuggestion={sameAs(values.serviceDate, copy.sameDay, (visitationDate) => onChange({ visitationDate }))}
      placeSuggestion={sameAs(values.servicePlace, copy.samePlace, (visitationPlace) => onChange({ visitationPlace }))}
    />
  );

  const burial = (
    <EventFields
      legend={copy.eventBurial}
      legendHidden
      keys={{ date: 'burialDate', time: 'burialTime', place: 'burialPlace' }}
      values={values}
      onChange={onChange}
      dateOfPassing={values.dateOfPassing}
      placeLabel={copy.eventCemetery}
      placeTypes={BURIAL_PLACE_TYPES}
      dateSuggestion={sameAs(values.serviceDate, copy.sameDay, (burialDate) => onChange({ burialDate }))}
      hideFields={values.burialPrivate === true}
      lead={
        <label className="flex items-center gap-3 min-h-[44px] cursor-pointer">
          <input
            type="checkbox"
            className="h-5 w-5 m-0"
            checked={values.burialPrivate === true}
            onChange={(e) => onChange({ burialPrivate: e.target.checked })}
          />
          {copy.eventPrivateFamily}
        </label>
      }
    />
  );

  const reception = (
    <EventFields
      legend={copy.eventReception}
      legendHidden
      keys={{ date: 'receptionDate', time: 'receptionTime', place: 'receptionPlace' }}
      values={values}
      onChange={onChange}
      dateOfPassing={values.dateOfPassing}
      placeTypes={ANY_PLACE_TYPES}
      dateSuggestion={sameAs(values.serviceDate, copy.sameDay, (receptionDate) => onChange({ receptionDate }))}
      placeSuggestion={sameAs(values.servicePlace, copy.samePlace, (receptionPlace) => onChange({ receptionPlace }))}
    />
  );

  const notes = (
    <div className="gg-field">
      <label htmlFor={`${id}-notes`}>{copy.notesLabel}</label>
      <textarea
        id={`${id}-notes`}
        className="gg-input"
        rows={3}
        value={values.serviceNotes ?? ''}
        onChange={(e) => onChange({ serviceNotes: e.target.value })}
      />
    </div>
  );

  // Level 3 headings sit under the step's level 2 heading.
  const review = (
    <>
      <section aria-labelledby={`${id}-preview-title`} className="gg-panel flex flex-col gap-3">
        <h3 id={`${id}-preview-title`} className="text-base font-semibold m-0">
          {copy.previewTitle}
        </h3>
        {editing ? (
          <div className="gg-field">
            <label htmlFor={`${id}-message`}>{copy.messageLabel}</label>
            <textarea
              id={`${id}-message`}
              ref={messageRef}
              aria-describedby={hintId}
              className="gg-input"
              rows={8}
              value={values.serviceMessage ?? prefill}
              onChange={(e) => onChange({ serviceMessage: e.target.value })}
            />
          </div>
        ) : messageText ? (
          <p className="text-lg leading-relaxed whitespace-pre-line">{messageText}</p>
        ) : (
          <p className="gg-hint">{copy.previewEmpty}</p>
        )}
        <p id={hintId} className="gg-hint">
          {edited ? copy.messageHintEdited : copy.messageHint}
        </p>
        <div className="flex flex-wrap gap-2">
          {!editing && (
            <button
              type="button"
              ref={changeRef}
              className="gg-btn gg-btn-secondary"
              onClick={() => {
                requestFocus('textarea');
                setEditing(true);
              }}
            >
              {copy.changeWords}
            </button>
          )}
          {editing && (
            <button
              type="button"
              className="gg-btn gg-btn-secondary"
              onClick={() => {
                requestFocus('change');
                setEditing(false);
              }}
            >
              {copy.doneEditing}
            </button>
          )}
          {edited && (
            <button type="button" className="gg-btn gg-btn-tertiary" onClick={useDetails}>
              {copy.useDetails}
            </button>
          )}
        </div>
      </section>
      <MarkReady
        ready={values.sectionStatus?.service === 'ready'}
        onChange={onReadyChange}
        nextSection={nextSection}
        onNext={onNext}
        phoneNudge="service"
        nudgeHeadingLevel={3}
      />
    </>
  );

  const bodies: Record<StepKey, ReactNode> = {
    visitation: <div className={panel}>{visitation}</div>,
    funeral: <div className={panel}>{funeral}</div>,
    burial: <div className={panel}>{burial}</div>,
    reception: <div className={panel}>{reception}</div>,
    notes,
    review,
  };
  const steps: WizardStep[] = SERVICE_STEPS.map((step) => ({ ...step, body: () => bodies[step.key] }));

  return (
    <SectionWizard
      steps={steps}
      copy={WIZARD_COPY}
      personId={personId}
      storageKeyPrefix={STORAGE_PREFIX}
      intro={<p>{copy.intro}</p>}
      activeKey={journeyStep}
    />
  );
}

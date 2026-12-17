import { useId, useRef, useState, type ReactNode } from 'react';
import { fill, screenCopy } from '@griever/copy';
import { AccordionSection } from '../AccordionSection';
import { ANY_PLACE_TYPES, BURIAL_PLACE_TYPES, SERVICE_PLACE_TYPES } from '../../lib/places/placesClient';
import { DateInput, todayISO } from '../../lib/DateField';
import { dateNoteProps as noteProps } from '../../lib/dateNoteProps';
import { PlaceInput } from '../../lib/places/PlaceInput';
import { EventFields } from './EventFields';
import {
  CITY_PLACE_TYPES,
  FLOW_DETAIL_MAX_LENGTH,
  FUNERAL_HOME_PLACE_TYPES,
  WORSHIP_PLACE_TYPES,
  ageFrom,
  cityPick,
  LIFE_YEARS,
  dateNote,
  splitPersonName,
  type SectionFields,
  type ServiceEventFields,
  type SessionDetails,
} from '@griever/shared';

const copy = screenCopy('cmsObituary');
// The shared controls use Service's own labels, so the same value has the same name on both pages.
const serviceCopy = screenCopy('cmsService');
const personCopy = screenCopy('cmsPerson');

type TextKey =
  | 'obituaryGivenName'
  | 'obituaryMiddleName'
  | 'obituarySurname'
  | 'obituaryAge'
  | 'obituaryCity'
  | 'obituaryState'
  | 'obituaryDeathPlace'
  | 'obituaryFuneralHome'
  | 'obituaryChurch'
  | 'obituaryCemeteryLocation'
  | 'obituaryBirthPlace'
  | 'obituaryMotherName'
  | 'obituaryFatherName'
  | 'obituaryHighSchool'
  | 'obituaryGradYear'
  | 'obituaryDegree'
  | 'obituaryCollege'
  | 'obituaryJobTitle'
  | 'obituaryCompany'
  | 'obituaryJobYears'
  | 'obituaryHobbies'
  | 'obituaryAwards'
  | 'obituaryOrganizations';

/** The keys this component writes to. */
export type ObituaryLifeKey = TextKey | 'obituaryPronoun';

export type ObituaryLifePatch = Partial<Record<ObituaryLifeKey, string>>;

/** The Service fields this component also writes. They are the same saved values as on Service. */
export type ServiceSharedKey =
  | 'burialPlace'
  | 'burialPrivate'
  | 'serviceOfficiant'
  | 'visitationPlace'
  | 'visitationDate'
  | 'visitationTime'
  | 'servicePlace'
  | 'serviceTime'
  | 'serviceDate'
  | 'serviceAddress';

type ServiceSharedFields = ServiceEventFields & SectionFields & SessionDetails;

export type ServiceSharedPatch = Partial<Pick<ServiceSharedFields, ServiceSharedKey>>;

/** The Person fields this component also writes. They are the same saved values as on The person. */
export type PersonSharedKey = 'birthDate' | 'dateOfPassing';

export type PersonSharedPatch = Partial<Pick<SectionFields & SessionDetails, PersonSharedKey>>;

/** The life keys, the Service and Person shared keys, and the name, which is only read. */
export type ObituaryLifeValues = Partial<Pick<SectionFields, ObituaryLifeKey | 'birthDate'>> &
  Partial<Pick<SessionDetails, 'personName' | 'dateOfPassing'>> &
  Partial<Pick<ServiceSharedFields, ServiceSharedKey>>;

/** Whether a name part was edited here. Kept by the caller when this component can unmount (a wizard step). */
export interface NameEditState {
  edited: boolean;
  setEdited: (edited: boolean) => void;
}

/**
 * Blank name parts show the split person name on arrival or when the person name changes.
 * After the first edit of a name part the boxes never re-derive: a cleared box stays cleared.
 */
export function useNameEdited(personName: string): NameEditState {
  const [edited, setEdited] = useState(false);
  const [seenPersonName, setSeenPersonName] = useState(personName);
  if (seenPersonName !== personName) {
    setSeenPersonName(personName);
    setEdited(false);
  }
  return { edited, setEdited };
}

interface Props {
  values: ObituaryLifeValues;
  /** Set: the name-edited state lives in the caller, so it survives this component unmounting. */
  nameEdit?: NameEditState;
  /** Gets only the field that changed (a name part typed over the shown person name gives all three parts). */
  onChange: (patch: ObituaryLifePatch) => void;
  /** Gets only the Service field that changed. It writes the same value Service shows. */
  onServiceChange: (patch: ServiceSharedPatch) => void;
  /** Gets only the date that changed. It writes the same value The person shows. */
  onPersonChange: (patch: PersonSharedPatch) => void;
  /** Set: show only this group, with no accordion and no heading. The caller (a wizard step) shows the heading. */
  only?: ObituaryLifeGroup;
  /** Set with only="life": show only this part of Their life, with no heading of its own (the journey gives each part a page). */
  lifePart?: string;
}

interface FieldSpec {
  key: TextKey;
  label: string;
  /** Year and number fields get the numeric keypad but still accept text. */
  numeric?: boolean;
  /** Takes both columns from the md breakpoint. Without it the field takes one. */
  full?: boolean;
  /** Set: the field suggests these place types. A pick saves the place name only. */
  placeTypes?: readonly string[];
  /** Set with placeTypes: a pick saves "City, State". For where they lived it saves the city name only and fills an empty State field. */
  isCity?: boolean;
}

const nameFields: FieldSpec[] = [
  { key: 'obituaryGivenName', label: copy.givenNameLabel },
  { key: 'obituaryMiddleName', label: copy.middleNameLabel },
  { key: 'obituarySurname', label: copy.surnameLabel },
];

// Listed row by row: the DOM order is the visual order, so Tab follows what the user sees.
export const lifeParts: { key: string; heading: string; fields: FieldSpec[] }[] = [
  {
    key: 'personal',
    heading: copy.partPersonalHeading,
    fields: [
      { key: 'obituaryAge', label: copy.ageLabel, numeric: true },
      { key: 'obituaryBirthPlace', label: copy.birthPlaceLabel, placeTypes: CITY_PLACE_TYPES, isCity: true },
      { key: 'obituaryCity', label: copy.cityLabel, placeTypes: CITY_PLACE_TYPES, isCity: true },
      { key: 'obituaryState', label: copy.stateLabel },
      { key: 'obituaryDeathPlace', label: copy.deathPlaceLabel, full: true, placeTypes: CITY_PLACE_TYPES, isCity: true },
    ],
  },
  {
    key: 'education',
    heading: copy.partEducationHeading,
    fields: [
      { key: 'obituaryHighSchool', label: copy.highSchoolLabel },
      { key: 'obituaryGradYear', label: copy.graduationYearLabel, numeric: true },
      { key: 'obituaryCollege', label: copy.collegeLabel },
      { key: 'obituaryDegree', label: copy.degreeLabel },
    ],
  },
  {
    key: 'career',
    heading: copy.partCareerHeading,
    fields: [
      { key: 'obituaryJobTitle', label: copy.jobTitleLabel },
      { key: 'obituaryCompany', label: copy.companyLabel },
      { key: 'obituaryJobYears', label: copy.yearsLabel, numeric: true },
    ],
  },
  {
    key: 'interests',
    heading: copy.partInterestsHeading,
    fields: [
      { key: 'obituaryHobbies', label: copy.hobbiesLabel, full: true },
      { key: 'obituaryAwards', label: copy.awardsLabel, full: true },
      { key: 'obituaryOrganizations', label: copy.charitiesLabel, full: true },
    ],
  },
];

const familyFields: FieldSpec[] = [
  { key: 'obituaryMotherName', label: copy.motherNameLabel },
  { key: 'obituaryFatherName', label: copy.fatherNameLabel },
];

const funeralFields: FieldSpec[] = [
  { key: 'obituaryFuneralHome', label: copy.funeralHomeLabel, placeTypes: FUNERAL_HOME_PLACE_TYPES },
  { key: 'obituaryChurch', label: copy.churchLabel, placeTypes: WORSHIP_PLACE_TYPES },
];

const cemeteryLocationField: FieldSpec = { key: 'obituaryCemeteryLocation', label: copy.cemeteryLabel, full: true };

/** The groups, in the order the accordions show them. */
export type ObituaryLifeGroup = 'name' | 'life' | 'family' | 'events' | 'service';

const pronounChoices = [
  { value: '', label: copy.pronounNone },
  { value: 'he', label: copy.pronounHe },
  { value: 'she', label: copy.pronounShe },
  { value: 'they', label: copy.pronounThey },
];

/** The name parts, age, places, school, work, interests and pronoun of the obituary. Controlled; it does not save. */
export function ObituaryLifeFields({ values, nameEdit, onChange, onServiceChange, onPersonChange, only, lifePart }: Props) {
  const id = useId();
  const [ageFocused, setAgeFocused] = useState(false);
  // The address the last cemetery pick wrote, so a later pick may replace it but never a typed one.
  const pickedCemeteryLocation = useRef<string | null>(null);
  const mayFillCemeteryLocation = () => {
    const current = values.obituaryCemeteryLocation ?? '';
    return current === '' || current === pickedCemeteryLocation.current;
  };
  // Open on load: the name only. Not remembered across loads.
  const [open, setOpen] = useState<Set<ObituaryLifeGroup>>(() => new Set<ObituaryLifeGroup>(['name']));
  function toggle(key: ObituaryLifeGroup) {
    setOpen((before) => {
      const next = new Set(before);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }
  const personName = values.personName?.trim() ?? '';
  const nameKeys = ['obituaryGivenName', 'obituaryMiddleName', 'obituarySurname'] as const;
  // Blank (never saved, or synced back as '') shows the split name; see useNameEdited.
  const ownNameEdit = useNameEdited(personName);
  const { edited: nameEdited, setEdited: setNameEdited } = nameEdit ?? ownNameEdit;
  const allPartsBlank = nameKeys.every((k) => (values[k] ?? '').trim() === '');
  const derivedParts = allPartsBlank && !nameEdited && personName !== '' ? splitPersonName(personName) : null;
  const derivedName: Record<string, string> = derivedParts
    ? {
        obituaryGivenName: derivedParts.given,
        obituaryMiddleName: derivedParts.middle,
        obituarySurname: derivedParts.surname,
      }
    : {};
  const nameHintId = `${id}-name-derived-hint`;
  const derivedAge = ageFrom(values.birthDate ?? '', values.dateOfPassing ?? '');

  const servicePlace = (values.servicePlace ?? '').trim();
  // What each field held just before it was ticked, so unticking gives it back.
  const beforeSamePlace = useRef<Partial<Record<TextKey, string>>>({});
  const [samePlaceNote, setSamePlaceNote] = useState<{ key: TextKey; text: string } | null>(null);
  // Shown under funeral home and place of worship once the funeral service has a place.
  // Its own div keeps it out of the `.gg-field > label` style, so it is body size like "Private burial".
  function renderSamePlace(spec: FieldSpec) {
    const isFuneralPlace = spec.key === 'obituaryFuneralHome' || spec.key === 'obituaryChurch';
    if (!isFuneralPlace || servicePlace === '') {
      return null;
    }
    const current = (values[spec.key] ?? '').trim();
    const setMessage = spec.key === 'obituaryFuneralHome' ? copy.samePlaceFuneralHomeSet : copy.samePlaceChurchSet;
    return (
      <div>
        <label className="flex min-h-[44px] cursor-pointer items-center gap-3">
          <input
            type="checkbox"
            className="m-0 h-5 w-5"
            checked={current === servicePlace}
            aria-describedby={`${id}-${spec.key}-label`}
            onChange={(e) => {
              if (e.target.checked) {
                beforeSamePlace.current[spec.key] = values[spec.key] ?? '';
                // Cut to the saved length, as the server would. Today every limit is 200, so this only matters if one is lowered.
                onChange({ [spec.key]: servicePlace.slice(0, FLOW_DETAIL_MAX_LENGTH[spec.key]) });
                setSamePlaceNote({ key: spec.key, text: fill(setMessage, { place: servicePlace }) });
                return;
              }
              onChange({ [spec.key]: beforeSamePlace.current[spec.key] ?? '' });
              delete beforeSamePlace.current[spec.key];
              setSamePlaceNote(null);
            }}
          />
          {copy.samePlaceLabel}
        </label>
        <div role="status" aria-live="polite" className="sr-only">
          {samePlaceNote?.key === spec.key ? samePlaceNote.text : ''}
        </div>
      </div>
    );
  }

  function renderField(spec: FieldSpec) {
    const isAge = spec.key === 'obituaryAge';
    const isNamePart = (nameKeys as readonly string[]).includes(spec.key);
    const typed = derivedParts && isNamePart ? derivedName[spec.key] : (values[spec.key] ?? '');
    const hintId = `${id}-${spec.key}-hint`;
    // While the age has focus it shows only what was typed; otherwise the worked-out age fills an empty field.
    const showsDerived = isAge && typed === '' && !ageFocused && derivedAge !== '';
    // Place fields must not be name or age keys: those need the derived values above.
    if (spec.placeTypes) {
      const fieldId = `${id}-${spec.key}`;
      const labelId = `${fieldId}-label`;
      const max = FLOW_DETAIL_MAX_LENGTH[spec.key];
      return (
        <div className={spec.full ? 'gg-field md:col-span-2' : 'gg-field'} key={spec.key}>
          <label id={labelId} htmlFor={fieldId}>
            {spec.label}
          </label>
          <PlaceInput
            id={fieldId}
            labelledBy={labelId}
            maxLength={max}
            pickedMessage={copy.placePicked}
            types={spec.placeTypes}
            // Only the name (and for a city, the state in the suggestion) is saved, so the paid details call is not needed.
            wantsDetails={() => false}
            fillMessage={copy.stateFilled}
            onPick={(pick) => {
              // Cut to the saved length, as the server would, so a long pick is not lost on save.
              if (!spec.isCity) {
                onChange({ [spec.key]: pick.mainText.slice(0, max) });
                return false;
              }
              const { display, state } = cityPick(pick);
              // The template already says "of {city}, {state}", so where they lived saves the city name only.
              if (spec.key !== 'obituaryCity') {
                onChange({ [spec.key]: display.slice(0, max) });
                return false;
              }
              const patch: ObituaryLifePatch = { obituaryCity: pick.mainText.slice(0, max) };
              // The State field is filled from where they lived, and only while it is empty or only spaces.
              const fillsState = state !== '' && (values.obituaryState ?? '').trim() === '';
              if (fillsState) {
                patch.obituaryState = state;
              }
              onChange(patch);
              return fillsState;
            }}
            value={typed}
            onChange={(text) => onChange({ [spec.key]: text })}
          />
          {renderSamePlace(spec)}
        </div>
      );
    }
    return (
      <div className={spec.full ? 'gg-field md:col-span-2' : 'gg-field'} key={spec.key}>
        <label htmlFor={`${id}-${spec.key}`}>{spec.label}</label>
        {showsDerived && (
          <p id={hintId} className="gg-hint">
            {copy.ageHint}
          </p>
        )}
        <input
          id={`${id}-${spec.key}`}
          type="text"
          className="gg-input"
          autoComplete="off"
          inputMode={spec.numeric ? 'numeric' : undefined}
          maxLength={FLOW_DETAIL_MAX_LENGTH[spec.key]}
          aria-describedby={showsDerived ? hintId : derivedParts && isNamePart ? nameHintId : undefined}
          value={showsDerived ? derivedAge : typed}
          onFocus={isAge ? () => setAgeFocused(true) : undefined}
          onBlur={isAge ? () => setAgeFocused(false) : undefined}
          onChange={(e) => {
            if (isNamePart) {
              setNameEdited(true);
            }
            onChange(derivedParts ? { ...derivedName, [spec.key]: e.target.value } : { [spec.key]: e.target.value });
          }}
        />
        {renderSamePlace(spec)}
      </div>
    );
  }

  function renderServiceText(key: 'serviceOfficiant', label: string, hintId: string) {
    return (
      <div className="gg-field" key={key}>
        <label htmlFor={`${id}-${key}`}>{label}</label>
        <input
          id={`${id}-${key}`}
          type="text"
          className="gg-input"
          autoComplete="off"
          maxLength={FLOW_DETAIL_MAX_LENGTH[key]}
          aria-describedby={hintId}
          value={values[key] ?? ''}
          onChange={(e) => onServiceChange({ [key]: e.target.value })}
        />
      </div>
    );
  }

  function renderCemetery(label: string, hintId: string) {
    const fieldId = `${id}-burialPlace`;
    const labelId = `${fieldId}-label`;
    return (
      <div className="gg-field" key="burialPlace">
        <label id={labelId} htmlFor={fieldId}>
          {label}
        </label>
        <PlaceInput
          id={fieldId}
          labelledBy={labelId}
          describedBy={hintId}
          maxLength={FLOW_DETAIL_MAX_LENGTH.burialPlace}
          fillMessage={copy.cemeteryLocationFilled}
          types={BURIAL_PLACE_TYPES}
          wantsDetails={(pick) => Boolean(pick.secondaryText && mayFillCemeteryLocation())}
          onPick={(pick, details) => {
            // The full address from the place itself; the prediction's short line if that failed.
            // Cut to the saved length, as the server would, so a long pick is not lost on save.
            const cut = (text: string, max: number) => text.slice(0, max);
            const placeMax = FLOW_DETAIL_MAX_LENGTH.burialPlace;
            const name = cut(details?.name || pick.mainText, placeMax);
            const address = cut(details?.address || pick.secondaryText, FLOW_DETAIL_MAX_LENGTH.obituaryCemeteryLocation);
            if (!address) {
              onServiceChange({ burialPlace: cut(pick.text, placeMax) });
              return false;
            }
            if (!mayFillCemeteryLocation()) {
              onServiceChange({ burialPlace: name });
              return false;
            }
            pickedCemeteryLocation.current = address;
            onServiceChange({ burialPlace: name });
            onChange({ obituaryCemeteryLocation: address });
            return true;
          }}
          value={values.burialPlace ?? ''}
          onChange={(burialPlace) => onServiceChange({ burialPlace })}
        />
      </div>
    );
  }

  function renderGroup(
    key: ObituaryLifeGroup,
    heading: string,
    fields: FieldSpec[],
    // When `parts` is set, `fields` and `tail` are ignored: each part brings its own fields.
    { lead, tail, parts }: { lead?: ReactNode; tail?: ReactNode; parts?: typeof lifeParts } = {},
  ) {
    const headingId = `${id}-${key}-heading`;
    const group = (
      <div
        role="group"
        aria-labelledby={only ? undefined : headingId}
        className="flex flex-col gap-4"
      >
        {lead}
        {parts ? (
          (lifePart ? parts.filter((part) => part.key === lifePart) : parts).map((part, index) => (
            <div
              key={part.key}
              data-part={part.key}
              className={
                index === 0
                  ? 'flex flex-col gap-4'
                  : 'flex flex-col gap-4 border-0 border-t border-solid border-t-[var(--color-v2-divider)] pt-6'
              }
            >
              {lifePart ? null : <h3 className="m-0">{part.heading}</h3>}
              <div className="grid grid-cols-1 items-end gap-4 md:grid-cols-2">{part.fields.map(renderField)}</div>
            </div>
          ))
        ) : (
          <div className="grid grid-cols-1 items-end gap-4 md:grid-cols-2">
            {fields.map(renderField)}
            {tail}
          </div>
        )}
      </div>
    );
    if (only) {
      return group;
    }
    return (
      <AccordionSection
        title={heading}
        level={2}
        headingId={headingId}
        open={open.has(key)}
        panelId={`${id}-${key}-panel`}
        onToggle={() => toggle(key)}
      >
        {group}
      </AccordionSection>
    );
  }

  const personHintId = `${id}-person-shared-hint`;
  const birthNote = dateNote(values.birthDate, { field: 'birth', dateOfPassing: values.dateOfPassing });
  const passingNote = dateNote(values.dateOfPassing, { field: 'passing' });
  // The same labels, props and notes as on The person, so values and date formats match.
  const personDates = (
    <div className="flex flex-col gap-4 md:col-span-2" data-group="person-shared">
      <p id={personHintId} className="gg-hint">
        {copy.personSharedHint}
      </p>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="gg-field">
          <label id={`${id}-birthDate-label`} htmlFor={`${id}-birthDate`}>{`${personCopy.dateOfBirthLabel} ${personCopy.optional}`}</label>
          <DateInput
            id={`${id}-birthDate`}
            labelId={`${id}-birthDate-label`}
            value={values.birthDate ?? ''}
            max={todayISO()}
            years={LIFE_YEARS}
            visibleHelp
            describedBy={personHintId}
            {...noteProps(birthNote)}
            onChange={(birthDate) => onPersonChange({ birthDate })}
          />
        </div>
        <div className="gg-field">
          <label id={`${id}-dateOfPassing-label`} htmlFor={`${id}-dateOfPassing`}>{`${personCopy.dateOfPassingLabel} ${personCopy.optional}`}</label>
          <DateInput
            id={`${id}-dateOfPassing`}
            labelId={`${id}-dateOfPassing-label`}
            value={values.dateOfPassing ?? ''}
            max={todayISO()}
            years={LIFE_YEARS}
            visibleHelp
            describedBy={personHintId}
            {...noteProps(passingNote)}
            onChange={(dateOfPassing) => onPersonChange({ dateOfPassing })}
          />
        </div>
      </div>
    </div>
  );

  const pronoun = (
    <div className="gg-field">
      <label htmlFor={`${id}-pronoun`}>{copy.pronounLabel}</label>
      <select
        id={`${id}-pronoun`}
        className="gg-input"
        value={values.obituaryPronoun ?? ''}
        onChange={(e) => onChange({ obituaryPronoun: e.target.value })}
      >
        {pronounChoices.map((choice) => (
          <option key={choice.value} value={choice.value}>
            {choice.label}
          </option>
        ))}
      </select>
    </div>
  );

  const burialPrivate = values.burialPrivate === true;
  const sharedHintId = `${id}-service-shared-hint`;
  // Funeral home and church are Obituary-only. The block holds the three values Service shares.
  const serviceTail = (
    <>
      <div className="flex flex-col gap-4 md:col-span-2" data-group="service-shared">
        <p id={sharedHintId} className="gg-hint">
          {copy.serviceSharedHint}
        </p>
        {renderServiceText('serviceOfficiant', serviceCopy.eventOfficiant, sharedHintId)}
        <label className="flex min-h-[44px] cursor-pointer items-center gap-3">
          <input
            type="checkbox"
            className="m-0 h-5 w-5"
            checked={burialPrivate}
            aria-describedby={sharedHintId}
            onChange={(e) => onServiceChange({ burialPrivate: e.target.checked })}
          />
          {serviceCopy.eventPrivateFamily}
        </label>
        {!burialPrivate && renderCemetery(serviceCopy.eventCemetery, sharedHintId)}
      </div>
      {!burialPrivate && renderField(cemeteryLocationField)}
    </>
  );

  const eventsHintId = `${id}-events-hint`;
  // The same fields and props as on Service, so values and date formats match.
  const eventsGroup = (
    <div
      role="group"
      aria-labelledby={only ? undefined : `${id}-events-heading`}
      aria-describedby={eventsHintId}
      className="flex flex-col gap-6"
      data-group="events-shared"
    >
      <p id={eventsHintId} className="gg-hint">
        {copy.serviceSharedHint}
      </p>
      <EventFields
        legend={serviceCopy.eventVisitation}
        keys={{ date: 'visitationDate', time: 'visitationTime', place: 'visitationPlace' }}
        values={values}
        onChange={onServiceChange}
        dateOfPassing={values.dateOfPassing}
        placeTypes={ANY_PLACE_TYPES}
      />
      <EventFields
        legend={serviceCopy.eventFuneral}
        keys={{ date: 'serviceDate', time: 'serviceTime', place: 'servicePlace' }}
        values={values}
        onChange={onServiceChange}
        dateOfPassing={values.dateOfPassing}
        placeTypes={SERVICE_PLACE_TYPES}
        addressKey="serviceAddress"
      />
    </div>
  );
  const events = only ? (
    eventsGroup
  ) : (
    <AccordionSection
      title={copy.groupEventsHeading}
      level={2}
      headingId={`${id}-events-heading`}
      open={open.has('events')}
      panelId={`${id}-events-panel`}
      onToggle={() => toggle('events')}
    >
      {eventsGroup}
    </AccordionSection>
  );

  const nameGroup = renderGroup('name', copy.groupNameHeading, nameFields, {
    lead: derivedParts && (
      <p id={nameHintId} className="gg-hint">
        {copy.nameFromPersonHint}
      </p>
    ),
    tail: (
      <>
        {pronoun}
        {personDates}
      </>
    ),
  });
  const lifeGroup = renderGroup('life', copy.groupLifeHeading, [], { parts: lifeParts });
  const familyGroup = renderGroup('family', copy.groupFamilyHeading, familyFields);
  const serviceGroup = renderGroup('service', copy.groupServiceHeading, funeralFields, { tail: serviceTail });

  if (only) {
    const single = { name: nameGroup, life: lifeGroup, family: familyGroup, events, service: serviceGroup };
    return single[only];
  }

  return (
    <>
      {nameGroup}
      {lifeGroup}
      {familyGroup}
      {events}
      {serviceGroup}
    </>
  );
}

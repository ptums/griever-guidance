import { useId } from 'react';
import { screenCopy } from '@griever/copy';
import { dateNote, LIFE_YEARS, type SectionFields, SessionDetails } from '@griever/shared';
import { DateField, todayISO } from '../../lib/DateField';
import { dateNoteProps as noteProps } from '../../lib/dateNoteProps';

const copy = screenCopy('cmsPerson');

type PersonValues = Partial<Pick<SessionDetails, 'personName' | 'dateOfPassing'>> &
  Pick<SectionFields, 'birthDate'>;

export type PersonPatch = Partial<Pick<PersonValues, 'personName' | 'birthDate' | 'dateOfPassing'>>;

interface Props {
  values: PersonValues;
  /** Gets only the field that changed. There is no Save button; the editor saves as you go. */
  onChange: (patch: PersonPatch) => void;
  /** Opens this person's Overview, so the page is not a dead end. */
  onNext?: () => void;
}

/** The person's details, typed once; every message reads them. */
export function PersonSection({ values, onChange, onNext }: Props) {
  const id = useId();
  const birthNote = dateNote(values.birthDate, { field: 'birth', dateOfPassing: values.dateOfPassing });
  const passingNote = dateNote(values.dateOfPassing, { field: 'passing' });
  return (
    <div className="flex flex-col gap-4">
      <p>{copy.intro}</p>
      <div className="gg-field">
        <label htmlFor={`${id}-name`}>{copy.nameLabel}</label>
        <input
          id={`${id}-name`}
          type="text"
          className="gg-input"
          autoComplete="off"
          placeholder={copy.namePlaceholder}
          value={values.personName ?? ''}
          onChange={(e) => onChange({ personName: e.target.value })}
        />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2" style={{ gap: 'var(--space-4)' }}>
        <DateField
          id={`${id}-birth`}
          label={`${copy.dateOfBirthLabel} ${copy.optional}`}
          value={values.birthDate ?? ''}
          max={todayISO()}
          years={LIFE_YEARS}
          visibleHelp
          {...noteProps(birthNote)}
          onChange={(birthDate) => onChange({ birthDate })}
        />
        <DateField
          id={`${id}-passing`}
          label={`${copy.dateOfPassingLabel} ${copy.optional}`}
          value={values.dateOfPassing ?? ''}
          max={todayISO()}
          years={LIFE_YEARS}
          visibleHelp
          {...noteProps(passingNote)}
          onChange={(dateOfPassing) => onChange({ dateOfPassing })}
        />
      </div>
      {onNext ? (
        <div>
          <button type="button" className="gg-btn gg-btn-primary min-h-[44px]" onClick={onNext}>
            {copy.continueToOverview}
          </button>
        </div>
      ) : null}
    </div>
  );
}

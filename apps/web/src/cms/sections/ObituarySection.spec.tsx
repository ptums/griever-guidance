import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FLOW_DETAIL_MAX_LENGTH } from '@griever/shared';
import { findHardCodedCopy, screenCopy } from '@griever/copy';
import { ObituarySection, type ObituaryPatch } from './ObituarySection';
import { resetSessionDismissed } from './PhoneNudge';

const download = vi.hoisted(() => vi.fn());
vi.mock('../../lib/obituaryPdf', () => ({ downloadObituaryPdf: download }));

type Values = Parameters<typeof ObituarySection>[0]['values'];

const STEP_NAMES = [
  "The person's name",
  'Their life',
  'Their family',
  'Survived by',
  'Preceded by',
  'Service and visitation',
  'Funeral home and place of worship',
  'Review',
];

beforeEach(() => {
  window.localStorage.clear();
});

/** Presses Next until Review shows, for tests that render the section on their own. */
function toReview() {
  for (let i = 0; i < STEP_NAMES.length - 1; i += 1) {
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  }
}

/** The index of the step now shown, from the progress bar. */
const currentStep = () => Number(screen.getByRole('progressbar').getAttribute('aria-valuenow')) - 1;

/** Goes to a step with the Next and Back buttons, as a person does. */
async function goTo(name: string) {
  const target = STEP_NAMES.indexOf(name);
  while (currentStep() < target) {
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
  }
  while (currentStep() > target) {
    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
  }
}

/** Opens the editor on the Review step (where the text is), or on the step named, by pressing Next. */
function setup(initial: Values = {}, at = 'Review') {
  const patches: ObituaryPatch[] = [];
  const servicePatches: Record<string, unknown>[] = [];
  const personPatches: Record<string, unknown>[] = [];
  const onReadyChange = vi.fn();
  function Harness() {
    const [values, setValues] = useState<Values>(initial);
    return (
      <ObituarySection
        personId="p1"
        values={values}
        onChange={(patch) => {
          patches.push(patch);
          setValues((v) => ({ ...v, ...patch }));
        }}
        onServiceChange={(patch) => {
          servicePatches.push(patch);
          setValues((v) => ({ ...v, ...patch }));
        }}
        onPersonChange={(patch) => {
          personPatches.push(patch);
          setValues((v) => ({ ...v, ...patch }));
        }}
        onReadyChange={onReadyChange}
      />
    );
  }
  render(<Harness />);
  for (let i = 0; i < STEP_NAMES.indexOf(at); i += 1) {
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  }
  return { patches, servicePatches, personPatches, onReadyChange };
}

const text = () => screen.getByLabelText('Obituary') as HTMLTextAreaElement;
const person = { personName: 'Ann Lee', dateOfPassing: 'June 1, 2026', birthDate: 'May 2, 1940' };

describe('ObituarySection', () => {
  it('has no Details from The person card and no button to open The person', () => {
    setup(person);
    expect(screen.queryByText('Details from The person')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Change these on The person' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Use the name from The person' })).toBeNull();
  });

  it('shows the person dates as editable fields and sends only the typed one through onPersonChange', async () => {
    const { personPatches, patches } = setup(person, "The person's name");
    expect(screen.getByLabelText('Date of birth (optional)', { selector: 'input' })).toHaveValue('May 2, 1940');
    expect(screen.getByLabelText('Date they passed (optional)', { selector: 'input' })).toHaveValue('June 1, 2026');
    await userEvent.type(screen.getByLabelText('Date of birth (optional)', { selector: 'input' }), '1');
    expect(personPatches).toEqual([{ birthDate: 'May 2, 19401' }]);
    expect(patches).toEqual([]);
  });

  it('starts the text from the template, with brackets for what is missing, and follows new details until edited', async () => {
    setup(person);
    expect(text().value).toContain('Ann Lee, 86, of [CITY], [STATE], passed away on June 1, 2026.');
    expect(text().value).toContain('Ann Lee was born in [BIRTH PLACE] to [MOTHER\'S NAME] and [FATHER\'S NAME] on May 2, 1940.');
    await goTo('Their life');
    await userEvent.type(screen.getByLabelText(/City where they lived/), 'Tulsa');
    await goTo('Review');
    expect(text().value).toContain('Ann Lee, 86, of Tulsa, [STATE]');
    await goTo('Their life');
    await userEvent.type(screen.getByLabelText(/Job title/), 'teacher');
    await goTo('Review');
    expect(text().value).toContain('worked as a teacher');
  });

  it('removes the old work, survivors and note inputs', () => {
    setup(person);
    expect(screen.queryByLabelText(/Their work/)).toBeNull();
    expect(screen.queryByLabelText(/Survived by \(optional\)/)).toBeNull();
    expect(screen.queryByLabelText(/A personal note/)).toBeNull();
  });

  it('has no read-only Service card and no button to open Service', () => {
    setup({ ...person, servicePlace: 'Oak Chapel' });
    expect(screen.queryByText('Details from Service')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Change these on Service' })).toBeNull();
    expect(screen.queryByText('Nothing is filled in on Service yet.')).toBeNull();
  });

  it('shows the saved service and visitation values as editable fields', () => {
    setup({ ...person, servicePlace: 'Oak Chapel', serviceTime: '2:00 PM', visitationPlace: 'Hall' }, 'Service and visitation');
    expect(screen.getByLabelText('Funeral or memorial service Place')).toHaveValue('Oak Chapel');
    expect(screen.getByLabelText('Funeral or memorial service Time (HH:MM AM/PM)')).toHaveValue('14:00');
    expect(screen.getByLabelText('Visitation or calling hours Place')).toHaveValue('Hall');
  });

  it('shows Download PDF and Print on Review; Print calls window.print, Download builds the PDF from the shown text', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    download.mockResolvedValue(undefined);
    setup({ ...person, obituaryText: 'Ann passed.', obituaryMemorial: 'Gifts.' });
    await userEvent.click(screen.getByRole('button', { name: 'Print' }));
    expect(print).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: 'Download PDF' }));
    expect(download).toHaveBeenCalledWith({ personName: 'Ann Lee', text: 'Ann passed.', memorial: 'Gifts.' });
    print.mockRestore();
  });

  it('Download gets the shown prefill when there is no saved obituary text', async () => {
    download.mockReset();
    download.mockResolvedValue(undefined);
    setup(person);
    const shown = text().value;
    expect(shown).not.toBe('');
    await userEvent.click(screen.getByRole('button', { name: 'Download PDF' }));
    expect(download).toHaveBeenCalledWith({ personName: 'Ann Lee', text: shown, memorial: '' });
  });

  it('Download gets the text the person typed', async () => {
    download.mockReset();
    download.mockResolvedValue(undefined);
    setup(person);
    await userEvent.clear(text());
    await userEvent.type(text(), 'Ann loved to garden.');
    await userEvent.click(screen.getByRole('button', { name: 'Download PDF' }));
    expect(download).toHaveBeenCalledWith({ personName: 'Ann Lee', text: 'Ann loved to garden.', memorial: '' });
  });

  it('prints the name as a heading, and hides the step heading from print', () => {
    setup(person);
    const printed = screen.getByTestId('obituary-print');
    expect(printed.querySelector('h2')).toHaveTextContent('Ann Lee');
    expect(screen.getByRole('heading', { level: 2, name: 'Review' })).toHaveClass('gg-print-hide');
  });

  it('shows a calm status line when the PDF cannot be built', async () => {
    download.mockRejectedValue(new Error('boom'));
    setup(person);
    await userEvent.click(screen.getByRole('button', { name: 'Download PDF' }));
    expect(await screen.findByText(/could not make the PDF/)).toBeInTheDocument();
  });

  it('puts the text, then the memorial, then the ready toggle on the Review step', () => {
    setup({ ...person, servicePlace: 'Oak Chapel' });
    const order = [text(), screen.getByRole('switch', { name: 'Add Memorial' }), screen.getByRole('button', { name: "I'm comfortable sharing this" })];
    for (let i = 0; i < order.length - 1; i += 1) {
      expect(order[i].compareDocumentPosition(order[i + 1]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it('shows the section intro on the field steps and hides it on Review', async () => {
    setup(person, "The person's name");
    expect(screen.getByText(/We start the obituary from the details below/)).toBeInTheDocument();
    await goTo('Review');
    expect(screen.queryByText(/We start the obituary from the details below/)).toBeNull();
    expect(screen.getByText(/Read the obituary below/)).toBeInTheDocument();
  });

  it('shows one step at a time, with no accordion buttons, and no text before Review', async () => {
    setup(person, "The person's name");
    expect(screen.getByLabelText(/Given name/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Job title/)).toBeNull();
    expect(screen.queryByLabelText('Obituary')).toBeNull();
    expect(screen.queryByRole('button', { name: /expanded|^Their life/ })).toBeNull();
    expect(document.querySelector('[aria-expanded]')).toBeNull();
    await goTo('Their life');
    expect(screen.getByLabelText(/Job title/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Given name/)).toBeNull();
  });

  it('typing a given name updates the text and saves at once', async () => {
    const { patches } = setup({ ...person, personName: '' }, "The person's name");
    await userEvent.type(screen.getByLabelText(/Given name/), 'Annie');
    expect(patches.at(-1)).toEqual({ obituaryGivenName: 'Annie' });
    await goTo('Review');
    expect(text().value).toContain('Annie');
  });

  it('adding a survivor row updates paragraph 4', async () => {
    const { patches } = setup(person, 'Survived by');
    await userEvent.click(screen.getByRole('button', { name: 'Add a person' }));
    await userEvent.type(screen.getByLabelText('Name, person 1'), 'Sam Lee');
    expect(patches.at(-1)).toHaveProperty('obituarySurvivorList');
    await goTo('Review');
    expect(text().value.split('\n\n')[3]).toContain('Sam Lee');
  });

  it('never saves the worked-out age', async () => {
    const { patches } = setup(person, 'Their life');
    expect(screen.getByLabelText(/^Age/)).toHaveValue('86');
    await goTo("The person's name");
    await userEvent.type(screen.getByLabelText(/Given name/), 'A');
    expect(patches.some((p) => 'obituaryAge' in p)).toBe(false);
  });

  it('fills the service and visitation parts from the Service fields', () => {
    setup({
      ...person,
      servicePlace: 'Oak Chapel',
      serviceDate: 'June 5, 2026',
      serviceTime: '2:00 PM',
      serviceOfficiant: 'Reverend Sam Cole',
      burialPlace: 'Oak Hill',
      visitationPlace: 'Oak Chapel',
      visitationDate: 'June 4, 2026',
      visitationTime: '6:00 PM',
    });
    expect(text().value).toContain(
      'Funeral service will be held at Oak Chapel on June 5, 2026 at 2:00 PM with Reverend Sam Cole officiating. Burial will follow at Oak Hill, [CEMETERY LOCATION]. Visitation will be held at Oak Chapel on June 4, 2026 at 6:00 PM.',
    );
  });

  it('typing the cemetery goes to onServiceChange and removes [CEMETERY NAME] from the unedited text', async () => {
    const { patches, servicePatches } = setup(person);
    expect(text().value).toContain('[CEMETERY NAME]');
    await goTo('Funeral home and place of worship');
    await userEvent.type(screen.getByLabelText(screenCopy('cmsService').eventCemetery), 'Oak Hill');
    expect(servicePatches.at(-1)).toEqual({ burialPlace: 'Oak Hill' });
    expect(patches).toEqual([]);
    await goTo('Review');
    expect(text().value).not.toContain('[CEMETERY NAME]');
    expect(text().value).toContain('Oak Hill');
  });

  it('keeps an edit, shows the edited hint, and resets with focus on the text', async () => {
    const { patches } = setup(person);
    await userEvent.type(text(), '!');
    expect(patches.at(-1)).toHaveProperty('obituaryText');
    expect(screen.getByText(/You changed the obituary/)).toBeInTheDocument();
    await goTo('Their life');
    await userEvent.type(screen.getByLabelText(/City where they lived/), 'Tulsa');
    await goTo('Review');
    expect(text().value).not.toContain('Tulsa');
    await userEvent.click(screen.getByRole('button', { name: 'Use the details' }));
    expect(patches.at(-1)).toEqual({ obituaryText: undefined });
    expect(text().value).toContain('Ann Lee, 86, of Tulsa, [STATE]');
    expect(text()).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Use the details' })).toBeNull();
  });

  describe('The ready toggle with blanks left (#1130)', () => {
    const toggle = () => screen.getByRole('button', { name: "I'm comfortable sharing this" });

    it('is not blocked by the untouched template, and has no placeholder message', async () => {
      const { onReadyChange } = setup(person);
      expect(text().value).toContain('[STATE]');
      expect(toggle()).not.toHaveAttribute('aria-disabled', 'true');
      expect(screen.queryByText(/placeholder text is still/)).toBeNull();
      await userEvent.click(toggle());
      expect(onReadyChange).toHaveBeenCalledWith(true);
    });

    it('is not blocked by a bracket word in an edited text or in the memorial', async () => {
      const { onReadyChange } = setup({ ...person, obituaryText: 'Ann Lee loved gardens [SCHOOL NAME].', obituaryMemorial: 'Gifts to [CHARITIES/ORGANIZATIONS].' });
      expect(toggle()).not.toHaveAttribute('aria-disabled', 'true');
      await userEvent.click(toggle());
      expect(onReadyChange).toHaveBeenCalledWith(true);
    });

    it('is not blocked when the Add Memorial switch is on with its template', async () => {
      const { onReadyChange } = setup({ ...person, obituaryText: 'Ann Lee loved gardens.' });
      await userEvent.click(screen.getByRole('switch', { name: 'Add Memorial' }));
      expect(toggle()).not.toHaveAttribute('aria-disabled', 'true');
      expect(toggle()).not.toHaveAccessibleDescription(expect.stringContaining('placeholder'));
      await userEvent.click(toggle());
      expect(onReadyChange).toHaveBeenCalledWith(true);
    });

    it('always lets Ready be turned off', async () => {
      const onReadyChange = vi.fn();
      render(
        <ObituarySection
          personId="p1"
          values={{ ...person, sectionStatus: { obituary: 'ready' } }}
          onChange={() => undefined}
          onServiceChange={() => undefined}
          onPersonChange={() => undefined}
          onReadyChange={onReadyChange}
        />,
      );
      toReview();
      expect(toggle()).toHaveAttribute('aria-pressed', 'true');
      await userEvent.click(toggle());
      expect(onReadyChange).toHaveBeenCalledWith(false);
    });
  });

  it('Back from Review returns to the last field step', async () => {
    setup(person);
    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('heading', { level: 2, name: 'Funeral home and place of worship' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: "I'm comfortable sharing this" })).toBeNull();
  });

  it('has no where-it-is-published inputs', () => {
    setup();
    expect(screen.queryByLabelText(/Link to the obituary/)).toBeNull();
    expect(screen.queryByLabelText(/Where it is published/)).toBeNull();
  });

  // The text is seeded: the untouched template has [BRACKETS], so Ready would be refused (#779).
  it('marks ready through MarkReady', async () => {
    const { onReadyChange } = setup({ obituaryText: 'Ann Lee loved gardens.' });
    await userEvent.click(screen.getByRole('button', { name: "I'm comfortable sharing this" }));
    expect(onReadyChange).toHaveBeenCalledWith(true);
  });

  it('has no heading level 1, no delete and no send', () => {
    setup(person);
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
    expect(screen.queryByRole('button', { name: /delete|remove|send|share/i })).toBeNull();
  });

  it('holds no hard-coded copy', () => {
    const source = readFileSync(join(import.meta.dirname, 'ObituarySection.tsx'), 'utf8');
    expect(findHardCodedCopy(source, 'cmsObituary')).toEqual([]);
  });
});

describe('ObituarySection layout and groups', () => {
  it("opens on The person's name on first render, as step 1 of 8", () => {
    setup(person, "The person's name");
    expect(screen.getByText("Step 1 of 8: The person's name")).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: "The person's name" })).toBeInTheDocument();
  });

  it('does not block Ready for an empty memorial', () => {
    setup({ ...person, obituaryText: 'Ann Lee loved gardens.' });
    expect(screen.getByRole('button', { name: "I'm comfortable sharing this" })).not.toHaveAttribute('aria-disabled', 'true');
  });
});

describe('ObituarySection memorial', () => {
  const prefill = screenCopy('obituaryDraft').memorial;
  const memorialSwitch = () => screen.getByRole('switch', { name: 'Add Memorial' });

  it('has an h2 and an Add Memorial switch that is off on load when blank, with no box', () => {
    setup(person);
    expect(screen.getByRole('heading', { level: 3, name: 'Memorial (optional)' })).toBeInTheDocument();
    expect(memorialSwitch()).toHaveAttribute('aria-checked', 'false');
    expect(memorialSwitch()).toHaveClass('min-h-11');
    expect(screen.queryByLabelText('Memorial')).toBeNull();
  });

  it('is on at load when a memorial is saved', () => {
    setup({ ...person, obituaryMemorial: 'Gifts' });
    expect(memorialSwitch()).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByLabelText('Memorial')).toBeVisible();
  });

  it('is off at load when the saved memorial is only spaces', () => {
    setup({ ...person, obituaryMemorial: '   ' });
    expect(memorialSwitch()).toHaveAttribute('aria-checked', 'false');
    expect(screen.queryByLabelText('Memorial')).toBeNull();
  });

  it('on: saves the prefill, shows the labelled box with its hint and focuses it', async () => {
    const { patches } = setup(person);
    await userEvent.click(memorialSwitch());
    expect(patches).toEqual([{ obituaryMemorial: prefill }]);
    expect(memorialSwitch()).toHaveAttribute('aria-checked', 'true');
    const box = screen.getByLabelText('Memorial') as HTMLTextAreaElement;
    expect(box.value).toBe(prefill);
    expect(box.value).toMatch(/^Memorial donations may be made to/);
    expect(box).toHaveFocus();
    expect(box).toHaveAccessibleDescription('Replace the placeholder text with the memorial details.');
  });

  it('off: clears the memorial, hides the box and keeps focus on the switch', async () => {
    const { patches } = setup({ ...person, obituaryMemorial: 'Gifts' });
    await userEvent.click(memorialSwitch());
    expect(patches.at(-1)).toEqual({ obituaryMemorial: '' });
    expect(memorialSwitch()).toHaveAttribute('aria-checked', 'false');
    expect(memorialSwitch()).toHaveFocus();
    expect(screen.queryByLabelText('Memorial')).toBeNull();
  });

  it('on again after off brings the template back', async () => {
    setup({ ...person, obituaryMemorial: 'Gifts' });
    await userEvent.click(memorialSwitch());
    await userEvent.click(memorialSwitch());
    expect(screen.getByLabelText('Memorial')).toHaveValue(prefill);
    expect(screen.getByLabelText('Memorial')).toHaveFocus();
  });

  it('works with the Space key', async () => {
    setup(person);
    memorialSwitch().focus();
    await userEvent.keyboard(' ');
    expect(memorialSwitch()).toHaveAttribute('aria-checked', 'true');
    memorialSwitch().focus();
    await userEvent.keyboard(' ');
    expect(memorialSwitch()).toHaveAttribute('aria-checked', 'false');
  });

  it('is named by the h3 and turns on when a memorial arrives from elsewhere', () => {
    const props = {
      onChange: () => undefined,
      onServiceChange: () => undefined,
      onPersonChange: () => undefined,
      onReadyChange: () => undefined,
    };
    const base = { ...person, obituaryText: 'Ann Lee loved gardens.' };
    const { rerender } = render(<ObituarySection personId="p1" values={base} {...props} />);
    toReview();
    expect(memorialSwitch()).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('heading', { level: 3, name: 'Memorial (optional)' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Memorial (optional)' })).toBeNull();
    rerender(<ObituarySection personId="p1" values={{ ...base, obituaryMemorial: prefill }} {...props} />);
    expect(memorialSwitch()).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByLabelText('Memorial')).toHaveValue(prefill);
  });

  it('off with text shows Memorial removed and Undo, which restores the text, turns on and focuses the box', async () => {
    const { patches } = setup({ ...person, obituaryMemorial: 'Gifts to the library.' });
    await userEvent.click(memorialSwitch());
    expect(screen.getByText('Memorial removed.')).toHaveAttribute('role', 'status');
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(patches.at(-1)).toEqual({ obituaryMemorial: 'Gifts to the library.' });
    expect(memorialSwitch()).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByLabelText('Memorial')).toHaveValue('Gifts to the library.');
    expect(screen.getByLabelText('Memorial')).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  it('hides Undo when the switch is turned on again', async () => {
    setup({ ...person, obituaryMemorial: 'Gifts' });
    await userEvent.click(memorialSwitch());
    expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument();
    await userEvent.click(memorialSwitch());
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  it('saves an empty string when the box holds only spaces', async () => {
    const { patches } = setup({ ...person, obituaryMemorial: 'G' });
    await userEvent.clear(screen.getByLabelText('Memorial'));
    await userEvent.type(screen.getByLabelText('Memorial'), '  ');
    expect(patches.every((p) => p.obituaryMemorial === '' || p.obituaryMemorial === 'G' || p.obituaryMemorial === undefined)).toBe(true);
    expect(patches.at(-1)).toEqual({ obituaryMemorial: '' });
  });

  it('works from the keyboard', async () => {
    setup(person);
    memorialSwitch().focus();
    await userEvent.keyboard('{Enter}');
    expect(memorialSwitch()).toHaveAttribute('aria-checked', 'true');
  });

  it('sends edits as obituaryMemorial and never changes the obituary text', async () => {
    const { patches } = setup({ ...person, obituaryMemorial: 'Gifts to the library.' });
    const before = text().value;
    await userEvent.type(screen.getByLabelText('Memorial'), 'X');
    expect(patches.at(-1)).toEqual({ obituaryMemorial: 'Gifts to the library.X' });
    expect(patches.every((p) => !('obituaryText' in p))).toBe(true);
    expect(text().value).toBe(before);
    expect(text().value).not.toContain('library');
  });

  it('keeps the box while it is cleared, even after leaving it', async () => {
    setup({ ...person, obituaryMemorial: 'Gifts' });
    await userEvent.clear(screen.getByLabelText('Memorial'));
    await userEvent.tab();
    expect(screen.getByLabelText('Memorial')).toBeInTheDocument();
    expect(memorialSwitch()).toHaveAttribute('aria-checked', 'true');
  });

  it('does not take focus on load, saved or blank', () => {
    // Opened on Review from the saved step, so no step change moves focus.
    window.localStorage.setItem('gg.obituaryStep.v2.p1', 'review');
    const props = {
      personId: 'p1',
      onChange: () => undefined,
      onServiceChange: () => undefined,
      onPersonChange: () => undefined,
      onReadyChange: () => undefined,
    };
    const { unmount } = render(<ObituarySection values={{ ...person, obituaryMemorial: 'Gifts' }} {...props} />);
    expect(screen.getByLabelText('Memorial')).toBeInTheDocument();
    expect(document.body).toHaveFocus();
    unmount();
    render(<ObituarySection values={person} {...props} />);
    expect(document.body).toHaveFocus();
    expect(memorialSwitch()).not.toHaveFocus();
  });

  it('has the maxLength of its key', () => {
    setup({ ...person, obituaryMemorial: 'Gifts' });
    expect(screen.getByLabelText('Memorial')).toHaveAttribute('maxLength', String(FLOW_DETAIL_MAX_LENGTH.obituaryMemorial));
  });
});

describe('ObituarySection phone nudge', () => {
  afterEach(() => {
    resetSessionDismissed();
    window.localStorage.clear();
  });

  function renderReadyToggle() {
    function Ready() {
      const [ready, setReady] = useState(false);
      return (
        <ObituarySection
          personId="p1"
          values={{ obituaryText: 'Ann Lee loved gardens.', sectionStatus: { obituary: ready ? 'ready' : 'in_progress' } }}
          onChange={() => undefined}
          onServiceChange={() => undefined}
          onPersonChange={() => undefined}
          onReadyChange={setReady}
        />
      );
    }
    render(<Ready />);
    toReview();
  }

  it('shows its own line once marked ready and hides it when un-marked', async () => {
    renderReadyToggle();
    expect(screen.queryByRole('region', { name: 'The obituary is ready.' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: "I'm comfortable sharing this" }));
    expect(screen.getByRole('region', { name: 'The obituary is ready.' })).toHaveTextContent('begin sharing it with your loved ones');
    await userEvent.click(screen.getByRole('button', { name: "I'm comfortable sharing this" }));
    expect(screen.queryByRole('region', { name: 'The obituary is ready.' })).toBeNull();
  });

  it('keeps every heading on Review below the level 2 step heading', async () => {
    renderReadyToggle();
    await userEvent.click(screen.getByRole('button', { name: "I'm comfortable sharing this" }));
    const levels = screen.getAllByRole('heading').map((h) => h.tagName);
    expect(levels.filter((tag) => tag === 'H2')).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 3, name: 'The obituary is ready.' })).toBeInTheDocument();
  });
});

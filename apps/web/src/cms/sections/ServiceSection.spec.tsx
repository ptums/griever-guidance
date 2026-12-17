import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { useState } from 'react';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { findHardCodedCopy } from '@griever/copy';
import { PlacesProvider } from '../../lib/places/PlacesContext';
import type { PlacesClient } from '../../lib/places/placesClient';
import { ServiceSection, type ServicePatch } from './ServiceSection';
import { resetSessionDismissed } from './PhoneNudge';

type Values = Parameters<typeof ServiceSection>[0]['values'];

const NAMES = [
  'Visitation or calling hours',
  'Funeral or memorial service',
  'Burial',
  'Reception',
  'Notes',
  'Review',
];

/** Keeps the values in state, like the editor does, and records each patch. */
function setup(initial: Values = {}, personId = 'p1') {
  const patches: ServicePatch[] = [];
  const onReadyChange = vi.fn();
  function Harness() {
    const [values, setValues] = useState<Values>(initial);
    return (
      <ServiceSection
        personId={personId}
        values={values}
        onChange={(patch) => {
          patches.push(patch);
          setValues((v) => ({ ...v, ...patch }));
        }}
        onReadyChange={onReadyChange}
      />
    );
  }
  const view = render(<Harness />);
  return { patches, onReadyChange, view };
}

const next = () => screen.getByRole('button', { name: 'Next' });
const back = () => screen.getByRole('button', { name: 'Back' });
const stepHeading = () => screen.getByRole('heading', { level: 2 });

/** Presses Next or Back until the step with this name shows. */
async function goTo(name: string) {
  const target = NAMES.indexOf(name);
  for (let i = 0; i < NAMES.length; i++) {
    const current = Number(screen.getByRole('progressbar').getAttribute('aria-valuenow')) - 1;
    if (current === target) {
      return;
    }
    await userEvent.click(current < target ? next() : back());
  }
}

const message = () => screen.getByLabelText('Message') as HTMLTextAreaElement;
const preview = () => screen.getByRole('region', { name: 'What people will read' });
const change = () => userEvent.click(screen.getByRole('button', { name: 'Change the words' }));

beforeEach(() => {
  window.localStorage.clear();
});

describe('ServiceSection', () => {
  it('goes through the steps in order, one at a time, with the progress', async () => {
    setup();
    for (const [i, name] of NAMES.entries()) {
      expect(stepHeading()).toHaveTextContent(name);
      expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(1);
      expect(screen.getByText(`Step ${i + 1} of 6: ${name}`)).toBeInTheDocument();
      expect(screen.getByRole('progressbar', { name: 'Service steps' })).toHaveAttribute('aria-valuenow', String(i + 1));
      if (i < NAMES.length - 1) {
        await userEvent.click(next());
      }
    }
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
  });

  it('the step heading is described by the step line, so the position is spoken', async () => {
    setup();
    await userEvent.click(next());
    expect(stepHeading()).toHaveAccessibleDescription('Step 2 of 6: Funeral or memorial service');
  });

  it('step 1 has no Back; Back returns with the values kept', async () => {
    setup({ visitationPlace: 'Hall' });
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
    await userEvent.click(next());
    expect(stepHeading()).toHaveTextContent('Funeral or memorial service');
    await userEvent.click(back());
    expect(stepHeading()).toHaveTextContent('Visitation or calling hours');
    expect(screen.getByRole('textbox', { name: 'Visitation or calling hours Place' })).toHaveValue('Hall');
  });

  it('shows the intro on every step but Review', async () => {
    setup();
    const intro = 'Fill in only the parts you are having. You can skip the rest and change anything later.';
    for (const name of NAMES.slice(0, -1)) {
      await goTo(name);
      expect(screen.getByText(intro)).toBeInTheDocument();
    }
    await goTo('Review');
    expect(screen.queryByText(intro)).toBeNull();
  });

  it('each step shows only its own event, as a labelled fieldset', async () => {
    setup();
    for (const name of ['Visitation or calling hours', 'Funeral or memorial service', 'Burial', 'Reception']) {
      await goTo(name);
      const names = screen.getAllByRole('group').map((g) => g.querySelector('legend')?.textContent);
      expect(names).toEqual([name]);
      expect(screen.getByRole('group', { name }).closest('.gg-panel')).not.toBeNull();
    }
  });

  it('opens on the saved step for this person only, and keeps it per person', async () => {
    const { view } = setup({}, 'a');
    await goTo('Burial');
    expect(window.localStorage.getItem('gg.serviceStep.v1.a')).toBe('burial');
    view.unmount();
    setup({}, 'b');
    expect(stepHeading()).toHaveTextContent('Visitation or calling hours');
    expect(window.localStorage.getItem('gg.serviceStep.v1.b')).toBeNull();
    cleanup();
    setup({}, 'a');
    expect(stepHeading()).toHaveTextContent('Burial');
  });

  it('a step key that is not in the list opens step 1', () => {
    window.localStorage.setItem('gg.serviceStep.v1.p1', 'nonsense');
    setup();
    expect(stepHeading()).toHaveTextContent('Visitation or calling hours');
  });

  it('each event writes its own fields', async () => {
    const { patches } = setup();
    await userEvent.type(screen.getByRole('textbox', { name: 'Visitation or calling hours Place' }), 'H');
    expect(patches.at(-1)).toEqual({ visitationPlace: 'H' });
    await goTo('Funeral or memorial service');
    await userEvent.type(screen.getByRole('textbox', { name: 'Funeral or memorial service Name of the place' }), 'C');
    expect(patches.at(-1)).toEqual({ servicePlace: 'C' });
    await goTo('Burial');
    await userEvent.type(screen.getByRole('textbox', { name: 'Burial Cemetery' }), 'R');
    expect(patches.at(-1)).toEqual({ burialPlace: 'R' });
    await goTo('Reception');
    await userEvent.type(screen.getByRole('textbox', { name: 'Reception Place' }), 'P');
    expect(patches.at(-1)).toEqual({ receptionPlace: 'P' });
  });

  it('the funeral step also writes type, address and officiant', async () => {
    const { patches } = setup();
    await goTo('Funeral or memorial service');
    await userEvent.type(screen.getByRole('textbox', { name: 'Funeral or memorial service Type of service (optional)' }), 'F');
    expect(patches.at(-1)).toEqual({ serviceType: 'F' });
    await userEvent.type(screen.getByRole('textbox', { name: 'Funeral or memorial service Street address' }), 'A');
    expect(patches.at(-1)).toEqual({ serviceAddress: 'A' });
    await userEvent.type(
      screen.getByRole('textbox', { name: 'Funeral or memorial service Who will lead it (officiant)' }),
      'O',
    );
    expect(patches.at(-1)).toEqual({ serviceOfficiant: 'O' });
  });

  it('only the main service date writes serviceDate', async () => {
    const { patches } = setup();
    await userEvent.type(screen.getByRole('textbox', { name: 'Visitation or calling hours Date' }), '1');
    await goTo('Burial');
    await userEvent.type(screen.getByRole('textbox', { name: 'Burial Date' }), '2');
    await goTo('Reception');
    await userEvent.type(screen.getByRole('textbox', { name: 'Reception Date' }), '3');
    expect(patches.some((p) => 'serviceDate' in p)).toBe(false);
    await goTo('Funeral or memorial service');
    await userEvent.type(screen.getByRole('textbox', { name: 'Funeral or memorial service Date' }), '4');
    expect(patches.at(-1)).toEqual({ serviceDate: '4' });
  });

  it('values typed on one step are still there when the step comes back', async () => {
    setup();
    await goTo('Reception');
    await userEvent.type(screen.getByRole('textbox', { name: 'Reception Place' }), 'Hall');
    await goTo('Visitation or calling hours');
    await goTo('Reception');
    expect(screen.getByRole('textbox', { name: 'Reception Place' })).toHaveValue('Hall');
  });

  it('Private burial hides the burial fields and the message says so', async () => {
    const { patches } = setup({ personName: 'Margaret Hayes', burialPlace: 'Rest Haven' });
    await goTo('Burial');
    const box = screen.getByRole('checkbox', { name: 'Private burial, family only' });
    await userEvent.click(box);
    expect(patches.at(-1)).toEqual({ burialPrivate: true });
    expect(screen.getByRole('group', { name: 'Burial' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Cemetery')).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'Burial Date' })).toBeNull();
    expect(box).toHaveFocus();
    await userEvent.click(box);
    expect(screen.getByRole('textbox', { name: 'Burial Cemetery' })).toHaveValue('Rest Haven');
    await userEvent.click(box);
    await goTo('Review');
    expect(preview()).toHaveTextContent('The burial will be private.');
  });

  it('the checkbox is first in the burial group and its label is at least 44px tall', async () => {
    setup();
    await goTo('Burial');
    const group = screen.getByRole('group', { name: 'Burial' });
    const box = within(group).getByRole('checkbox');
    expect(box.closest('label')).toHaveClass('min-h-[44px]');
    expect(group.querySelector('legend')?.nextElementSibling).toBe(box.closest('label'));
  });

  it('type of service comes after the place in the funeral group', async () => {
    setup();
    await goTo('Funeral or memorial service');
    const group = screen.getByRole('group', { name: 'Funeral or memorial service' });
    const order = Array.from(group.querySelectorAll('label')).map((l) => l.textContent);
    expect(order.indexOf('Name of the place')).toBeGreaterThan(-1);
    expect(order.indexOf('Type of service (optional)')).toBeGreaterThan(order.indexOf('Name of the place'));
    expect(order.indexOf('Date')).toBeLessThan(order.indexOf('Name of the place'));
  });

  it('the step legends are for screen readers only, since the step heading says the same', async () => {
    setup();
    expect(document.querySelector('legend')).toHaveClass('sr-only');
  });

  it('notes write serviceNotes', async () => {
    const { patches } = setup();
    await goTo('Notes');
    await userEvent.type(screen.getByRole('textbox', { name: 'Anything else people should know' }), 'N');
    expect(patches.at(-1)).toEqual({ serviceNotes: 'N' });
  });

  describe('Review', () => {
    it('the preview follows the details until the words are changed', async () => {
      setup({ personName: 'Margaret Hayes' });
      await goTo('Reception');
      await userEvent.type(screen.getByRole('textbox', { name: 'Reception Place' }), 'Hall');
      await goTo('Review');
      expect(preview().querySelector('p.whitespace-pre-line')?.textContent).toBe('A reception will be held at Hall.');
      expect(screen.queryByLabelText('Message')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Use the details you added' })).toBeNull();
    });

    it('is not a live region, has no sms/bubble class, and shows calm text with no details', async () => {
      setup();
      await goTo('Review');
      expect(preview().innerHTML).not.toMatch(/bubble|sms/i);
      expect(preview().closest('[aria-live]')).toBeNull();
      expect(preview().querySelector('[aria-live]')).toBeNull();
      expect(preview()).not.toHaveTextContent(/undefined|null/);
      expect(preview()).toHaveTextContent('Add the details in the steps before and the message will appear here.');
    });

    it('shows a placeholder when the edited message is empty', async () => {
      setup({ serviceMessage: '' });
      await goTo('Review');
      expect(preview()).toHaveTextContent('Add the details in the steps before and the message will appear here.');
    });

    it('headings sit one level under the step heading', async () => {
      setup();
      await goTo('Review');
      expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(1);
      expect(within(preview()).getByRole('heading', { level: 3, name: 'What people will read' })).toBeInTheDocument();
    });

    it('Change the words swaps in the textarea and moves focus into it', async () => {
      setup({ personName: 'Margaret Hayes', serviceDate: 'June 3, 2026' });
      await goTo('Review');
      await change();
      expect(message()).toHaveFocus();
      expect(message().value).toContain("Margaret Hayes' service");
      expect(screen.queryByRole('button', { name: 'Change the words' })).toBeNull();
    });

    it('after an edit the message stays as typed, and reset restores the preview with focus back', async () => {
      const { patches } = setup({ personName: 'Margaret Hayes', serviceDate: 'June 3, 2026' });
      await goTo('Review');
      await change();
      await userEvent.type(message(), 'X');
      expect(patches.at(-1)?.serviceMessage).toMatch(/X$/);
      await userEvent.click(screen.getByRole('button', { name: 'Use the details you added' }));
      expect(patches.at(-1)).toEqual({ serviceMessage: undefined });
      expect(screen.queryByLabelText('Message')).toBeNull();
      expect(preview().querySelector('p.whitespace-pre-line')?.textContent).toBe("Margaret Hayes' service will be held June 3, 2026.");
      expect(screen.queryByRole('button', { name: 'Use the details you added' })).toBeNull();
      expect(screen.getByRole('button', { name: 'Change the words' })).toHaveFocus();
    });

    it('Use the details you added from the preview keeps focus on Change the words', async () => {
      setup({ serviceMessage: 'Mine' });
      await goTo('Review');
      await userEvent.click(screen.getByRole('button', { name: 'Use the details you added' }));
      expect(screen.getByRole('button', { name: 'Change the words' })).toHaveFocus();
    });

    it('Done keeps the words, shows them in the preview and moves focus to Change the words', async () => {
      setup({ personName: 'Margaret Hayes', serviceDate: 'June 3, 2026' });
      await goTo('Review');
      await change();
      await userEvent.click(screen.getByRole('button', { name: 'Done' }));
      expect(screen.queryByLabelText('Message')).toBeNull();
      expect(screen.getByRole('button', { name: 'Change the words' })).toHaveFocus();
      await change();
      await userEvent.type(message(), ' Thank you.');
      await userEvent.click(screen.getByRole('button', { name: 'Done' }));
      expect(preview().querySelector('p.whitespace-pre-line')?.textContent).toMatch(/ Thank you\.$/);
      expect(screen.getByRole('button', { name: 'Use the details you added' })).toBeInTheDocument();
    });

    it('the edited words are kept when the family goes back and returns', async () => {
      setup({ personName: 'Margaret Hayes' });
      await goTo('Review');
      await change();
      await userEvent.type(message(), 'X');
      await goTo('Reception');
      await goTo('Review');
      expect(message().value).toMatch(/X$/);
    });

    it('new details do not reach an edited message', async () => {
      setup({ personName: 'Margaret Hayes', serviceMessage: 'My own words.' });
      await goTo('Reception');
      await userEvent.type(screen.getByRole('textbox', { name: 'Reception Place' }), 'Hall');
      await goTo('Review');
      expect(preview()).toHaveTextContent('My own words.');
      expect(preview()).not.toHaveTextContent('Hall');
    });

    it('the hint is one sentence, changes once edited, stays linked to the textarea, and reset restores it', async () => {
      setup({ personName: 'Margaret Hayes' });
      await goTo('Review');
      const original = 'We start it from the details you added. You can change it.';
      const stale = 'You changed the words, so the details you added will not appear in them.';
      const hint = () => document.querySelector('[id$="-message-hint"]');
      expect(hint()).toHaveTextContent(original);
      await change();
      expect(message()).toHaveAccessibleDescription(original);
      await userEvent.type(message(), 'X');
      expect(hint()).toHaveTextContent(stale);
      expect(message()).toHaveAccessibleDescription(stale);
      await userEvent.click(screen.getByRole('button', { name: 'Use the details you added' }));
      expect(hint()).toHaveTextContent(original);
    });

    it('mark as ready follows sectionStatus.service and reports changes', async () => {
      const { onReadyChange } = setup({ sectionStatus: { service: 'ready' } });
      await goTo('Review');
      const button = screen.getByRole('button', { name: "I'm comfortable sharing this" });
      expect(button).toHaveAttribute('aria-pressed', 'true');
      await userEvent.click(button);
      expect(onReadyChange).toHaveBeenCalledWith(false);
    });

    it('The ready toggle shows only on Review', async () => {
      setup();
      expect(screen.queryByRole('button', { name: "I'm comfortable sharing this" })).toBeNull();
      await goTo('Review');
      expect(screen.getByRole('button', { name: "I'm comfortable sharing this" })).toBeInTheDocument();
    });

    it('shows the ready hint, and "Back to Overview" only once ready with nothing left', async () => {
      const onNext = vi.fn();
      const { rerender } = render(
        <ServiceSection personId="p1" values={{}} onChange={vi.fn()} onReadyChange={vi.fn()} nextSection={null} onNext={onNext} />,
      );
      await goTo('Review');
      expect(screen.getByText('Nothing is sent until you choose who to share it with. You can make changes at any time.')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Back to Overview' })).toBeNull();
      rerender(
        <ServiceSection
          personId="p1"
          values={{ sectionStatus: { service: 'ready' } }}
          onChange={vi.fn()}
          onReadyChange={vi.fn()}
          nextSection={null}
          onNext={onNext}
        />,
      );
      await userEvent.click(screen.getByRole('button', { name: 'Back to Overview' }));
      expect(onNext).toHaveBeenCalledTimes(1);
    });
  });

  describe('same day and same place as the service', () => {
    const service = { serviceDate: 'May 29, 2026', servicePlace: 'Chapel' };

    it('offers neither while the service has no date or place', async () => {
      setup();
      for (const name of ['Visitation or calling hours', 'Burial', 'Reception']) {
        await goTo(name);
        expect(screen.queryByRole('button', { name: /Same (day|place) as the service/ })).toBeNull();
      }
    });

    it('on the first step, fills the visitation date and place from the funeral values', async () => {
      const { patches } = setup(service);
      expect(stepHeading()).toHaveTextContent('Visitation or calling hours');
      await userEvent.click(screen.getByRole('button', { name: 'Visitation or calling hours Same day as the service' }));
      expect(patches).toEqual([{ visitationDate: 'May 29, 2026' }]);
      expect(screen.getByRole('textbox', { name: 'Visitation or calling hours Date' })).toHaveValue('May 29, 2026');
      expect(screen.getByRole('textbox', { name: 'Visitation or calling hours Date' })).toHaveFocus();
      expect(screen.queryByRole('button', { name: 'Visitation or calling hours Same day as the service' })).toBeNull();
      await userEvent.click(screen.getByRole('button', { name: 'Visitation or calling hours Same place as the service' }));
      expect(patches.at(-1)).toEqual({ visitationPlace: 'Chapel' });
      expect(screen.getByRole('textbox', { name: 'Visitation or calling hours Place' })).toHaveFocus();
    });

    it('on the funeral step, fills an empty place from the visitation place', async () => {
      const { patches } = setup({ visitationPlace: 'Oak Hall' });
      await goTo('Funeral or memorial service');
      await userEvent.click(screen.getByRole('button', { name: 'Funeral or memorial service Same as visitation or calling hours?' }));
      expect(patches.at(-1)).toEqual({ servicePlace: 'Oak Hall' });
      expect(screen.getByRole('textbox', { name: 'Funeral or memorial service Name of the place' })).toHaveValue('Oak Hall');
      expect(screen.getByRole('textbox', { name: 'Funeral or memorial service Name of the place' })).toHaveFocus();
      expect(screen.queryByRole('button', { name: /Same as visitation/ })).toBeNull();
    });

    it('does not offer the visitation place when there is none, or when the place is filled', async () => {
      setup({ visitationPlace: 'Oak Hall', servicePlace: 'Chapel' });
      await goTo('Funeral or memorial service');
      expect(screen.queryByRole('button', { name: /Same as visitation/ })).toBeNull();
    });

    it('offers the values the family just typed on the funeral step', async () => {
      setup();
      await goTo('Funeral or memorial service');
      await userEvent.type(screen.getByRole('textbox', { name: 'Funeral or memorial service Name of the place' }), 'Chapel');
      await userEvent.type(screen.getByRole('textbox', { name: 'Funeral or memorial service Date' }), 'May 29');
      await goTo('Visitation or calling hours');
      await userEvent.click(screen.getByRole('button', { name: 'Visitation or calling hours Same place as the service' }));
      expect(screen.getByRole('textbox', { name: 'Visitation or calling hours Place' })).toHaveValue('Chapel');
      await userEvent.click(screen.getByRole('button', { name: 'Visitation or calling hours Same day as the service' }));
      expect(screen.getByRole('textbox', { name: 'Visitation or calling hours Date' })).toHaveValue('May 29');
    });

    it('fills the reception date once on tap, moves focus there, and the button goes away', async () => {
      const { patches } = setup(service);
      await goTo('Reception');
      expect(patches).toEqual([]);
      await userEvent.click(screen.getByRole('button', { name: 'Reception Same day as the service' }));
      expect(patches).toEqual([{ receptionDate: 'May 29, 2026' }]);
      expect(screen.getByRole('textbox', { name: 'Reception Date' })).toHaveValue('May 29, 2026');
      expect(screen.getByRole('textbox', { name: 'Reception Date' })).toHaveFocus();
      expect(screen.queryByRole('button', { name: 'Reception Same day as the service' })).toBeNull();
    });

    it('burial gets a same-day button but no same-place button', async () => {
      const { patches } = setup(service);
      await goTo('Burial');
      expect(screen.queryByRole('button', { name: /Burial Same place/ })).toBeNull();
      await userEvent.click(screen.getByRole('button', { name: 'Burial Same day as the service' }));
      expect(patches).toEqual([{ burialDate: 'May 29, 2026' }]);
    });

    it('offers nothing for a field that already has a value, and the funeral step has none', async () => {
      setup({ ...service, receptionDate: 'June 1, 2026', receptionPlace: 'Hall' });
      await goTo('Reception');
      expect(screen.queryByRole('button', { name: /Same (day|place) as the service/ })).toBeNull();
      await goTo('Funeral or memorial service');
      expect(screen.queryByRole('button', { name: /Same (day|place) as the service/ })).toBeNull();
    });
  });

  it('has no sms: link and no send, delete or remove control (C1, C9)', async () => {
    setup({ personName: 'Margaret Hayes', serviceMessage: 'Hello' });
    for (const name of NAMES) {
      await goTo(name);
      expect(document.querySelector('a[href^="sms:"]')).toBeNull();
      expect(screen.queryByRole('link', { name: /messages/i })).toBeNull();
      expect(screen.queryByRole('button', { name: /send|share|delete|remove/i })).toBeNull();
    }
  });

  it('holds no hard-coded copy', () => {
    const source = readFileSync(join(import.meta.dirname, 'ServiceSection.tsx'), 'utf8');
    expect(findHardCodedCopy(source, 'cmsService')).toEqual([]);
  });
});

describe('ServiceSection place suggestions', () => {
  it('suggests worship places for the service, cemeteries for burial, and any place for the visitation and reception', async () => {
    const suggest = vi.fn<PlacesClient['suggest']>().mockResolvedValue([
      { id: 'x', text: 'Rest Hill Cemetery, 5 Oak Rd', mainText: 'Rest Hill Cemetery', secondaryText: '5 Oak Rd' },
    ]);
    const details = vi.fn<PlacesClient['details']>().mockRejectedValue(new Error('x'));
    const client: PlacesClient = { suggest, newToken: () => ({}), details };
    function Harness() {
      const [values, setValues] = useState<Values>({ visitationDate: 'May 1', burialDate: 'May 2', receptionDate: 'May 3' });
      return (
        <PlacesProvider value={{ enabled: true, load: () => Promise.resolve(client) }}>
          <ServiceSection personId="p1" values={values} onChange={(p) => setValues((v) => ({ ...v, ...p }))} onReadyChange={vi.fn()} />
        </PlacesProvider>
      );
    }
    render(<Harness />);
    await goTo('Funeral or memorial service');
    await userEvent.type(screen.getByRole('combobox', { name: 'Funeral or memorial service Name of the place' }), 'oak');
    await screen.findByRole('listbox');
    expect(suggest).toHaveBeenLastCalledWith('oak', ['funeral_home', 'church', 'synagogue', 'mosque', 'hindu_temple'], expect.any(Object));

    await goTo('Burial');
    const cemetery = screen.getByRole('combobox', { name: 'Burial Cemetery' });
    await userEvent.type(cemetery, 'rest');
    await userEvent.click(await screen.findByRole('option', { name: /Rest Hill Cemetery/ }));
    expect(suggest).toHaveBeenLastCalledWith('rest', ['cemetery'], expect.any(Object));
    await waitFor(() => expect(cemetery).toHaveValue('Rest Hill Cemetery, 5 Oak Rd'));

    await goTo('Visitation or calling hours');
    const visitation = screen.getByRole('combobox', { name: 'Visitation or calling hours Place' });
    await userEvent.type(visitation, '12 elm');
    await screen.findByRole('listbox');
    expect(suggest).toHaveBeenLastCalledWith('12 elm', [], expect.any(Object));
    details.mockClear();
    await userEvent.click(screen.getByRole('option', { name: /Rest Hill Cemetery/ }));
    // No address field to fill, so the pick saves the line as shown and makes no paid details call.
    await waitFor(() => expect(visitation).toHaveValue('Rest Hill Cemetery, 5 Oak Rd'));
    expect(details).not.toHaveBeenCalled();

    await goTo('Reception');
    await userEvent.type(screen.getByRole('combobox', { name: 'Reception Place' }), '9 pine');
    await waitFor(() => expect(suggest).toHaveBeenLastCalledWith('9 pine', [], expect.any(Object)));
  });
});

describe('ServiceSection pick fills the address', () => {
  it('puts the name in Place and the address in Address for the funeral service', async () => {
    const client: PlacesClient = {
      suggest: vi.fn<PlacesClient['suggest']>().mockResolvedValue([
        { id: 'a', text: 'Oak Funeral Home, 1 Main St', mainText: 'Oak Funeral Home', secondaryText: '1 Main St' },
      ]),
      newToken: () => ({}),
      details: vi.fn<PlacesClient['details']>().mockResolvedValue({ name: 'Oak Funeral Home', address: '1 Main St, Springfield, MO 65801' }),
    };
    function Harness() {
      const [values, setValues] = useState<Values>({});
      return (
        <PlacesProvider value={{ enabled: true, load: () => Promise.resolve(client) }}>
          <ServiceSection personId="p1" values={values} onChange={(p) => setValues((v) => ({ ...v, ...p }))} onReadyChange={vi.fn()} />
        </PlacesProvider>
      );
    }
    render(<Harness />);
    await goTo('Funeral or memorial service');
    await userEvent.type(screen.getByRole('combobox', { name: 'Funeral or memorial service Name of the place' }), 'oak');
    await userEvent.click(await screen.findByRole('option', { name: /Oak Funeral Home/ }));
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Funeral or memorial service Name of the place' })).toHaveValue('Oak Funeral Home'));
    await waitFor(() => expect(screen.getByRole('textbox', { name: /Street address/ })).toHaveValue('1 Main St, Springfield, MO 65801'));
  });

  const pickInto = async (typed: string) => {
    const place = screen.getByRole('combobox', { name: 'Funeral or memorial service Name of the place' });
    await userEvent.clear(place);
    await userEvent.type(place, typed);
    await userEvent.click(await screen.findByRole('option', { name: /Oak Funeral Home/ }));
    await waitFor(() => expect(place).toHaveValue('Oak Funeral Home'));
  };
  const addressField = () => screen.getByRole('textbox', { name: /Street address/ });

  const suggestMock = vi.fn<PlacesClient['suggest']>();
  const detailsMock = vi.fn<PlacesClient['details']>();

  async function addressHarness(initial: Values) {
    detailsMock.mockReset();
    detailsMock.mockRejectedValue(new Error('no details'));
    suggestMock.mockResolvedValue([{ id: 'a', text: 'Oak Funeral Home, 1 Main St', mainText: 'Oak Funeral Home', secondaryText: '1 Main St' }]);
    const client: PlacesClient = { suggest: suggestMock, newToken: () => ({}), details: detailsMock };
    function Harness() {
      const [values, setValues] = useState<Values>(initial);
      return (
        <PlacesProvider value={{ enabled: true, load: () => Promise.resolve(client) }}>
          <ServiceSection personId="p1" values={values} onChange={(p) => setValues((v) => ({ ...v, ...p }))} onReadyChange={vi.fn()} />
        </PlacesProvider>
      );
    }
    render(<Harness />);
    await goTo('Funeral or memorial service');
  }

  it('keeps an address the family typed', async () => {
    await addressHarness({});
    await userEvent.type(addressField(), '9 My Road');
    await pickInto('oak');
    expect(addressField()).toHaveValue('9 My Road');
    expect(screen.getByRole('combobox', { name: 'Funeral or memorial service Name of the place' })).toHaveValue('Oak Funeral Home');
  });

  it('replaces the address an earlier pick filled, and says so in the status', async () => {
    await addressHarness({});
    await pickInto('oak');
    expect(addressField()).toHaveValue('1 Main St');
    expect(screen.getAllByRole('status').some((n) => n.textContent === 'Address filled in')).toBe(true);
    suggestMock.mockResolvedValue([{ id: 'b', text: 'Oak Funeral Home, 2 Elm St', mainText: 'Oak Funeral Home', secondaryText: '2 Elm St' }]);
    await pickInto('oak h');
    expect(addressField()).toHaveValue('2 Elm St');
  });

  it('does not replace an address edited after a pick', async () => {
    await addressHarness({});
    await pickInto('oak');
    await userEvent.type(addressField(), ' West');
    suggestMock.mockResolvedValue([{ id: 'b', text: 'Oak Funeral Home, 2 Elm St', mainText: 'Oak Funeral Home', secondaryText: '2 Elm St' }]);
    await pickInto('oak h');
    expect(addressField()).toHaveValue('1 Main St West');
  });

  it('uses the full address from the place details, not the short line', async () => {
    await addressHarness({});
    suggestMock.mockResolvedValue([{ id: 'a', text: 'Oak Funeral Home, Main St', mainText: 'Oak Funeral Home', secondaryText: 'Main St' }]);
    detailsMock.mockResolvedValueOnce({ name: 'Oak Funeral Home', address: '1 Main St, Springfield, MO 65801' });
    await pickInto('oak');
    expect(detailsMock).toHaveBeenCalledTimes(1);
    expect(addressField()).toHaveValue('1 Main St, Springfield, MO 65801');
  });

  it('falls back to the prediction text when the details fail', async () => {
    await addressHarness({});
    detailsMock.mockRejectedValueOnce(new Error('network'));
    await pickInto('oak');
    expect(addressField()).toHaveValue('1 Main St');
  });

  it('skips the paid details call when the family typed an address', async () => {
    await addressHarness({});
    await userEvent.type(addressField(), '9 My Road');
    await pickInto('oak');
    expect(detailsMock).not.toHaveBeenCalled();
    expect(addressField()).toHaveValue('9 My Road');
  });
});

describe('ServiceSection phone nudge', () => {
  afterEach(() => {
    resetSessionDismissed();
    window.localStorage.clear();
  });

  async function renderReadyToggle() {
    function Ready() {
      const [ready, setReady] = useState(false);
      return (
        <ServiceSection
          personId="p1"
          values={{ sectionStatus: { service: ready ? 'ready' : 'in_progress' } }}
          onChange={() => undefined}
          onReadyChange={setReady}
        />
      );
    }
    render(<Ready />);
    await goTo('Review');
  }

  it('shows its own line once marked ready and hides it when un-marked', async () => {
    await renderReadyToggle();
    expect(screen.queryByRole('region', { name: 'The service details are ready.' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: "I'm comfortable sharing this" }));
    expect(screen.getByRole('region', { name: 'The service details are ready.' })).toHaveTextContent('helps you share the service details with people you choose. Premium members get the app.');
    await userEvent.click(screen.getByRole('button', { name: "I'm comfortable sharing this" }));
    expect(screen.queryByRole('region', { name: 'The service details are ready.' })).toBeNull();
  });

  it('Got it saves only the service dismissal', async () => {
    await renderReadyToggle();
    await userEvent.click(screen.getByRole('button', { name: "I'm comfortable sharing this" }));
    await userEvent.click(screen.getByRole('button', { name: 'Got it' }));
    expect(screen.queryByRole('region', { name: 'The service details are ready.' })).toBeNull();
    await expect.poll(() => window.localStorage.getItem('gg.cmsPhoneNudge.v2')).toBe('["service"]');
  });
});

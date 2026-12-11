import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ObituaryWizard } from './ObituaryWizard';

type Values = Parameters<typeof ObituaryWizard>[0]['values'];

const NAMES = [
  "The person's name",
  'Their life',
  'Their family',
  'Survived by',
  'Preceded by',
  'Service and visitation',
  'Funeral home and place of worship',
  'Review',
];

function setup(initial: Values = {}, personId = 'p1') {
  const patches: Record<string, unknown>[] = [];
  function Harness() {
    const [values, setValues] = useState<Values>(initial);
    const save = (patch: Record<string, unknown>) => {
      patches.push(patch);
      setValues((v) => ({ ...v, ...patch }));
    };
    return (
      <ObituaryWizard
        personId={personId}
        values={values}
        onChange={save}
        onServiceChange={save}
        onPersonChange={save}
        review={<p>Review body</p>}
      />
    );
  }
  render(<Harness />);
  return { patches };
}

const next = () => screen.getByRole('button', { name: 'Next' });
const back = () => screen.getByRole('button', { name: 'Back' });
const stepHeading = () => screen.getByRole('heading', { level: 2 });

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ObituaryWizard', () => {
  it('goes through the steps in order, one at a time', async () => {
    setup();
    for (const [i, name] of NAMES.entries()) {
      expect(stepHeading()).toHaveTextContent(name);
      expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(1);
      expect(screen.getByText(`Step ${i + 1} of 8: ${name}`)).toBeInTheDocument();
      if (i < NAMES.length - 1) {
        await userEvent.click(next());
      }
    }
  });

  it('shows the fields of the current step only, and each step has no accordion', async () => {
    setup();
    expect(screen.getByLabelText(/Given name/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Mother's name/)).toBeNull();
    expect(document.querySelector('[aria-expanded]')).toBeNull();
    await userEvent.click(next());
    await userEvent.click(next());
    expect(screen.getByLabelText(/Mother's name/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Given name/)).toBeNull();
    await userEvent.click(next());
    expect(screen.getByRole('button', { name: 'Add a person' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Survived by' })).toBeInTheDocument();
    await userEvent.click(next());
    expect(screen.getByRole('group', { name: 'Preceded in death by' })).toBeInTheDocument();
    await userEvent.click(next());
    expect(screen.getByLabelText('Funeral or memorial service Place')).toBeInTheDocument();
    await userEvent.click(next());
    expect(screen.getByLabelText('Funeral home (optional)')).toBeInTheDocument();
  });

  it('has no Back on step 1, Next and Back in the middle, and only Back on Review', async () => {
    setup();
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
    expect(next()).toBeInTheDocument();
    await userEvent.click(next());
    expect(back()).toBeInTheDocument();
    expect(next()).toBeInTheDocument();
    for (let i = 0; i < 6; i += 1) {
      await userEvent.click(next());
    }
    expect(stepHeading()).toHaveTextContent('Review');
    expect(screen.getByText('Review body')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
    await userEvent.click(back());
    expect(stepHeading()).toHaveTextContent('Funeral home and place of worship');
  });

  it('Next on the last field step goes to Review', async () => {
    window.localStorage.setItem('gg.obituaryStep.v1.p1', '6');
    setup();
    expect(stepHeading()).toHaveTextContent('Funeral home and place of worship');
    await userEvent.click(next());
    expect(stepHeading()).toHaveTextContent('Review');
  });

  it('shows the progress as text and as a progress bar with aria values', async () => {
    setup();
    const bar = () => screen.getByRole('progressbar', { name: 'Obituary steps' });
    expect(bar()).toHaveAttribute('aria-valuemin', '1');
    expect(bar()).toHaveAttribute('aria-valuemax', '8');
    expect(bar()).toHaveAttribute('aria-valuenow', '1');
    expect(bar()).toHaveAttribute('aria-valuetext', "Step 1 of 8: The person's name");
    await userEvent.click(next());
    expect(bar()).toHaveAttribute('aria-valuenow', '2');
    expect(bar()).toHaveAttribute('aria-valuetext', 'Step 2 of 8: Their life');
    expect(screen.getByText('Step 2 of 8: Their life')).toBeVisible();
  });

  it('keeps what is typed in a step when moving away and back, and saves it as typed', async () => {
    const { patches } = setup();
    await userEvent.type(screen.getByLabelText(/Given name/), 'Ann');
    expect(patches.at(-1)).toEqual({ obituaryGivenName: 'Ann' });
    await userEvent.click(next());
    await userEvent.click(back());
    expect(screen.getByLabelText(/Given name/)).toHaveValue('Ann');
  });

  describe('keeping the step on this device', () => {
    it('saves the step under a key for the person', async () => {
      setup();
      await userEvent.click(next());
      await userEvent.click(next());
      expect(window.localStorage.getItem('gg.obituaryStep.v1.p1')).toBe('2');
      await userEvent.click(back());
      expect(window.localStorage.getItem('gg.obituaryStep.v1.p1')).toBe('1');
    });

    it('opens on the saved step', () => {
      window.localStorage.setItem('gg.obituaryStep.v1.p1', '3');
      setup();
      expect(stepHeading()).toHaveTextContent('Survived by');
      expect(screen.getByText('Step 4 of 8: Survived by')).toBeInTheDocument();
    });

    it('keeps each person on their own step', () => {
      window.localStorage.setItem('gg.obituaryStep.v1.p1', '3');
      window.localStorage.setItem('gg.obituaryStep.v1.p2', '5');
      setup({}, 'p2');
      expect(stepHeading()).toHaveTextContent('Service and visitation');
    });

    it.each(['8', '40', '-1', 'x'])('falls back to step 1 for the saved value "%s"', (raw) => {
      window.localStorage.setItem('gg.obituaryStep.v1.p1', raw);
      setup();
      expect(stepHeading()).toHaveTextContent("The person's name");
    });

    it('falls back to step 1 and keeps working when storage is blocked', async () => {
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('blocked');
      });
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('blocked');
      });
      setup();
      expect(stepHeading()).toHaveTextContent("The person's name");
      await userEvent.click(next());
      expect(stepHeading()).toHaveTextContent('Their life');
    });
  });

  describe('focus', () => {
    it('does not move focus on load', () => {
      window.localStorage.setItem('gg.obituaryStep.v1.p1', '2');
      setup();
      expect(document.body).toHaveFocus();
    });

    it('moves focus to the step heading on Next and on Back', async () => {
      setup();
      await userEvent.click(next());
      expect(stepHeading()).toHaveFocus();
      expect(stepHeading()).toHaveAttribute('tabindex', '-1');
      await userEvent.click(next());
      expect(stepHeading()).toHaveTextContent('Their family');
      expect(stepHeading()).toHaveFocus();
      await userEvent.click(back());
      expect(stepHeading()).toHaveTextContent('Their life');
      expect(stepHeading()).toHaveFocus();
    });

    it('focuses the heading without scrolling', async () => {
      const focus = vi.spyOn(HTMLElement.prototype, 'focus');
      setup();
      await userEvent.click(next());
      expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    });
  });
});

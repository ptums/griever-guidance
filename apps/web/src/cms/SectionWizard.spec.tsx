import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SectionWizard, type WizardStep } from './SectionWizard';

const COPY = { stepOf: 'Step {n} of {total}: {name}', back: 'Back', next: 'Next', progressLabel: 'Test steps' };
const PREFIX = 'gg.testStep.v1';
const NAMES = ['One', 'Two', 'Three', 'Four'];

const STEPS: WizardStep[] = NAMES.map((name) => ({
  key: name.toLowerCase(),
  name,
  body: () => <p>{`Body of ${name}`}</p>,
}));

function setup(personId = 'p1', intro?: string) {
  return render(
    <SectionWizard
      steps={STEPS}
      copy={COPY}
      personId={personId}
      storageKeyPrefix={PREFIX}
      intro={intro ? <p>{intro}</p> : undefined}
    />,
  );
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

describe('SectionWizard', () => {
  it('goes through the steps in order, one at a time', async () => {
    setup();
    for (const [i, name] of NAMES.entries()) {
      expect(stepHeading()).toHaveTextContent(name);
      expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(1);
      expect(screen.getByText(`Step ${i + 1} of 4: ${name}`)).toBeInTheDocument();
      expect(screen.getByText(`Body of ${name}`)).toBeInTheDocument();
      if (i < NAMES.length - 1) {
        await userEvent.click(next());
      }
    }
  });

  it('has no Back on step 1, Next and Back in the middle, and only Back on the last step', async () => {
    setup();
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
    expect(next()).toBeInTheDocument();
    await userEvent.click(next());
    expect(back()).toBeInTheDocument();
    expect(next()).toBeInTheDocument();
    await userEvent.click(next());
    await userEvent.click(next());
    expect(stepHeading()).toHaveTextContent('Four');
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
    await userEvent.click(back());
    expect(stepHeading()).toHaveTextContent('Three');
  });

  it('shows the intro on every step except the last', async () => {
    setup('p1', 'Intro line');
    for (let i = 0; i < NAMES.length - 1; i += 1) {
      expect(screen.getByText('Intro line')).toBeInTheDocument();
      await userEvent.click(next());
    }
    expect(screen.queryByText('Intro line')).toBeNull();
  });

  it('shows the progress as text and as a progress bar with aria values', async () => {
    setup();
    const bar = () => screen.getByRole('progressbar', { name: 'Test steps' });
    expect(bar()).toHaveAttribute('aria-valuemin', '1');
    expect(bar()).toHaveAttribute('aria-valuemax', '4');
    expect(bar()).toHaveClass('border', 'border-v2-field-edge');
    expect(bar()).toHaveAttribute('aria-valuenow', '1');
    expect(bar()).toHaveAttribute('aria-valuetext', 'Step 1 of 4: One');
    await userEvent.click(next());
    expect(bar()).toHaveAttribute('aria-valuenow', '2');
    expect(bar()).toHaveAttribute('aria-valuetext', 'Step 2 of 4: Two');
    // The visible line describes the step heading, so the position is spoken when focus moves there.
    const line = screen.getByText('Step 2 of 4: Two', { selector: 'p' });
    expect(line).toBeVisible();
    expect(line).not.toHaveAttribute('aria-hidden');
    expect(screen.getByRole('heading', { level: 2 })).toHaveAccessibleDescription('Step 2 of 4: Two');
  });

  it('names the step section by its heading', () => {
    setup();
    expect(screen.getByRole('region', { name: 'One' })).toBeInTheDocument();
  });

  it('hides the progress block when printing, and the last step heading but not a middle one', async () => {
    setup();
    expect(screen.getByText('Step 1 of 4: One', { selector: 'p' }).parentElement).toHaveClass('gg-print-hide');
    expect(stepHeading()).not.toHaveClass('gg-print-hide');
    await userEvent.click(next());
    await userEvent.click(next());
    expect(stepHeading()).not.toHaveClass('gg-print-hide');
    await userEvent.click(next());
    expect(stepHeading()).toHaveTextContent('Four');
    expect(stepHeading()).toHaveClass('gg-print-hide');
  });

  it('shows step 1 and does not throw when the steps shrink under the current step', async () => {
    const view = setup();
    await userEvent.click(next());
    await userEvent.click(next());
    await userEvent.click(next());
    expect(stepHeading()).toHaveTextContent('Four');
    view.rerender(
      <SectionWizard steps={STEPS.slice(0, 2)} copy={COPY} personId="p1" storageKeyPrefix={PREFIX} />,
    );
    expect(stepHeading()).toHaveTextContent('One');
    expect(screen.getByText('Step 1 of 2: One')).toBeInTheDocument();
  });

  it('opens the new person\'s saved step when personId changes, and writes under the new key', async () => {
    window.localStorage.setItem('gg.testStep.v1.p2', 'three');
    const view = setup('p1');
    await userEvent.click(next());
    expect(window.localStorage.getItem('gg.testStep.v1.p1')).toBe('two');
    view.rerender(<SectionWizard steps={STEPS} copy={COPY} personId="p2" storageKeyPrefix={PREFIX} />);
    expect(stepHeading()).toHaveTextContent('Three');
    await userEvent.click(next());
    expect(window.localStorage.getItem('gg.testStep.v1.p2')).toBe('four');
    expect(window.localStorage.getItem('gg.testStep.v1.p1')).toBe('two');
  });

  describe('keeping the step on this device', () => {
    it('saves the step key under the prefix and the person', async () => {
      setup();
      await userEvent.click(next());
      await userEvent.click(next());
      expect(window.localStorage.getItem('gg.testStep.v1.p1')).toBe('three');
      await userEvent.click(back());
      expect(window.localStorage.getItem('gg.testStep.v1.p1')).toBe('two');
    });

    it('opens on the saved step', () => {
      window.localStorage.setItem('gg.testStep.v1.p1', 'three');
      setup();
      expect(stepHeading()).toHaveTextContent('Three');
      expect(screen.getByText('Step 3 of 4: Three')).toBeInTheDocument();
    });

    it('keeps each person on their own step', () => {
      window.localStorage.setItem('gg.testStep.v1.p1', 'three');
      window.localStorage.setItem('gg.testStep.v1.p2', 'two');
      setup('p2');
      expect(stepHeading()).toHaveTextContent('Two');
    });

    it.each(['8', '2', 'gone', 'x'])('falls back to step 1 for the saved value "%s"', (raw) => {
      window.localStorage.setItem('gg.testStep.v1.p1', raw);
      setup();
      expect(stepHeading()).toHaveTextContent('One');
    });

    it('falls back to step 1 and keeps working when storage is blocked', async () => {
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('blocked');
      });
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('blocked');
      });
      setup();
      expect(stepHeading()).toHaveTextContent('One');
      await userEvent.click(next());
      expect(stepHeading()).toHaveTextContent('Two');
    });
  });

  describe('focus', () => {
    it('does not move focus on load', () => {
      window.localStorage.setItem('gg.testStep.v1.p1', 'three');
      setup();
      expect(document.body).toHaveFocus();
    });

    it('moves focus to the step heading on Next and on Back', async () => {
      setup();
      await userEvent.click(next());
      expect(stepHeading()).toHaveFocus();
      expect(stepHeading()).toHaveAttribute('tabindex', '-1');
      await userEvent.click(next());
      expect(stepHeading()).toHaveTextContent('Three');
      expect(stepHeading()).toHaveFocus();
      await userEvent.click(back());
      expect(stepHeading()).toHaveTextContent('Two');
      expect(stepHeading()).toHaveFocus();
    });

    it('focuses the heading without the browser jump, then scrolls it to the top', async () => {
      const focus = vi.spyOn(HTMLElement.prototype, 'focus');
      const scrollIntoView = vi.fn();
      Element.prototype.scrollIntoView = scrollIntoView;
      setup();
      await userEvent.click(next());
      expect(focus).toHaveBeenCalledWith({ preventScroll: true });
      expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start' });
      expect(scrollIntoView.mock.contexts.at(-1)).toBe(stepHeading());
    });

    it('does not scroll or move focus on load', () => {
      const scrollIntoView = vi.fn();
      Element.prototype.scrollIntoView = scrollIntoView;
      setup();
      expect(scrollIntoView).not.toHaveBeenCalled();
    });
  });
});

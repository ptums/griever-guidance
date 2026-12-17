import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Session } from '@griever/hooks';
import { StepBody } from './Journey';
import { JourneyHome, SittingView } from './Sitting';
import { buildJourney } from './journeySteps';
import { PAGE_FIELDS } from './sittingPlan';

const steps = buildJourney();
const person = { id: 'p1', personName: '', checklist: {} } as unknown as Session;

function setup(overrides: Partial<Session> = {}, onAllSteps = vi.fn()) {
  const props = {
    person: { ...person, ...overrides } as Session,
    onSectionChange: vi.fn(),
    onReadyChange: vi.fn(),
    onChecklistChange: vi.fn(),
    onAllSteps,
  };
  render(<SittingView {...props} />);
  return props;
}

const next = () => screen.getByRole('button', { name: 'Next' });
async function nextTimes(n: number) {
  for (let i = 0; i < n; i++) {
    await userEvent.click(next());
  }
}

beforeEach(() => {
  window.localStorage.clear();
});

describe('SittingView', () => {
  it('opens on the part\'s starter screen, with the plan in words', () => {
    setup();
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Getting started');
    expect(screen.getByText('Start here. Tell us who you lost. Then check off the first urgent tasks. A funeral home will help with many of them.')).toBeInTheDocument();
    expect(screen.getByText('Write their name and dates.')).toBeInTheDocument();
    // Starter screens are for reading: the plan counts only the pages that ask for something.
    expect(screen.getByText('A short visit is enough. Today: 4 pages to fill in, then 5 things to tick off.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Skip for now' })).toBeNull();
  });

  it('walks each part\'s starter screen and page, then the quick ticks, then rests with everything saved', async () => {
    const props = setup();
    await userEvent.click(next());
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('The person');
    // After the opening screen, one line gives the place in today; the plan sentence has done its work.
    expect(screen.getByText('Step 2 of 8 today')).toBeInTheDocument();
    expect(screen.queryByText(/A short visit is enough/)).toBeNull();
    await userEvent.click(next());
    // Telling people begins mid-visit, so its starter screen comes here, with nothing to skip.
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Telling people');
    expect(screen.queryByRole('button', { name: 'Skip for now' })).toBeNull();
    await userEvent.click(next());
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Announcement');
    // The visit holds about 15 fields, so the first two service pages fit in the same day.
    await userEvent.click(next());
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('The service');
    await userEvent.click(next());
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Visitation');
    await userEvent.click(next());
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Funeral or memorial service');
    await userEvent.click(next());
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Check off');
    expect(screen.getByText('Step 8 of 8 today')).toBeInTheDocument();
    // The urgent right-away items are today's ticks, one tap each.
    const first = screen.getAllByRole('button', { pressed: false })[0];
    await userEvent.click(first);
    expect(props.onChecklistChange).toHaveBeenCalledWith(expect.any(String), 'done');
    await userEvent.click(next());
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent("That's enough for today");
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Keep going' })).toBeInTheDocument();
    // The plan line would contradict the rest screen, so the quiet label stands in for it.
    expect(screen.getByText("Today's visit")).toBeInTheDocument();
    // A stray Next past the ticks is recoverable.
    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Check off');
  });

  it('keeps going with a fresh batch that leaves out the pages already taken care of', async () => {
    setup();
    await nextTimes(8);
    await userEvent.click(screen.getByRole('button', { name: 'Keep going' }));
    // Every page of today was pressed Next on, so the service part carries on where it stopped, with no second starter screen.
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Burial');
  });

  it('skipping a page leaves it for another day: it stays in the next batch', async () => {
    setup();
    await userEvent.click(next());
    await userEvent.click(screen.getByRole('button', { name: 'Skip for now' }));
    await nextTimes(6);
    await userEvent.click(screen.getByRole('button', { name: 'Keep going' }));
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('The person');
  });

  it('keeps today\'s plan and place on this device, so a closed tab picks up where it left off', async () => {
    const { unmount } = render(
      <SittingView person={person} onSectionChange={vi.fn()} onReadyChange={vi.fn()} onChecklistChange={vi.fn()} onAllSteps={vi.fn()} />,
    );
    await userEvent.click(next());
    await userEvent.click(next());
    unmount();
    setup();
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Telling people');
    expect(screen.getByText('Step 3 of 8 today')).toBeInTheDocument();
  });

  it('says so, calmly, when nothing at all is waiting', () => {
    const allTicked = Object.fromEntries(steps.flatMap((s) => (s.kind === 'check' ? s.items.map((id) => [id, 'done'] as const) : [])));
    window.localStorage.setItem('gg.sittingHandled.v1.p1', JSON.stringify(steps.flatMap((s) => (s.kind === 'section' ? [s.key] : []))));
    setup({ checklist: allTicked } as Partial<Session>);
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Nothing is waiting');
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
  });

  it('gives permission to stop on every unit, and offers the whole journey', async () => {
    const onAllSteps = vi.fn();
    setup({}, onAllSteps);
    expect(screen.getByText('Everything is saved as you type. You can stop at any time, and this page keeps your place.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'See all steps' }));
    expect(onAllSteps).toHaveBeenCalled();
  });
});

describe('PAGE_FIELDS', () => {
  it('holds, for every page, the number of fields that page really shows', () => {
    const pages = steps.filter((s) => s.kind === 'section');
    expect(Object.keys(PAGE_FIELDS).sort()).toEqual(pages.map((s) => s.key).sort());
    for (const page of pages) {
      const { container, unmount } = render(<StepBody step={page} person={person} onSectionChange={vi.fn()} onReadyChange={vi.fn()} onChecklistChange={vi.fn()} />);
      // What a person fills in: every box, list and tick box. A date box's hidden twin is not a second field.
      const fields = container.querySelectorAll('input:not([aria-hidden="true"]), textarea, select');
      expect(`${page.key}: ${fields.length}`).toBe(`${page.key}: ${PAGE_FIELDS[page.key]}`);
      unmount();
    }
  });
});

describe('JourneyHome', () => {
  it('opens on the day visit, switches to the full journey, and comes back to today', async () => {
    render(<JourneyHome person={person} onSectionChange={vi.fn()} onReadyChange={vi.fn()} onChecklistChange={vi.fn()} />);
    expect(screen.getByText(/A short visit is enough/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'See all steps' }));
    // The full journey arrives with its step list already open: the button promised a list.
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hide steps' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'All steps' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Back to today' }));
    expect(screen.getByText(/A short visit is enough/)).toBeInTheDocument();
  });
});

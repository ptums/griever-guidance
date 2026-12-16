import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { screenCopy } from '@griever/copy';
import type { Session } from '@griever/hooks';
import { Journey, JourneyEmpty, JOURNEY_STORAGE_PREFIX } from './Journey';
import { buildJourney } from './journeySteps';

const steps = buildJourney();
const KEY = `${JOURNEY_STORAGE_PREFIX}.p1`;
const person = { id: 'p1', personName: 'Ann', checklist: {} } as unknown as Session;

function setup(overrides: Partial<Session> = {}) {
  const props = {
    person: { ...person, ...overrides } as Session,
    onSectionChange: vi.fn(),
    onReadyChange: vi.fn(),
    onChecklistChange: vi.fn(),
  };
  render(<Journey {...props} />);
  return props;
}

const next = () => screen.getByRole('button', { name: 'Turn the page' });
const back = () => screen.getByRole('button', { name: 'Previous page' });
const bar = () => screen.getByRole('progressbar');

beforeEach(() => {
  window.localStorage.clear();
});

describe('Journey', () => {
  it('opens on The person with a page marker and no Previous page', () => {
    setup();
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('The person');
    expect(screen.queryByRole('button', { name: 'Previous page' })).toBeNull();
    // The page marker shows the short form; the long form is the progress bar's spoken text.
    expect(screen.getByText(`Page 1 of ${steps.length}`)).toBeInTheDocument();
    expect(bar()).toHaveAttribute('aria-valuemin', '1');
    expect(bar()).toHaveAttribute('aria-valuemax', String(steps.length));
    expect(bar()).toHaveAttribute('aria-valuenow', '1');
    expect(bar()).toHaveAttribute('aria-valuetext', `Page 1 of ${steps.length}: The person`);
  });

  it('moves between parts with Turn the page and Previous page, and keeps the progress in step', async () => {
    setup();
    await userEvent.click(next());
    expect(bar()).toHaveAttribute('aria-valuenow', '2');
    // The second page is the first check-off page; nothing from another part shows.
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(1);
    await userEvent.click(next());
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Announcement');
    await userEvent.click(back());
    expect(bar()).toHaveAttribute('aria-valuenow', '2');
    await userEvent.click(back());
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('The person');
  });

  it('moves focus to the step heading after a step change, not on load', async () => {
    setup();
    expect(screen.getByRole('heading', { level: 2 })).not.toHaveFocus();
    await userEvent.click(next());
    expect(screen.getByRole('heading', { level: 2 })).toHaveFocus();
  });

  it('has one page marker and one pair of page-turn buttons inside the Service wizard, and steps through it', async () => {
    window.localStorage.setItem(KEY, 'service:visitation');
    setup();
    expect(screen.getAllByRole('progressbar')).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Turn the page' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Previous page' })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Visitation');
    await userEvent.click(next());
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Funeral');
    expect(bar().getAttribute('aria-valuetext')).toContain('Service: Funeral');
  });

  it('leaves the wizard at its ends: Back from its first step is the part before, Next from its last is the part after', async () => {
    const firstIndex = steps.findIndex((s) => s.key.startsWith('service:'));
    window.localStorage.setItem(KEY, steps[firstIndex].key);
    setup();
    await userEvent.click(back());
    expect(bar()).toHaveAttribute('aria-valuenow', String(firstIndex));
    expect(bar().getAttribute('aria-valuetext')).not.toContain('Service');
  });

  it('moves on to the next part from the last wizard step', async () => {
    const lastIndex = steps.map((s) => s.key.startsWith('service:')).lastIndexOf(true);
    window.localStorage.setItem(KEY, steps[lastIndex].key);
    setup();
    await userEvent.click(next());
    expect(bar()).toHaveAttribute('aria-valuenow', String(lastIndex + 2));
    expect(bar().getAttribute('aria-valuetext')).not.toContain('Service');
  });

  it('shows no links, Next chips or overview grid', async () => {
    setup();
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByText(/^Next: /)).toBeNull();
  });

  it('shows the part checklist items as a short Check off block on its last page, with the saved ticks', async () => {
    const lastService = steps.map((s) => s.key.startsWith('service:')).lastIndexOf(true);
    window.localStorage.setItem(KEY, steps[lastService].key);
    const props = setup({ checklist: { officiant: 'done' } } as Partial<Session>);
    const block = screen.getByRole('region', { name: 'Check off' });
    const officiant = within(block).getByRole('group', { name: screenCopy('cmsChecklist').items.officiant });
    expect(within(officiant).getByRole('button', { pressed: true })).toBeInTheDocument();
    const [first] = within(block).getAllByRole('button', { pressed: false });
    await userEvent.click(first);
    expect(props.onChecklistChange).toHaveBeenCalledWith(expect.any(String), 'done');
  });

  it('keeps the current step per person on this device, and opens on it next time', async () => {
    const { unmount } = render(<Journey person={person} onSectionChange={vi.fn()} onReadyChange={vi.fn()} onChecklistChange={vi.fn()} />);
    await userEvent.click(next());
    expect(window.localStorage.getItem(KEY)).toBe(steps[1].key);
    unmount();
    setup();
    expect(bar()).toHaveAttribute('aria-valuenow', '2');
  });

  it('replaces Turn the page on the last step with a calm close', async () => {
    window.localStorage.setItem(KEY, steps.at(-1)!.key);
    setup();
    expect(screen.queryByRole('button', { name: 'Turn the page' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Close the book for today' }));
    expect(screen.getByRole('status')).toHaveTextContent('Everything is saved');
  });
});

describe('Journey as a guide book', () => {
  it('draws one tick per part in the page marker, inking the parts behind the current one', async () => {
    const parts = new Set(steps.map((s) => (s.kind === 'section' ? s.section : s.key))).size;
    setup();
    const ticks = () => Array.from(bar().querySelectorAll('.jr-tick'));
    expect(ticks()).toHaveLength(parts);
    expect(ticks().map((t) => t.getAttribute('data-state')).slice(0, 2)).toEqual(['current', 'todo']);
    await userEvent.click(next());
    await userEvent.click(next());
    expect(ticks().slice(0, 3).map((t) => t.getAttribute('data-state'))).toEqual(['done', 'done', 'current']);
  });

  it('puts a chapter label over the page title: part number and name on a wizard page, part of parts elsewhere', () => {
    const { unmount } = render(<Journey person={person} onSectionChange={vi.fn()} onReadyChange={vi.fn()} onChecklistChange={vi.fn()} />);
    expect(screen.getByText(/^Part 1 of \d+$/)).toBeInTheDocument();
    unmount();
    window.localStorage.setItem(KEY, 'service:visitation');
    setup();
    expect(screen.getByText(/^Part \d+ · Service$/)).toBeInTheDocument();
  });

  it('keeps the page turns as buttons with the arrows hidden from the accessible name', () => {
    window.localStorage.setItem(KEY, steps[1].key);
    setup();
    const turn = screen.getByRole('button', { name: 'Turn the page' });
    const previous = screen.getByRole('button', { name: 'Previous page' });
    expect(turn).toHaveClass('jr-turn-main');
    expect(previous.querySelector('[aria-hidden="true"]')).toHaveTextContent('←');
    expect(turn.querySelector('[aria-hidden="true"]')).toHaveTextContent('→');
    expect(screen.getByRole('group', { name: 'Turn the pages' })).toBeInTheDocument();
  });

  it('closes the book on the last page, with no arrow and no Turn the page', () => {
    window.localStorage.setItem(KEY, steps.at(-1)!.key);
    setup();
    const close = screen.getByRole('button', { name: 'Close the book for today' });
    expect(close.querySelector('[aria-hidden="true"]')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Turn the page' })).toBeNull();
  });

  it('lists the check-off items with tick boxes, not cards', () => {
    window.localStorage.setItem(KEY, 'check:right-away');
    setup();
    const list = screen.getByRole('list');
    expect(list).toHaveClass('jr-todo');
    expect(within(list).getAllByRole('button', { pressed: false }).length).toBeGreaterThan(0);
  });
});

describe('JourneyEmpty', () => {
  it('opens on the first step; an owner can start, a member has no create path (C11)', () => {
    const { unmount } = render(<JourneyEmpty canCreate holding={false} onCreate={vi.fn()} />);
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('The person');
    expect(bar()).toHaveAttribute('aria-valuenow', '1');
    expect(screen.getByRole('button', { name: /someone I've lost/i })).toBeInTheDocument();
    unmount();
    render(<JourneyEmpty canCreate={false} holding={false} onCreate={vi.fn()} />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

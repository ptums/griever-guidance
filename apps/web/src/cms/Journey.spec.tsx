import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { screenCopy } from '@griever/copy';
import type { Session } from '@griever/hooks';
import { CheckOffList, Journey, JourneyEmpty, JOURNEY_STORAGE_PREFIX } from './Journey';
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

const next = () => screen.getByRole('button', { name: 'Next' });
const back = () => screen.getByRole('button', { name: 'Back' });
const bar = () => screen.getByRole('progressbar');

beforeEach(() => {
  window.localStorage.clear();
});

describe('Journey', () => {
  it('opens on the Getting started starter screen with a progress bar and no Back', () => {
    setup();
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Getting started');
    expect(screen.getByText('Write their name and dates.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
    expect(screen.getByText('Part 1 of 5: Getting started')).toBeInTheDocument();
    expect(bar()).toHaveAttribute('aria-valuemin', '1');
    expect(bar()).toHaveAttribute('aria-valuemax', String(steps.length));
    expect(bar()).toHaveAttribute('aria-valuenow', '1');
    expect(bar()).toHaveAttribute('aria-valuetext', `Part 1 of 5: Getting started. Step 1 of ${steps.length}: Getting started.`);
  });

  it('moves between parts with Next and Back, and keeps the progress in step', async () => {
    setup();
    await userEvent.click(next());
    expect(bar()).toHaveAttribute('aria-valuenow', '2');
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('The person');
    // The next page is the first check-off page; nothing from another part shows.
    await userEvent.click(next());
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(1);
    // The next part opens with its own starter screen before its first page.
    await userEvent.click(next());
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Telling people');
    await userEvent.click(next());
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Announcement');
    await userEvent.click(back());
    expect(bar()).toHaveAttribute('aria-valuenow', '4');
    await userEvent.click(back());
    await userEvent.click(back());
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('The person');
  });


  it('shows the progress as five parts, with the part named under the bar', () => {
    setup();
    expect(screen.getByText('Part 1 of 5: Getting started')).toBeInTheDocument();
    expect(bar().querySelectorAll('.jr-part')).toHaveLength(5);
    expect(bar()).toHaveAttribute('aria-valuetext', expect.stringContaining('Step 1 of'));
  });

  it('opens all steps grouped by part, marks the current one, and jumps straight to a chosen step', async () => {
    setup();
    const toggle = screen.getByRole('button', { name: 'See all steps' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(toggle);
    const list = screen.getByRole('navigation', { name: 'All steps' });
    const current = list.querySelectorAll('[aria-current="step"]');
    expect(current).toHaveLength(1);
    expect(current[0]).toHaveTextContent('What to expect');
    await userEvent.click(within(list).getByRole('button', { name: 'Announcement' }));
    expect(screen.queryByRole('navigation', { name: 'All steps' })).toBeNull();
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Announcement');
    expect(screen.getByRole('heading', { level: 2 })).toHaveFocus();
    expect(screen.getByText('Part 2 of 5: Telling people')).toBeInTheDocument();
  });

  it('marks saved work in the step list, so a returning person can see what is left at a glance', async () => {
    setup({ sectionStatus: { announcement: 'ready' }, checklist: { pronouncement: 'done' } } as Partial<Session>);
    await userEvent.click(screen.getByRole('button', { name: 'See all steps' }));
    const list = screen.getByRole('navigation', { name: 'All steps' });
    expect(within(list).getByRole('button', { name: 'Announcement Done' })).toBeInTheDocument();
    expect(within(list).getByRole('button', { name: /Right away.*Started$/ })).toBeInTheDocument();
    // The current step shows You are here, never a mark; an untouched step shows nothing.
    expect(within(list).getByRole('button', { name: 'What to expect You are here' })).toBeInTheDocument();
    expect(within(list).getByRole('button', { name: 'The person Done' })).toBeInTheDocument();
    expect(within(list).getByRole('button', { name: 'Thank-yous' })).toBeInTheDocument();
  });

  it('shows the parts behind you as position, never as done', () => {
    window.localStorage.setItem(KEY, steps.at(-1)!.key);
    setup();
    expect(bar().querySelectorAll('[data-state="behind"]')).toHaveLength(4);
    expect(bar().querySelectorAll('[data-state="done"]')).toHaveLength(0);
  });

  it('gives permission to stop on every page: the saved note is always there', () => {
    setup();
    expect(screen.getByText('Everything is saved as you type. You can stop at any time, and this page keeps your place.')).toBeInTheDocument();
  });

  it('offers Skip for now only on a page that asks for writing, where it moves on like Next', async () => {
    setup();
    // A starter screen asks for nothing: a second button that does the same as Next is one choice too many.
    expect(screen.queryByRole('button', { name: 'Skip for now' })).toBeNull();
    await userEvent.click(next());
    await userEvent.click(screen.getByRole('button', { name: 'Skip for now' }));
    expect(bar()).toHaveAttribute('aria-valuenow', '3');
    // A check-off page: ticks are optional by nature, so again only Next.
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Check off');
    expect(screen.queryByRole('button', { name: 'Skip for now' })).toBeNull();
  });

  it('moves focus to the step heading after a step change, not on load', async () => {
    setup();
    expect(screen.getByRole('heading', { level: 2 })).not.toHaveFocus();
    await userEvent.click(next());
    expect(screen.getByRole('heading', { level: 2 })).toHaveFocus();
  });

  it('has one progress bar and one Back/Next set inside the Service wizard, and steps through it', async () => {
    window.localStorage.setItem(KEY, 'service:visitation');
    setup();
    expect(screen.getAllByRole('progressbar')).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Next' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Back' })).toHaveLength(1);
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

  it('opens the complete screen from Done for today on the last step, and comes back from it', async () => {
    window.localStorage.setItem(KEY, steps.at(-1)!.key);
    setup();
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Skip for now' })).toBeNull();
    const lastHeading = screen.getByRole('heading', { level: 2 }).textContent;
    await userEvent.click(screen.getByRole('button', { name: 'Done for today' }));
    const heading = screen.getByRole('heading', { level: 2, name: 'Your planning journey is complete' });
    expect(heading).toHaveFocus();
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(1);
    expect(screen.getByText(/You went through every step\. Everything is saved\./)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Done for today' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Back to the last step' }));
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(lastHeading ?? '');
    expect(screen.getByRole('button', { name: 'Done for today' })).toBeInTheDocument();
  });
});

describe('CheckOffList tips and links', () => {
  const items = ['flowers-programs-music', 'guest-book', 'thank-you-notes'] as const;
  const labels = screenCopy('cmsChecklist').items;
  const GUEST_TIP = 'A plain notebook also works.';
  const FLOWERS_TIP = 'Flowers, printed programs and music help the service feel like your person.';
  const about = (id: (typeof items)[number]) => screen.getByRole('button', { name: `About: ${labels[id]}` });
  beforeEach(() => {
    render(<CheckOffList items={items} checklist={{}} onChange={vi.fn()} />);
  });

  it('keeps every tip closed until it is asked for', () => {
    expect(screen.getByText(GUEST_TIP, { exact: false })).not.toBeVisible();
    expect(about('guest-book')).toHaveAttribute('aria-expanded', 'false');
  });

  it('pins a tip from its About button, one at a time, and Escape puts it away', async () => {
    await userEvent.click(about('guest-book'));
    expect(about('guest-book')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(GUEST_TIP, { exact: false })).toBeVisible();
    await userEvent.click(about('flowers-programs-music'));
    expect(screen.getByText(FLOWERS_TIP)).toBeVisible();
    expect(screen.getByText(GUEST_TIP, { exact: false })).not.toBeVisible();
    await userEvent.keyboard('{Escape}');
    expect(screen.getByText(FLOWERS_TIP)).not.toBeVisible();
    expect(about('flowers-programs-music')).toHaveAttribute('aria-expanded', 'false');
  });

  it('closes a pinned tip when its About button is pressed again', async () => {
    await userEvent.click(about('guest-book'));
    await userEvent.click(about('guest-book'));
    expect(screen.getByText(GUEST_TIP, { exact: false })).not.toBeVisible();
  });

  it('peeks at a tip under a mouse, and never under a finger', async () => {
    const label = screen.getByText(labels['guest-book']);
    await userEvent.pointer([{ keys: '[TouchA>]', target: label }, { keys: '[/TouchA]' }]);
    expect(screen.getByText(GUEST_TIP, { exact: false })).not.toBeVisible();
    await userEvent.hover(label);
    expect(screen.getByText(GUEST_TIP, { exact: false })).toBeVisible();
    expect(about('guest-book')).toHaveAttribute('aria-expanded', 'false');
    await userEvent.unhover(label);
    expect(screen.getByText(GUEST_TIP, { exact: false })).not.toBeVisible();
  });

  it('links the flowers item and the thank-you notes item to the flower page, and no other item', () => {
    expect(screen.getByRole('link', { name: labels['flowers-programs-music'] })).toHaveAttribute('href', '/flower-arrangement');
    expect(screen.getByRole('link', { name: labels['thank-you-notes'] })).toHaveAttribute('href', '/flower-arrangement');
    expect(screen.getAllByRole('link')).toHaveLength(2);
  });

  it('keeps the tick working next to the tip', async () => {
    const guestBook = screen.getByRole('group', { name: labels['guest-book'] });
    expect(within(guestBook).getByRole('button', { name: 'Done' })).toHaveAttribute('aria-pressed', 'false');
  });
});

describe('JourneyEmpty', () => {
  it('opens on the first step; an owner can start, a member has no create path (C11)', () => {
    const { unmount } = render(<JourneyEmpty canCreate holding={false} onCreate={vi.fn()} />);
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Getting started');
    expect(bar()).toHaveAttribute('aria-valuenow', '1');
    expect(screen.getByRole('button', { name: /someone I've lost/i })).toBeInTheDocument();
    unmount();
    render(<JourneyEmpty canCreate={false} holding={false} onCreate={vi.fn()} />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

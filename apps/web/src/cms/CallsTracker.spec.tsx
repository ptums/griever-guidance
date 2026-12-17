import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { screenCopy } from '@griever/copy';
import type { Session } from '@griever/hooks';
import { readCalls, writeCalls, newRow, isTracked, TRACKED_ITEMS } from './callsStorage';
import { CheckOffList } from './Journey';

const labels = screenCopy('cmsChecklist').items;
const copy = screenCopy('journey');
const KEY = 'gg.calls.v1.p1';
const ann = { id: 'p1', personName: 'Ann Lee', dateOfPassing: 'June 7, 2025', checklist: {} } as unknown as Session;

function show(items: readonly Parameters<typeof isTracked>[0][], person: Session | undefined = ann) {
  return render(<CheckOffList items={items} checklist={{}} onChange={vi.fn()} person={person} />);
}
const opener = (name: string | RegExp = copy.trackOpen) => screen.getByRole('button', { name });
const saved = () => JSON.parse(window.localStorage.getItem(KEY) ?? '{}');

beforeEach(() => {
  window.localStorage.clear();
});

describe('callsStorage', () => {
  it('reads back what it wrote, per person', () => {
    writeCalls('p1', { 'notify-banks': [{ id: '1', name: 'First Bank', status: 'told' }] });
    expect(readCalls('p1')).toEqual({ 'notify-banks': [{ id: '1', name: 'First Bank', status: 'told' }] });
    expect(readCalls('p2')).toEqual({});
  });

  it('drops anything of the wrong shape and never throws', () => {
    window.localStorage.setItem(KEY, 'not json');
    expect(readCalls('p1')).toEqual({});
    window.localStorage.setItem(KEY, JSON.stringify({ 'notify-banks': [{ id: '1', name: 'Ok', status: 'done' }, { id: 2 }, 'x', { id: '3', name: 'Bad', status: 'paid' }], other: [] }));
    expect(readCalls('p1')).toEqual({ 'notify-banks': [{ id: '1', name: 'Ok', status: 'done' }] });
    window.localStorage.setItem(KEY, 'null');
    expect(readCalls('p1')).toEqual({});
  });

  it('gives a new row an id no other row has, also after a removal', () => {
    expect(newRow([])).toEqual({ id: '1', name: '', status: 'todo' });
    expect(newRow([{ id: '1', name: 'a', status: 'todo' }, { id: '3', name: 'b', status: 'todo' }]).id).toBe('4');
  });

  it('has words to ask for every tracked item', () => {
    for (const item of TRACKED_ITEMS) {
      expect(copy.trackAsk[item].length).toBeGreaterThan(0);
    }
    expect(Object.keys(copy.trackAsk).sort()).toEqual([...TRACKED_ITEMS].sort());
  });
});

describe('CallsTracker in the checklist', () => {
  it('is only on the items that mean several companies, and only with a person', () => {
    const { unmount } = show(['notify-banks', 'guest-book']);
    expect(screen.getAllByRole('button', { name: copy.trackOpen })).toHaveLength(1);
    unmount();
    render(<CheckOffList items={['notify-banks']} checklist={{}} onChange={vi.fn()} />);
    expect(screen.queryByRole('button', { name: copy.trackOpen })).toBeNull();
  });

  it('opens with words to say that carry the name and the date, and what to ask', async () => {
    show(['notify-banks']);
    expect(opener()).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(opener());
    expect(opener()).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Hello. I am calling for the family of Ann Lee, who died on June 7, 2025. What do you need from me?')).toBeVisible();
    expect(screen.getByText(copy.trackAsk['notify-banks'])).toBeVisible();
    expect(screen.getByText(copy.trackHint)).toBeVisible();
  });

  it('says "has died" when there is no complete date, and a kind stand-in when there is no name', async () => {
    show(['notify-banks'], { ...ann, personName: ' ', dateOfPassing: 'June' } as Session);
    await userEvent.click(opener());
    expect(screen.getByText('Hello. I am calling for the family of our loved one, who has died. What do you need from me?')).toBeVisible();
  });

  it('adds a name, keeps the focus while typing, and saves the name and its status', async () => {
    show(['notify-banks']);
    await userEvent.click(opener());
    await userEvent.click(screen.getByRole('button', { name: copy.trackAdd }));
    const name = screen.getByRole('textbox', { name: 'Name 1' });
    expect(name).toHaveFocus();
    await userEvent.type(name, 'First Bank');
    expect(name).toHaveFocus();
    expect(name).toHaveValue('First Bank');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Where it stands: First Bank' }), 'Waiting on them');
    expect(saved()).toEqual({ 'notify-banks': [{ id: '1', name: 'First Bank', status: 'waiting' }] });
  });

  it('shows the count on the button, and reads the list back after a reload', async () => {
    writeCalls('p1', {
      'notify-banks': [
        { id: '1', name: 'First Bank', status: 'done' },
        { id: '2', name: 'Card Co', status: 'todo' },
      ],
    });
    show(['notify-banks']);
    const button = opener('Your list: 1 of 2 done');
    await userEvent.click(button);
    expect(screen.getByRole('textbox', { name: 'Name 2' })).toHaveValue('Card Co');
    expect(within(screen.getByRole('group', { name: 'Card Co' })).getByRole('combobox')).toHaveValue('todo');
  });

  it('removes a name and moves the focus to Add a name', async () => {
    writeCalls('p1', { 'notify-banks': [{ id: '1', name: 'First Bank', status: 'told' }] });
    show(['notify-banks']);
    await userEvent.click(opener(/Your list/));
    await userEvent.click(screen.getByRole('button', { name: 'Remove First Bank' }));
    expect(screen.queryByRole('textbox', { name: 'Name 1' })).toBeNull();
    expect(screen.getByRole('button', { name: copy.trackAdd })).toHaveFocus();
    expect(saved()).toEqual({ 'notify-banks': [] });
  });

  it('keeps one tracker open at a time', async () => {
    show(['notify-banks', 'utilities-housing']);
    const [banks, utilities] = screen.getAllByRole('button', { name: copy.trackOpen });
    await userEvent.click(banks);
    await userEvent.click(utilities);
    expect(banks).toHaveAttribute('aria-expanded', 'false');
    expect(utilities).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(copy.trackAsk['utilities-housing'])).toBeVisible();
    expect(screen.getByText(copy.trackAsk['notify-banks'])).not.toBeVisible();
  });

  it('copies the letter with the name and the date, and says so', async () => {
    const user = userEvent.setup();
    show(['notify-banks']);
    await user.click(opener());
    await user.click(screen.getByRole('button', { name: copy.trackCopy }));
    expect(await screen.findByText(copy.trackCopied)).toBeVisible();
    expect(await navigator.clipboard.readText()).toContain('I am writing for the family of Ann Lee, who died on June 7, 2025.');
  });

  it('shows the letter to select when the copy fails', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(new Error('denied'));
    show(['notify-banks']);
    await user.click(opener());
    await user.click(screen.getByRole('button', { name: copy.trackCopy }));
    expect(await screen.findByText(copy.trackCopyFailed)).toBeVisible();
    expect((screen.getByRole('textbox', { name: copy.trackLetterLabel }) as HTMLTextAreaElement).value).toContain('Ann Lee');
  });

  it('keeps the tick for the item itself', () => {
    show(['notify-banks']);
    expect(screen.getByRole('group', { name: labels['notify-banks'] })).toBeInTheDocument();
  });
});

describe('Follow up on claims', () => {
  it('lists the insurance and pension names that are not done, with where each stands', () => {
    writeCalls('p1', {
      'life-insurance-claims': [
        { id: '1', name: 'Acme Life', status: 'waiting' },
        { id: '2', name: 'Old Mutual', status: 'done' },
        { id: '3', name: ' ', status: 'todo' },
      ],
      'pension-retirement': [{ id: '1', name: 'City Pension', status: 'todo' }],
      'notify-banks': [{ id: '1', name: 'First Bank', status: 'todo' }],
    });
    show(['follow-up-claims']);
    expect(screen.getByText('Still open on your list: Acme Life (Waiting on them), City Pension (Not told yet).')).toBeVisible();
  });

  it('says nothing when no claim is open', () => {
    writeCalls('p1', { 'life-insurance-claims': [{ id: '1', name: 'Acme Life', status: 'done' }] });
    show(['follow-up-claims']);
    expect(screen.queryByText(/Still open on your list/)).toBeNull();
  });
});

describe('Death certificate counter', () => {
  const COPIES_KEY = 'gg.copies.v1.p1';
  const box = (kind: keyof typeof copy.copiesKinds) => screen.getByRole('spinbutton', { name: copy.copiesKinds[kind] });
  const total = () => screen.getByRole('status');

  it('is only under the death certificates item, closed, and never asks for fewer than the usual 8', async () => {
    show(['death-certificates', 'guest-book']);
    const button = screen.getByRole('button', { name: copy.copiesOpen });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(button);
    expect(screen.getByText(copy.copiesIntro)).toBeVisible();
    expect(total()).toHaveTextContent('Your count is 0. Ask the funeral home for 8 certified copies.');
  });

  it('adds the kinds up, keeps the focus while typing, saves, and shows the number on the button', async () => {
    show(['death-certificates']);
    await userEvent.click(screen.getByRole('button', { name: copy.copiesOpen }));
    await userEvent.type(box('banks'), '3');
    expect(box('banks')).toHaveFocus();
    await userEvent.type(box('agencies'), '2');
    expect(total()).toHaveTextContent('Your count is 5. Ask the funeral home for 8 certified copies.');
    await userEvent.type(box('other'), '12');
    expect(total()).toHaveTextContent('Your count is 17. Ask the funeral home for 17 certified copies.');
    expect(JSON.parse(window.localStorage.getItem(COPIES_KEY) ?? '{}')).toEqual({ banks: 3, agencies: 2, other: 12 });
    expect(screen.getByRole('button', { name: 'Copies to ask for: 17' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('starts banks and insurance from the tracker lists, until the family writes its own number', async () => {
    writeCalls('p1', {
      'notify-banks': [
        { id: '1', name: 'First Bank', status: 'todo' },
        { id: '2', name: 'Card Co', status: 'todo' },
      ],
      'life-insurance-claims': [{ id: '1', name: 'Acme Life', status: 'todo' }],
      'pension-retirement': [{ id: '1', name: 'City Pension', status: 'todo' }],
    });
    show(['death-certificates']);
    await userEvent.click(screen.getByRole('button', { name: copy.copiesOpen }));
    expect(box('banks')).toHaveValue(2);
    expect(box('insurance')).toHaveValue(1);
    expect(box('other')).toHaveValue(null);
    await userEvent.clear(box('banks'));
    expect(box('banks')).toHaveValue(null);
    expect(total()).toHaveTextContent('Your count is 1.');
  });

  it('reads a saved count back, and drops a saved value that is not a sane number', async () => {
    window.localStorage.setItem(COPIES_KEY, JSON.stringify({ banks: 4, insurance: 'many', agencies: -3, other: 500, extra: 9 }));
    show(['death-certificates']);
    await userEvent.click(screen.getByRole('button', { name: 'Copies to ask for: 103' }));
    expect(box('banks')).toHaveValue(4);
    expect(box('insurance')).toHaveValue(null);
    expect(box('agencies')).toHaveValue(null);
    expect(box('other')).toHaveValue(99);
    window.localStorage.setItem(COPIES_KEY, 'not json');
    expect(() => show(['death-certificates'])).not.toThrow();
  });

  it('closes when a tracker in the same list opens', async () => {
    show(['death-certificates', 'notify-banks']);
    const counter = screen.getByRole('button', { name: copy.copiesOpen });
    await userEvent.click(counter);
    await userEvent.click(screen.getByRole('button', { name: copy.trackOpen }));
    expect(counter).toHaveAttribute('aria-expanded', 'false');
  });
});

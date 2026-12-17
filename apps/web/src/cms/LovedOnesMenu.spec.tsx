import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LovedOnesMenu } from './LovedOnesMenu';

const people = [
  { id: 'a', name: 'Ann Lee' },
  { id: 'b', name: 'Ben Ray' },
];

function setup(onAdd: (() => void) | null = vi.fn()) {
  const onOpenPerson = vi.fn();
  render(
    <div>
      <p>Outside</p>
      <LovedOnesMenu people={people} onOpenPerson={onOpenPerson} onAdd={onAdd} />
    </div>,
  );
  return { onOpenPerson, onAdd };
}

const trigger = () => screen.getByRole('button', { name: 'Loved ones' });

describe('LovedOnesMenu', () => {
  it('is closed at first, and opens with aria-expanded', async () => {
    setup();
    expect(trigger()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('list')).toBeNull();
    await userEvent.click(trigger());
    expect(trigger()).toHaveAttribute('aria-expanded', 'true');
    expect(trigger()).toHaveAttribute('aria-controls', screen.getByRole('group', { name: 'Your loved ones' }).id);
  });

  it('lists the people, then a rule, then "Add loved one +"', async () => {
    setup();
    await userEvent.click(trigger());
    const items = within(screen.getByRole('list')).getAllByRole('button');
    expect(items.map((b) => b.textContent)).toEqual(['Ann Lee', 'Ben Ray']);
    const add = screen.getByRole('button', { name: 'Add loved one +' });
    const rule = screen.getByRole('separator');
    expect(rule.compareDocumentPosition(add) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('list').compareDocumentPosition(rule) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('opens a person and closes', async () => {
    const { onOpenPerson } = setup();
    await userEvent.click(trigger());
    await userEvent.click(screen.getByRole('button', { name: 'Ben Ray' }));
    expect(onOpenPerson).toHaveBeenCalledWith('b');
    expect(trigger()).toHaveAttribute('aria-expanded', 'false');
  });

  it('starts the add flow from "Add loved one +"', async () => {
    const { onAdd } = setup();
    await userEvent.click(trigger());
    await userEvent.click(screen.getByRole('button', { name: 'Add loved one +' }));
    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(trigger()).toHaveAttribute('aria-expanded', 'false');
  });

  it('closes on Escape and returns focus to the button', async () => {
    setup();
    await userEvent.click(trigger());
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Ann Lee' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(trigger()).toHaveAttribute('aria-expanded', 'false');
    expect(trigger()).toHaveFocus();
  });

  it('closes on a click outside', async () => {
    setup();
    await userEvent.click(trigger());
    await userEvent.click(screen.getByText('Outside'));
    expect(trigger()).toHaveAttribute('aria-expanded', 'false');
  });

  it('leaves out the add item when adding is not allowed', async () => {
    setup(null);
    await userEvent.click(trigger());
    expect(screen.queryByRole('button', { name: 'Add loved one +' })).toBeNull();
  });
});

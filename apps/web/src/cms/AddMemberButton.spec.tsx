import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppHeader } from './AppHeader';

const TIP = 'Adding a contributor is part of a paid plan.';
const journey = () => ({ onHome: vi.fn(), onAccount: vi.fn() });
const button = () => screen.getByRole('button', { name: 'Add contributor' });

describe('AppHeader in journey mode', () => {
  it('shows the Account control with an icon, and opens the account page', async () => {
    const props = journey();
    render(<AppHeader journey={props} />);
    const account = screen.getByRole('button', { name: 'Account' });
    expect(account.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    await userEvent.click(account);
    expect(props.onAccount).toHaveBeenCalledTimes(1);
  });

  it('puts Add contributor just before Account, at the far right of the header row', () => {
    render(<AppHeader journey={journey()} />);
    const buttons = screen.getAllByRole('button').map((b) => b.textContent);
    expect(buttons.slice(-2)).toEqual(['Add contributor', 'Account']);
  });

  it('is aria-disabled, not disabled, so it can take focus', () => {
    render(<AppHeader journey={journey()} />);
    expect(button()).toHaveAttribute('aria-disabled', 'true');
    expect(button()).not.toBeDisabled();
    expect(button()).toHaveClass('gg-btn-plain');
    expect(button()).not.toHaveClass('gg-btn-secondary');
  });

  it('keeps the tooltip hidden until hover, and ties it with aria-describedby', async () => {
    render(<AppHeader journey={journey()} />);
    expect(screen.queryByRole('tooltip')).toBeNull();
    await userEvent.hover(button());
    const tip = screen.getByRole('tooltip');
    expect(tip).toHaveTextContent(TIP);
    expect(button()).toHaveAttribute('aria-describedby', tip.id);
    await userEvent.unhover(button());
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('shows the tooltip on keyboard focus, and Escape hides it', async () => {
    render(<AppHeader journey={journey()} />);
    await userEvent.tab(); // the wordmark button
    await userEvent.tab();
    expect(button()).toHaveFocus();
    expect(screen.getByRole('tooltip')).toHaveTextContent(TIP);
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(button()).toHaveFocus();
  });

  it('does nothing when pressed', async () => {
    const props = journey();
    render(<AppHeader journey={props} />);
    await userEvent.click(button());
    await userEvent.keyboard('{Enter}');
    expect(props.onAccount).not.toHaveBeenCalled();
    expect(props.onHome).not.toHaveBeenCalled();
  });

  it('wears the same link style as Account', () => {
    render(<AppHeader journey={journey()} />);
    expect(button().className).toContain('gg-btn-plain');
    expect(screen.getByRole('button', { name: 'Account' }).className).toContain('gg-btn-plain');
  });

  it('shows the Loved ones menu button first in the group when menu data is given', () => {
    render(<AppHeader journey={{ ...journey(), lovedOnes: { people: [], onOpenPerson: vi.fn(), onAdd: vi.fn() } }} />);
    const buttons = screen.getAllByRole('button').map((b) => b.textContent);
    expect(buttons.slice(-3)).toEqual(['Loved ones', 'Add contributor', 'Account']);
  });

  it('shows neither control without journey mode', () => {
    render(<AppHeader />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

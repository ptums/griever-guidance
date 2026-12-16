import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppHeader } from './AppHeader';
import type { JourneyHeader } from './AppHeader';

function stubWidth(desktop: boolean) {
  vi.stubGlobal('matchMedia', () => ({
    matches: desktop,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

function journey(over: Partial<JourneyHeader> = {}): JourneyHeader {
  return {
    onHome: vi.fn(),
    onAccount: vi.fn(),
    lovedOnes: { people: [{ id: 'p1', name: 'Ann' }], onOpenPerson: vi.fn(), onAdd: vi.fn() },
    ...over,
  };
}

describe('AppHeader mobile menu', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('on a phone shows only the Menu button, collapsed', () => {
    stubWidth(false);
    render(<AppHeader journey={journey()} />);
    const menu = screen.getByRole('button', { name: 'Menu' });
    expect(menu).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: 'Loved ones' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Account' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add contributor' })).toBeNull();
  });

  it('on a wide screen keeps the three controls in the row and has no Menu', () => {
    stubWidth(true);
    render(<AppHeader journey={journey()} />);
    expect(screen.queryByRole('button', { name: 'Menu' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Loved ones' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add contributor' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Account' })).toBeInTheDocument();
  });

  it('opens with people, Add loved one +, Add contributor with its note, and Account', async () => {
    stubWidth(false);
    render(<AppHeader journey={journey()} />);
    const menu = screen.getByRole('button', { name: 'Menu' });
    await userEvent.click(menu);
    expect(menu).toHaveAttribute('aria-expanded', 'true');
    expect(menu).toHaveAttribute('aria-controls', screen.getByRole('group', { name: 'Site menu' }).id);
    expect(screen.getByRole('button', { name: 'Ann' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add loved one +' })).toBeInTheDocument();
    const contributor = screen.getByRole('button', { name: 'Add contributor' });
    expect(contributor).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByText('Adding a contributor is part of a paid plan.')).toBeVisible();
    expect(contributor).toHaveAccessibleDescription('Adding a contributor is part of a paid plan.');
    expect(screen.getByRole('button', { name: 'Account' })).toBeInTheDocument();
  });

  it('hides Add loved one + when adding is not allowed', async () => {
    stubWidth(false);
    const props = journey();
    render(<AppHeader journey={{ ...props, lovedOnes: { people: [{ id: 'p1', name: 'Ann' }], onOpenPerson: vi.fn(), onAdd: null } }} />);
    await userEvent.click(screen.getByRole('button', { name: 'Menu' }));
    expect(screen.queryByRole('button', { name: 'Add loved one +' })).toBeNull();
  });

  it('Escape closes the menu and returns focus to the Menu button', async () => {
    stubWidth(false);
    render(<AppHeader journey={journey()} />);
    const menu = screen.getByRole('button', { name: 'Menu' });
    await userEvent.click(menu);
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Ann' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('group', { name: 'Site menu' })).toBeNull();
    expect(menu).toHaveFocus();
    expect(menu).toHaveAttribute('aria-expanded', 'false');
  });

  it('closes on a click outside', async () => {
    stubWidth(false);
    render(<AppHeader journey={journey()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Menu' }));
    await userEvent.click(document.body);
    expect(screen.queryByRole('group', { name: 'Site menu' })).toBeNull();
  });

  it('choosing a person opens them and closes the menu', async () => {
    stubWidth(false);
    const props = journey();
    render(<AppHeader journey={props} />);
    await userEvent.click(screen.getByRole('button', { name: 'Menu' }));
    await userEvent.click(screen.getByRole('button', { name: 'Ann' }));
    expect(props.lovedOnes?.onOpenPerson).toHaveBeenCalledWith('p1');
    expect(screen.queryByRole('group', { name: 'Site menu' })).toBeNull();
  });

  it('choosing Account calls onAccount and closes the menu', async () => {
    stubWidth(false);
    const props = journey();
    render(<AppHeader journey={props} />);
    await userEvent.click(screen.getByRole('button', { name: 'Menu' }));
    await userEvent.click(screen.getByRole('button', { name: 'Account' }));
    expect(props.onAccount).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('group', { name: 'Site menu' })).toBeNull();
  });
});

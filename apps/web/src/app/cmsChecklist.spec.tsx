/**
 * #421, #1132: the checklist page ("What you'll need" in the side nav) and item detail wired into the
 * editor. Focus rules from the #417/#418 audits: opening an item focuses the shell h1 (titled with the
 * item), and Back returns to the page and the button that opened the item.
 */
import { screen, waitFor, within } from '@testing-library/react';
import { screenCopy } from '@griever/copy';
import { renderApp } from '../test/renderApp';
import userEvent from '@testing-library/user-event';

const mocks = vi.hoisted(() => ({ cms: true }));

vi.mock('../lib/cmsFlag', () => ({
  get CMS_ENABLED() {
    return mocks.cms;
  },
}));

import { App } from './app';

const ITEM = 'Get a legal pronouncement of death';
const NEXT = `Now: Right away (first 24 to 48 hours) On the checklist: ${ITEM}`;

function person(
  id: string,
  personName: string,
  checklist: Record<string, string> = {},
) {
  return {
    id,
    personName,
    dateOfPassing: '',
    senderName: 'Anna',
    obituaryUrl: '',
    createdAt: '2026-10-10T00:00:00.000Z',
    lastOpenedAt: '2026-10-10T00:00:00.000Z',
    drafts: {},
    draftsUpdatedAt: {},
    serviceReady: false,
    recipientsNotified: {},
    momentCompletedAt: {},
    remindersScheduled: [],
    checklist,
  };
}

function seed(checklist: Record<string, string> = {}) {
  window.localStorage.setItem(
    'gg.sessions.v1',
    JSON.stringify([person('s1', 'Margaret Hayes', checklist)]),
  );
}

async function openOverview() {
  renderApp(<App />);
  // With the editor on, loading lands on the most recent person's Overview (#448).
  await screen.findByRole('heading', { level: 1, name: 'Overview' });
}

/** Opens the Overview, then "What you'll need" from the side nav. */
async function openNeed(user: ReturnType<typeof userEvent.setup>) {
  await openOverview();
  await user.click(
    within(screen.getByRole('navigation', { name: /^Sections/ })).getByRole('link', { name: "We'll guide you, step by step" }),
  );
  await screen.findByRole('heading', { level: 1, name: "We'll guide you, step by step" });
  return within(screen.getByRole('main'));
}

function stored(): { checklist?: Record<string, string> } {
  return JSON.parse(window.localStorage.getItem('gg.sessions.v1') ?? '[]')[0];
}

function storedChecklist(id: string): Record<string, string> | undefined {
  const all: { id: string; checklist?: Record<string, string> }[] = JSON.parse(
    window.localStorage.getItem('gg.sessions.v1') ?? '[]',
  );
  return all.find((one) => one.id === id)?.checklist;
}

beforeEach(() => {
  mocks.cms = true;
  window.localStorage.clear();
  seed();
});

describe('checklist in the editor (#421)', () => {
  it('shows the checklist as a page in the main column: What you\'ll need is the h1, with no complementary landmark', async () => {
    const user = userEvent.setup();
    const page = await openNeed(user);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
    expect(page.getByRole('button', { name: ITEM })).toBeInTheDocument();
    expect(window.location.pathname).toMatch(/^\/people\/[^/]+\/need$/);
    // The subtitle comes after the h1 and before the intro line, with no other heading between (#1154).
    const h1 = screen.getByRole('heading', { level: 1 });
    const subtitle = screen.getByText(screenCopy('cmsChecklist').subtitle);
    const intro = screen.getByText(screenCopy('cmsChecklist').intro);
    expect(h1.compareDocumentPosition(subtitle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(subtitle.compareDocumentPosition(intro) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const headingsBetween = screen
      .getAllByRole('heading')
      .filter((h) => h.compareDocumentPosition(h1) & Node.DOCUMENT_POSITION_PRECEDING && subtitle.compareDocumentPosition(h) & Node.DOCUMENT_POSITION_PRECEDING);
    expect(headingsBetween).toEqual([]);
    expect(
      within(screen.getByRole('navigation', { name: /^Sections/ })).getByRole('link', { name: "We'll guide you, step by step" }),
    ).toHaveAttribute('aria-current', 'page');
  });

  it('opens an item from the page: the h1 takes focus, and Back returns to the page and the button', async () => {
    const user = userEvent.setup();
    const page = await openNeed(user);
    const opener = page.getByRole('button', { name: ITEM });
    await user.click(opener);
    const heading = await screen.findByRole('heading', { level: 1, name: ITEM });
    expect(heading).toHaveFocus();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByRole('heading', { level: 1, name: "We'll guide you, step by step" })).toBeInTheDocument();
    // Closing is a real Back now (#856), so focus lands once the router has committed the page.
    await waitFor(() => expect(screen.getByRole('button', { name: ITEM })).toHaveFocus());
  });

  it('Open Service on a service item closes the item and focuses the Service h1', async () => {
    const user = userEvent.setup();
    // The first phase is done, so "Within the first few days" is the open one.
    seed(
      Object.fromEntries(
        ['pronouncement', 'custody', 'find-wishes', 'tell-close-family', 'dependents-care', 'secure-home'].map(
          (id) => [id, 'done'],
        ),
      ),
    );
    const panel = await openNeed(user);
    await user.click(panel.getByRole('button', { name: /^Set a date, time, and place for the service/ }));
    await screen.findByRole('heading', { level: 1, name: /^Set a date, time, and place/ });
    await user.click(screen.getByRole('button', { name: 'Open Service' }));
    const focused1 = await screen.findByRole('heading', { level: 1, name: 'Service' });
    await waitFor(() => expect(focused1).toHaveFocus());
    expect(stored().checklist).not.toHaveProperty('set-service');
  });

  it('Open Obituary on an obituary item closes the item and focuses the Obituary h1', async () => {
    const user = userEvent.setup();
    seed(
      Object.fromEntries(
        [
          'pronouncement', 'custody', 'find-wishes', 'tell-close-family', 'dependents-care', 'secure-home',
          'burial-or-cremation', 'casket-or-urn', 'set-service', 'officiant', 'death-certificates', 'pallbearers',
          'viewing-clothing-photo', 'confirm-service-details',
        ].map((id) => [id, 'done']),
      ),
    );
    const panel = await openNeed(user);
    // Obituary is a separate checklist, so it is not open by default.
    await user.click(panel.getByRole('button', { name: 'Obituary checklist' }));
    await user.click(panel.getByRole('button', { name: /^Write the obituary/ }));
    await screen.findByRole('heading', { level: 1, name: /^Write the obituary/ });
    await user.click(screen.getByRole('button', { name: 'Open Obituary' }));
    const focused2 = await screen.findByRole('heading', { level: 1, name: 'Obituary' });
    await waitFor(() => expect(focused2).toHaveFocus());
  });

  it('opens the next item from the Overview, and Back returns to the Overview button', async () => {
    const user = userEvent.setup();
    await openOverview();
    await user.click(
      within(screen.getByRole('main')).getByRole('button', { name: NEXT }),
    );
    expect(
      await screen.findByRole('heading', { level: 1, name: ITEM }),
    ).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Back' }));
    await screen.findByRole('heading', { level: 1, name: 'Overview' });
    expect(
      within(screen.getByRole('main')).getByRole('button', { name: NEXT }),
    ).toHaveFocus();
  });

  it('has no phone sheet and no What you\'ll need button in the page or the header', async () => {
    await openOverview();
    expect(screen.queryByRole('button', { name: "We'll guide you, step by step" })).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.querySelector('[data-checklist-opener]')).toBeNull();
  });

  it('Done on the item saves it, shows the Overview with the h1 focused, and the Next button names the next item (#1071)', async () => {
    const user = userEvent.setup();
    await openOverview();
    await user.click(
      within(screen.getByRole('main')).getByRole('button', { name: NEXT }),
    );
    await screen.findByRole('heading', { level: 1, name: ITEM });
    await user.click(
      within(screen.getByRole('main')).getByRole('button', { name: 'Done' }),
    );
    const heading = await screen.findByRole('heading', { level: 1, name: 'Overview' });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(stored().checklist).toEqual({ pronouncement: 'done' });
    const next = within(screen.getByRole('main')).getByRole('button', {
      name: /On the checklist/,
    });
    expect(next).not.toHaveAccessibleName(NEXT);
  });

  it('un-marking Done keeps the item open (#1071)', async () => {
    const user = userEvent.setup();
    seed({ pronouncement: 'done' });
    const page = await openNeed(user);
    await user.click(page.getByRole('button', { name: ITEM }));
    await screen.findByRole('heading', { level: 1, name: ITEM });
    await user.click(within(screen.getByRole('main')).getByRole('button', { name: 'Done' }));
    expect(stored().checklist).not.toHaveProperty('pronouncement', 'done');
    expect(screen.getByRole('heading', { level: 1, name: ITEM })).toBeInTheDocument();
  });

  it('marks no item as current on the page, since the page and an open item are never shown together', async () => {
    const user = userEvent.setup();
    const page = await openNeed(user);
    expect(page.getByRole('button', { name: ITEM })).not.toHaveAttribute('aria-current');
  });

  it('saves a state set on the detail, and a section choice leaves the detail', async () => {
    const user = userEvent.setup();
    await openOverview();
    await user.click(
      within(screen.getByRole('main')).getByRole('button', { name: NEXT }),
    );
    await screen.findByRole('heading', { level: 1, name: ITEM });
    await user.click(
      within(screen.getByRole('main')).getByRole('button', { name: 'Done' }),
    );
    expect(stored().checklist).toEqual({ pronouncement: 'done' });
    await screen.findByRole('heading', { level: 1, name: 'Overview' });
    await user.click(screen.getByRole('link', { name: /^Service/ }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Service' }),
    ).toHaveFocus();
  });

  it('ticks an item on the page and it persists, without opening the detail', async () => {
    const user = userEvent.setup();
    const page = await openNeed(user);
    const group = page.getByRole('group', { name: ITEM });
    await user.click(within(group).getByRole('button', { name: 'Done' }));
    expect(stored().checklist).toEqual({ pronouncement: 'done' });
    expect(screen.getByRole('heading', { level: 1, name: "We'll guide you, step by step" })).toBeInTheDocument();
    expect(within(group).getByRole('button', { name: 'Done' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('has no sms: link with the panel and the detail open (C1)', async () => {
    const user = userEvent.setup();
    await openOverview();
    expect(document.querySelector('a[href^="sms:"]')).toBeNull();
    await user.click(
      within(screen.getByRole('main')).getByRole('button', { name: NEXT }),
    );
    await screen.findByRole('heading', { level: 1, name: ITEM });
    expect(document.querySelector('a[href^="sms:"]')).toBeNull();
  });

  it('keeps the checklist per person across a remount', async () => {
    window.localStorage.setItem(
      'gg.sessions.v1',
      JSON.stringify([
        {
          ...person('s1', 'Margaret Hayes'),
          lastOpenedAt: '2026-10-12T00:00:00.000Z',
        },
        person('s2', 'Harold Price'),
      ]),
    );
    const user = userEvent.setup();
    const view = renderApp(<App />);
    await screen.findByRole('heading', { level: 1, name: 'Overview' });
    await user.click(within(screen.getByRole('navigation', { name: /^Sections/ })).getByRole('link', { name: "We'll guide you, step by step" }));
    await screen.findByRole('heading', { level: 1, name: "We'll guide you, step by step" });
    const group = within(screen.getByRole('main')).getByRole('group', {
      name: ITEM,
    });
    await user.click(within(group).getByRole('button', { name: 'Done' }));
    expect(storedChecklist('s1')).toEqual({ pronouncement: 'done' });
    view.unmount();
    renderApp(<App />);
    // Loading lands on Margaret (just opened); "Change" returns to Home to pick Harold.
    await user.click(within(await screen.findByRole('navigation', { name: /^Sections/ })).getByRole('link', { name: "Who you've lost" }));
    await user.click(
      await screen.findByRole('button', { name: 'Harold Price' }),
    );
    await screen.findByRole('heading', { level: 1, name: 'Overview' });
    await user.click(within(screen.getByRole('navigation', { name: /^Sections/ })).getByRole('link', { name: "We'll guide you, step by step" }));
    await screen.findByRole('heading', { level: 1, name: "We'll guide you, step by step" });
    expect(storedChecklist('s2') ?? {}).toEqual({});
    const other = within(screen.getByRole('main')).getByRole('group', {
      name: ITEM,
    });
    expect(within(other).getByRole('button', { name: 'Done' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(storedChecklist('s1')).toEqual({ pronouncement: 'done' });
  });

  it('shows no panel with the editor off', async () => {
    mocks.cms = false;
    const user = userEvent.setup();
    renderApp(<App />);
    await user.click(
      await screen.findByRole('button', { name: 'Margaret Hayes' }),
    );
    await screen.findByRole('heading', {
      level: 1,
      name: 'One thing at a time.',
    });
    expect(
      screen.queryByRole('complementary', { name: "We'll guide you, step by step" }),
    ).not.toBeInTheDocument();
  });
});

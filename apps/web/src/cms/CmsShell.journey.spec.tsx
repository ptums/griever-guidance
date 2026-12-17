import { render, screen } from '@testing-library/react';
import type { Session } from '@griever/hooks';
import { CmsShell } from './CmsShell';
import { Journey } from './Journey';

vi.mock('../lib/journeyFlag', () => ({ JOURNEY_ENABLED: true }));

const person = { id: 'p1', personName: 'Ann', checklist: {} } as unknown as Session;

function setup() {
  window.localStorage.clear();
  render(
    <CmsShell
      title="Planning for Ann"
      personName="Ann"
      section="overview"
      onSelect={vi.fn()}
      onPeople={vi.fn()}
      onAccount={vi.fn()}
      lovedOnes={{ people: [{ id: 'p1', name: 'Ann' }], onOpenPerson: vi.fn(), onAdd: vi.fn() }}
    >
      <Journey person={person} onSectionChange={vi.fn()} onReadyChange={vi.fn()} onChecklistChange={vi.fn()} />
    </CmsShell>,
  );
}

describe('CmsShell in journey mode', () => {
  it('has one h1, "Planning for Ann", and the step title as an h2 with no skipped level', () => {
    setup();
    const h1 = screen.getAllByRole('heading', { level: 1 });
    expect(h1).toHaveLength(1);
    expect(h1[0]).toHaveTextContent('Planning for Ann');
    const h2 = screen.getByRole('heading', { level: 2 });
    expect(h2).toHaveTextContent('Getting started');
    expect(h2).toHaveAttribute('data-journey-heading');
    expect(h2).toHaveAttribute('tabindex', '-1');
    const levels = screen.getAllByRole('heading').map((h) => Number(h.tagName.slice(1)));
    levels.forEach((level, i) => {
      expect(level - (levels[i - 1] ?? 0)).toBeLessThanOrEqual(1);
    });
  });

  it('puts the progress bar above the h1, and the step text below the bar in the hint style', () => {
    setup();
    const bar = screen.getByRole('progressbar');
    const h1 = screen.getByRole('heading', { level: 1 });
    const text = screen.getByText('Part 1 of 5: Getting started');
    expect(bar.compareDocumentPosition(h1) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(bar.compareDocumentPosition(text) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(text).toHaveClass('gg-hint');
    expect(text.compareDocumentPosition(h1) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('leaves out the "Saved in this browser" line', () => {
    setup();
    expect(screen.queryByText(/Saved in this browser/)).toBeNull();
  });

  it('shows Loved ones, Add contributor and Account in the header', () => {
    setup();
    expect(screen.getByRole('button', { name: 'Loved ones' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add contributor' })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByRole('button', { name: 'Add member' })).toBeNull();
  });

  it('keeps the page mounted while the title changes, so a name being typed never steals focus', () => {
    const props = { personName: 'Ann', onSelect: vi.fn(), onPeople: vi.fn(), onAccount: vi.fn() };
    const { rerender } = render(
      <CmsShell {...props} section="overview" title="Planning"><h2>Body</h2></CmsShell>,
    );
    const first = screen.getByRole('heading', { name: 'Body' }).parentElement;
    rerender(<CmsShell {...props} section="overview" title="Planning for A"><h2>Body</h2></CmsShell>);
    const second = screen.getByRole('heading', { name: 'Body' }).parentElement;
    expect(second).toBe(first);
  });
});

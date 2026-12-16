import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen, within } from '@testing-library/react';
import { findHardCodedCopy } from '@griever/copy';
import { CmsShell } from './CmsShell';

function shell(props: { title?: string } = {}) {
  return (
    <CmsShell
      personName="Margaret Hale"
      section="service"
      onSelect={vi.fn()}
      onPeople={vi.fn()}
      onAccount={vi.fn()}
      title={props.title}
    >
      <h2>Details</h2>
    </CmsShell>
  );
}

describe('CmsShell two columns (#1132)', () => {
  it('has the nav and the main column, and no complementary landmark or third column', () => {
    render(shell());
    expect(screen.getByRole('navigation', { name: 'Sections for Margaret Hale' })).toBeInTheDocument();
    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('has no What you\'ll need button in the header or beside the h1, and no title row', () => {
    render(shell());
    expect(within(screen.getByRole('banner')).queryByRole('button')).not.toBeInTheDocument();
    expect(within(screen.getByRole('main')).queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByTestId('title-row')).not.toBeInTheDocument();
    expect(document.querySelector('[data-checklist-opener]')).toBeNull();
  });

  it('keeps the h1 directly in main', () => {
    render(shell());
    const h1 = screen.getByRole('heading', { level: 1 });
    expect(h1).toHaveTextContent('Service');
    expect(h1.parentElement?.tagName).toBe('MAIN');
  });

  it('lists What you\'ll need in the nav, right after Who you\'ve lost', () => {
    render(shell());
    const nav = screen.getByRole('navigation');
    const names = within(nav).getAllByRole('listitem').map((item) => item.textContent ?? '');
    const people = names.findIndex((text) => text.startsWith("Who you've lost"));
    expect(people).toBeGreaterThan(-1);
    expect(names[people + 1]).toMatch(/^We'll guide you, step by step/);
  });

  it('has no code for the old panel, its sheet or its saved choice', () => {
    const source = readFileSync(join(import.meta.dirname, 'CmsShell.tsx'), 'utf8');
    expect(source).not.toContain('cmsChecklistPanel');
    expect(source).not.toContain('<aside');
    expect(source).not.toContain('Sheet');
  });

  it('puts empty live regions in one wrapper so they add no gap, and keeps them rendered (#1069)', () => {
    render(
      <CmsShell
        personName="Margaret Hale"
        section="service"
        onSelect={vi.fn()}
        onPeople={vi.fn()}
        onAccount={vi.fn()}
        notice={
          <>
            <div role="status" aria-live="polite" data-testid="live-a" />
            <div role="status" aria-live="polite" data-testid="live-b" />
            <div aria-hidden="true" data-testid="live-c" />
          </>
        }
      >
        <h2>Details</h2>
      </CmsShell>,
    );
    const main = screen.getByRole('main');
    const slot = screen.getByTestId('notice-slot');
    expect(slot.parentElement).toBe(main);
    expect(slot).toHaveClass('-mb-4'); // cancels the one gap after the wrapper
    for (const id of ['live-a', 'live-b', 'live-c']) {
      const region = screen.getByTestId(id);
      expect(region.parentElement).toBe(slot); // not a gap-taking child of main
      expect(region).toBeEmptyDOMElement();
      expect(region).toBeInTheDocument();
      expect(region).not.toHaveAttribute('hidden');
      expect(region.className).not.toContain('hidden');
    }
    expect(main).toHaveClass('gap-4');
  });

  it('wraps the section content in a keyed gg-enter div that remounts on section change', () => {
    const props = { personName: 'Margaret Hale', onSelect: vi.fn(), onPeople: vi.fn(), onAccount: vi.fn() };
    const { rerender } = render(
      <CmsShell {...props} section="service"><h2>Details</h2></CmsShell>,
    );
    const first = screen.getByRole('heading', { name: 'Details' }).parentElement as HTMLElement;
    expect(first).toHaveClass('gg-enter');
    rerender(<CmsShell {...props} section="service" title="Other"><h2>Details</h2></CmsShell>);
    const second = screen.getByRole('heading', { name: 'Details' }).parentElement as HTMLElement;
    expect(second).toHaveClass('gg-enter');
    expect(second).not.toBe(first);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('title replaces the single h1 text', () => {
    render(shell({ title: 'Pronouncement' }));
    const h1 = screen.getAllByRole('heading', { level: 1 });
    expect(h1).toHaveLength(1);
    expect(h1[0]).toHaveTextContent('Pronouncement');
  });

  it('holds no hard-coded copy', () => {
    const source = readFileSync(join(import.meta.dirname, 'CmsShell.tsx'), 'utf8');
    expect(findHardCodedCopy(source, 'cmsChecklist')).toEqual([]);
  });
});

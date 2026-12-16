import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { findHardCodedCopy, screenCopy } from '@griever/copy';
import { ObituaryReview } from './ObituaryReview';

type Patch = { obituaryText?: string; obituaryMemorial?: string };

const DRAFT = 'Ann Lee, 86, of [CITY], [STATE], passed away on June 1, 2026.';
const prefill = screenCopy('obituaryDraft').memorial;

function setup(initial: { text?: string; memorial?: string; ready?: boolean } = {}, actions?: React.ReactNode) {
  const patches: Patch[] = [];
  const onReadyChange = vi.fn();
  function Harness() {
    const [text, setText] = useState<string | undefined>(initial.text);
    const [memorial, setMemorial] = useState(initial.memorial ?? '');
    return (
      <ObituaryReview
        draft={DRAFT}
        text={text}
        memorial={memorial}
        ready={initial.ready ?? false}
        onChange={(patch) => {
          patches.push(patch);
          if ('obituaryText' in patch) {
            setText(patch.obituaryText);
          }
          if (patch.obituaryMemorial !== undefined) {
            setMemorial(patch.obituaryMemorial);
          }
        }}
        onReadyChange={onReadyChange}
        actions={actions}
      />
    );
  }
  render(<Harness />);
  return { patches, onReadyChange };
}

const text = () => screen.getByLabelText('Obituary') as HTMLTextAreaElement;
const memorialSwitch = () => screen.getByRole('switch', { name: 'Add Memorial' });
const toggle = () => screen.getByRole('button', { name: "I'm comfortable sharing this" });

describe('ObituaryReview', () => {
  it('shows a short intro and the full draft, with the text, memorial and the ready toggle in order', () => {
    setup();
    expect(screen.getByText(screenCopy('cmsObituary').reviewIntro)).toBeInTheDocument();
    expect(text().value).toBe(DRAFT);
    const order = [text(), memorialSwitch(), toggle()];
    for (let i = 0; i < order.length - 1; i += 1) {
      expect(order[i].compareDocumentPosition(order[i + 1]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it('shows the family text instead of the draft, with the reset button', () => {
    setup({ text: 'Our words.' });
    expect(text().value).toBe('Our words.');
    expect(screen.getByRole('button', { name: 'Use the details' })).toBeInTheDocument();
  });

  it('edits send obituaryText, and Use the details sends undefined, restores the draft and focuses the text', async () => {
    const { patches } = setup();
    expect(screen.queryByRole('button', { name: 'Use the details' })).toBeNull();
    await userEvent.type(text(), '!');
    expect(patches.at(-1)).toEqual({ obituaryText: `${DRAFT}!` });
    expect(screen.getByText(/You changed the obituary/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Use the details' }));
    expect(patches.at(-1)).toEqual({ obituaryText: undefined });
    expect(text().value).toBe(DRAFT);
    expect(text()).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Use the details' })).toBeNull();
  });

  it('Use the details shows a calm status, and Undo outside it restores the edited text and focuses the text', async () => {
    const { patches } = setup({ text: 'Our words.' });
    await userEvent.click(screen.getByRole('button', { name: 'Use the details' }));
    expect(text()).toHaveFocus();
    const status = screen.getByText('The obituary text now uses the details.');
    expect(status).toHaveAttribute('role', 'status');
    const undo = screen.getByRole('button', { name: 'Undo' });
    expect(status).not.toContainElement(undo);
    await userEvent.click(undo);
    expect(patches.at(-1)).toEqual({ obituaryText: 'Our words.' });
    expect(text().value).toBe('Our words.');
    expect(text()).toHaveFocus();
    expect(screen.queryByText('The obituary text now uses the details.')).toBeNull();
  });

  it('memorial on saves the template and focuses the box; off clears it; Undo restores it', async () => {
    const { patches } = setup();
    expect(screen.queryByLabelText('Memorial')).toBeNull();
    await userEvent.click(memorialSwitch());
    expect(patches.at(-1)).toEqual({ obituaryMemorial: prefill });
    expect(screen.getByLabelText('Memorial')).toHaveFocus();
    await userEvent.type(screen.getByLabelText('Memorial'), ' Thanks.');
    const typed = `${prefill} Thanks.`;
    expect(patches.at(-1)).toEqual({ obituaryMemorial: typed });
    await userEvent.click(memorialSwitch());
    expect(patches.at(-1)).toEqual({ obituaryMemorial: '' });
    expect(screen.queryByLabelText('Memorial')).toBeNull();
    expect(memorialSwitch()).toHaveFocus();
    const removed = screen.getByText('Memorial removed.');
    expect(removed).toHaveAttribute('role', 'status');
    const undo = screen.getByRole('button', { name: 'Undo' });
    expect(removed).not.toContainElement(undo);
    await userEvent.click(undo);
    expect(patches.at(-1)).toEqual({ obituaryMemorial: typed });
    expect(screen.getByLabelText('Memorial')).toHaveValue(typed);
  });

  it('marks ready with blanks left in the draft and the memorial, with no placeholder message', async () => {
    const { onReadyChange } = setup({ memorial: 'Gifts to [CHARITIES/ORGANIZATIONS].' });
    expect(toggle()).not.toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByText(/placeholder text is still/)).toBeNull();
    await userEvent.click(toggle());
    expect(onReadyChange).toHaveBeenCalledWith(true);
  });

  it('keeps its headings at level 3 or below, and shows the actions slot below the text', () => {
    setup({}, <button type="button">Slot action</button>);
    for (const h of screen.getAllByRole('heading')) {
      expect(h.tagName).not.toMatch(/^H[12]$/);
    }
    const slot = screen.getByRole('button', { name: 'Slot action' });
    expect(text().compareDocumentPosition(slot) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(slot.compareDocumentPosition(memorialSwitch()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('repeats the text and the memorial as plain paragraphs for printing', () => {
    setup({ text: 'Ann passed away.\n\nShe loved gardens.', memorial: 'Gifts to the library.' });
    const print = screen.getByTestId('obituary-print');
    expect(print).toHaveClass('gg-print-only');
    expect(print.textContent).toContain('Ann passed away.');
    expect(print.textContent).toContain('She loved gardens.');
    expect(print.textContent).toContain('Gifts to the library.');
  });

  it('leaves the memorial out of the print copy when it is off', () => {
    setup({ text: 'Ann passed away.' });
    expect(screen.getByTestId('obituary-print').querySelectorAll('p')).toHaveLength(1);
  });

  it('holds no hard-coded copy', () => {
    const source = readFileSync(join(import.meta.dirname, 'ObituaryReview.tsx'), 'utf8');
    expect(findHardCodedCopy(source, 'cmsObituary')).toEqual([]);
  });

  describe('text area height', () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('sets its height from the content, with at least ten rows', () => {
      vi.spyOn(HTMLTextAreaElement.prototype, 'scrollHeight', 'get').mockReturnValue(420);
      setup();
      expect(text().rows).toBe(10);
      expect(text().style.height).toBe('420px');
      expect(text().className).toContain('overflow-y-hidden');
    });

    it('keeps its height when the box is not rendered (hidden, not printed)', () => {
      vi.spyOn(HTMLTextAreaElement.prototype, 'scrollHeight', 'get').mockReturnValue(0);
      setup();
      expect(text().style.height).toBe('');
    });

    it('puts the page scroll back after resizing', () => {
      let scrollY = 500;
      vi.spyOn(window, 'scrollY', 'get').mockImplementation(() => scrollY);
      // Resizing the box moves the page, as a collapsing box does in a browser.
      vi.spyOn(HTMLTextAreaElement.prototype, 'scrollHeight', 'get').mockImplementation(function (this: HTMLTextAreaElement) {
        if (this.style.height === 'auto') {
          scrollY = 0;
        }
        return 420;
      });
      const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
      setup();
      expect(scrollTo).toHaveBeenCalledWith(window.scrollX, 500);
    });

    it('refits when the width changes and disconnects on unmount', () => {
      let callback: () => void = () => undefined;
      const disconnect = vi.fn();
      class FakeObserver {
        constructor(cb: () => void) {
          callback = cb;
        }
        observe() {}
        disconnect = disconnect;
      }
      vi.stubGlobal('ResizeObserver', FakeObserver);
      let height = 300;
      let width = 600;
      vi.spyOn(HTMLTextAreaElement.prototype, 'scrollHeight', 'get').mockImplementation(() => height);
      vi.spyOn(HTMLTextAreaElement.prototype, 'clientWidth', 'get').mockImplementation(() => width);
      const { unmount } = render(
        <ObituaryReview draft={DRAFT} text={undefined} memorial="" ready={false} onChange={() => undefined} onReadyChange={() => undefined} />,
      );
      const box = screen.getByLabelText('Obituary') as HTMLTextAreaElement;
      expect(box.style.height).toBe('300px');
      height = 500;
      callback();
      expect(box.style.height).toBe('300px');
      width = 400;
      callback();
      expect(box.style.height).toBe('500px');
      unmount();
      expect(disconnect).toHaveBeenCalled();
      vi.unstubAllGlobals();
    });

    it('grows when the text gets longer', async () => {
      vi.spyOn(HTMLTextAreaElement.prototype, 'scrollHeight', 'get').mockImplementation(function (this: HTMLTextAreaElement) {
        return this.value.length > 200 ? 900 : 300;
      });
      setup();
      expect(text().style.height).toBe('300px');
      await userEvent.click(text());
      await userEvent.paste('x'.repeat(250));
      expect(text().style.height).toBe('900px');
    });
  });
});

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { screenCopy } from '@griever/copy';
import { ObituaryActions } from './ObituaryActions';

const download = vi.hoisted(() => vi.fn());
vi.mock('../../lib/obituaryPdf', () => ({ downloadObituaryPdf: download }));

const copy = screenCopy('cmsObituary');

describe('ObituaryActions', () => {
  beforeEach(() => {
    download.mockReset();
  });

  it('shows Download PDF and Print', () => {
    render(<ObituaryActions personName="Ann Lee" text="Text." memorial="" />);
    expect(
      screen.getByRole('button', { name: copy.downloadPdf }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: copy.print }),
    ).toBeInTheDocument();
  });

  it('Print calls window.print', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    render(<ObituaryActions personName="Ann Lee" text="Text." memorial="" />);
    await userEvent.click(screen.getByRole('button', { name: copy.print }));
    expect(print).toHaveBeenCalledTimes(1);
    print.mockRestore();
  });

  it('Download builds the PDF from the name, text and memorial', async () => {
    download.mockResolvedValue(undefined);
    render(
      <ObituaryActions
        personName="Ann Lee"
        text="Ann passed."
        memorial="Gifts."
      />,
    );
    await userEvent.click(
      screen.getByRole('button', { name: copy.downloadPdf }),
    );
    expect(download).toHaveBeenCalledWith({
      personName: 'Ann Lee',
      text: 'Ann passed.',
      memorial: 'Gifts.',
    });
    expect(screen.queryByText(copy.pdfFailed)).not.toBeInTheDocument();
  });

  it('shows a calm status line when the PDF fails, then clears it on retry', async () => {
    download
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce(undefined);
    render(<ObituaryActions personName="Ann Lee" text="Text." memorial="" />);
    await userEvent.click(
      screen.getByRole('button', { name: copy.downloadPdf }),
    );
    expect(await screen.findByRole('status')).toHaveTextContent(copy.pdfFailed);
    await userEvent.click(
      screen.getByRole('button', { name: copy.downloadPdf }),
    );
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('builds once on a double click, marks the button busy, then clears it', async () => {
    let finish: () => void = () => undefined;
    download.mockReturnValue(
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
    );
    render(<ObituaryActions personName="Ann Lee" text="Text." memorial="" />);
    const button = screen.getByRole('button', { name: copy.downloadPdf });
    await userEvent.dblClick(button);
    expect(download).toHaveBeenCalledTimes(1);
    expect(button).toHaveAttribute('aria-disabled', 'true');
    finish();
    await waitFor(() => expect(button).not.toHaveAttribute('aria-disabled'));
    download.mockResolvedValue(undefined);
    await userEvent.click(button);
    expect(download).toHaveBeenCalledTimes(2);
  });

  it('shows the failure line as visible error text', async () => {
    download.mockRejectedValueOnce(new Error('boom'));
    render(<ObituaryActions personName="Ann Lee" text="Text." memorial="" />);
    await userEvent.click(screen.getByRole('button', { name: copy.downloadPdf }));
    const line = await screen.findByText(copy.pdfFailed);
    // jsdom drops var() colours, so check it is visible text, not only a live region.
    expect(line.tagName).toBe('P');
    expect(line).toBeVisible();
  });
});

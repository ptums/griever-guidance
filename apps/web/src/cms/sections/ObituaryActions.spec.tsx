import { render, screen } from '@testing-library/react';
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
});

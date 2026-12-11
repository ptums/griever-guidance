import { buildObituaryPdf, obituaryFileName } from './obituaryPdf';

describe('obituaryFileName', () => {
  it('keeps letters, digits and hyphens', () => {
    expect(obituaryFileName('Ann Lee')).toBe('Ann-Lee.pdf');
    expect(obituaryFileName("Mary-Jo O'Neil, Jr. 2nd")).toBe(
      'Mary-Jo-O-Neil-Jr-2nd.pdf',
    );
  });

  it('removes accents and path characters', () => {
    expect(obituaryFileName('José ../Núñez')).toBe('Jose-Nunez.pdf');
  });

  it('falls back to obituary', () => {
    expect(obituaryFileName('')).toBe('obituary.pdf');
    expect(obituaryFileName('  ../  ')).toBe('obituary.pdf');
    expect(obituaryFileName('李')).toBe('obituary.pdf');
  });
});

describe('buildObituaryPdf', () => {
  it('puts the name, the text and the memorial in the PDF', async () => {
    const doc = await buildObituaryPdf({
      personName: 'Ann Lee',
      text: 'Ann passed away peacefully.',
      memorial: 'Gifts to the library.',
    });
    const raw = doc.output();
    expect(doc.getNumberOfPages()).toBe(1);
    expect(raw).toContain('Ann Lee');
    expect(raw).toContain('Ann passed away peacefully.');
    expect(raw).toContain('Gifts to the library.');
  });

  it('leaves out a blank memorial', async () => {
    const without = await buildObituaryPdf({ personName: 'Ann Lee', text: 'Short text.' });
    const blank = await buildObituaryPdf({
      personName: 'Ann Lee',
      text: 'Short text.',
      memorial: '   ',
    });
    // A blank memorial adds a gap and a block of spaces; neither may reach the page.
    const page = (doc: Awaited<ReturnType<typeof buildObituaryPdf>>) =>
      doc.output().slice(doc.output().indexOf('stream'), doc.output().indexOf('endstream'));
    expect(page(blank)).toBe(page(without));
  });

  it('sets the title, the language and shows the title in the viewer', async () => {
    const doc = await buildObituaryPdf({ personName: 'Ann Lee', text: 'Text.' });
    const raw = doc.output();
    expect(raw).toContain('/Title (Obituary for Ann Lee)');
    expect(raw).toContain('/Lang (en-US)');
    expect(raw).toContain('/DisplayDocTitle true');
  });

  it('uses a plain title when there is no name', async () => {
    const doc = await buildObituaryPdf({ personName: '  ', text: 'Text.' });
    expect(doc.output()).toContain('/Title (Obituary)');
  });

  it('adds pages for long text', async () => {
    const text = Array.from(
      { length: 80 },
      (_, i) => `Paragraph ${i} says something kind about a life well lived.`,
    ).join('\n\n');
    const doc = await buildObituaryPdf({ personName: 'Ann Lee', text });
    expect(doc.getNumberOfPages()).toBeGreaterThan(1);
  });
});

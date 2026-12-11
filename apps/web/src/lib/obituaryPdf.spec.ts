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
    const doc = await buildObituaryPdf({
      personName: 'Ann Lee',
      text: 'Short text.',
      memorial: '   ',
    });
    expect(doc.getNumberOfPages()).toBe(1);
    expect(doc.output()).not.toContain('Gifts');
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

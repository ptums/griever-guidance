import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// The journal look's motion is CSS only. jsdom does not run it, so these guard the rules that keep it safe.
const css = readFileSync(resolve(__dirname, 'journal.css'), 'utf8');
// Comments are dropped, so a word in a comment cannot pass or fail a check.
const motion = css.slice(css.indexOf('/* ── Motion')).replace(/\/\*[\s\S]*?\*\//g, '');
const guarded = motion.slice(motion.indexOf('@media (prefers-reduced-motion: no-preference)'));

describe('journal motion', () => {
  it('has a motion block', () => {
    expect(motion.length).toBeGreaterThan(0);
    expect(guarded.length).toBeGreaterThan(0);
  });

  it('keeps every animation inside the no-preference media query, so reduced motion gets none', () => {
    const before = motion.slice(0, motion.length - guarded.length);
    expect(before).not.toMatch(/animation|@keyframes|transition/);
    // The media query is the last block in the file: its closing brace ends the file.
    expect(guarded.trimEnd().endsWith('}')).toBe(true);
    expect(css.slice(0, css.indexOf('/* ── Motion'))).not.toMatch(/jr-screen|jr-drop|jr-rise/);
  });

  it('never fills forwards, so no element keeps a transform or a stacking context after it lands', () => {
    expect(guarded).not.toMatch(/\b(both|forwards)\b/);
    expect(guarded).not.toMatch(/^\s*to\s*\{/m);
  });

  it('ties the scroll fade to a scroll timeline only where the browser has one', () => {
    const supports = guarded.slice(guarded.indexOf('@supports (animation-timeline: view())'));
    expect(supports).toContain('animation-timeline: view(0px var(--j-fade-inset, 0px));');
    expect(guarded.slice(0, guarded.length - supports.length)).not.toContain('animation-timeline');
    // The shorthand resets the timeline, so the timeline must come after it.
    expect(supports.indexOf('animation: jr-rise')).toBeLessThan(supports.indexOf('animation-timeline: view(0px'));
    expect(supports).toContain(":not(:focus-within, :has([aria-expanded='true']))");
  });

  it('puts the row in use on top, because a row with a scroll animation stays its own layer', () => {
    const supports = guarded.slice(guarded.indexOf('@supports (animation-timeline: view())'));
    expect(supports).toMatch(/:is\(\.jr-card \.gg-field, \.jr-card li:not\(\[role='option'\]\)\):is\(:hover, :focus-within\) \{\s*position: relative;\s*z-index: 1;\s*\}/);
  });

  it('only moves opacity and transform, which the browser can animate without layout', () => {
    const frames = [...guarded.matchAll(/from \{([^}]*)\}/g)].map((m) => m[1]);
    expect(frames).toHaveLength(3);
    for (const frame of frames) {
      const props = frame.split(';').map((d) => d.split(':')[0].trim()).filter(Boolean);
      expect(props.every((p) => p === 'opacity' || p === 'transform')).toBe(true);
    }
  });
});

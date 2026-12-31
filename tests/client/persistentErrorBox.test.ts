import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PersistentErrorBox } from '../../src/client/components/PersistentErrorBox.js';
import type { AppErrorEntry } from '../../src/client/errors/errorStore.js';

const themeCssPath = resolve(process.cwd(), 'src/client/styles/theme.css');
const themeCss = readFileSync(themeCssPath, 'utf8');

function makeError(index: number): AppErrorEntry {
  return {
    id: `err-${index}`,
    source: 'ws:error',
    message: `Sample error message ${index}`,
    timestamp: '2026-12-31T12:00:00.000Z',
    details: `Stack trace for error ${index}`,
  };
}

describe('PersistentErrorBox (Subtle Pill & Popover)', () => {
  it('renders nothing when errors array is empty', () => {
    const html = renderToStaticMarkup(
      React.createElement(PersistentErrorBox, {
        errors: [],
        onDismiss: () => {},
        onClearAll: () => {},
      })
    );
    expect(html).toBe('');
  });

  it('starts collapsed by default as a compact pill without secondary buttons or error list', () => {
    const errors = [makeError(1), makeError(2)];
    const html = renderToStaticMarkup(
      React.createElement(PersistentErrorBox, {
        errors,
        onDismiss: () => {},
        onClearAll: () => {},
      })
    );

    expect(html).toContain('role="region"');
    expect(html).toContain('aria-live="polite"');
    expect(html).not.toContain('role="alert"');
    expect(html).toContain('persistent-error-pill');
    expect(html).toContain('persistent-error-dot');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('2');
    expect(html).not.toContain('Clear All');
    expect(html).not.toContain('Copy');
    expect(html).not.toContain('Sample error message 1');
  });

  it('renders the popover drawer with actions and error list when initialExpanded is true', () => {
    const errors = [makeError(1), makeError(2)];
    const html = renderToStaticMarkup(
      React.createElement(PersistentErrorBox, {
        errors,
        initialExpanded: true,
        onDismiss: () => {},
        onClearAll: () => {},
      })
    );

    expect(html).toContain('persistent-error-popover');
    expect(html).toContain('Error Log (2)');
    expect(html).toContain('Collapse');
    expect(html).toContain('Copy');
    expect(html).toContain('Clear All');
    expect(html).toContain('Sample error message 1');
    expect(html).toContain('Sample error message 2');
    expect(html).toContain('aria-expanded="true"');
  });
});

describe('PersistentErrorBox CSS Contracts', () => {
  it('anchors .persistent-error-box at bottom-left on desktop/TV instead of bottom-right', () => {
    expect(themeCss).toMatch(/\.persistent-error-box\s*\{[^}]*left:\s*16px;/s);
    expect(themeCss).toMatch(/\.persistent-error-box\s*\{[^}]*bottom:\s*16px;/s);
    expect(themeCss).not.toMatch(/\.persistent-error-box\s*\{[^}]*right:\s*16px;/s);
  });

  it('repositions to top-right below topbar on mobile (<= 640px)', () => {
    expect(themeCss).toMatch(/@media\s*\(max-width:\s*640px\)\s*\{[\s\S]*\.persistent-error-box\s*\{[^}]*top:\s*56px;/);
    expect(themeCss).toMatch(/@media\s*\(max-width:\s*640px\)\s*\{[\s\S]*\.persistent-error-box\s*\{[^}]*right:\s*12px;/);
  });

  it('styles frosted dark-glass pill with subdued resting opacity', () => {
    expect(themeCss).toMatch(/\.persistent-error-pill\s*\{[^}]*backdrop-filter:\s*blur\(/s);
    expect(themeCss).toMatch(/\.persistent-error-pill\s*\{[^}]*opacity:\s*0\.78;/s);
  });

  it('respects prefers-reduced-motion for transitions and animations', () => {
    expect(themeCss).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  });
});

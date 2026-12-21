import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const tvCssPath = resolve(process.cwd(), 'src/client/styles/tv.css');
const tvLobbyPath = resolve(process.cwd(), 'src/client/tv/TvLobby.tsx');
const tvShowdownPath = resolve(process.cwd(), 'src/client/tv/TvShowdown.tsx');

const tvCss = readFileSync(tvCssPath, 'utf8');
const tvLobby = readFileSync(tvLobbyPath, 'utf8');
const tvShowdown = readFileSync(tvShowdownPath, 'utf8');

describe('TV Responsive Layout Contracts (iPad & Smaller Screens)', () => {
  it('uses 100dvh and prevents horizontal overflow on .tv-viewport', () => {
    expect(tvCss).toMatch(/\.tv-viewport\s*\{[^}]*height:\s*100dvh;/s);
    expect(tvCss).toMatch(/\.tv-viewport\s*\{[^}]*overflow-x:\s*hidden;/s);
  });

  it('guards grid and flex children with min-width: 0 to prevent horizontal clipping', () => {
    for (const selector of [
      '\\.tv-lobby-main',
      '\\.tv-seats-grid',
      '\\.tv-seat-card',
      '\\.tv-mananaya-card',
      '\\.tv-showdown-seat',
    ]) {
      const ruleRegex = new RegExp(`${selector}\\s*\\{[^}]*min-width:\\s*0;`, 's');
      expect(tvCss, `Expected ${selector} to include min-width: 0`).toMatch(ruleRegex);
    }
  });

  it('uses minmax(0, 1fr) for lobby and seats grids', () => {
    expect(tvCss).toMatch(/\.tv-lobby-main\s*\{[^}]*minmax\(0,\s*1fr\)/s);
    expect(tvCss).toMatch(/\.tv-seats-grid\s*\{[^}]*repeat\(2,\s*minmax\(0,\s*1fr\)\)/s);
  });

  it('defines iPad landscape / shorter-screen media query with safe vertical scroll and 2x2 showdown grid', () => {
    expect(tvCss).toMatch(/@media\s*\(max-width:\s*1180px\),\s*\(max-height:\s*760px\)/);
    expect(tvCss).toMatch(/overflow-y:\s*auto;/);
    expect(tvCss).toMatch(/\.tv-showdown-grid\s*\{[^}]*repeat\(2,\s*minmax\(0,\s*1fr\)\)/s);
  });

  it('defines iPad portrait media query (<= 900px) stacking lobby and footer cleanly', () => {
    expect(tvCss).toMatch(/@media\s*\(max-width:\s*900px\)/);
    expect(tvCss).toMatch(/\.tv-qr-info\s*\{/);
  });

  it('wraps Room Code and Join URL in .tv-qr-info inside TvLobby.tsx', () => {
    expect(tvLobby).toContain('className="tv-qr-info"');
  });

  it('uses .tv-showdown-actions class in TvShowdown.tsx footer for responsive wrapping', () => {
    expect(tvShowdown).toContain('className="tv-showdown-actions"');
    expect(tvCss).toMatch(/\.tv-showdown-actions\s*\{[^}]*flex-wrap:\s*wrap;/s);
  });
});

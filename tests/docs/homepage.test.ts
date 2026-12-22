import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

const docsDir = resolve(process.cwd(), 'docs');
const indexPath = resolve(docsDir, 'index.html');
const stylesPath = resolve(docsDir, 'styles.css');
const appPath = resolve(docsDir, 'app.js');
const assetsReadmePath = resolve(docsDir, 'assets', 'README.md');

describe('GitHub Pages Homepage (docs/)', () => {
  describe('static file presence and HTML contract', () => {
    it('provides index.html, styles.css, app.js, and assets/README.md', () => {
      expect(existsSync(indexPath)).toBe(true);
      expect(existsSync(stylesPath)).toBe(true);
      expect(existsSync(appPath)).toBe(true);
      expect(existsSync(assetsReadmePath)).toBe(true);
    });

    it('declares valid HTML5 structure linking styles.css and app.js', () => {
      const html = readFileSync(indexPath, 'utf-8');
      expect(html).toContain('<!DOCTYPE html>');
      expect(html).toContain('<meta name="viewport"');
      expect(html).toContain('<title>Pusoy Ayos Bangkaan');
      expect(html).toContain('href="styles.css"');
      expect(html).toContain('src="app.js"');
      expect(html).toContain('type="module"');
    });

    it('includes hero CTA pointing to the GitHub repository', () => {
      const html = readFileSync(indexPath, 'utf-8');
      expect(html).toContain('https://github.com/jeffureta/pusoy-ayos-bangkaan');
      expect(html).toContain('href="#quickstart"');
    });

    it('uses generalized TV / screen phrasing without Apple TV lock-in', () => {
      const html = readFileSync(indexPath, 'utf-8');
      expect(html).not.toContain('Apple TV');
      expect(html).toContain('Shared TV / Screen + Mobile Phones');
      expect(html).toContain(
        'A local Wi-Fi 4-player pusoy ayos game. Cast the shared table to your TV and let every player arrange their 13 cards privately on their phone.'
      );
    });

    it('includes TV and Mobile media showcase slots wired to assets/ with updated copy', () => {
      const html = readFileSync(indexPath, 'utf-8');
      expect(html).toContain('id="showcase"');
      expect(html).toContain('assets/tv-showcase.png');
      expect(html).toContain('assets/mobile-showcase.jpg');
      expect(html).toContain('data-media-fallback');
      expect(html).not.toContain('Drop your screenshots');
      expect(html).toContain(
        'Displays the Bangkero, 3 players, live QR code to join, round scoring, and animations.'
      );
    });

    it('uses natural uncropped screenshot framing in styles.css', () => {
      const css = readFileSync(stylesPath, 'utf-8');
      expect(css).toContain('object-fit: contain');
      expect(css).not.toContain('object-fit: cover');
      expect(css).not.toContain('dashed rgba(245, 197, 66, 0.35)');
    });

    it('includes an AI-agent-friendly quickstart with collapsible manual setup', () => {
      const html = readFileSync(indexPath, 'utf-8');
      expect(html).toContain('id="quickstart"');
      expect(html).toContain('id="agent-prompt"');
      expect(html).toContain('data-copy-target="agent-prompt"');
      expect(html).toContain('<details');
      expect(html).toContain('git clone');
      expect(html).toContain('npm install');
      expect(html).toContain('npm run build &amp;&amp; npm start');
      expect(html).toContain('http://localhost:3000/tv');
    });

    it('includes the Filipino Bangkaan House Rules table with all 8 core terms', () => {
      const html = readFileSync(indexPath, 'utf-8');
      expect(html).toContain('id="rules"');
      const terms = [
        '1-vs-3 Bangkaan',
        '3-Hand Arrangement',
        'Sapaw',
        'Sunog',
        'Royalties',
        'Sukô',
        'Tabla',
        'Pasa',
      ];
      for (const term of terms) {
        expect(html).toContain(term);
      }
    });
  });

  describe('app.js helpers', () => {
    it('copies command text cleanly via clipboard API', async () => {
      // @ts-expect-error plain JS module for GitHub Pages has no .d.ts
      const mod = await import('../../docs/app.js');
      const writeText = vi.fn().mockResolvedValue(undefined);
      const ok = await mod.copyCommandText('npm install', { writeText });
      expect(ok).toBe(true);
      expect(writeText).toHaveBeenCalledWith('npm install');
    });

    it('returns false when clipboard API is unavailable or rejects', async () => {
      // @ts-expect-error plain JS module for GitHub Pages has no .d.ts
      const mod = await import('../../docs/app.js');
      expect(await mod.copyCommandText('npm install', null)).toBe(false);
      const writeText = vi.fn().mockRejectedValue(new Error('denied'));
      expect(await mod.copyCommandText('npm install', { writeText })).toBe(false);
    });

    it('formats copy button label based on copied state', async () => {
      // @ts-expect-error plain JS module for GitHub Pages has no .d.ts
      const mod = await import('../../docs/app.js');
      expect(mod.formatCopyButtonLabel(true)).toBe('Copied!');
      expect(mod.formatCopyButtonLabel(false)).toBe('Copy');
    });

    it('resolves media fallback visibility state', async () => {
      // @ts-expect-error plain JS module for GitHub Pages has no .d.ts
      const mod = await import('../../docs/app.js');
      expect(mod.resolveMediaFallback(true)).toBe('media');
      expect(mod.resolveMediaFallback(false)).toBe('placeholder');
    });
  });
});

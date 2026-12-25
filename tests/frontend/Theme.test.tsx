// @vitest-environment jsdom
import React from 'react';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ThemeProvider } from 'next-themes';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeToggle } from '../../src/components/ThemeToggle';

describe('theme', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('matchMedia', () => ({ matches: true, addListener: vi.fn(), removeListener: vi.fn() }));
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    document.documentElement.className = '';
  });

  it('switches between light, dark and the device setting, and remembers the choice', async () => {
    render(
      <ThemeProvider attribute="class" defaultTheme="light" enableSystem>
        <ThemeToggle />
      </ThemeProvider>
    );
    const choose = async (name: string) => {
      fireEvent.keyDown(screen.getByRole('button', { name: 'Change theme' }), { key: 'Enter' });
      fireEvent.click(await screen.findByRole('menuitemradio', { name }));
    };
    const root = document.documentElement;
    expect(root.classList.contains('light')).toBe(true);
    await choose('Dark');
    await waitFor(() => expect(root.classList.contains('dark')).toBe(true));
    expect(localStorage.getItem('theme')).toBe('dark');
    await choose('Light');
    await waitFor(() => expect(root.classList.contains('dark')).toBe(false));
    await choose('System');
    await waitFor(() => expect(root.classList.contains('dark')).toBe(true));
  });

  it('defines every color token for both themes', () => {
    const css = readFileSync('src/index.css', 'utf8');
    const tokens = (start: string) => {
      const from = css.indexOf(start);
      return [...css.slice(from, css.indexOf('}', from)).matchAll(/--([\w-]+):/g)].map((m) => m[1]).filter((name) => name !== 'radius');
    };
    expect(tokens('.dark {').sort()).toEqual(tokens('.light {').sort());
  });

  it('uses theme tokens instead of fixed colors in screens', () => {
    const files = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
        entry.isDirectory() ? (entry.name === 'ui' ? [] : files(join(dir, entry.name))) : /\.tsx?$/.test(entry.name) ? [join(dir, entry.name)] : []
      );
    const fixed =
      /\b(?:bg|text|border|ring|from|via|to|divide)-(?:\[#[0-9a-fA-F]{3,8}\]|(?:slate|gray|zinc|teal|cyan|emerald|green|rose|red|amber|yellow|orange|blue|indigo|purple|pink|sky)-\d{2,3}|\[linear-gradient\([^\]]*#)/;
    const found = files('src').flatMap((file) =>
      readFileSync(file, 'utf8')
        .split('\n')
        .flatMap((line, index) => (fixed.test(line) ? [`${file}:${index + 1} ${line.trim().slice(0, 90)}`] : []))
    );
    expect(found).toEqual([]);
  });
});

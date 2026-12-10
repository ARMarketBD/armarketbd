// @vitest-environment jsdom
import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { Button } from '../../src/components/ui/button';
import { cn } from '../../src/lib/utils';

describe('shadcn/ui setup', () => {
  it('renders a Button with the default variant classes', () => {
    render(<Button>Save</Button>);
    const button = screen.getByRole('button', { name: 'Save' });
    expect(button.getAttribute('data-slot')).toBe('button');
    expect(button.className).toContain('bg-primary');
  });

  it('renders the child element when asChild is set', () => {
    render(
      <Button asChild variant="outline">
        <a href="/shop">Shop</a>
      </Button>
    );
    const link = screen.getByRole('link', { name: 'Shop' });
    expect(link.tagName).toBe('A');
    expect(link.getAttribute('href')).toBe('/shop');
  });

  it('cn merges conflicting Tailwind classes', () => {
    expect(cn('px-2 py-1', 'px-4')).toBe('py-1 px-4');
  });
});

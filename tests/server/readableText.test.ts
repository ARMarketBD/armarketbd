import { expect, it } from 'vitest';
import { readableTextOn } from '../../src/utils/readableText';

it('picks a readable text color for a chosen background', () => {
  expect(readableTextOn('#0f766e')).toBe('#ffffff');
  expect(readableTextOn('#10b981')).toBe('#000000');
  expect(readableTextOn('not a color')).toBe('#ffffff');
});

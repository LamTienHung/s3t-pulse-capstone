import { describe, expect, it } from 'vitest';
import { resolveInitialTheme } from '../../src/context/theme';

describe('resolveInitialTheme', () => {
  it('a stored choice wins over the system setting', () => {
    expect(resolveInitialTheme('light', true)).toBe('light');
    expect(resolveInitialTheme('dark', false)).toBe('dark');
  });

  it('without a stored choice it follows the system setting', () => {
    expect(resolveInitialTheme(null, true)).toBe('dark');
    expect(resolveInitialTheme(null, false)).toBe('light');
  });

  it('ignores a corrupted stored value', () => {
    expect(resolveInitialTheme('purple', true)).toBe('dark');
    expect(resolveInitialTheme('', false)).toBe('light');
  });
});
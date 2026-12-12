import { describe, expect, it } from 'vitest';
import { isNewer } from '../src/cloud/updates';

describe('app updates', () => {
  it('compares build versions numerically', () => {
    expect(isNewer('1.0.12', '1.0.9')).toBe(true);
    expect(isNewer('1.0.9', '1.0.12')).toBe(false);
    expect(isNewer('1.0.9', '1.0.9')).toBe(false);
    expect(isNewer('1.1.0', '1.0.99')).toBe(true);
    expect(isNewer('1.0.3', 'dev')).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { mergeCount, PetitionCountSchema } from '../../src/schemas/petition';

describe('mergeCount (signature counter only goes up)', () => {
  it('the first number is taken as is', () => {
    expect(mergeCount(null, 0)).toBe(0);
    expect(mergeCount(null, 7)).toBe(7);
  });

  it('a late or out-of-order live event never moves the number back', () => {
    // two people sign: events "11" and "12" may arrive in either order
    expect(mergeCount(mergeCount(10, 12), 11)).toBe(12);
    expect(mergeCount(mergeCount(10, 11), 12)).toBe(12);
  });
});

describe('PetitionCountSchema', () => {
  it('rejects negative or fractional counts from the wire', () => {
    expect(PetitionCountSchema.safeParse({ dossierId: 'd1', signatureCount: -1 }).success).toBe(false);
    expect(PetitionCountSchema.safeParse({ dossierId: 'd1', signatureCount: 1.5 }).success).toBe(false);
    expect(PetitionCountSchema.safeParse({ dossierId: 'd1', signatureCount: 3 }).success).toBe(true);
  });
});
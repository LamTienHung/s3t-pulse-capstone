import { z } from 'zod';

// Wire formats for /api/v2/petitions and the Pusher 'petitions/counted' event
export const PetitionCountSchema = z.object({
  dossierId: z.string().min(1),
  signatureCount: z.number().int().nonnegative(),
});
export type PetitionCount = z.infer<typeof PetitionCountSchema>;

export const PetitionMeSchema = z.object({ dossierId: z.string().min(1), signed: z.boolean() });

export const SignResultSchema = PetitionCountSchema.extend({ signed: z.literal(true) });

// The counter only ever goes up ($inc +1), so the larger number is always the newer one.
// This makes late or out-of-order live events harmless: they can never move the number back.
export function mergeCount(current: number | null, incoming: number): number {
  return current === null ? incoming : Math.max(current, incoming);
}
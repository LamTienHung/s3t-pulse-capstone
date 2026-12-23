import type { TeamResult } from './computeStreak';

export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
}

export function fromBottomLabel(fromBottom: number): string {
  return fromBottom === 1 ? 'bottom' : `${ordinal(fromBottom)} from bottom`;
}

// "lost 1–2 at home to Linh Trung United"
export function describeResult(result: TeamResult, opponentName: string): string {
  const score = `${result.goalsFor}–${result.goalsAgainst}`;
  const where = result.venue === 'home' ? 'at home' : 'away';
  if (result.outcome === 'W') return `beat ${opponentName} ${score} ${where}`;
  if (result.outcome === 'D') return `drew ${score} ${where} with ${opponentName}`;
  return `lost ${score} ${where} to ${opponentName}`;
}

export const pluralize = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
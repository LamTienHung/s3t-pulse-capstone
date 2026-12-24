import { apiFetch } from '../../lib/http';
import { PetitionCountSchema, PetitionMeSchema, SignResultSchema } from '../../schemas/petition';

const base = (dossierId: string) => `/api/v2/petitions/${encodeURIComponent(dossierId)}`;

export function getPetitionCount(dossierId: string, signal?: AbortSignal) {
  return apiFetch(base(dossierId), PetitionCountSchema, { signal, cache: 'no-cache' });
}

export function getMySignature(token: string, dossierId: string, signal?: AbortSignal) {
  return apiFetch(`${base(dossierId)}/me`, PetitionMeSchema, { token, signal });
}

// Safe to repeat: the api answers 200 with the current total if this user already signed
export function signPetition(token: string, dossierId: string) {
  return apiFetch(`${base(dossierId)}/signatures`, SignResultSchema, { method: 'POST', token });
}
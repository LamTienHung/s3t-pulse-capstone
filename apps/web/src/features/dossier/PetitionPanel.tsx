import { useCallback, useEffect, useState } from 'react';
import { useAuthActions, useAuthState } from '../../context/AuthContext';
import { useLiveChannel } from '../../hooks/useLiveChannel';
import type { DossierStatus } from '../../schemas/dossier';
import { mergeCount, PetitionCountSchema } from '../../schemas/petition';
import { getMySignature, getPetitionCount, signPetition } from './petitionApi';

interface PetitionPanelProps {
  dossierId: string;
  status: DossierStatus;
}

// Live signature counter + "Sign" button for one dossier. The number comes from the api
// on load and then from the 'petitions/counted' change stream (every signer's $inc).
export function PetitionPanel({ dossierId, status }: PetitionPanelProps) {
  const { user } = useAuthState();
  const { openAuth } = useAuthActions();
  const [count, setCount] = useState<number | null>(null);
  const [signed, setSigned] = useState(false);
  const [signing, setSigning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getPetitionCount(dossierId, controller.signal).then(
      (p) => setCount((c) => mergeCount(c, p.signatureCount)),
      () => undefined, // the panel still works: the live event fills the number in
    );
    return () => controller.abort();
  }, [dossierId]);

  // Has this user already signed? (re-checked when the user signs in or out)
  useEffect(() => {
    setSigned(false);
    if (!user) return;
    const controller = new AbortController();
    user
      .getIdToken()
      .then((token) => getMySignature(token, dossierId, controller.signal))
      .then((me) => setSigned(me.signed), () => undefined);
    return () => controller.abort();
  }, [user, dossierId]);

  const onCounted = useCallback(
    (raw: unknown) => {
      const parsed = PetitionCountSchema.safeParse(raw);
      if (parsed.success && parsed.data.dossierId === dossierId) setCount((c) => mergeCount(c, parsed.data.signatureCount));
    },
    [dossierId],
  );
  useLiveChannel('petitions', 'counted', onCounted);

  const onSign = async () => {
    if (!user || signing) return; // one request at a time
    setSigning(true);
    setError(null);
    try {
      const result = await signPetition(await user.getIdToken(), dossierId);
      setCount((c) => mergeCount(c, result.signatureCount));
      setSigned(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign the petition');
    } finally {
      setSigning(false);
    }
  };

  const label = count === null ? 'Loading signatures…' : `${count} ${count === 1 ? 'signature' : 'signatures'}`;

  return (
    <section className="petition" aria-labelledby="petition-heading">
      <h2 id="petition-heading">Petition</h2>
      <p className="petition__count" role="status">
        {label}
      </p>

      {status === 'draft' && <p className="hint">Signatures open once the owner publishes this dossier.</p>}
      {status === 'closed' && <p className="hint">This dossier is closed. Signatures are no longer collected.</p>}
      {status === 'open' &&
        (signed ? (
          <p className="petition__signed">✓ You signed this petition.</p>
        ) : user ? (
          <button type="button" onClick={() => void onSign()} disabled={signing} aria-busy={signing}>
            {signing ? 'Signing…' : 'Sign this petition'}
          </button>
        ) : (
          <p className="hint">
            Sign in to add your signature.{' '}
            <button type="button" onClick={() => openAuth('signin')}>
              Sign in
            </button>
          </p>
        ))}

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </section>
  );
}
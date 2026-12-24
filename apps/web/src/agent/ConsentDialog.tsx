import { useEffect, useRef, useSyncExternalStore } from 'react';
import { consentGate, type ConsentGate } from './consent';
import './consent.css';

// Native modal <dialog> for agent consent: focus is trapped by the browser, Esc = Deny,
// and "Deny" is focused first so a stray Enter never approves anything.
export function ConsentDialog({ gate = consentGate }: { gate?: ConsentGate }) {
  const current = useSyncExternalStore(gate.subscribe, gate.current, () => null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const denyRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (current && !dialog.open) {
      dialog.showModal();
      denyRef.current?.focus();
    } else if (!current && dialog.open) {
      dialog.close();
    }
  }, [current]);

  const respond = (allowed: boolean) => {
    if (current) gate.answer(current.id, allowed);
  };

  return (
    <dialog
      ref={dialogRef}
      className="consent-dialog"
      aria-labelledby="consent-title"
      aria-describedby="consent-message"
      onCancel={(e) => {
        e.preventDefault(); // Esc: answer "Deny" instead of leaving the agent waiting
        respond(false);
      }}
    >
      {current && (
        <>
          <p className="consent-dialog__eyebrow">AI agent request</p>
          <h2 id="consent-title">{current.title}</h2>
          <p id="consent-message">{current.message}</p>
          <div className="consent-dialog__actions">
            <button ref={denyRef} type="button" onClick={() => respond(false)}>
              Deny
            </button>
            <button type="button" className="button-primary" onClick={() => respond(true)}>
              {current.confirmLabel}
            </button>
          </div>
        </>
      )}
    </dialog>
  );
}
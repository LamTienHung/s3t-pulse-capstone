import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { FirebaseError } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import { auth } from '../lib/firebase';
import { SignInSchema, SignUpSchema } from '../schemas/auth';

export type AuthMode = 'signin' | 'signup';

interface AuthDialogProps {
  open: boolean;
  mode: AuthMode;
  onClose: () => void;
}

// Accessible native <dialog> with labelled inputs and a single form onSubmit
export function AuthDialog({ open, mode, onClose }: AuthDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const usernameId = useId();
  const emailId = useId();
  const passwordId = useId();

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Sync the `open` prop with the native modal API (focus trap + Esc for free)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  // Clear stale errors whenever the dialog opens or switches mode
  useEffect(() => {
    if (open) setError(null);
  }, [open, mode]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    // Uncontrolled inputs: read once on submit, no re-render per keystroke
    const raw = Object.fromEntries(new FormData(form));
    setError(null);
    setSubmitting(true);

    try {
      if (mode === 'signup') {
        const parsed = SignUpSchema.safeParse(raw);
        if (!parsed.success) {
          setError(parsed.error.issues[0]?.message ?? 'Invalid input');
          return;
        }
        const { email, password, username } = parsed.data;
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        await updateProfile(cred.user, { displayName: username });
      } else {
        const parsed = SignInSchema.safeParse(raw);
        if (!parsed.success) {
          setError(parsed.error.issues[0]?.message ?? 'Invalid input');
          return;
        }
        const { email, password } = parsed.data;
        await signInWithEmailAndPassword(auth, email, password);
      }
      form.reset();
      onClose();
    } catch (err) {
      setError(err instanceof FirebaseError ? err.message : 'Unexpected error, please retry');
    } finally {
      setSubmitting(false);
    }
  };

  const isSignup = mode === 'signup';

  return (
    <dialog ref={dialogRef} aria-labelledby={titleId} onClose={onClose} className="auth-dialog">
      <form onSubmit={handleSubmit} noValidate>
        <h2 id={titleId}>{isSignup ? 'Create account' : 'Sign in'}</h2>

        {isSignup && (
          <div className="field">
            <label htmlFor={usernameId}>Username</label>
            <input id={usernameId} name="username" type="text" autoComplete="nickname" required />
          </div>
        )}

        <div className="field">
          <label htmlFor={emailId}>Email</label>
          <input id={emailId} name="email" type="email" autoComplete="email" required />
        </div>

        <div className="field">
          <label htmlFor={passwordId}>Password</label>
          <input
            id={passwordId}
            name="password"
            type="password"
            autoComplete={isSignup ? 'new-password' : 'current-password'}
            required
          />
        </div>

        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}

        <div className="actions">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" disabled={submitting}>
            {submitting ? 'Please wait…' : isSignup ? 'Sign up' : 'Sign in'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
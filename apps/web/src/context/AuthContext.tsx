import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { onAuthStateChanged, signOut as firebaseSignOut, type User } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { AuthDialog, type AuthMode } from '../components/AuthDialog';

interface AuthState {
  user: User | null;
  loading: boolean;
}

interface AuthActions {
  openAuth: (mode: AuthMode) => void;
  signOut: () => Promise<void>;
}

// Split context: buttons that only open the dialog do not re-render on every auth change
const AuthStateContext = createContext<AuthState | null>(null);
const AuthActionsContext = createContext<AuthActions | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ user: null, loading: true });
  const [dialogMode, setDialogMode] = useState<AuthMode | null>(null);

  // Subscribe once per mount (legacy bug: re-subscribing on every keystroke)
  useEffect(
    () => onAuthStateChanged(auth, (user) => setState({ user, loading: false })),
    [],
  );

  const openAuth = useCallback((mode: AuthMode) => setDialogMode(mode), []);
  const signOut = useCallback(() => firebaseSignOut(auth), []);
  const actions = useMemo(() => ({ openAuth, signOut }), [openAuth, signOut]);

  return (
    <AuthActionsContext value={actions}>
      <AuthStateContext value={state}>
        {children}
        <AuthDialog open={dialogMode !== null} mode={dialogMode ?? 'signin'} onClose={() => setDialogMode(null)} />
      </AuthStateContext>
    </AuthActionsContext>
  );
}

export function useAuthState(): AuthState {
  const state = useContext(AuthStateContext);
  if (!state) throw new Error('useAuthState must be used inside <AuthProvider>');
  return state;
}

export function useAuthActions(): AuthActions {
  const actions = useContext(AuthActionsContext);
  if (!actions) throw new Error('useAuthActions must be used inside <AuthProvider>');
  return actions;
}
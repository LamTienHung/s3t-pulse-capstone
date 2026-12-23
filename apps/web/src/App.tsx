import { useMemo, useState } from 'react';
import { signOut } from 'firebase/auth';
import { auth } from './lib/firebase';
import { useAuth } from './hooks/useAuth';
import { useSocialFeed } from './hooks/useSocialFeed';
import { useEvidenceUpload } from './hooks/useEvidenceUpload';
import { buildStories } from './features/stories/buildStories';
import { AuthDialog, type AuthMode } from './components/AuthDialog';
import { StoriesStrip } from './components/StoriesStrip';
import { StoryViewer } from './components/StoryViewer';
import { EvidenceUploadForm } from './components/EvidenceUploadForm';
import { PostStream } from './components/PostStream';

export default function App() {
  const { user, loading } = useAuth();
  const { items, loaded, live, loadError, dispatch } = useSocialFeed();
  const { submit, retry, dismiss } = useEvidenceUpload(user, dispatch);

  const [dialogMode, setDialogMode] = useState<AuthMode | null>(null);
  const [openStoryUid, setOpenStoryUid] = useState<string | null>(null);

  // Stories are derived from confirmed posts only (never from local previews)
  const stories = useMemo(
    () =>
      buildStories(
        items.filter((i) => i.status === 'confirmed').map((i) => i.post),
        Date.now(),
      ),
    [items],
  );
  const openStory = stories.find((s) => s.authorUid === openStoryUid) ?? null;

  return (
    <>
      <header className="app-header">
        <h1>#JusticeForHimassTanVuu</h1>
        <nav aria-label="Account">
          {loading ? (
            <span aria-live="polite">Loading…</span>
          ) : user ? (
            <>
              <span>Hi, {user.displayName ?? user.email}</span>
              <button type="button" onClick={() => void signOut(auth)}>
                Log out
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => setDialogMode('signin')}>
                Sign in
              </button>
              <button type="button" onClick={() => setDialogMode('signup')}>
                Sign up
              </button>
            </>
          )}
        </nav>
      </header>

      <main className="app-main">
        <StoriesStrip stories={stories} onOpen={setOpenStoryUid} />

        {user ? (
          <EvidenceUploadForm onSubmit={submit} />
        ) : (
          <p className="hint">Sign in to submit community evidence.</p>
        )}

        <p className="live-status" aria-live="polite">
          {live ? '● Live updates on' : '○ Live updates off'}
        </p>

        {loadError && (
          <p role="alert" className="error">
            {loadError}
          </p>
        )}

        <PostStream items={items} loaded={loaded || loadError !== null} onRetry={retry} onDismiss={dismiss} />
      </main>

      <AuthDialog open={dialogMode !== null} mode={dialogMode ?? 'signin'} onClose={() => setDialogMode(null)} />

      {openStory && <StoryViewer key={openStory.authorUid} story={openStory} onClose={() => setOpenStoryUid(null)} />}
    </>
  );
}
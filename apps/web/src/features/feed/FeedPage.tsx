import { useMemo, useState } from 'react';
import { useAuthActions, useAuthState } from '../../context/AuthContext';
import { useSocialFeed } from '../../hooks/useSocialFeed';
import { useEvidenceUpload } from '../../hooks/useEvidenceUpload';
import { buildStories } from '../stories/buildStories';
import { StoriesStrip } from '../../components/StoriesStrip';
import { StoryViewer } from '../../components/StoryViewer';
import { EvidenceUploadForm } from '../../components/EvidenceUploadForm';
import { PostStream } from '../../components/PostStream';

// Track A: community evidence feed (Lab 6 HW1), now a route inside the shell
export function FeedPage() {
  const { user } = useAuthState();
  const { openAuth } = useAuthActions();
  const { items, loaded, live, loadError, dispatch } = useSocialFeed();
  const { submit, retry, dismiss } = useEvidenceUpload(user, dispatch);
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
      <h1>#JusticeForHimassTanVuu evidence feed</h1>

      <StoriesStrip stories={stories} onOpen={setOpenStoryUid} />

      {user ? (
        <EvidenceUploadForm onSubmit={submit} />
      ) : (
        <p className="hint">
          Sign in to submit community evidence.{' '}
          <button type="button" onClick={() => openAuth('signin')}>
            Sign in
          </button>
        </p>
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

      {openStory && <StoryViewer key={openStory.authorUid} story={openStory} onClose={() => setOpenStoryUid(null)} />}
    </>
  );
}
import { useEffect, useRef, useState } from 'react';
import type { Reel } from '../../schemas/reel';
import { RecoilHud } from './RecoilHud';
import { useFrameStats } from './useFrameStats';

interface ReelPlayerProps {
  reel: Reel;
  reducedMotion: boolean;
  first: boolean; // the first reel is the list's Tab stop; ↑/↓ reach the others
}

const VISIBLE_SHARE = 0.6; // a reel counts as "on screen" when 60% of it is visible

// One reel. It plays only while it is on screen and the viewer has not paused it; with
// "reduce motion" it never starts by itself (WCAG 2.2.2: moving content can always be paused).
export function ReelPlayer({ reel, reducedMotion, first }: ReelPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [onScreen, setOnScreen] = useState(false);
  const [wantsPlay, setWantsPlay] = useState(!reducedMotion); // the viewer's choice
  const [sound, setSound] = useState(false); // starts muted: browsers only autoplay muted video
  const [playing, setPlaying] = useState(false); // what the video element really does

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const observer = new IntersectionObserver(([entry]) => setOnScreen(Boolean(entry?.isIntersecting)), {
      threshold: VISIBLE_SHARE,
    });
    observer.observe(video);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !sound;
  }, [sound]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (onScreen && wantsPlay) {
      video.play().catch(() => setPlaying(false)); // blocked or failed: stay paused, no crash
    } else {
      video.pause();
    }
  }, [onScreen, wantsPlay]);

  const stats = useFrameStats(videoRef, playing);
  const label = `Reel by ${reel.username}: ${reel.caption}`;

  return (
    <article className="reel" tabIndex={first ? 0 : -1} aria-label={label} data-reel-item>
      <div className="reel__frame">
        <video
          ref={videoRef}
          className="reel__video"
          src={reel.videoUrl}
          poster={reel.posterUrl}
          width={reel.width}
          height={reel.height}
          muted
          loop
          playsInline
          preload="none"
          aria-hidden="true" /* the article is labelled; Play / Sound below are the controls */
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
        />
        <RecoilHud stats={stats} playing={playing} />
      </div>

      <div className="reel__meta">
        <h2 className="reel__author">{reel.username}</h2>
        <p className="reel__caption">{reel.caption}</p>
        <p className="reel__info">
          {reel.durationSec.toFixed(0)} s ·{' '}
          <time dateTime={reel.createdAt}>{new Date(reel.createdAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</time>
        </p>
        <div className="reel__controls">
          {/* Constant names; state is exposed with aria-pressed (WCAG 2.5.3, 4.1.2) */}
          <button type="button" aria-pressed={wantsPlay} onClick={() => setWantsPlay((v) => !v)}>
            Play
          </button>
          <button type="button" aria-pressed={sound} onClick={() => setSound((v) => !v)}>
            Sound
          </button>
        </div>
      </div>
    </article>
  );
}
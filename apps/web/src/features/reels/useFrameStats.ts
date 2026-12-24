import { useEffect, useState, type RefObject } from 'react';
import { fpsBetween, type FrameSample, type HudStats } from './frameStats';

const UPDATE_EVERY_MS = 500; // re-render the HUD twice a second, not on every frame (keeps INP low)

// Measures real playback smoothness with requestVideoFrameCallback (one callback per painted frame)
// and getVideoPlaybackQuality (dropped / total frames). Runs only while `active`.
export function useFrameStats(videoRef: RefObject<HTMLVideoElement | null>, active: boolean): HudStats {
  const [stats, setStats] = useState<HudStats>({ fps: null, dropped: 0, total: 0 });

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !active || !('requestVideoFrameCallback' in video)) return;

    let handle = 0;
    let first: FrameSample | null = null;
    let lastUpdate = 0;

    const onFrame = (now: number, meta: VideoFrameCallbackMetadata) => {
      const sample = { presentedFrames: meta.presentedFrames, now };
      first ??= sample;
      if (now - lastUpdate >= UPDATE_EVERY_MS) {
        lastUpdate = now;
        const quality = video.getVideoPlaybackQuality();
        setStats({
          fps: now > first.now ? fpsBetween(first, sample) : null,
          dropped: quality.droppedVideoFrames,
          total: quality.totalVideoFrames,
        });
        first = sample; // next reading covers the last half second only
      }
      handle = video.requestVideoFrameCallback(onFrame);
    };
    handle = video.requestVideoFrameCallback(onFrame);

    return () => video.cancelVideoFrameCallback(handle);
  }, [videoRef, active]);

  return stats;
}
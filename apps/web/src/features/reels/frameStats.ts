// Pure helpers for the Recoil Telemetry HUD: turn video frame counters into fps / dropped frames.

export interface FrameSample {
  presentedFrames: number; // from requestVideoFrameCallback metadata
  now: number; // ms, from the same callback
}

// Frames per second between two samples (0 when no time has passed)
export function fpsBetween(from: FrameSample, to: FrameSample): number {
  const seconds = (to.now - from.now) / 1000;
  if (seconds <= 0) return 0;
  return Math.max(0, (to.presentedFrames - from.presentedFrames) / seconds);
}

export interface HudStats {
  fps: number | null; // null until two samples exist
  dropped: number;
  total: number;
}

// Short text for sighted users; the HUD is decorative telemetry, not essential content
export function formatHud({ fps, dropped, total }: HudStats): string {
  const rate = fps === null ? '— fps' : `${Math.round(fps)} fps`;
  const share = total > 0 ? ` (${((dropped / total) * 100).toFixed(1)}%)` : '';
  return `${rate} · ${dropped} dropped${share}`;
}

// "Smooth" = at least 55 fps with under 1% dropped frames (a 60 fps target with a little slack)
export function isSmooth({ fps, dropped, total }: HudStats): boolean {
  if (fps === null) return false;
  const dropShare = total > 0 ? dropped / total : 0;
  return fps >= 55 && dropShare < 0.01;
}
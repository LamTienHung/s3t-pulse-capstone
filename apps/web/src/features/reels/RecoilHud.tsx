import { formatHud, isSmooth, type HudStats } from './frameStats';

// "Recoil Telemetry HUD": live playback smoothness of the reel that is playing.
// Telemetry only, so it is not announced (no live region) and is hidden from the accessibility tree.
export function RecoilHud({ stats, playing }: { stats: HudStats; playing: boolean }) {
  return (
    <p className="recoil-hud" data-smooth={playing && isSmooth(stats)} data-testid="recoil-hud" aria-hidden="true">
      {playing ? formatHud(stats) : 'paused'}
    </p>
  );
}
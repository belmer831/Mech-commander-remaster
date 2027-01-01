import { G, type GameMap } from '../map';
import { toScreen } from '../iso';
import { BASE_SPEED } from '../sim';
import { DEPLOY_TIME } from './sentry';

// The recording is in seconds at normal playback. Keep the flashes and
// audio on the same cursor through Plan, speed changes and dropped frames.
export const warningSeconds = 5;
export const turnSeconds = DEPLOY_TIME * BASE_SPEED;
export const cueLength = 4.25;
export const alarmTime = (elapsed: number) => elapsed / BASE_SPEED;

function smooth(t: number) {
  const x = Math.min(1,Math.max(0,t));
  return x*x*(3-2*x);
}
function burst(t: number) {
  return t < 0 || t >= .4 ? 0 : smooth(t/.101)*(1-smooth((t-.114)/.286));
}
function triplet(t: number) {
  return burst(t) + burst(t-.5) + burst(t-1);
}
export function floorAlpha(elapsed: number, steady = false) {
  if (elapsed < 0 || elapsed >= warningSeconds) return 0;
  const t = alarmTime(elapsed);
  if (steady) return .84*.105*smooth(t/.35)*smooth((warningSeconds-elapsed)/(.4*BASE_SPEED));
  return .84*.44*(triplet(t)+.79*triplet(t-2.4));
}

// Contiguous runs avoid double-blending tile edges. Build once, before the
// gate can open. The gate row stays excluded even after the doors part.
export function floorMask(map: GameMap, wallY: number) {
  const runs: ReturnType<typeof toScreen>[][] = [];
  for (let y=wallY+1; y<map.h; y++) {
    let left = -1;
    for (let x=0; x<=map.w; x++) {
      const i=y*map.w+x;
      const floor=x<map.w && !map.blocked[i] && !map.height[i] &&
        map.ground[i]!==G.Water && map.ground[i]!==G.Void;
      if (floor && left<0) left=x;
      if (!floor && left>=0) {
        runs.push([toScreen(left,y),toScreen(x,y),toScreen(x,y+1),toScreen(left,y+1)]);
        left=-1;
      }
    }
  }
  return runs;
}

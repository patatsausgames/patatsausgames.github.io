/** PatatSaus Games: a tiny Dutch-Japanese planet to walk around on. */
import { Game } from './game/game';
import { prefersReducedMotion, readDebugParams } from './platform/environment';
import { browserStore } from './platform/storage';
import { createStage } from './render/stage';
import { abortBoot, enterWorldMode, setupTextModeToggle } from './ui/boot';
import { setupMenu } from './ui/menu';

declare global {
  interface Window {
    /** Console and test hooks. */
    __patatsaus?: Record<string, unknown>;
  }
}

setupTextModeToggle();
setupMenu();

const canvas = document.getElementById('world');
try {
  if (!(canvas instanceof HTMLCanvasElement)) throw new Error('No #world canvas');
  const game = new Game({
    stage: createStage(canvas),
    canvas,
    store: browserStore,
    debug: readDebugParams(location.search),
    reduceMotion: prefersReducedMotion,
  });
  enterWorldMode();
  game.start();
  window.__patatsaus = game.debugApi();
} catch (error) {
  // no WebGL (or something else broke): the text version is a complete website too
  console.warn('PatatSaus world unavailable, showing the text version.', error);
  abortBoot();
}

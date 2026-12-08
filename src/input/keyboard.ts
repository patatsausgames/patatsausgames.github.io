/** Keyboard controls: WASD / arrows to walk, Q/E to swing the camera, Space to jump, Enter for the next line. */
import type { MoveIntent } from '../actors/player';
import type { DriveInput } from '../vehicle/patatbak';
import { fromControl } from '../ui/dom';

export type Held = 'forward' | 'back' | 'left' | 'right' | 'orbitLeft' | 'orbitRight' | 'handbrake';

const KEY_MAP: Record<string, Held> = {
  ArrowUp: 'forward',
  KeyW: 'forward',
  ArrowDown: 'back',
  KeyS: 'back',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  KeyQ: 'orbitLeft',
  KeyE: 'orbitRight',
};

export interface KeyboardActions {
  /** Ignore everything (e.g. while reading the text version). */
  isDisabled(): boolean;
  /** In a conversation, Enter/Space/E move to the next line. */
  isChatting(): boolean;
  nextLine(): void;
  jump(): void;
  /** Any walking key was pressed. */
  walked(): void;
  /** F: get in or out of the Patatbak. */
  toggleVehicle(): void;
}

export class Keyboard {
  private readonly held = new Set<Held>();

  constructor(private readonly actions: KeyboardActions) {
    window.addEventListener('keydown', (e) => this.onKeyDown(e));
    window.addEventListener('keyup', (e) => {
      const key = e.code === 'Space' ? 'handbrake' : KEY_MAP[e.code];
      if (key) this.held.delete(key);
    });
    window.addEventListener('blur', () => this.held.clear());
  }

  private onKeyDown(e: KeyboardEvent): void {
    const actions = this.actions;
    if (actions.isDisabled()) return;
    const advancesChat =
      e.code === 'KeyE' || (['Enter', 'Space'].includes(e.code) && !fromControl(e.target, 'a, button'));
    if (actions.isChatting() && advancesChat) {
      e.preventDefault();
      actions.nextLine();
      return;
    }
    if (e.code === 'Space' && !fromControl(e.target)) {
      e.preventDefault();
      this.held.add('handbrake'); // in the Patatbak, Space is the handbrake
      if (!e.repeat) actions.jump();
      return;
    }
    if (e.code === 'KeyF' && !e.repeat && !fromControl(e.target, 'input, textarea')) {
      e.preventDefault();
      actions.toggleVehicle();
      return;
    }
    // walking keys work even while a button has focus (e.g. right after clicking "Studio")
    const key = KEY_MAP[e.code];
    if (!key || fromControl(e.target, 'input, textarea')) return;
    this.held.add(key);
    e.preventDefault();
    actions.walked();
  }

  /** Extra held controls from elsewhere (the on-screen driving buttons). */
  readonly virtual = new Set<Held>();

  private on(key: Held): number {
    return this.held.has(key) || this.virtual.has(key) ? 1 : 0;
  }

  intent(): MoveIntent {
    const on = (k: Held) => this.on(k);
    return {
      x: on('left') - on('right'),
      z: on('forward') - on('back'),
      orbit: on('orbitLeft') - on('orbitRight'),
    };
  }

  drive(): DriveInput {
    const on = (k: Held) => this.on(k);
    // on a touch screen the Drift button sits where the gas is, so holding it keeps the gas on
    const gas = on('forward') || (this.virtual.has('handbrake') && !on('back') ? 1 : 0);
    return { throttle: gas - on('back'), steer: on('left') - on('right'), handbrake: on('handbrake') === 1 };
  }
}

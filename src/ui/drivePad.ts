/** On-screen driving buttons for touch screens; they act like held keys while pressed. */
import type { Held } from '../input/keyboard';

/** `onPress` hears every press, for things that happen once (the hop when Drift goes down). */
export function setupDrivePad(held: Set<Held>, onPress: (key: Held) => void = () => {}): void {
  document.querySelectorAll<HTMLButtonElement>('#drive-pad [data-drive]').forEach((button) => {
    const key = button.dataset.drive as Held;
    const press = (e: PointerEvent) => {
      e.preventDefault();
      button.setPointerCapture?.(e.pointerId);
      held.add(key);
      button.classList.add('held');
      onPress(key);
    };
    const release = () => {
      held.delete(key);
      button.classList.remove('held');
    };
    button.addEventListener('pointerdown', press);
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('lostpointercapture', release);
    button.addEventListener('contextmenu', (e) => e.preventDefault());
  });
}

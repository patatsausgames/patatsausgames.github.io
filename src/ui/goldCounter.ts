import { byId } from './dom';

/** "3/7 golden fries" in the top bar. */
export function showGoldCount(found: number, total: number): void {
  const el = byId('gold-count');
  if (el) el.textContent = `${found}/${total}`;
}

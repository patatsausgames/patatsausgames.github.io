/**
 * The locals' names, sauces and everyday lines live in index.html (inside the plain text version),
 * so they can be edited without touching code. This reads them.
 */
export interface NpcDefinition {
  name: string;
  /** CSS colour for the name tag dot. */
  dot: string;
  band: number | null;
  sauce: number | null;
  sauce2: number | null;
  lines: string[];
}

function hex(value: string | undefined): number | null {
  return value ? parseInt(value.replace('#', ''), 16) : null;
}

export function readNpcDefinitions(root: ParentNode): NpcDefinition[] {
  const out: NpcDefinition[] = [];
  root.querySelectorAll<HTMLElement>('[data-npc]').forEach((el) => {
    const lines = [...el.querySelectorAll('p')].map((p) => p.innerHTML.trim()).filter(Boolean);
    if (!lines.length) return;
    out.push({
      name: el.dataset.npc ?? '',
      dot: el.dataset.sauce || '#FFF6DC',
      band: hex(el.dataset.band),
      sauce: hex(el.dataset.sauce),
      sauce2: hex(el.dataset.sauce2),
      lines,
    });
  });
  return out;
}

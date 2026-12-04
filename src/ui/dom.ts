/** Small typed helpers for the page's elements. */

export function byId<T extends HTMLElement = HTMLElement>(id: string): T | null {
  return document.getElementById(id) as T | null;
}

/** Is the event coming from something the user is typing in or pressing? */
export function fromControl(target: EventTarget | null, selector = 'a, button, input, textarea'): boolean {
  return target instanceof Element && target.closest(selector) !== null;
}

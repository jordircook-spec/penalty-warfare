type Child = Node | string | null | undefined | false;
const NATIVE = new Set(['button', 'a', 'input', 'select', 'textarea', 'label']);
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, any> = {}, ...children: (Child | Child[])[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, String(v));
  }
  for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  // clickable tiles and chips are reachable with the keyboard / gamepad like real buttons
  if (typeof attrs.onclick === 'function' && !NATIVE.has(tag) && !el.hasAttribute('tabindex')) { el.tabIndex = 0; el.setAttribute('role', 'button'); }
  return el;
}
export const $ = (sel: string, root: ParentNode = document) => root.querySelector(sel) as HTMLElement | null;
export function clear(el: HTMLElement) { while (el.firstChild) el.removeChild(el.firstChild); }

/** Tiny DOM helpers that skip writes when nothing changed. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
}

const texts = new WeakMap<Element, string>();
export function setText(e: Element, s: string): void {
  if (texts.get(e) === s) return;
  texts.set(e, s);
  e.textContent = s;
}

export function setClass(e: Element, cls: string, on: boolean): void {
  if (e.classList.contains(cls) !== on) e.classList.toggle(cls, on);
}

const styles = new WeakMap<Element, Record<string, string>>();
export function setStyle(e: HTMLElement | SVGElement, prop: string, value: string): void {
  let s = styles.get(e);
  if (!s) styles.set(e, (s = {}));
  if (s[prop] === value) return;
  s[prop] = value;
  e.style.setProperty(prop, value);
}

export function setAttr(e: Element, name: string, value: string): void {
  if (e.getAttribute(name) !== value) e.setAttribute(name, value);
}

export const escapeHtml = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** 75 -> "1:15" */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

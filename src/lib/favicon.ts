import type { Colorway } from './store';

/** Darken a #rrggbb colour by mixing it with black. */
function shade(hex: string, amount: number) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (s: number) => Math.round(((n >> s) & 255) * (1 - amount));
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
}

/** The keycap mark from app/icon.svg, recoloured for a finish: case behind, accent cap, accent legend. */
function iconSvg(c: Colorway) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<rect width="64" height="64" rx="14" fill="${c.case}"/>
<rect x="8" y="8" width="48" height="49" rx="10" fill="${shade(c.accent, 0.3)}"/>
<rect x="14" y="11" width="36" height="35" rx="7" fill="${c.accent}"/>
<rect x="16" y="13" width="32" height="6" rx="3" fill="#ffffff" fill-opacity="0.18"/>
<path d="M21.5 19.5h6.2l4.3 13.6 4.3-13.6h6.2L35.3 39.5h-6.6z" fill="${c.legendAccent}"/>
</svg>`;
}

const ID = 'finish-icon';
let link: HTMLLinkElement | null = null;
let watcher: MutationObserver | null = null;

/** Move our link to the end of <head> if another icon link now sits after it. */
function keepLast() {
  if (!link) return;
  const icons = document.head.querySelectorAll('link[rel~="icon"]');
  if (icons[icons.length - 1] !== link) document.head.appendChild(link);
}

/**
 * Point the tab icon at the current finish. The first finish uses the static files from app/
 * (icon.svg, favicon.ico). The others add one inline-SVG icon link, kept last in <head> so
 * browsers pick it over the earlier ones. The links Next renders are left alone: React re-inserts
 * them if their href changes, and can move them after ours, which the observer undoes.
 */
export function setFavicon(c: Colorway, isDefault: boolean) {
  if (isDefault) {
    watcher?.disconnect();
    watcher = null;
    link?.remove();
    link = null;
    return;
  }
  if (!link) {
    link = document.createElement('link');
    link.id = ID;
    link.rel = 'icon';
    link.type = 'image/svg+xml';
  }
  link.href = `data:image/svg+xml,${encodeURIComponent(iconSvg(c))}`;
  keepLast();
  if (!watcher) {
    watcher = new MutationObserver(keepLast);
    watcher.observe(document.head, { childList: true });
  }
}

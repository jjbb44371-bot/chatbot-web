"use strict";
/* JS chạy trong trang: gom cấu trúc truy cập được + css path cho từng phần tử có ref. */
export const SNAPSHOT_JS = `(() => {
  const cssPath = (el) => {
    const parts = [];
    let node = el;
    while (node && node.nodeType === 1 && node !== document.body) {
      let part = node.tagName.toLowerCase();
      if (node.id) { part += '#' + CSS.escape(node.id); parts.unshift(part); break; }
      const parent = node.parentElement;
      if (parent) {
        const sibs = [...parent.children].filter((c) => c.tagName === node.tagName);
        if (sibs.length > 1) part += ':nth-of-type(' + (sibs.indexOf(node) + 1) + ')';
      }
      parts.unshift(part);
      node = parent;
    }
    return parts.join(' > ');
  };
  const refs = [];
  const lines = [];
  const push = (el, label) => {
    const ref = 'e' + refs.length;
    refs.push({ ref, path: cssPath(el), tag: el.tagName.toLowerCase(), label: label.slice(0, 80) });
    lines.push('[' + ref + '] ' + label);
  };
  const h = document.querySelector('h1,h2,h3');
  lines.push('Title: ' + (document.title || ''));
  if (h) lines.push('Heading: ' + (h.innerText || '').trim().slice(0, 120));
  document.querySelectorAll('a[href],button,input,textarea,select').forEach((el) => {
    if (refs.length >= 120) return;
    const tag = el.tagName.toLowerCase();
    let label = '';
    if (tag === 'a') label = 'link: ' + (el.innerText || el.href || '').trim().slice(0, 60) + ' -> ' + el.href;
    else if (tag === 'button') label = 'button: ' + (el.innerText || '').trim().slice(0, 60);
    else if (tag === 'input') label = 'input[' + (el.type || 'text') + ']: ' + (el.placeholder || el.name || el.getAttribute('aria-label') || '');
    else if (tag === 'textarea') label = 'textarea: ' + (el.placeholder || el.name || '');
    else if (tag === 'select') label = 'select: ' + (el.name || '');
    if (label) push(el, label);
  });
  const bodyText = (document.body?.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 3000);
  return { title: document.title || '', url: location.href, refs, lines, bodyText };
})()`;

// Tiny runtime that renders the exported screens as plain HTML + JS.
(function () {
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
  const WHOLE = /^\{\{\s*([^}]+?)\s*\}\}$/;

  class DCLogic {
    constructor(props) { this.props = props || {}; this.state = {}; }
    setState(p) { this.state = Object.assign({}, this.state, p); if (this.__root) render(this.__root); }
    forceUpdate() { if (this.__root) render(this.__root); }
  }
  window.DCLogic = DCLogic;
  window.__C = window.__C || {};

  function lookup(path, scope) {
    path = path.trim();
    if (path === 'true') return true;
    if (path === 'false') return false;
    if (path === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(path)) return Number(path);
    if (/^'.*'$|^".*"$/.test(path)) return path.slice(1, -1);
    let v = scope;
    for (const k of path.split('.')) { if (v == null) return undefined; v = v[k]; }
    return v;
  }
  const interp = (s, scope) => s.replace(HOLE, (_, p) => { const v = lookup(p, scope); return v == null ? '' : String(v); });
  const camel = (s) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());

  function renderNodes(nodes, scope, parent, inSvg) {
    for (const n of nodes) renderNode(n, scope, parent, inSvg);
  }

  function renderNode(n, scope, parent, inSvg) {
    if (n.nodeType === 3) { parent.appendChild(document.createTextNode(interp(n.nodeValue, scope))); return; }
    if (n.nodeType !== 1) return;
    const tag = n.tagName.toLowerCase();
    if (tag === 'template' && n.hasAttribute('data-sc')) {
      const kind = n.getAttribute('data-sc');
      const kids = n.content.childNodes;
      if (kind === 'for') {
        const list = lookup((n.getAttribute('list') || '').replace(/^\{\{|\}\}$/g, ''), scope) || [];
        const as = n.getAttribute('as') || 'item';
        list.forEach((item, i) => renderNodes(kids, Object.assign({}, scope, { [as]: item, $index: i }), parent, inSvg));
      } else if (kind === 'if') {
        const raw = n.getAttribute('value') || '';
        const m = raw.match(WHOLE);
        if (m ? lookup(m[1], scope) : raw) renderNodes(kids, scope, parent, inSvg);
      } else if (kind === 'import') {
        const props = {};
        for (const a of n.attributes) {
          if (a.name === 'data-sc' || a.name === 'name' || a.name.startsWith('hint-')) continue;
          const m = a.value.match(WHOLE);
          props[camel(a.name)] = m ? lookup(m[1], scope) : interp(a.value, scope);
        }
        mountChild(n.getAttribute('name'), props, parent);
      }
      return;
    }
    const svg = inSvg || tag === 'svg';
    const el = svg ? document.createElementNS(SVG_NS, n.tagName) : document.createElement(tag);
    for (const a of n.attributes) {
      if (a.name.startsWith('hint-')) continue;
      const m = a.value.match(WHOLE);
      if (m) {
        const v = lookup(m[1], scope);
        if (a.name.startsWith('on') && typeof v === 'function') { el.addEventListener(a.name.slice(2), v); continue; }
        if (a.name.startsWith('aria-') || a.name.startsWith('data-')) { el.setAttribute(a.name, String(v)); continue; }
        if (v === false || v == null) continue;
        if (v === true) { el.setAttribute(a.name, ''); if (a.name in el) try { el[a.name] = true; } catch (e) {} continue; }
        el.setAttribute(a.name, String(v));
      } else {
        el.setAttribute(a.name, interp(a.value, scope));
      }
    }
    if (tag === 'template') { el.content.appendChild(n.content.cloneNode(true)); }
    else renderNodes(n.childNodes, scope, el, svg && tag !== 'foreignobject');
    parent.appendChild(el);
  }

  function mountChild(name, props, parent) {
    const C = window.__C[name], tpl = document.getElementById('tpl-' + name);
    if (!C || !tpl) return;
    const inst = new C(props);
    renderNodes(tpl.content.childNodes, inst.renderVals() || {}, parent, false);
  }

  function render(root) {
    const frag = document.createDocumentFragment();
    renderNodes(root.tpl.content.childNodes, root.inst.renderVals() || {}, frag, false);
    root.el.replaceChildren(frag);
  }

  window.mountScreen = function (name) {
    const C = window.__C[name];
    const root = { el: document.getElementById('app'), tpl: document.getElementById('tpl-' + name), inst: new C({}) };
    root.inst.__root = root;
    render(root);
  };
})();

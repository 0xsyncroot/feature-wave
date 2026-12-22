// Draws <fw-kit> elements with the product's own components (kit.js of the pack). proto-gen puts it after kit.js; apply() calls
// fwKit(state, holds) before it draws the data-* contract, so conditions, marks and proto-check work on real controls too.
//   <fw-kit c="Button" props='{"variant":"primary","icon":"plus"}' data-go="new">Tạo đơn</fw-kit>
//   prop "$key"      the state value          prop "$k=v,k2=v2"   true when the conditions hold
//   prop "@fn"       an empty function, for a control the component draws only when it gets a handler (a close button)
//   prop "@SIZES.lg"  a constant the kit exports (class names, sizes, tokens)
//   prop {"kit":"Icon","props":{…}}           a component as a prop
//   on='{"[aria-label=Đóng]":{"go":"detail"}}' data-* for a control inside the component: go, set, capture, static
var fwKit = (function () {
  var F = window.FwKit, R = F.React, roots = null, ACT = 'button,a,input,select,textarea,[role=button],[role=switch],[role=radio],[role=tab]';
  var NAMES = { class: 'className', for: 'htmlFor', tabindex: 'tabIndex', readonly: 'readOnly', maxlength: 'maxLength', colspan: 'colSpan', rowspan: 'rowSpan', viewbox: 'viewBox' };
  function noop() {}
  var told = {}; function warn(m) { if (!told[m]) { told[m] = 1; console.error(m); } }
  function find(name) { return name.split('.').reduce(function (o, k) { return o && o[k]; }, F.Kit); }
  function json(el, name) {
    var s = el.getAttribute(name); if (!s) return {};
    try { return JSON.parse(s); } catch (e) { console.error('fw-kit ' + el.getAttribute('c') + ' ' + name + ': ' + e.message); return {}; }
  }
  function style(s) {
    var o = {}; s.split(/;(?![^(]*\))/).forEach(function (p) { var i = p.indexOf(':'); if (i < 0) return; var k = p.slice(0, i).trim();
      o[k.slice(0, 2) === '--' ? k : k.replace(/-(\w)/g, function (_, c) { return c.toUpperCase(); })] = p.slice(i + 1).trim(); });
    return o;
  }
  // Attributes of <fw-kit> move to the first element the component draws; actions go to its control when that element is only a wrapper.
  function Mount(p) {
    var ref = R.useRef(null);
    R.useLayoutEffect(function () {
      var box = ref.current, first = box.firstElementChild; if (!first) return;
      var act = first.matches(ACT) ? first : first.querySelectorAll(ACT).length === 1 ? first.querySelector(ACT) : first;
      Object.keys(p.attrs).forEach(function (k) {
        if (k === 'class') p.attrs[k].split(/\s+/).forEach(function (c) { if (c) first.classList.add(c); });
        else (/^data-(go|set|static|capture)$/.test(k) ? act : first).setAttribute(k, p.attrs[k]);
      });
      Object.keys(p.on).forEach(function (sel) {
        var list = box.querySelectorAll(sel);
        if (!list.length && !p.on[sel].optional) warn('fw-kit ' + p.name + ': on "' + sel + '" matches nothing');
        list.forEach(function (el) { Object.keys(p.on[sel]).forEach(function (k) { if (k !== 'optional') el.setAttribute('data-' + k, p.on[sel][k]); }); });
      });
    });
    return R.createElement('span', { ref: ref, style: { display: 'contents' } }, R.createElement.apply(null, [p.comp, p.props].concat(p.kids)));
  }
  function read(node) { // DOM → plain tree, once
    if (node.nodeType === 3) return /^\s*\n\s*$/.test(node.data) ? null : node.data;
    if (node.nodeType !== 1) return null;
    var kids = Array.prototype.map.call(node.childNodes, read).filter(function (x) { return x !== null; }), attrs = {};
    if (node.localName === 'fw-kit') {
      Array.prototype.forEach.call(node.attributes, function (a) { if (!/^(c|props|on)$/.test(a.name)) attrs[a.name] = a.value; });
      var name = node.getAttribute('c') || '', comp = find(name);
      if (!comp) console.error('fw-kit: the kit has no ' + name);
      return { comp: comp || 'span', name: name, props: json(node, 'props'), on: json(node, 'on'), attrs: attrs, kids: kids };
    }
    Array.prototype.forEach.call(node.attributes, function (a) { attrs[NAMES[a.name] || a.name] = a.name === 'style' ? style(a.value) : a.value; });
    return { tag: node.localName, attrs: attrs, kids: kids };
  }
  function draw(t, key, val) {
    if (typeof t === 'string') return t;
    var kids = t.kids.map(function (k, i) { return draw(k, i, val); });
    if (t.tag) return R.createElement.apply(null, [t.tag, Object.assign({ key: key }, t.attrs)].concat(kids));
    var props = {}; ((window.FwKitRequired || {})[t.name] || []).forEach(function (k) { props[k] = noop; });
    Object.assign(props, val(t.props));
    return R.createElement(Mount, { key: key, name: t.name, comp: t.comp, props: props, on: t.on, attrs: t.attrs, kids: kids });
  }
  return function (state, holds) {
    function val(v) {
      if (v === '@fn') return noop;
      if (typeof v === 'string' && /^@[A-Za-z_$][\w$.]*$/.test(v)) { var c = find(v.slice(1)); if (c !== undefined) return c; if (/^@[A-Z]|\./.test(v)) warn('fw-kit: the kit has no ' + v.slice(1)); return /^@[A-Z]/.test(v) ? undefined : v; }
      if (typeof v === 'string' && v.charAt(0) === '$' && /^\$[A-Za-z_]/.test(v)) return v.indexOf('=') > 0 ? holds(v.slice(1)) : (state[v.slice(1)] === undefined ? '' : state[v.slice(1)]);
      if (Array.isArray(v)) return v.map(val);
      if (v && typeof v === 'object') {
        if (v.kit) return R.createElement(find(v.kit) || 'span', val(v.props || {}), v.text);
        var o = {}; Object.keys(v).forEach(function (k) { o[k] = val(v[k]); }); return o;
      }
      return v;
    }
    if (!roots) roots = Array.prototype.filter.call(document.querySelectorAll('.place fw-kit'), function (el) { return !el.parentElement.closest('fw-kit'); }).map(function (el) {
      var tree = read(el), host = document.createElement('span'); host.style.display = 'contents'; el.replaceWith(host);
      return { root: F.createRoot(host), tree: tree };
    });
    F.flushSync(function () { roots.forEach(function (r) { r.root.render(draw(r.tree, 0, val)); }); });
    // Every place is mounted at once, so a dialog's scroll lock would hold the whole page.
    [document.documentElement, document.body].forEach(function (el) { el.style.overflow = ''; el.style.position = ''; el.style.paddingRight = ''; el.removeAttribute('inert'); el.removeAttribute('aria-hidden'); });
  };
})();
// Typing in a kit field changes the state before React handles the event: a controlled field then keeps what was typed.
document.addEventListener('input', function (e) {
  var el = e.target.closest('[data-capture]'); if (el && window.__fw) window.__fw.set(el.dataset.capture, el.value);
}, true);

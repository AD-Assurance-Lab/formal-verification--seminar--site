/* math.js: render \( \) and \[ \] LaTeX to MathML with Temml (kit/vendor/temml.min.js).
   The same renderer as the course kit (kit/course.js), without the kit's slide navigation,
   so it can run under reveal.js. Copyright 2026 AD Assurance Lab. Apache License 2.0. */
(function () {
  "use strict";
  // ---------- math: render \( \) and \[ \] to MathML with Temml ----------
  function renderMath(root) {
    if (!window.temml) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        if (!/\\\(|\\\[/.test(n.nodeValue)) return NodeFilter.FILTER_REJECT;
        const p = n.parentElement;
        if (!p || p.closest("script,style,code,pre,textarea,math")) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    const re = /\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)/g;
    for (const node of nodes) {
      const text = node.nodeValue;
      const frag = document.createDocumentFragment();
      let last = 0, m;
      while ((m = re.exec(text))) {
        if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
        const display = m[1] !== undefined;
        const tex = display ? m[1] : m[2];
        const span = document.createElement("span");
        try {
          temml.render(tex, span, { displayMode: display, annotate: true });
        } catch (e) {
          span.textContent = tex;
          console.error("math error:", tex, e);
        }
        const math = span.firstElementChild;
        if (math) { math.setAttribute("alttext", tex); frag.appendChild(math); }
        last = re.lastIndex;
      }
      if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
      node.parentNode.replaceChild(frag, node);
    }
  }

  window.DeckMath = { renderMath };
})();

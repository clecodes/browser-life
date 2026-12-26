// Generated from diagram.js by scripts/build-esm.js. Do not edit.
/*
 * The drawing of a Sluice model: where each shape and line goes, as data. No DOM and no text markup.
 * The page and the React component both draw from it. `dagre` is passed in, so this file has no dependencies.
 */
const api = (function () {
  'use strict';

  const SHAPE = {
    pool: { w: 50, h: 50 }, delay: { w: 50, h: 50 }, source: { w: 54, h: 46 }, drain: { w: 54, h: 46 },
    converter: { w: 50, h: 46 }, gate: { w: 50, h: 50 }, queue: { w: 62, h: 50 }, register: { w: 74, h: 28 },
  };

  function flowLabel(f) {
    let s = f.label || (f.hasRate ? f.rateSrc : '');
    if (s.length > 26) s = s.slice(0, 24) + '…';
    return s;
  }

  function clip(nd, towards) {
    const sh = SHAPE[nd.node.type];
    const cx = nd.x;
    const cy = nd.y - 10;
    const dx = towards.x - cx;
    const dy = towards.y - cy;
    if (dy > 0 && Math.abs(dx) < Math.abs(dy) * 0.9) return { x: cx + (dx / dy) * (nd.height / 2 + 10), y: nd.y + nd.height / 2 };
    const rx = sh.w / 2 + 3;
    const ry = sh.h / 2 + 3;
    const k = 1 / Math.sqrt((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) || 1);
    return { x: cx + dx * k, y: cy + dy * k };
  }

  function pathOf(pts) {
    const p = (q) => q.x.toFixed(1) + ' ' + q.y.toFixed(1);
    if (pts.length < 3) return `M${p(pts[0])} L${p(pts[pts.length - 1])}`;
    let d = `M${p(pts[0])}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const mid = i === pts.length - 2 ? pts[i + 1] : { x: (pts[i].x + pts[i + 1].x) / 2, y: (pts[i].y + pts[i + 1].y) / 2 };
      d += ` Q${p(pts[i])} ${p(mid)}`;
    }
    return d;
  }

  function graph(dagre, P, dir, groups) {
    const g = new dagre.graphlib.Graph({ compound: true, multigraph: true });
    g.setGraph({ rankdir: dir, nodesep: dir === 'TB' ? 22 : 30, ranksep: dir === 'TB' ? 40 : 54, edgesep: 12, marginx: 14, marginy: 16 });
    g.setDefaultEdgeLabel(() => ({}));
    const textW = (s, px) => Math.ceil(String(s).length * px);
    for (const n of P.nodes) {
      const sh = SHAPE[n.type];
      g.setNode('n' + n.i, { width: Math.max(sh.w + 4, textW(n.label, 6.6) + 6), height: sh.h + 20, node: n });
    }
    const parent = new Map();
    groups.forEach((grp, k) => {
      let used = false;
      for (const id of grp.members) {
        const i = P.nodeIx.get(id);
        if (i === undefined || parent.has(i)) continue;
        if (!used) { g.setNode('g' + k, { group: grp }); used = true; }
        parent.set(i, k);
        g.setParent('n' + i, 'g' + k);
      }
    });
    for (const f of P.flows) g.setEdge('n' + f.from, 'n' + f.to, { kind: 'flow', f, width: Math.max(26, textW(flowLabel(f), 6.4) + 8), height: 30, labelpos: 'c', weight: 3 }, 'f' + f.i);
    P.triggers.forEach((t, k) => g.setEdge('n' + t.from, 'n' + t.to, { kind: 'trigger', weight: 1 }, 't' + k));
    P.deps.forEach((d, k) => { if (d.kind === 'node') g.setEdge('n' + d.node, 'n' + d.target, { kind: 'dep', weight: 1 }, 'd' + k); });
    dagre.layout(g);
    return g;
  }

  /**
   * { width, height, groups, nodes, lines, flows }. `lines` holds every line in drawing order, of kind flow, trigger or dep;
   * `flows` holds where each flow's label goes. A layout that fails with groups is made again without them.
   */
  function scene(dagre, P, dir) {
    let g;
    try { g = graph(dagre, P, dir, P.model.groups || []); } catch (e) { g = graph(dagre, P, dir, []); }
    const out = { width: Math.max(120, g.graph().width || 120), height: Math.max(120, g.graph().height || 120), groups: [], nodes: [], lines: [], flows: [] };
    for (const id of g.nodes()) {
      const nd = g.node(id);
      if (nd && nd.group) out.groups.push({ label: nd.group.label, x: nd.x - nd.width / 2, y: nd.y - nd.height / 2, width: nd.width, height: nd.height });
      else if (nd && nd.node) out.nodes.push({ i: nd.node.i, id: nd.node.id, type: nd.node.type, mode: nd.node.mode, label: nd.node.label, x: nd.x, y: nd.y - 10 });
    }
    const at = {};
    for (const e of g.edges()) {
      const ed = g.edge(e);
      const pts = ed.points.slice();
      pts[0] = clip(g.node(e.v), pts[1] || g.node(e.w));
      pts[pts.length - 1] = clip(g.node(e.w), pts[pts.length - 2] || g.node(e.v));
      const d = pathOf(pts);
      if (ed.kind === 'flow') {
        const label = flowLabel(ed.f);
        const x = ed.x !== undefined ? ed.x : (pts[0].x + pts[pts.length - 1].x) / 2;
        const y = ed.y !== undefined ? ed.y : (pts[0].y + pts[pts.length - 1].y) / 2;
        at[ed.f.i] = { x, y };
        out.lines.push({ kind: 'flow', i: ed.f.i, id: ed.f.id, d });
        out.flows.push({ i: ed.f.i, id: ed.f.id, label, x, y, labelWidth: Math.max(22, label.length * 6.4 + 8) });
      } else out.lines.push({ kind: ed.kind, d });
    }
    // a dependency that ends on a flow is a straight line to the flow's label
    for (const dep of P.deps) {
      if (dep.kind !== 'flow' || !at[dep.target]) continue;
      const to = at[dep.target];
      const from = clip(g.node('n' + dep.node), to);
      out.lines.push({ kind: 'dep', d: `M${from.x.toFixed(1)} ${from.y.toFixed(1)} L${to.x.toFixed(1)} ${(to.y - 4).toFixed(1)}` });
    }
    return out;
  }

  /** A quantity as short text. It takes the "inf" and "-inf" of a view. */
  function fmt(v) {
    if (v === Infinity || v === 'inf') return 'all';
    if (v === -Infinity || v === '-inf') return '-all';
    if (typeof v !== 'number' || v !== v) return '0';
    const a = Math.abs(v);
    if (a >= 1e6) return (v / 1e6).toFixed(a >= 1e7 ? 1 : 2) + 'M';
    if (a >= 1e4) return (v / 1e3).toFixed(a >= 1e5 ? 0 : 1) + 'k';
    if (Number.isInteger(v)) return String(v);
    if (a >= 100) return v.toFixed(0);
    if (a >= 10) return v.toFixed(1);
    return v.toFixed(2);
  }

  return { SHAPE, flowLabel, scene, fmt };
})();

export const { SHAPE, flowLabel, scene, fmt } = api;
export default api;

// Generated from sluice.js by scripts/build-esm.js. Do not edit.
/*
 * Sluice 0.1 reference engine: parser, validator, compiler and step function.
 * Plain script. In a browser it defines globalThis.Sluice; in Node it is module.exports.
 * No dependencies.
 */
const api = (function () {
  'use strict';

  const VERSION = '0.1';
  /** Every operation's result: no NaN inside an expression, one threshold for infinity, and no sign on zero. */
  const fix = (x) => (x !== x || x === 0 ? 0 : x >= 1e300 ? Infinity : x <= -1e300 ? -Infinity : x);
  const NODE_TYPES = ['source', 'pool', 'drain', 'converter', 'gate', 'delay', 'queue', 'register'];
  const MODES = ['auto', 'passive', 'interactive', 'start'];
  const KEYWORDS = new Set([
    ...NODE_TYPES, ...MODES, 'model', 'step', 'seed', 'quantities', 'param', 'end', 'plot', 'group', 'bind',
    'when', 'every', 'strict', 'push', 'pull', 'random', 'all', 'integer', 'real', 'pi',
  ]);
  const FUNCS = {
    min: [1, 99], max: [1, 99], floor: [1, 1], ceil: [1, 1], round: [1, 1], abs: [1, 1], sqrt: [1, 1], exp: [1, 1],
    ln: [1, 1], log: [1, 1], pow: [2, 2], clamp: [3, 3], if: [3, 3], d: [1, 1], rand: [0, 2], randint: [2, 2],
    chance: [1, 1], normal: [2, 2], poisson: [1, 1],
  };
  const PROPS = new Set(['in', 'out', 'cap', 'waiting', 'busy']);

  // ------------------------------------------------------------------------------------------------ tokens

  function tokenize(line) {
    const out = [];
    let i = 0;
    const n = line.length;
    while (i < n) {
      const ch = line[i];
      if (ch === ' ' || ch === '\t' || ch === '\r') { i++; continue; }
      if (ch === '#') break;
      if (ch === '"') {
        let j = i + 1;
        let s = '';
        while (j < n && line[j] !== '"') { if (line[j] === '\\' && j + 1 < n) j++; s += line[j]; j++; }
        if (j >= n) throw err('unterminated string', i);
        out.push({ t: 'str', v: s, a: i, b: j + 1 });
        i = j + 1;
        continue;
      }
      if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(line[i + 1] || ''))) {
        let j = i;
        while (j < n && /[0-9_]/.test(line[j])) j++;
        if (line[j] === '.' && /[0-9]/.test(line[j + 1] || '')) { j++; while (j < n && /[0-9]/.test(line[j])) j++; }
        const exp = /^[eE][-+]?[0-9]+/.exec(line.slice(j));
        if (exp) j += exp[0].length;
        const v = Number(line.slice(i, j).replace(/_/g, ''));
        if (!Number.isFinite(v)) throw err('number out of range', i);
        out.push({ t: 'num', v, a: i, b: j });
        i = j;
        continue;
      }
      if (/[A-Za-z_]/.test(ch)) {
        let j = i + 1;
        while (j < n && /[A-Za-z0-9_]/.test(line[j])) j++;
        out.push({ t: 'id', v: line.slice(i, j), a: i, b: j });
        i = j;
        continue;
      }
      const two = line.slice(i, i + 2);
      if (['->', '=>', '<-', '==', '!=', '<=', '>=', '&&', '||', '..'].includes(two)) {
        out.push({ t: 'op', v: two, a: i, b: i + 2 });
        i += 2;
        continue;
      }
      if ('+-*/%^(),.?:=<>!'.includes(ch)) { out.push({ t: 'op', v: ch, a: i, b: i + 1 }); i++; continue; }
      throw err(`unexpected character ${JSON.stringify(ch)}`, i);
    }
    return out;
  }

  function err(message, col) {
    const e = new Error(message);
    e.sluice = true;
    e.col = col;
    return e;
  }

  // ------------------------------------------------------------------------------------------------ expressions

  const BIN = {
    '||': 2, '&&': 3, '==': 4, '!=': 4, '<': 5, '<=': 5, '>': 5, '>=': 5, '+': 6, '-': 6, '*': 7, '/': 7, '%': 7, '^': 9,
  };

  /** Pratt parser over a token array; `cur.i` is advanced past the expression. */
  function parseExprTokens(toks, cur) {
    function peek() { return toks[cur.i]; }
    function isOp(v) { const t = peek(); return t && t.t === 'op' && t.v === v; }
    function primary() {
      const t = peek();
      if (!t) throw err('expected an expression', toks.length ? toks[toks.length - 1].b : 0);
      if (t.t === 'num') { cur.i++; return { k: 'num', v: t.v }; }
      if (t.t === 'op' && t.v === '(') {
        cur.i++;
        const e = expr(0);
        if (!isOp(')')) throw err('expected )', t.a);
        cur.i++;
        return e;
      }
      if (t.t === 'op' && (t.v === '-' || t.v === '!' || t.v === '+')) {
        cur.i++;
        const a = expr(8);
        return t.v === '+' ? a : { k: 'un', op: t.v, a };
      }
      if (t.t === 'id') {
        cur.i++;
        if (isOp('(') && Object.hasOwn(FUNCS, t.v)) {
          cur.i++;
          const args = [];
          if (!isOp(')')) {
            for (;;) {
              args.push(expr(0));
              if (isOp(',')) { cur.i++; continue; }
              break;
            }
          }
          if (!isOp(')')) throw err(`expected ) after arguments of ${t.v}`, t.a);
          cur.i++;
          const [lo, hi] = FUNCS[t.v];
          if (args.length < lo || args.length > hi) throw err(`${t.v} takes ${lo === hi ? lo : lo + ' to ' + hi} argument(s)`, t.a);
          return { k: 'call', fn: t.v, args };
        }
        if (isOp('.') && toks[cur.i + 1] && toks[cur.i + 1].t === 'id') {
          const p = toks[cur.i + 1].v;
          if (!PROPS.has(p)) throw err(`unknown property .${p}`, toks[cur.i + 1].a);
          cur.i += 2;
          return { k: 'prop', name: t.v, prop: p, a: t.a };
        }
        return { k: 'id', name: t.v, a: t.a };
      }
      throw err('expected an expression', t.a);
    }
    function expr(minPrec) {
      let left = primary();
      for (;;) {
        const t = peek();
        if (!t || t.t !== 'op') break;
        if (t.v === '?') {
          if (minPrec > 1) break;
          cur.i++;
          const a = expr(0);
          if (!isOp(':')) throw err('expected : in a ? : expression', t.a);
          cur.i++;
          const b = expr(1);
          left = { k: 'tern', c: left, a, b };
          continue;
        }
        const prec = BIN[t.v];
        if (!prec || prec < minPrec) break;
        cur.i++;
        const right = expr(t.v === '^' ? prec : prec + 1);
        left = { k: 'bin', op: t.v, a: left, b: right };
      }
      return left;
    }
    return expr(0);
  }

  function parseExpr(src) {
    const toks = tokenize(String(src));
    const cur = { i: 0 };
    const ast = parseExprTokens(toks, cur);
    if (cur.i < toks.length) throw err(`unexpected ${JSON.stringify(String(toks[cur.i].v))}`, toks[cur.i].a);
    return ast;
  }

  function exprRefs(ast, out) {
    out = out || new Set();
    (function walk(e) {
      if (!e) return;
      if (e.k === 'id' || e.k === 'prop') out.add(e.name);
      else if (e.k === 'un') walk(e.a);
      else if (e.k === 'bin') { walk(e.a); walk(e.b); }
      else if (e.k === 'tern') { walk(e.c); walk(e.a); walk(e.b); }
      else if (e.k === 'call') e.args.forEach(walk);
    })(ast);
    return out;
  }

  /** The nodes whose capacity an expression reads: the N of every N.cap. */
  function capRefs(ast, out) {
    out = out || new Set();
    (function walk(e) {
      if (e.k === 'prop' && e.prop === 'cap') out.add(e.name);
      else if (e.k === 'un') walk(e.a);
      else if (e.k === 'bin') { walk(e.a); walk(e.b); }
      else if (e.k === 'tern') { walk(e.c); walk(e.a); walk(e.b); }
      else if (e.k === 'call') e.args.forEach(walk);
    })(ast);
    return out;
  }

  // ------------------------------------------------------------------------------------------------ random

  /** mulberry32: the whole generator state is one uint32 kept in the simulation state. */
  function rnd(S) {
    let a = (S.rng = (S.rng + 0x6d2b79f5) >>> 0);
    a = Math.imul(a ^ (a >>> 15), a | 1);
    a ^= a + Math.imul(a ^ (a >>> 7), a | 61);
    return ((a ^ (a >>> 14)) >>> 0) / 4294967296;
  }
  function gauss(S) {
    let u = 0;
    while (u === 0) u = rnd(S);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd(S));
  }
  function poisson(S, lambda) {
    if (!(lambda > 0)) return 0;
    if (lambda > 30) return Math.max(0, Math.round(lambda + Math.sqrt(lambda) * gauss(S)));
    const L = Math.exp(-lambda);
    let k = 0;
    let p = 1;
    do { k++; p *= rnd(S); } while (p > L);
    return k - 1;
  }
  function binomial(S, n, p) {
    if (p <= 0 || n <= 0) return 0;
    if (p >= 1) return n;
    if (n <= 256) { let c = 0; for (let i = 0; i < n; i++) if (rnd(S) < p) c++; return c; }
    const v = Math.round(n * p + Math.sqrt(n * p * (1 - p)) * gauss(S));
    return Math.min(n, Math.max(0, v));
  }

  // ------------------------------------------------------------------------------------------------ expression compiler

  /**
   * Compile an AST to a closure over a context `c`:
   *   c.val(i)  value of node i at the start of the step      c.par[name]  parameter value
   *   c.prop(i, name)                                          c.S  the state (for random draws)   c.t  the step
   */
  function compileAst(ast, scope) {
    const f = compileNode(ast, scope);
    return (c) => fix(f(c));
  }

  /** One node of the tree. compileAst fixes what it returns, so operators only ever see fixed values. */
  function compileNode(ast, scope) {
    switch (ast.k) {
      case 'num': { const v = ast.v; return () => v; }
      case 'id': {
        const n = ast.name;
        if (n === 'all') return () => Infinity;
        if (n === 'step') return (c) => c.t;
        if (n === 'pi') return () => Math.PI;
        if (scope.params.has(n)) return (c) => c.par[n];
        if (scope.nodes.has(n)) { const i = scope.nodes.get(n); return (c) => c.val(i); }
        throw err(`unknown name ${n}`, ast.a);
      }
      case 'prop': {
        if (!scope.nodes.has(ast.name)) throw err(`unknown node ${ast.name}`, ast.a);
        const i = scope.nodes.get(ast.name);
        const p = ast.prop;
        return (c) => c.prop(i, p);
      }
      case 'un': {
        const a = compileAst(ast.a, scope);
        return ast.op === '-' ? (c) => -a(c) : (c) => (a(c) ? 0 : 1);
      }
      case 'tern': {
        const q = compileAst(ast.c, scope);
        const a = compileAst(ast.a, scope);
        const b = compileAst(ast.b, scope);
        return (c) => (q(c) ? a(c) : b(c));
      }
      case 'bin': {
        const a = compileAst(ast.a, scope);
        const b = compileAst(ast.b, scope);
        switch (ast.op) {
          case '+': return (c) => a(c) + b(c);
          case '-': return (c) => a(c) - b(c);
          case '*': return (c) => a(c) * b(c);
          case '/': return (c) => { const d = b(c); return d === 0 ? 0 : a(c) / d; };
          case '%': return (c) => { const d = b(c); return d === 0 ? 0 : a(c) % d; };
          case '^': return (c) => Math.pow(a(c), b(c));
          case '==': return (c) => (a(c) === b(c) ? 1 : 0);
          case '!=': return (c) => (a(c) !== b(c) ? 1 : 0);
          case '<': return (c) => (a(c) < b(c) ? 1 : 0);
          case '<=': return (c) => (a(c) <= b(c) ? 1 : 0);
          case '>': return (c) => (a(c) > b(c) ? 1 : 0);
          case '>=': return (c) => (a(c) >= b(c) ? 1 : 0);
          case '&&': return (c) => (a(c) && b(c) ? 1 : 0);
          case '||': return (c) => (a(c) || b(c) ? 1 : 0);
        }
        throw err(`unknown operator ${ast.op}`);
      }
      case 'call': {
        const g = ast.args.map((x) => compileAst(x, scope));
        switch (ast.fn) {
          case 'min': return (c) => { let m = Infinity; for (const f of g) m = Math.min(m, f(c)); return m; };
          case 'max': return (c) => { let m = -Infinity; for (const f of g) m = Math.max(m, f(c)); return m; };
          case 'floor': return (c) => Math.floor(g[0](c));
          case 'ceil': return (c) => Math.ceil(g[0](c));
          case 'round': return (c) => Math.round(g[0](c));
          case 'abs': return (c) => Math.abs(g[0](c));
          case 'sqrt': return (c) => Math.sqrt(Math.max(0, g[0](c)));
          case 'exp': return (c) => Math.exp(g[0](c));
          case 'ln': case 'log': return (c) => { const v = g[0](c); return v > 0 ? Math.log(v) : 0; };
          case 'pow': return (c) => Math.pow(g[0](c), g[1](c));
          case 'clamp': return (c) => Math.min(g[2](c), Math.max(g[1](c), g[0](c)));
          case 'if': return (c) => (g[0](c) ? g[1](c) : g[2](c));
          case 'd': return (c) => 1 + Math.floor(fix(rnd(c.S) * Math.max(1, Math.floor(g[0](c)))));
          case 'rand': return g.length === 0 ? (c) => rnd(c.S)
            : g.length === 1 ? (c) => rnd(c.S) * g[0](c)
            : (c) => { const lo = g[0](c); return fix(lo + fix(rnd(c.S) * fix(g[1](c) - lo))); };
          case 'randint': return (c) => { const lo = Math.ceil(g[0](c)); const hi = Math.floor(g[1](c)); return fix(lo + Math.floor(fix(rnd(c.S) * fix(fix(hi - lo) + 1)))); };
          case 'chance': return (c) => (rnd(c.S) < g[0](c) ? 1 : 0);
          case 'normal': return (c) => g[0](c) + fix(g[1](c) * gauss(c.S));
          case 'poisson': return (c) => poisson(c.S, g[0](c));
        }
      }
    }
    throw err('cannot compile expression');
  }

  // ------------------------------------------------------------------------------------------------ text parser

  function emptyModel() {
    return {
      sluice: VERSION, name: 'Untitled', step: 'step', seed: 1, quantities: 'integer',
      params: [], nodes: [], flows: [], triggers: [], ends: [], plots: [], groups: [], bindings: [],
    };
  }

  /** Parse Sluice text. Returns { model, errors: [{ line, col, message }] }; the model holds every line that parsed. */
  function parse(text) {
    const model = emptyModel();
    const errors = [];
    const lines = String(text).split('\n');
    for (let ln = 0; ln < lines.length; ln++) {
      const line = lines[ln];
      try {
        const toks = tokenize(line);
        if (toks.length) parseLine(model, toks, line);
      } catch (e) {
        if (!e.sluice) throw e;
        errors.push({ line: ln + 1, col: (e.col || 0) + 1, message: e.message });
      }
    }
    return { model, errors };
  }

  function parseLine(model, toks, line) {
    const cur = { i: 0 };
    const peek = () => toks[cur.i];
    const eat = () => toks[cur.i++];
    const isOp = (v) => { const t = peek(); return !!t && t.t === 'op' && t.v === v; };
    const isId = (v) => { const t = peek(); return !!t && t.t === 'id' && (v === undefined || t.v === v); };
    const endCol = () => (toks.length ? toks[toks.length - 1].b : 0);
    const want = (type, what) => {
      const t = peek();
      if (!t || t.t !== type) throw err(`expected ${what}`, t ? t.a : endCol());
      return eat().v;
    };
    const name = (what) => {
      const t = peek();
      if (!t || t.t !== 'id') throw err(`expected ${what}`, t ? t.a : endCol());
      if (KEYWORDS.has(t.v)) throw err(`${t.v} is a reserved word and cannot be a name`, t.a);
      return eat().v;
    };
    /** Parse an expression and return its source text. */
    const exprSrc = () => {
      const start = peek();
      if (!start) throw err('expected an expression', endCol());
      parseExprTokens(toks, cur);
      return line.slice(start.a, toks[cur.i - 1].b).trim();
    };
    const number = () => {
      let sign = 1;
      if (isOp('-')) { eat(); sign = -1; }
      return sign * want('num', 'a number');
    };
    const done = () => { if (cur.i < toks.length) throw err(`unexpected ${JSON.stringify(String(peek().v))}`, peek().a); };

    const head = toks[0];
    // flow or trigger: Id -> Id, Id => Id
    if (head.t === 'id' && toks[1] && toks[1].t === 'op' && (toks[1].v === '->' || toks[1].v === '=>')) {
      const from = name('a node name');
      const arrow = eat().v;
      const to = name('a node name');
      if (arrow === '=>') {
        const tr = { from, to };
        if (isId('when')) { eat(); tr.when = exprSrc(); }
        done();
        model.triggers.push(tr);
        return;
      }
      const f = { from, to };
      if (isOp(':')) { eat(); f.rate = exprSrc(); }
      while (cur.i < toks.length) {
        const t = peek();
        if (t.t === 'str') { f.label = eat().v; continue; }
        if (isId('when')) { eat(); f.when = exprSrc(); continue; }
        if (isId('every')) { eat(); f.every = want('num', 'a whole number of steps'); continue; }
        if (isId('strict')) { eat(); f.strict = true; continue; }
        throw err(`unexpected ${JSON.stringify(String(t.v))} in a flow`, t.a);
      }
      model.flows.push(f);
      return;
    }
    if (head.t !== 'id') throw err('expected a statement', head.a);
    const kw = eat().v;
    switch (kw) {
      case 'model': model.name = want('str', 'a name in quotes'); done(); return;
      case 'step': model.step = want('str', 'a step label in quotes'); done(); return;
      case 'seed': model.seed = want('num', 'a number') >>> 0; done(); return;
      case 'quantities': {
        const v = want('id', 'integer or real');
        if (v !== 'integer' && v !== 'real') throw err('quantities is integer or real', toks[1].a);
        model.quantities = v;
        done();
        return;
      }
      case 'param': {
        const p = { id: name('a parameter name') };
        if (!isOp('=')) throw err('expected = and a value', peek() ? peek().a : endCol());
        eat();
        p.value = number();
        if (isOp('(')) {
          eat();
          p.min = number();
          if (!isOp('..')) throw err('expected .. in a range, as in (0..10)', peek() ? peek().a : endCol());
          eat();
          p.max = number();
          if (!isOp(')')) throw err('expected )', peek() ? peek().a : endCol());
          eat();
        }
        if (peek() && peek().t === 'str') p.label = eat().v;
        done();
        model.params.push(p);
        return;
      }
      case 'register': {
        const n = { id: name('a register name'), type: 'register' };
        if (peek() && peek().t === 'str') n.label = eat().v;
        if (!isOp('=')) throw err('a register needs = and an expression', peek() ? peek().a : endCol());
        eat();
        n.expr = exprSrc();
        if (isId('unit')) { eat(); if (!isOp('=')) throw err('expected ='); eat(); n.unit = want('str', 'a unit in quotes'); }
        done();
        model.nodes.push(n);
        return;
      }
      case 'source': case 'pool': case 'drain': case 'converter': case 'gate': case 'delay': case 'queue': {
        const n = { id: name('a node name'), type: kw };
        if (peek() && peek().t === 'str') n.label = eat().v;
        if (isOp('=')) { eat(); n.initial = exprSrc(); }
        while (cur.i < toks.length) {
          const t = peek();
          if (t.t !== 'id') throw err(`unexpected ${JSON.stringify(String(t.v))}`, t.a);
          eat();
          if (MODES.includes(t.v)) { n.mode = t.v; continue; }
          if (t.v === 'push') { n.push = true; continue; }
          if (t.v === 'pull') { n.push = false; continue; }
          if (t.v === 'random') { n.random = true; continue; }
          if (t.v === 'when') { n.when = exprSrc(); continue; }
          if (['cap', 'time', 'workers', 'limit'].includes(t.v)) {
            if (!isOp('=')) throw err(`expected = after ${t.v}`, t.b);
            eat();
            n[t.v] = exprSrc();
            continue;
          }
          if (t.v === 'unit') {
            if (!isOp('=')) throw err('expected = after unit', t.b);
            eat();
            n.unit = want('str', 'a unit in quotes');
            continue;
          }
          throw err(`unknown option ${t.v}`, t.a);
        }
        model.nodes.push(n);
        return;
      }
      case 'end': {
        if (!isId('when')) throw err('expected: end when <condition>', peek() ? peek().a : endCol());
        eat();
        const e = { when: exprSrc() };
        if (peek() && peek().t === 'str') e.label = eat().v;
        done();
        model.ends.push(e);
        return;
      }
      case 'plot': {
        for (;;) { model.plots.push(name('a node name')); if (isOp(',')) { eat(); continue; } break; }
        done();
        return;
      }
      case 'group': {
        const g = { label: want('str', 'a group label in quotes'), members: [] };
        if (!isOp(':')) throw err('expected : and a list of nodes', peek() ? peek().a : endCol());
        eat();
        for (;;) { g.members.push(name('a node name')); if (isOp(',')) { eat(); continue; } break; }
        done();
        model.groups.push(g);
        return;
      }
      case 'bind': {
        const b = { node: name('a node name') };
        if (!isOp('<-')) throw err('expected <- and a metric key in quotes', peek() ? peek().a : endCol());
        eat();
        b.key = want('str', 'a metric key in quotes');
        done();
        model.bindings.push(b);
        return;
      }
    }
    throw err(`unknown statement ${kw}`, head.a);
  }

  // ------------------------------------------------------------------------------------------------ printer

  const q = (s) => '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';

  /** Print a model as Sluice text. parse(print(m)).model equals m for every valid model. */
  function print(m) {
    const L = [];
    L.push(`model ${q(m.name)}`);
    if (m.step && m.step !== 'step') L.push(`step ${q(m.step)}`);
    L.push(`seed ${m.seed >>> 0}`);
    if (m.quantities === 'real') L.push('quantities real');
    if (m.params.length) L.push('');
    for (const p of m.params) {
      L.push(`param ${p.id} = ${p.value}` + (p.min !== undefined ? ` (${p.min}..${p.max})` : '') + (p.label ? ' ' + q(p.label) : ''));
    }
    L.push('');
    for (const n of m.nodes) {
      if (n.type === 'register') {
        L.push(`register ${n.id}` + (n.label ? ' ' + q(n.label) : '') + ` = ${n.expr}` + (n.unit ? ` unit=${q(n.unit)}` : ''));
        continue;
      }
      let s = `${n.type} ${n.id}`;
      if (n.label) s += ' ' + q(n.label);
      if (n.initial !== undefined) s += ` = ${n.initial}`;
      for (const k of ['cap', 'time', 'workers', 'limit']) if (n[k] !== undefined) s += ` ${k}=${n[k]}`;
      if (n.unit) s += ` unit=${q(n.unit)}`;
      if (n.random) s += ' random';
      if (n.push) s += ' push';
      if (n.mode && n.mode !== 'auto') s += ' ' + n.mode;
      if (n.when !== undefined) s += ` when ${n.when}`;
      L.push(s);
    }
    L.push('');
    for (const f of m.flows) {
      let s = `${f.from} -> ${f.to}`;
      if (f.rate !== undefined) s += ` : ${f.rate}`;
      if (f.label) s += ' ' + q(f.label);
      if (f.every !== undefined) s += ` every ${f.every}`;
      if (f.strict) s += ' strict';
      if (f.when !== undefined) s += ` when ${f.when}`;
      L.push(s);
    }
    for (const t of m.triggers) L.push(`${t.from} => ${t.to}` + (t.when !== undefined ? ` when ${t.when}` : ''));
    if (m.ends.length || m.plots.length || m.groups.length || m.bindings.length) L.push('');
    for (const e of m.ends) L.push(`end when ${e.when}` + (e.label ? ' ' + q(e.label) : ''));
    for (const g of m.groups) L.push(`group ${q(g.label)}: ${g.members.join(', ')}`);
    for (const b of m.bindings) L.push(`bind ${b.node} <- ${q(b.key)}`);
    if (m.plots.length) L.push(`plot ${m.plots.join(', ')}`);
    return L.join('\n') + '\n';
  }

  // ------------------------------------------------------------------------------------------------ compiler

  /**
   * Validate and compile a model (the JSON form). Returns { program, errors: [message] }; program is null when
   * there are errors.
   */
  function compile(model) {
    const errors = [];
    const m = model;
    if (m.sluice !== undefined && String(m.sluice).split('.')[0] !== VERSION.split('.')[0]) errors.push(`this engine reads Sluice ${VERSION}; the model says ${m.sluice}`);
    const nodeIx = new Map();
    const params = new Set();
    for (const p of m.params || []) {
      if (params.has(p.id)) errors.push(`parameter ${p.id} is declared twice`);
      if (!Number.isFinite(p.value)) errors.push(`parameter ${p.id}: the value must be a finite number`);
      params.add(p.id);
    }
    (m.nodes || []).forEach((n, i) => {
      if (!NODE_TYPES.includes(n.type)) errors.push(`${n.id}: unknown node type ${n.type}`);
      if (nodeIx.has(n.id)) errors.push(`node ${n.id} is declared twice`);
      if (params.has(n.id)) errors.push(`${n.id} is both a parameter and a node`);
      nodeIx.set(n.id, i);
    });
    const scope = { nodes: nodeIx, params };
    const asts = [];
    const cx = (src, where, dflt) => {
      if (src === undefined || src === null || src === '') return dflt === undefined ? null : () => dflt;
      try {
        const ast = parseExpr(typeof src === 'number' ? String(src) : src);
        asts.push(ast);
        const fn = compileAst(ast, scope);
        fn.refs = exprRefs(ast);
        fn.capRefs = capRefs(ast);
        return fn;
      } catch (e) {
        if (!e.sluice) throw e;
        errors.push(`${where}: ${e.message}`);
        return () => 0;
      }
    };

    const N = (m.nodes || []).map((n, i) => ({
      i, id: n.id, type: n.type, label: n.label || n.id, unit: n.unit || '', mode: n.mode || 'auto', push: !!n.push, random: !!n.random,
      initial: cx(n.initial, `${n.id} initial value`, 0), cap: cx(n.cap, `${n.id} cap`), time: cx(n.time, `${n.id} time`, 1),
      workers: cx(n.workers, `${n.id} workers`, 1), limit: cx(n.limit, `${n.id} limit`, 1), when: cx(n.when, `${n.id} guard`),
      expr: n.type === 'register' ? cx(n.expr, `register ${n.id}`, 0) : null,
      ins: [], outs: [], driven: [],
    }));
    const seen = new Map();
    const F = (m.flows || []).map((f, i) => {
      const a = nodeIx.get(f.from);
      const b = nodeIx.get(f.to);
      if (a === undefined) errors.push(`flow ${f.from} -> ${f.to}: unknown node ${f.from}`);
      if (b === undefined) errors.push(`flow ${f.from} -> ${f.to}: unknown node ${f.to}`);
      let id = f.id || `${f.from}>${f.to}`;
      const k = seen.get(id) || 0;
      seen.set(id, k + 1);
      if (k) id += '#' + (k + 1);
      const where = `flow ${f.from} -> ${f.to}`;
      const flow = {
        i, id, from: a, to: b, hasRate: f.rate !== undefined && f.rate !== null && f.rate !== '',
        rate: cx(f.rate, where, 1), rateSrc: f.rate === undefined ? '' : String(f.rate), when: cx(f.when, where + ' guard'),
        every: f.every ? Math.max(1, Math.floor(f.every)) : 0, strict: !!f.strict, label: f.label || '', driver: -1,
      };
      if (a === undefined || b === undefined) return flow;
      const o = N[a];
      const t = N[b];
      if (a === b) errors.push(`${where}: a flow cannot loop onto its own node`);
      if (o.type === 'register' || t.type === 'register') errors.push(`${where}: a register cannot take part in a flow`);
      if (o.type === 'drain') errors.push(`${where}: a drain has no outgoing flows`);
      if (t.type === 'source') errors.push(`${where}: a source has no incoming flows`);
      flow.driver = o.type === 'pool' && !o.push ? b : a;
      o.outs.push(flow);
      t.ins.push(flow);
      return flow;
    });
    for (const n of N) {
      if ((n.type === 'delay' || n.type === 'queue') && n.outs.length > 1) errors.push(`${n.id}: a ${n.type} takes at most one outgoing flow; add a gate to split`);
      if (n.type === 'gate' && n.outs.length === 0) errors.push(`${n.id}: a gate needs at least one outgoing flow`);
      // flows this node moves by the generic rule when it fires
      if (n.type === 'source' || (n.type === 'pool' && n.push)) n.driven = n.outs.slice();
      else if (n.type !== 'register') n.driven = n.ins.filter((f) => f.driver === n.i);
    }
    const T = (m.triggers || []).map((t) => {
      const a = nodeIx.get(t.from);
      const b = nodeIx.get(t.to);
      if (a === undefined) errors.push(`trigger ${t.from} => ${t.to}: unknown node ${t.from}`);
      if (b === undefined) errors.push(`trigger ${t.from} => ${t.to}: unknown node ${t.to}`);
      return { from: a, to: b, when: cx(t.when, `trigger ${t.from} => ${t.to}`) };
    });
    const E = (m.ends || []).map((e, i) => ({ when: cx(e.when, `end condition ${i + 1}`, 0), label: e.label || e.when }));
    for (const id of m.plots || []) if (!nodeIx.has(id)) errors.push(`plot: unknown node ${id}`);
    for (const g of m.groups || []) for (const id of g.members) if (!nodeIx.has(id)) errors.push(`group ${g.label}: unknown node ${id}`);
    for (const b of m.bindings || []) {
      // a bound parameter is an input, which a measurement sets
      if (params.has(b.node)) continue;
      if (!nodeIx.has(b.node)) errors.push(`bind: unknown node ${b.node}`);
      else if (['register', 'gate', 'converter', 'delay'].includes(N[nodeIx.get(b.node)].type)) errors.push(`bind ${b.node}: only pools, queues, sources and drains can be bound`);
    }

    // cycles: a register's value and a node's capacity are computed on demand, so neither may lead back to itself
    const reads = (fn) => {
      const out = [];
      if (!fn || !fn.refs) return out;
      for (const r of fn.refs) if (nodeIx.has(r) && N[nodeIx.get(r)].type === 'register') out.push('register ' + r);
      for (const r of fn.capRefs) if (nodeIx.has(r) && N[nodeIx.get(r)].cap) out.push('cap of ' + r);
      return out;
    };
    const lazy = new Map();
    for (const n of N) if (n.type === 'register') lazy.set('register ' + n.id, reads(n.expr));
    for (const n of N) if (n.cap) lazy.set('cap of ' + n.id, reads(n.cap));
    const mark = new Map();
    /** The first register or capacity found on a cycle, or null. */
    const visit = (key) => {
      if (mark.get(key) === 2) return null;
      if (mark.get(key) === 1) return key;
      mark.set(key, 1);
      for (const d of lazy.get(key)) { const hit = visit(d); if (hit) return hit; }
      mark.set(key, 2);
      return null;
    };
    for (const key of lazy.keys()) { const hit = visit(key); if (hit) { errors.push(`${hit} depends on itself`); break; } }

    // dependencies: which node each expression reads (drawn as dashed lines)
    const deps = [];
    const addDeps = (fn, kind, target, skip) => {
      if (!fn || !fn.refs) return;
      for (const r of fn.refs) {
        if (!nodeIx.has(r)) continue;
        const i = nodeIx.get(r);
        if (skip && skip.includes(i)) continue;
        if (!deps.some((d) => d.node === i && d.kind === kind && d.target === target)) deps.push({ node: i, kind, target });
      }
    };
    for (const f of F) { addDeps(f.rate, 'flow', f.i, [f.from, f.to]); addDeps(f.when, 'flow', f.i, [f.from, f.to]); }
    for (const n of N) for (const k of ['cap', 'time', 'workers', 'limit', 'when', 'expr']) addDeps(n[k], 'node', n.i, [n.i]);

    if (errors.length) return { program: null, errors };
    return {
      program: {
        model: m, nodes: N, flows: F, triggers: T, ends: E, deps, nodeIx, integer: m.quantities !== 'real',
        params: Object.fromEntries((m.params || []).map((p) => [p.id, p.value])),
        plots: (m.plots && m.plots.length ? m.plots : N.filter((n) => n.type === 'pool' || n.type === 'queue').map((n) => n.id)).map((id) => nodeIx.get(id)),
        bindings: (m.bindings || []).map((b) => (params.has(b.node) ? { param: b.node, key: b.key } : { node: nodeIx.get(b.node), key: b.key })),
      },
      errors,
    };
  }

  // ------------------------------------------------------------------------------------------------ state

  function init(P, opts) {
    opts = opts || {};
    const n = P.nodes.length;
    const nf = P.flows.length;
    const S = {
      step: 0, rng: (opts.seed !== undefined ? opts.seed : P.model.seed) >>> 0,
      par: { ...P.params, ...opts.params },
      v: new Array(n).fill(0), tot: new Array(n).fill(0), done: new Array(n).fill(0),
      transit: P.nodes.map(() => []), buf: new Array(nf).fill(0), carry: new Array(nf).fill(0), gdef: new Array(nf).fill(0),
      lastIn: new Array(n).fill(0), lastOut: new Array(n).fill(0), moved: new Array(nf).fill(0), fired: new Array(n).fill(0),
      triggered: [], ended: null,
    };
    const c = context(P, S);
    for (const node of P.nodes) {
      if (node.type === 'pool' || node.type === 'queue') {
        let x = Math.max(0, num(node.initial(c)));
        if (P.integer) x = Math.round(x);
        S.v[node.i] = x;
      }
    }
    return S;
  }

  function clone(S) {
    return {
      step: S.step, rng: S.rng, par: { ...S.par }, v: S.v.slice(), tot: S.tot.slice(), done: S.done.slice(),
      transit: S.transit.map((b) => b.map((x) => [x[0], x[1]])), buf: S.buf.slice(), carry: S.carry.slice(), gdef: S.gdef.slice(),
      lastIn: S.lastIn.slice(), lastOut: S.lastOut.slice(), moved: S.moved.slice(), fired: S.fired.slice(),
      triggered: S.triggered.slice(), ended: S.ended,
    };
  }

  const num = (x) => (typeof x === 'number' && x === x ? x : 0);
  const busyOf = (S, i) => { let b = S.done[i]; for (const x of S.transit[i]) b = fix(b + x[1]); return b; };

  /** Value of node i as expressions see it, read from the state as it stands. */
  function valueOf(P, S, i, c) {
    const node = P.nodes[i];
    switch (node.type) {
      case 'pool': case 'delay': return S.v[i];
      case 'queue': return fix(S.v[i] + busyOf(S, i));
      case 'register': return num(node.expr(c || context(P, S, true)));
      default: return S.tot[i];
    }
  }

  /**
   * An evaluation context that memoises node values, so every expression in a step sees the same snapshot.
   * With `peek` it is for reading only: random draws in registers do not advance the run's generator.
   */
  function context(P, S, peek) {
    const memo = new Array(P.nodes.length);
    const busy = new Array(P.nodes.length).fill(0);
    // a capacity is computed once, like a register; held before it is limited to 0 or more
    const caps = new Array(P.nodes.length);
    // a peeking context draws from a copy of the generator, so reading values never changes a run
    const R = peek ? Object.create(S) : S;
    const c = {
      S: R, t: S.step, par: S.par,
      val(i) {
        if (memo[i] === undefined) {
          if (busy[i]) return 0;
          busy[i] = 1;
          memo[i] = valueOf(P, S, i, c);
          busy[i] = 0;
        }
        return memo[i];
      },
      prop(i, p) {
        const node = P.nodes[i];
        switch (p) {
          case 'in': return S.lastIn[i];
          case 'out': return S.lastOut[i];
          case 'cap':
            if (caps[i] === undefined) caps[i] = node.cap ? num(node.cap(c)) : Infinity;
            return caps[i];
          case 'waiting': return node.type === 'queue' ? snapV[i] : c.val(i);
          case 'busy': return node.type === 'queue' ? snapBusy[i] : 0;
        }
        return 0;
      },
    };
    const snapV = S.v.slice();
    const snapBusy = P.nodes.map((n) => (n.type === 'queue' ? busyOf(S, n.i) : 0));
    // freeze the snapshot now: later mutations of S must not leak into this step's expressions
    for (const n of P.nodes) if (n.type !== 'register') memo[n.i] = valueOf(P, S, n.i, c);
    return c;
  }

  // ------------------------------------------------------------------------------------------------ step

  /**
   * Advance the state by one step, in place, and return it. `clicks` is a list of node ids fired by hand this step.
   * Use step(P, clone(S)) to keep the old state.
   */
  function step(P, S, clicks) {
    if (S.ended) return S;
    const t = S.step;
    const N = P.nodes;
    const c = context(P, S);
    const n = N.length;
    const int = P.integer;
    const avail = S.v.slice();
    /** What each capped node held when the step began: room is measured against this, so it is the same for every claimant. */
    const held0 = N.map((node) => (node.type === 'queue' ? fix(S.v[node.i] + busyOf(S, node.i)) : S.v[node.i]));
    const incoming = new Array(n).fill(0);
    const bufIn = new Array(P.flows.length).fill(0);
    const nin = new Array(n).fill(0);
    const nout = new Array(n).fill(0);
    const moved = new Array(P.flows.length).fill(0);

    const capOf = (i) => Math.max(0, c.prop(i, 'cap'));
    const roomOf = (i) => {
      const node = N[i];
      if (node.type !== 'pool' && node.type !== 'queue') return Infinity;
      const cap = capOf(i);
      // an uncapped node has room whatever it holds, infinity included
      return cap === Infinity ? Infinity : Math.max(0, fix(cap - held0[i] - incoming[i]));
    };
    const flowOn = (f) => {
      if (f.every && (t + 1) % f.every !== 0) return false;
      if (f.when && !f.when(c)) return false;
      return true;
    };
    const rateOf = (f) => { const r = num(f.rate(c)); return r > 0 ? r : 0; };

    /** Hand n units to node i. Returns how many it accepted. */
    function deliver(i, amount, f, depth) {
      if (!(amount > 0)) return 0;
      const node = N[i];
      let a = amount;
      switch (node.type) {
        case 'pool': a = Math.min(amount, roomOf(i)); incoming[i] = fix(incoming[i] + a); break;
        case 'queue': a = Math.min(amount, roomOf(i)); incoming[i] = fix(incoming[i] + a); break;
        case 'drain': S.tot[i] = fix(S.tot[i] + amount); break;
        case 'converter': bufIn[f.i] = fix(bufIn[f.i] + amount); break;
        case 'delay': {
          const tm = Math.max(1, Math.round(num(node.time(c))));
          const b = S.transit[i];
          const hit = b.find((x) => x[0] === t + tm);
          if (hit) hit[1] = fix(hit[1] + amount); else b.push([t + tm, amount]);
          S.v[i] = fix(S.v[i] + amount);
          break;
        }
        case 'gate': a = route(i, amount, depth || 0); break;
        default: a = 0;
      }
      nin[i] = fix(nin[i] + a);
      return a;
    }

    /** left * w / W. The product of two finite numbers can overflow a double, and then the ratio comes first. */
    const portion = (left, w, W) => {
      const p = left * w;
      // rounding can lift a share of nearly 1e300 over the threshold, so it is held to what there is
      return fix(Math.min(p === Infinity && left !== Infinity ? left * (w / W) : p / W, left));
    };

    /** Split n units arriving at gate g across its outgoing flows. Returns how many found a home. */
    function route(g, amount, depth) {
      if (depth > 16) return 0;
      const node = N[g];
      let open = [];
      for (const f of node.outs) if (flowOn(f)) { const w = rateOf(f); if (w > 0) open.push({ f, w }); }
      let left = amount;
      let placed = 0;
      for (let pass = 0; pass < 8 && left > 0 && open.length; pass++) {
        // outputs with weight `all` share first and equally; the others stay open for what those refuse
        const top = open.filter((o) => o.w === Infinity);
        const use = top.length ? top.map((o) => ({ f: o.f, w: 1 })) : open;
        // weights are finite here and only their ratios matter, so their sum is not cut off at 1e300
      const W = use.reduce((s, o) => s + o.w, 0);
        const share = new Map();
        if (!int) {
          if (node.random) {
            let r = rnd(S) * W;
            let pick = use[use.length - 1];
            for (const o of use) { r -= o.w; if (r < 0) { pick = o; break; } }
            share.set(pick.f, left);
          } else for (const o of use) share.set(o.f, portion(left, o.w, W));
        } else if (node.random) {
          let rest = left;
          let wRest = W;
          use.forEach((o, k) => {
            const cnt = k === use.length - 1 ? rest : fix(binomial(S, rest, o.w / wRest));
            share.set(o.f, cnt);
            rest = fix(rest - cnt);
            wRest -= o.w;
          });
        } else {
          let taken = 0;
          // refused units are owed on top of a share, so the furthest behind takes first from what there is
          const due = use.slice().sort((a, b) => (S.gdef[a.f.i] > S.gdef[b.f.i] ? -1 : S.gdef[a.f.i] < S.gdef[b.f.i] ? 1 : 0));
          for (const o of due) {
            const exact = fix(portion(left, o.w, W) + S.gdef[o.f.i]);
            const want = Math.floor(exact + 1e-9);
            const spare = left === Infinity ? Infinity : Math.max(0, fix(left - taken));
            const cnt = Math.max(0, Math.min(want, spare));
            S.gdef[o.f.i] = fix(exact - cnt);
            share.set(o.f, cnt);
            taken = fix(taken + cnt);
          }
          // summed in the order of the outputs: past 2^53 the order decides the remainder
          const given = use.reduce((s, o) => fix(s + share.get(o.f)), 0);
          let extra = fix(left - given);
          while (extra > 0) {
            let best = use[0];
            for (const o of use) if (S.gdef[o.f.i] > S.gdef[best.f.i] + 1e-12) best = o;
            // a large remainder is rounding error in quantities past 2^53; one at a time it might never run out
            const some = extra > 1000 ? extra : 1;
            share.set(best.f, fix(share.get(best.f) + some));
            S.gdef[best.f.i] = fix(S.gdef[best.f.i] - some);
            extra = fix(extra - some);
          }
        }
        const still = [];
        for (const o of open) {
          const cnt = share.get(o.f) || 0;
          const a = cnt > 0 ? deliver(o.f.to, cnt, o.f, depth + 1) : 0;
          moved[o.f.i] = fix(moved[o.f.i] + a);
          placed = fix(placed + a);
          left = fix(left - a);
          if (a >= cnt) still.push(o);
          // no deficit for a refused infinite share: it could never be repaid, and would outbid every later split
          else if (int && !node.random && cnt !== Infinity) S.gdef[o.f.i] = fix(S.gdef[o.f.i] + fix(cnt - a));
        }
        if (still.length === open.length) break;
        open = still;
      }
      // finite shares can add up to 1e300, which would take an infinite amount from a finite stock
      placed = Math.min(placed, amount);
      S.tot[g] = fix(S.tot[g] + placed);
      nout[g] = fix(nout[g] + placed);
      return placed;
    }

    /** Move one ordinary flow: from a source or pool to anything. */
    function moveFlow(f) {
      if (!flowOn(f)) return;
      const o = N[f.from];
      let want = rateOf(f);
      if (int && want !== Infinity) {
        const x = want + S.carry[f.i];
        want = Math.floor(x + 1e-9);
        S.carry[f.i] = x - want;
      }
      if (!(want > 0)) return;
      const have = o.type === 'source' ? (want === Infinity ? 0 : want) : avail[f.from];
      let amount = Math.min(want, have);
      if (f.strict && (amount < want || roomOf(f.to) < want)) return;
      if (!(amount > 0)) return;
      const a = deliver(f.to, amount, f, 0);
      if (!(a > 0)) return;
      if (o.type === 'source') S.tot[f.from] = fix(S.tot[f.from] + a);
      else { avail[f.from] = fix(avail[f.from] - a); S.v[f.from] = fix(S.v[f.from] - a); }
      nout[f.from] = fix(nout[f.from] + a);
      moved[f.i] = fix(moved[f.i] + a);
    }

    function convert(node) {
      const i = node.i;
      const amt = (f) => { const r = rateOf(f); return int ? Math.round(r) : r; };
      const ins = node.ins.filter(flowOn).map((f) => ({ f, need: amt(f) })).filter((x) => x.need > 0);
      const outs = node.outs.filter(flowOn).map((f) => ({ f, make: amt(f) })).filter((x) => x.make > 0);
      let k = Math.max(0, Math.floor(num(node.limit(c))));
      const reachOf = (f) => fix(S.buf[f.i] + (f.driver === i ? avail[f.from] : 0));
      for (const x of ins) {
        k = Math.min(k, Math.floor(fix(reachOf(x.f) / x.need) + 1e-9));
      }
      for (const x of outs) { const room = roomOf(x.f.to); if (room !== Infinity) k = Math.min(k, Math.floor(fix(room / x.make) + 1e-9)); }
      if (!(k > 0)) return;
      for (const x of ins) {
        let used = fix(k * x.need);
        // a batch count past 1e300 is infinite, but the input it was counted from may not be
        if (used === Infinity) used = reachOf(x.f);
        const lack = fix(used - S.buf[x.f.i]);
        if (lack > 0) {
          avail[x.f.from] = fix(avail[x.f.from] - lack);
          S.v[x.f.from] = fix(S.v[x.f.from] - lack);
          nout[x.f.from] = fix(nout[x.f.from] + lack);
          nin[i] = fix(nin[i] + lack);
          moved[x.f.i] = fix(moved[x.f.i] + lack);
          S.buf[x.f.i] = fix(S.buf[x.f.i] + lack);
        }
        S.buf[x.f.i] = fix(S.buf[x.f.i] - used);
      }
      for (const x of outs) {
        const a = deliver(x.f.to, fix(k * x.make), x.f, 0);
        moved[x.f.i] = fix(moved[x.f.i] + a);
        nout[i] = fix(nout[i] + a);
      }
      S.tot[i] = fix(S.tot[i] + k);
    }

    /** Units whose time is up leave a delay or a queue, as far as the target takes them. */
    function release(node) {
      const i = node.i;
      const b = S.transit[i];
      for (let k = b.length - 1; k >= 0; k--) if (b[k][0] <= t) { S.done[i] = fix(S.done[i] + b[k][1]); b.splice(k, 1); }
      if (!(S.done[i] > 0)) return;
      const f = node.outs[0];
      let a = S.done[i];
      if (f) {
        if (!flowOn(f)) return;
        if (f.hasRate) a = Math.min(a, rateOf(f));
        a = deliver(f.to, a, f, 0);
        moved[f.i] = fix(moved[f.i] + a);
      }
      S.done[i] = fix(S.done[i] - a);
      if (node.type === 'delay') S.v[i] = fix(S.v[i] - a);
      else S.tot[i] = fix(S.tot[i] + a);
      nout[i] = fix(nout[i] + a);
    }

    function serve(node) {
      const i = node.i;
      release(node);
      const workers = Math.max(0, Math.floor(num(node.workers(c))));
      let free = workers - busyOf(S, i);
      let start = Math.min(free, Math.floor(avail[i] + 1e-9), 100000);
      const b = S.transit[i];
      for (; start > 0; start--) {
        const tm = Math.max(1, Math.round(num(node.time(c))));
        const hit = b.find((x) => x[0] === t + tm);
        if (hit) hit[1] += 1; else b.push([t + tm, 1]);
        avail[i] -= 1;
        S.v[i] -= 1;
      }
    }

    // 1. who fires
    const fired = new Array(n).fill(0);
    for (const node of N) {
      if (node.type === 'register') continue;
      let on = node.mode === 'auto' || (node.mode === 'start' && t === 0) || S.triggered.includes(node.i) || (clicks && clicks.includes(node.id));
      if (on && node.when && !node.when(c)) on = false;
      fired[node.i] = on ? 1 : 0;
    }
    // 2. fire in declaration order
    for (const node of N) {
      if (!fired[node.i]) continue;
      if (node.type === 'converter') convert(node);
      else if (node.type === 'delay') release(node);
      else if (node.type === 'queue') serve(node);
      if (node.type !== 'converter') for (const f of node.driven) moveFlow(f);
    }
    // 3. commit what arrived
    for (let i = 0; i < n; i++) if (incoming[i]) S.v[i] = fix(S.v[i] + incoming[i]);
    for (let k = 0; k < bufIn.length; k++) if (bufIn[k]) S.buf[k] = fix(S.buf[k] + bufIn[k]);
    // 4. triggers for the next step (guards read the same start-of-step snapshot)
    const next = [];
    for (const tr of P.triggers) {
      if (nin[tr.from] + nout[tr.from] > 0 && (!tr.when || tr.when(c)) && !next.includes(tr.to)) next.push(tr.to);
    }
    S.triggered = next;
    S.lastIn = nin;
    S.lastOut = nout;
    S.moved = moved;
    S.fired = fired;
    S.step = t + 1;
    // 5. end conditions read the committed state
    if (P.ends.length) {
      const c2 = context(P, S);
      for (const e of P.ends) if (e.when(c2)) { S.ended = e.label; break; }
    }
    return S;
  }

  // Results are keyed by names from the model, and a model may name anything __proto__ or toString. So each object is built
  // from entries, which adds the key; assigning to it would set a prototype or find an inherited property.

  /** Read every node's value from a state: { id: value }. */
  /**
   * Change a parameter of a running model, as a slider does. The next step uses the value. A declared range is not
   * applied: it is a hint for a page, and init does not apply it either. observe sets only parameters the model binds.
   */
  function setParam(P, S, id, value) {
    if (!Object.prototype.hasOwnProperty.call(P.params, id)) throw new Error(`unknown parameter ${id}`);
    if (typeof value !== 'number' || value !== value) throw new Error(`parameter ${id}: the value must be a number`);
    S.par[id] = fix(value);
    return S;
  }

  function read(P, S) {
    const c = context(P, S, true);
    return Object.fromEntries(P.nodes.map((node) => [node.id, c.val(node.i)]));
  }

  /**
   * Live mode. Overwrite bound nodes with observed values, after a step. `obs` is { nodeId: number }.
   * Returns { nodeId: { predicted, observed, error } }, where predicted is what the model held before the overwrite.
   * A name that is a bound parameter sets the parameter, to a value that may be negative, and is not in the report.
   */
  function observe(P, S, obs) {
    const report = [];
    for (const id of Object.keys(obs)) {
      const i = P.nodeIx.get(id);
      if (i === undefined) {
        // only a parameter the model binds: a caller must not change a constant by naming it
        if (P.bindings.some((b) => b.param === id)) S.par[id] = fix(num(obs[id]));
        continue;
      }
      const node = P.nodes[i];
      const seen = fix(Math.max(0, num(obs[id])));
      let predicted;
      if (node.type === 'pool') { predicted = S.v[i]; S.v[i] = seen; }
      else if (node.type === 'queue') { predicted = S.v[i]; S.v[i] = seen; }
      else if (node.type === 'source' || node.type === 'drain') { predicted = S.tot[i]; S.tot[i] = seen; }
      else continue;
      report.push([id, { predicted, observed: seen, error: fix(predicted - seen) }]);
    }
    return Object.fromEntries(report);
  }

  /**
   * What a page shows of a state, as plain JSON: { step, ended, params, nodes, flows, errors }. `errors` is what observe
   * returned for the step, if anything was measured. Infinity is written "inf" and minus infinity "-inf". Values are computed first, in declaration order, so they equal those of read; then each
   * node's cap and workers. Viewing never advances the generator.
   */
  function view(P, S, errors) {
    const c = context(P, S, true);
    const values = P.nodes.map((node) => c.val(node.i));
    const nodes = P.nodes.map((node) => {
      const out = { value: wire(values[node.i]), in: wire(S.lastIn[node.i]), out: wire(S.lastOut[node.i]), fired: !!S.fired[node.i] };
      if (node.cap) out.cap = wire(c.prop(node.i, 'cap'));
      if (node.type === 'queue') {
        out.waiting = wire(c.prop(node.i, 'waiting'));
        out.busy = wire(c.prop(node.i, 'busy'));
        out.workers = wire(Math.max(0, Math.floor(num(node.workers(c)))));
      }
      return [node.id, out];
    });
    return {
      step: S.step, ended: S.ended,
      params: Object.fromEntries(Object.entries(S.par).map(([id, v]) => [id, wire(v)])),
      nodes: Object.fromEntries(nodes),
      flows: Object.fromEntries(P.flows.map((f) => [f.id, wire(S.moved[f.i])])),
      errors: Object.fromEntries(Object.entries(errors || {}).map(([id, e]) => [
        id, { predicted: wire(e.predicted), observed: wire(e.observed), error: wire(e.error) },
      ])),
    };
  }

  /** JSON cannot carry infinity. A parameter set by a caller may be 1e300 or more, so the threshold is applied here too. */
  const wire = (v) => { const x = fix(v); return x === Infinity ? 'inf' : x === -Infinity ? '-inf' : x; };

  /** Total resources held anywhere in the model (pools, queues, delays and converter buffers). */
  function held(P, S) {
    let sum = 0;
    for (const node of P.nodes) {
      if (node.type === 'pool' || node.type === 'delay') sum = fix(sum + S.v[node.i]);
      else if (node.type === 'queue') sum = fix(sum + fix(S.v[node.i] + busyOf(S, node.i)));
    }
    for (const b of S.buf) sum = fix(sum + b);
    return sum;
  }

  /** Run a model. Returns { steps, ids, series: { id: number[] }, ended, state }. */
  function run(P, opts) {
    opts = opts || {};
    const steps = opts.steps || 100;
    const ids = (opts.ids || P.plots.map((i) => P.nodes[i].id)).filter((id) => P.nodeIx.has(id));
    const ix = ids.map((id) => P.nodeIx.get(id));
    const S = init(P, opts);
    const cols = ids.map(() => new Array(steps + 1));
    const snap = (k) => { const c = context(P, S, true); ix.forEach((i, j) => { cols[j][k] = c.val(i); }); };
    snap(0);
    let k = 1;
    for (; k <= steps; k++) {
      step(P, S, opts.clicks ? opts.clicks(k - 1) : undefined);
      snap(k);
      if (S.ended) { k++; break; }
    }
    for (const col of cols) col.length = k;
    const series = Object.fromEntries(ids.map((id, j) => [id, cols[j]]));
    return { steps: k - 1, ids, series, ended: S.ended, state: S };
  }

  /**
   * Many runs with different seeds. Returns per id the 10th, 50th and 90th percentile and the mean at every step, and
   * how each run ended: { ids, steps, runs, bands: { id: { p10, p50, p90, mean } }, endings: { label: count }, completed }.
   * endings also counts the runs that met no end condition, as 'ran to the last step'; completed counts those alone, which
   * tells them from an end condition with that label.
   */
  function monteCarlo(P, opts) {
    opts = opts || {};
    const runs = opts.runs || 100;
    const steps = opts.steps || 100;
    const base = (opts.seed !== undefined ? opts.seed : P.model.seed) >>> 0;
    const all = [];
    const endings = new Map();
    let completed = 0;
    let ids = null;
    for (let r = 0; r < runs; r++) {
      const res = run(P, Object.assign({}, opts, { steps, seed: (base + Math.imul(r + 1, 0x9e3779b1)) >>> 0 }));
      ids = res.ids;
      all.push(res.series);
      const key = res.ended || 'ran to the last step';
      endings.set(key, (endings.get(key) || 0) + 1);
      if (!res.ended) completed++;
    }
    const bands = [];
    for (const id of ids || []) {
      const p10 = [];
      const p50 = [];
      const p90 = [];
      const mean = [];
      for (let k = 0; k <= steps; k++) {
        const col = [];
        for (const s of all) { const a = s[id]; col.push(a[Math.min(k, a.length - 1)]); }
        col.sort((x, y) => x - y);
        const at = (p) => col[Math.min(col.length - 1, Math.floor(p * (col.length - 1) + 0.5))];
        p10.push(at(0.1));
        p50.push(at(0.5));
        p90.push(at(0.9));
        mean.push(col.reduce((x, y) => fix(x + y), 0) / col.length);
      }
      bands.push([id, { p10, p50, p90, mean }]);
    }
    return { ids: ids || [], steps, runs, bands: Object.fromEntries(bands), endings: Object.fromEntries(endings), completed };
  }

  /** Parse text and compile it in one call: { model, program, errors: [{ line?, message }] }. */
  function load(text) {
    const { model, errors } = parse(text);
    if (errors.length) return { model, program: null, errors };
    const res = compile(model);
    return { model, program: res.program, errors: res.errors.map((message) => ({ message })) };
  }

  return {
    VERSION, NODE_TYPES, parse, print, compile, load, init, clone, step, setParam, read, view, observe, held, run, monteCarlo,
    parseExpr, exprRefs, valueOf, context, peek: (P, S) => context(P, S, true),
  };
})();

export const { VERSION, NODE_TYPES, parse, print, compile, load, init, clone, step, setParam, read, view, observe, held, run, monteCarlo, parseExpr, exprRefs, valueOf, context, peek } = api;
export default api;

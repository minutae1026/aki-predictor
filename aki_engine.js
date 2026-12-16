/* XGBoost tree inference + exact path-dependent TreeSHAP (Lundberg et al., 2018).
   Matches xgboost 1.7.6 predict(output_margin) and predict(pred_contribs). */
(function (g) {
  const f32 = Math.fround;

  function prepare(model) {
    for (const t of model.trees) {
      t.t32 = t.t.map(f32);
    }
    return model;
  }

  function goLeft(t, node, x) {
    const v = x[t.f[node]];
    if (v === null || v === undefined || Number.isNaN(v)) return t.d[node] === 1;
    return f32(v) < t.t32[node];
  }

  function treeValue(t, x) {
    let n = 0;
    while (t.l[n] !== -1) n = goLeft(t, n, x) ? t.l[n] : t.r[n];
    return t.t[n];
  }

  function margin(model, x) {
    let s = model.base_margin;
    for (const t of model.trees) s += treeValue(t, x);
    return s;
  }

  function extend(path, depth, zf, of, fi) {
    path[depth] = { f: fi, z: zf, o: of, w: depth === 0 ? 1 : 0 };
    for (let i = depth - 1; i >= 0; i--) {
      path[i + 1].w += of * path[i].w * (i + 1) / (depth + 1);
      path[i].w = zf * path[i].w * (depth - i) / (depth + 1);
    }
  }

  function unwind(path, depth, idx) {
    const of = path[idx].o, zf = path[idx].z;
    let next = path[depth].w;
    for (let i = depth - 1; i >= 0; i--) {
      if (of !== 0) {
        const tmp = path[i].w;
        path[i].w = next * (depth + 1) / ((i + 1) * of);
        next = tmp - path[i].w * zf * (depth - i) / (depth + 1);
      } else {
        path[i].w = path[i].w * (depth + 1) / (zf * (depth - i));
      }
    }
    for (let i = idx; i < depth; i++) {
      path[i].f = path[i + 1].f; path[i].z = path[i + 1].z; path[i].o = path[i + 1].o;
    }
  }

  function unwoundSum(path, depth, idx) {
    const of = path[idx].o, zf = path[idx].z;
    let next = path[depth].w, total = 0;
    for (let i = depth - 1; i >= 0; i--) {
      if (of !== 0) {
        const tmp = next * (depth + 1) / ((i + 1) * of);
        total += tmp;
        next = path[i].w - tmp * zf * (depth - i) / (depth + 1);
      } else if (zf !== 0) {
        total += (path[i].w / zf) / ((depth - i) / (depth + 1));
      }
    }
    return total;
  }

  function recurse(t, x, phi, node, parentPath, depth, pz, po, pf) {
    const path = parentPath.slice(0, depth).map(e => ({ f: e.f, z: e.z, o: e.o, w: e.w }));
    extend(path, depth, pz, po, pf);
    if (t.l[node] === -1) {
      const v = t.t[node];
      for (let i = 1; i <= depth; i++) {
        const w = unwoundSum(path, depth, i);
        phi[path[i].f] += w * (path[i].o - path[i].z) * v;
      }
      return;
    }
    const fi = t.f[node];
    const left = goLeft(t, node, x);
    const hot = left ? t.l[node] : t.r[node];
    const cold = left ? t.r[node] : t.l[node];
    const w = t.h[node];
    let iz = 1, io = 1;
    let k = 0;
    for (; k <= depth; k++) if (path[k].f === fi) break;
    if (k !== depth + 1) {
      iz = path[k].z; io = path[k].o;
      unwind(path, depth, k);
      depth -= 1;
    }
    recurse(t, x, phi, hot, path, depth + 1, (t.h[hot] / w) * iz, io, fi);
    recurse(t, x, phi, cold, path, depth + 1, (t.h[cold] / w) * iz, 0, fi);
  }

  function expected(t) {
    let s = 0;
    const root = t.h[0];
    for (let n = 0; n < t.l.length; n++) if (t.l[n] === -1) s += t.t[n] * t.h[n] / root;
    return s;
  }

  function shap(model, x) {
    const phi = new Array(model.features.length).fill(0);
    let bias = model.base_margin;
    for (const t of model.trees) {
      recurse(t, x, phi, 0, [], 0, 1, 1, -1);
      bias += expected(t);
    }
    return { phi, bias };
  }

  const sigmoid = z => 1 / (1 + Math.exp(-z));
  const logit = p => Math.log(p / (1 - p));

  const api = { prepare, margin, shap, sigmoid, logit };
  g.AKIEngine = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

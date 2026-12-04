/*
 * CineMatch · Motor de recomendación
 * ----------------------------------------------------------------------------
 * Método principal: filtrado colaborativo basado en usuarios con SIMILITUD DEL
 * COSENO AJUSTADO (a cada calificación se le resta el promedio de la película).
 *
 *   sim(u,v) = Σ (r_ui − r̄_i)(r_vi − r̄_i)  /  ( √Σ(r_ui − r̄_i)² · √Σ(r_vi − r̄_i)² )
 *   (las sumas son sobre las películas i calificadas por AMBOS usuarios)
 *
 *   pred(u,i) = r̄_i + Σ sim(u,v)·(r_vi − r̄_i) / Σ sim(u,v)      v ∈ vecinos de u que calificaron i
 *
 * Arranque en frío: si el usuario tiene pocas calificaciones se mezcla (o se usa
 * por completo) un puntaje basado en los géneros elegidos al registrarse.
 *
 * Este archivo no toca el DOM: solo recibe datos y devuelve resultados, por lo
 * que también se puede probar con Node.
 */
(function (root) {
  'use strict';

  // ── Parámetros del método (se muestran en el módulo "¿Cómo recomienda?") ──
  const PARAMS = {
    MIN_COMMON: 3,   // películas mínimas en común para calcular una similitud
    K: 5,            // máximo de vecinos usados para predecir una película
    FULL_AT: 5,      // con 5 calificaciones propias el modelo es 100 % colaborativo
    W_GENRE: 0.5,    // peso de la afinidad por género en el puntaje de arranque en frío
    W_MEAN: 0.5      // peso del promedio de la película en el puntaje de arranque en frío
  };

  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

  /** Promedio y número de calificaciones de cada película (sobre todos los usuarios). */
  function itemStats(items, ratings) {
    const sum = {}, count = {};
    let gs = 0, gc = 0;
    for (const uid in ratings) {
      for (const iid in ratings[uid]) {
        const v = ratings[uid][iid];
        sum[iid] = (sum[iid] || 0) + v;
        count[iid] = (count[iid] || 0) + 1;
        gs += v; gc++;
      }
    }
    const globalMean = gc ? gs / gc : 3;
    const mean = {};
    items.forEach(it => { mean[it.id] = count[it.id] ? sum[it.id] / count[it.id] : globalMean; });
    items.forEach(it => { if (!count[it.id]) count[it.id] = 0; });
    return { mean, count, globalMean };
  }

  /** Promedio de calificaciones de un usuario (null si no ha calificado). */
  function userMean(r) {
    const vals = Object.values(r || {});
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  }

  /**
   * Coseno ajustado entre dos usuarios.
   * Devuelve la similitud (null si hay menos de MIN_COMMON películas en común)
   * y el desglose fila por fila para poder mostrar el cálculo.
   */
  function similarity(ru, rv, mean) {
    const rows = [];
    let num = 0, du = 0, dv = 0;
    for (const iid in ru) {
      if (rv[iid] === undefined) continue;
      const m = mean[iid];
      const a = ru[iid] - m, b = rv[iid] - m;
      rows.push({ itemId: Number(iid), mean: m, ru: ru[iid], rv: rv[iid], a, b, ab: a * b, a2: a * a, b2: b * b });
      num += a * b; du += a * a; dv += b * b;
    }
    const n = rows.length;
    let sim = null;
    if (n >= PARAMS.MIN_COMMON) {
      const den = Math.sqrt(du) * Math.sqrt(dv);
      sim = den === 0 ? 0 : num / den;
    }
    return { sim, n, rows, num, du, dv };
  }

  /** Predicción colaborativa de la calificación de la película iid para un usuario. */
  function predictCF(iid, sims, ratings, mean) {
    const cands = sims.filter(s => s.sim !== null && s.sim > 0 &&
      ratings[s.userId] && ratings[s.userId][iid] !== undefined);
    cands.sort((x, y) => y.sim - x.sim);
    const top = cands.slice(0, PARAMS.K);
    if (!top.length) return null;
    const m = mean[iid];
    let num = 0, den = 0;
    const neighbors = top.map(s => {
      const r = ratings[s.userId][iid];
      const dev = r - m;
      num += s.sim * dev; den += s.sim;
      return { userId: s.userId, name: s.name, sim: s.sim, r, dev, contrib: s.sim * dev };
    });
    const raw = m + num / den;
    return { pred: clamp(raw, 1, 5), raw, mean: m, neighbors, num, den, candidates: cands.length };
  }

  /** Puntaje de arranque en frío: géneros elegidos + promedio de la película (escala 1–5). */
  function coldScore(item, prefGenres, mean) {
    const pref = new Set(prefGenres || []);
    const hits = item.genres.filter(g => pref.has(g));
    const match = item.genres.length ? hits.length / item.genres.length : 0;
    const aff = 1 + 4 * match;
    const m = mean[item.id];
    return { score: PARAMS.W_GENRE * aff + PARAMS.W_MEAN * m, match, aff, mean: m, hits };
  }

  /**
   * Prepara el contexto de un usuario: estadísticas, similitudes con todos los
   * demás, número de vecinos válidos y modo de operación.
   * db = { items, users, ratings }
   */
  function analyze(db, uid) {
    const stats = itemStats(db.items, db.ratings);
    const user = db.users.find(u => u.id === uid);
    const mine = db.ratings[uid] || {};
    const n = Object.keys(mine).length;
    const sims = db.users.filter(u => u.id !== uid).map(u => {
      const s = similarity(mine, db.ratings[u.id] || {}, stats.mean);
      return Object.assign({ userId: u.id, name: u.name, simulated: !!u.simulated }, s);
    });
    const validNeighbors = sims.filter(s => s.sim !== null && s.sim > 0).length;
    const alphaBase = Math.min(1, n / PARAMS.FULL_AT);
    let mode = 'frio';
    if (n > 0 && validNeighbors > 0) mode = alphaBase >= 1 ? 'colaborativo' : 'hibrido';
    return { db, user, uid, stats, mine, n, sims, validNeighbors, alphaBase, mode, prefGenres: (user && user.genres) || [] };
  }

  /** Puntaje final de una película para el usuario del contexto. */
  function scoreItem(ctx, item) {
    const cf = predictCF(item.id, ctx.sims, ctx.db.ratings, ctx.stats.mean);
    const cold = coldScore(item, ctx.prefGenres, ctx.stats.mean);
    const alpha = (cf && ctx.mode !== 'frio') ? ctx.alphaBase : 0;
    const score = alpha * (cf ? cf.pred : 0) + (1 - alpha) * cold.score;
    return { item, score: clamp(score, 1, 5), alpha, cf, cold };
  }

  /** Lista ordenada de recomendaciones (excluye lo que el usuario ya calificó). */
  function recommend(ctx, limit) {
    const out = ctx.db.items
      .filter(it => ctx.mine[it.id] === undefined)
      .map(it => scoreItem(ctx, it));
    out.sort((a, b) => (b.score - a.score) || (ctx.stats.mean[b.item.id] - ctx.stats.mean[a.item.id]) || (a.item.id - b.item.id));
    return typeof limit === 'number' ? out.slice(0, limit) : out;
  }

  const api = { PARAMS, itemStats, userMean, similarity, predictCF, coldScore, analyze, scoreItem, recommend };
  root.Recommender = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

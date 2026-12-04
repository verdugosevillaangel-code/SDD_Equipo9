/*
 * CineMatch · Interfaz
 * Vistas: registro, inicio (recomendaciones), catálogo, actividad,
 * módulo "¿Cómo recomienda?" y "Acerca de".
 */
(function () {
  'use strict';

  const R = window.Recommender;
  const P = R.PARAMS;
  DB.init();

  // ───────────────────────── utilidades ─────────────────────────
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const f2 = x => (x === null || x === undefined) ? '—' : x.toFixed(2);
  const sg = x => (x < 0 ? '−' : '+') + Math.abs(x).toFixed(2);
  const money = n => '$' + n + ' MXN';
  const shortName = n => { const p = n.split(' '); return p.length > 1 ? p[0] + ' ' + p[1][0] + '.' : n; };
  const MODE = {
    frio: { label: 'Arranque en frío', short: 'frío', cls: 'cold' },
    hibrido: { label: 'Modo híbrido', short: 'híbrido', cls: 'mix' },
    colaborativo: { label: 'Modo colaborativo', short: 'colaborativo', cls: 'cf' }
  };
  const SRC_LABEL = { rate: 'estrellas', buy: 'compra (implícita = 4)', view: 'ver (implícita = 3)' };

  const ui = {
    catalog: { q: '', genre: '', sort: 'rating' },
    pairUser: null,
    predItem: null,
    newIds: [],
    modalId: null
  };

  const ctxFor = user => R.analyze(DB.state, user.id);

  // ───────────────────────── pósters (SVG generados) ─────────────────────────
  const GENRE_COLORS = {
    'Acción': ['#e4572e', '#4a1208'], 'Aventura': ['#f3a712', '#4d3000'], 'Ciencia ficción': ['#2ec4b6', '#06303f'],
    'Drama': ['#8d6fd1', '#241545'], 'Comedia': ['#ffd23f', '#6b4200'], 'Terror': ['#b3232a', '#0d0708'],
    'Romance': ['#ff6b9a', '#501033'], 'Animación': ['#4cc9f0', '#102f58'], 'Suspenso': ['#7b8794', '#11151b'],
    'Fantasía': ['#a855f7', '#26093f']
  };
  const posterCache = {};
  const xml = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function wrap(text, max) {
    const lines = []; let cur = '';
    text.split(' ').forEach(w => {
      if ((cur + ' ' + w).trim().length > max && cur) { lines.push(cur); cur = w; } else { cur = (cur + ' ' + w).trim(); }
    });
    if (cur) lines.push(cur);
    return lines;
  }
  function posterSrc(item) {
    if (item.image) return item.image;
    if (posterCache[item.id]) return posterCache[item.id];
    const [c1, c2] = GENRE_COLORS[item.genres[0]] || ['#667', '#223'];
    let size = 34, max = 11, lines = wrap(item.title, max);
    if (lines.length > 4) { size = 28; max = 14; lines = wrap(item.title, max); }
    if (lines.length > 5) { size = 23; max = 17; lines = wrap(item.title, max); }
    const startY = 215 - ((lines.length - 1) * size * 1.15) / 2;
    const tspans = lines.map((l, i) => `<tspan x="150" y="${(startY + i * size * 1.15).toFixed(1)}">${xml(l)}</tspan>`).join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 450" width="300" height="450">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>
<rect width="300" height="450" fill="url(#g)"/>
<circle cx="265" cy="60" r="130" fill="#fff" opacity=".08"/><circle cx="20" cy="440" r="160" fill="#000" opacity=".22"/>
<rect x="18" y="18" width="264" height="414" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2"/>
<text x="150" y="58" text-anchor="middle" font-family="Arial, sans-serif" font-size="13" letter-spacing="3" fill="#fff" opacity=".85">${xml(item.genres[0].toUpperCase())}</text>
<text text-anchor="middle" font-family="Georgia, serif" font-weight="700" font-size="${size}" fill="#fff">${tspans}</text>
<text x="150" y="400" text-anchor="middle" font-family="Arial, sans-serif" font-size="20" letter-spacing="4" fill="#fff" opacity=".9">${item.year}</text>
</svg>`;
    return (posterCache[item.id] = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
  }
  const posterImg = item => `<img src="${posterSrc(item)}" alt="Póster de ${esc(item.title)}" loading="lazy" width="300" height="450">`;

  // ───────────────────────── enrutador ─────────────────────────
  const ROUTES = ['inicio', 'catalogo', 'actividad', 'metodo', 'acerca'];
  const route = () => { const r = (location.hash || '').replace(/^#\/?/, '').split('?')[0]; return ROUTES.includes(r) ? r : 'inicio'; };
  window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); $('#main').focus({ preventScroll: true }); });

  function renderHeader(current, user) {
    const links = user
      ? [['inicio', 'Inicio'], ['catalogo', 'Catálogo'], ['actividad', 'Mi actividad'], ['metodo', '¿Cómo recomienda?'], ['acerca', 'Acerca de']]
      : [['inicio', 'Registro'], ['acerca', 'Acerca de']];
    $('#nav').innerHTML = links.map(([k, t]) =>
      `<a href="#/${k}" class="${k === current ? 'active' : ''}" ${k === current ? 'aria-current="page"' : ''}>${t}</a>`).join('');
    $('#userbox').innerHTML = user
      ? `<span class="userchip"><span class="avatar" aria-hidden="true">${esc(user.name[0].toUpperCase())}</span>${esc(user.name)}</span>
         <button class="btn ghost small" data-action="logout">Salir</button>`
      : '';
  }

  function render(opts) {
    const keep = opts && opts.keepScroll;
    const y = window.scrollY;
    const cur = route();
    const user = DB.activeUser();
    renderHeader(cur, user);
    const main = $('#main');
    document.title = 'CineMatch · ' + ({ inicio: user ? 'Inicio' : 'Registro', catalogo: 'Catálogo', actividad: 'Mi actividad', metodo: '¿Cómo recomienda?', acerca: 'Acerca de' }[cur]);
    if (!user && cur !== 'acerca') { main.innerHTML = viewGate(); bindGate(); }
    else {
      const views = { inicio: viewHome, catalogo: viewCatalog, actividad: viewActivity, metodo: viewMethod, acerca: viewAbout };
      main.innerHTML = views[cur](user);
    }
    if (keep) window.scrollTo(0, y);
  }

  // ───────────────────────── componentes ─────────────────────────
  const genreTags = item => item.genres.map(g => `<span class="tag">${esc(g)}</span>`).join('');

  function reasonText(r, c) {
    if (r.alpha > 0 && r.cf) {
      const best = r.cf.neighbors.slice(0, 2).map(n => `${esc(shortName(n.name))} (${f2(n.sim)})`).join(' · ');
      return `Usuarios parecidos a ti: ${best}`;
    }
    if (r.cold.hits.length) return `Coincide con tus géneros: ${esc(r.cold.hits.join(', '))}`;
    return `Muy bien valorada por la comunidad (${f2(r.cold.mean)}★)`;
  }

  function movieCard(item, opts) {
    opts = opts || {};
    const c = opts.ctx;
    const mine = c ? c.mine[item.id] : undefined;
    const mean = c ? c.stats.mean[item.id] : null;
    const cnt = c ? c.stats.count[item.id] : 0;
    return `<article class="card movie" data-action="open-movie" data-id="${item.id}" role="button" tabindex="0" aria-label="Ver detalles de ${esc(item.title)}">
      <div class="poster">${posterImg(item)}
        ${opts.isNew ? '<span class="badge new">Nueva en tu top</span>' : ''}
        ${mine !== undefined ? `<span class="badge mine">Tu ${mine}★</span>` : ''}
        ${opts.score !== undefined ? `<span class="pred" title="Calificación estimada para ti (1–5)">★ ${f2(opts.score)}</span>` : ''}
      </div>
      <div class="movie-body">
        <h3>${esc(item.title)}</h3>
        <p class="meta">${item.year} · ${esc(item.genres.join(', '))}</p>
        ${opts.reason ? `<p class="reason">${opts.reason}</p>` : `<p class="reason">${f2(mean)}★ promedio · ${cnt} calif. · ${money(item.price)}</p>`}
      </div>
    </article>`;
  }

  // ───────────────────────── vista: registro ─────────────────────────
  function viewGate() {
    const regs = DB.registeredUsers();
    return `<section class="gate wrap">
      <div class="gate-hero">
        <p class="eyebrow">Sistema de recomendación de películas</p>
        <h1>Encuentra tu próxima <em>película</em>.</h1>
        <p class="lead">CineMatch compara tus gustos con los de otros usuarios usando la <b>similitud del coseno ajustado</b>. Dinos qué géneros te gustan y te recomendaremos desde el primer segundo; cada película que veas, compres o califiques afina las sugerencias.</p>
        <ul class="gate-points">
          <li><b>${DB.items.length}</b> películas en el catálogo</li>
          <li><b>${DB.users.filter(u => u.simulated).length}</b> usuarios simulados con calificaciones</li>
          <li>Recomendaciones que se <b>actualizan</b> con cada interacción</li>
        </ul>
      </div>
      <div class="gate-side">
        <form id="signup" class="card form" novalidate>
          <h2>Crea tu cuenta</h2>
          <label class="field">Tu nombre
            <input name="name" type="text" maxlength="40" autocomplete="off" placeholder="Ej. Profesor/a Martínez" required>
          </label>
          <fieldset class="field">
            <legend>Elige al menos 3 géneros que te gusten <span id="genreCount" class="count">0 / ${DB.genres.length}</span></legend>
            <div class="chips">
              ${DB.genres.map(g => `<label class="chip"><input type="checkbox" name="genre" value="${esc(g)}"><span>${esc(g)}</span></label>`).join('')}
            </div>
          </fieldset>
          <p class="hint">Estos géneros evitan el <i>arranque en frío</i>: con ellos el sistema ya puede recomendarte antes de que califiques nada.</p>
          <p id="formError" class="error" role="alert" hidden></p>
          <button type="submit" class="btn primary" id="signupBtn" disabled>Crear cuenta y ver recomendaciones</button>
        </form>
        ${regs.length ? `<div class="card form">
          <h3>¿Ya te registraste en este navegador?</h3>
          <div class="acct-list">${regs.map(u => `<button class="btn ghost" data-action="switch-user" data-id="${u.id}">${esc(u.name)} <small>${Object.keys(DB.ratings[u.id] || {}).length} calif.</small></button>`).join('')}</div>
        </div>` : ''}
      </div>
    </section>`;
  }

  function bindGate() {
    const form = $('#signup'); if (!form) return;
    const upd = () => {
      const n = form.querySelectorAll('input[name=genre]:checked').length;
      $('#genreCount').textContent = `${n} / ${DB.genres.length}`;
      $('#signupBtn').disabled = !(n >= 3 && form.name.value.trim());
    };
    form.addEventListener('input', upd);
    form.addEventListener('change', upd);
    form.addEventListener('submit', e => {
      e.preventDefault();
      const genres = [...form.querySelectorAll('input[name=genre]:checked')].map(i => i.value);
      try {
        const u = DB.createUser(form.name.value, genres);
        ui.newIds = [];
        location.hash = '#/inicio';
        render(); window.scrollTo(0, 0);
        toast(`¡Bienvenido/a, ${u.name}! Ya hay recomendaciones basadas en tus géneros.`);
      } catch (err) {
        const el = $('#formError'); el.textContent = err.message; el.hidden = false;
      }
    });
  }

  // ───────────────────────── vista: inicio ─────────────────────────
  function statusCard(c) {
    const m = MODE[c.mode];
    let text;
    if (c.mode === 'frio') {
      text = c.n === 0
        ? `Todavía no has interactuado con ninguna película, así que las recomendaciones se calculan con tus géneros (<b>${esc(c.prefGenres.join(', '))}</b>) y con la calificación promedio de cada película.`
        : `Ya tienes ${c.n} interacción(es), pero aún no coincides en al menos ${P.MIN_COMMON} películas con otro usuario con gustos parecidos; seguimos usando tus géneros. Califica películas populares para activar la similitud.`;
    } else if (c.mode === 'hibrido') {
      text = `Mezclamos <b>${Math.round(c.alphaBase * 100)} %</b> de similitud con otros usuarios (coseno ajustado) y <b>${Math.round((1 - c.alphaBase) * 100)} %</b> de tus géneros. A las ${P.FULL_AT} interacciones el sistema usa solo similitud entre usuarios.`;
    } else {
      text = `Las recomendaciones se calculan con la <b>similitud del coseno ajustado</b> entre tú y otros usuarios (${c.validNeighbors} con similitud positiva). Tus géneros solo se usan como respaldo cuando ningún vecino calificó una película.`;
    }
    const pct = Math.min(100, Math.round(c.n / P.FULL_AT * 100));
    return `<section class="card status ${m.cls}">
      <div class="status-head"><span class="mode-pill ${m.cls}">${m.label}</span>
        <a class="link" href="#/metodo">¿Cómo se calcula esto? →</a></div>
      <p>${text}</p>
      <div class="progress-row"><div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="${P.FULL_AT}" aria-valuenow="${Math.min(c.n, P.FULL_AT)}" aria-label="Interacciones para el modo colaborativo completo"><span style="width:${pct}%"></span></div>
        <span class="progress-label">${Math.min(c.n, P.FULL_AT)} / ${P.FULL_AT} interacciones</span></div>
      <p class="hint">Prueba: abre una película y califícala con estrellas, o pulsa <b>Ver</b> / <b>Comprar</b>. Las recomendaciones se actualizan al instante.</p>
    </section>`;
  }

  function viewHome(user) {
    const c = ctxFor(user);
    const recs = R.recommend(c, 12);
    const top = DB.items.filter(i => c.stats.count[i.id] >= 6)
      .sort((a, b) => c.stats.mean[b.id] - c.stats.mean[a.id]).slice(0, 6);
    return `<div class="wrap">
      <header class="page-head"><p class="eyebrow">Inicio</p><h1>Hola, ${esc(user.name.split(' ')[0])}</h1></header>
      ${statusCard(c)}
      <section aria-labelledby="h-rec">
        <div class="section-head"><h2 id="h-rec">Recomendadas para ti</h2><span class="muted">Estrella = calificación estimada (1–5)</span></div>
        <div class="grid">${recs.map(r => movieCard(r.item, { ctx: c, score: r.score, reason: reasonText(r, c), isNew: ui.newIds.includes(r.item.id) })).join('')}</div>
      </section>
      <section aria-labelledby="h-top">
        <div class="section-head"><h2 id="h-top">Mejor valoradas por la comunidad</h2><a class="link" href="#/catalogo">Ver catálogo completo →</a></div>
        <div class="grid compact">${top.map(i => movieCard(i, { ctx: c })).join('')}</div>
      </section>
    </div>`;
  }

  // ───────────────────────── vista: catálogo ─────────────────────────
  function catalogResults(c) {
    const { q, genre, sort } = ui.catalog;
    let list = DB.items.filter(i =>
      (!genre || i.genres.includes(genre)) &&
      (!q || (i.title + ' ' + i.director + ' ' + i.year).toLowerCase().includes(q.toLowerCase())));
    const cmp = {
      rating: (a, b) => c.stats.mean[b.id] - c.stats.mean[a.id],
      title: (a, b) => a.title.localeCompare(b.title, 'es'),
      year: (a, b) => b.year - a.year,
      price: (a, b) => a.price - b.price
    }[sort];
    list = list.slice().sort(cmp);
    return `<p class="muted" aria-live="polite">${list.length} película(s)</p>
      <div class="grid">${list.map(i => movieCard(i, { ctx: c })).join('') || '<p class="empty">No hay películas con ese filtro.</p>'}</div>`;
  }

  function viewCatalog(user) {
    const c = ctxFor(user);
    const { q, genre, sort } = ui.catalog;
    return `<div class="wrap">
      <header class="page-head"><p class="eyebrow">Catálogo</p><h1>Todas las películas</h1></header>
      <div class="toolbar">
        <label class="field inline">Buscar
          <input id="catQ" type="search" value="${esc(q)}" placeholder="Título, director o año"></label>
        <label class="field inline">Ordenar por
          <select id="catSort">
            ${[['rating', 'Mejor calificación'], ['title', 'Título (A–Z)'], ['year', 'Año (nuevas primero)'], ['price', 'Precio (menor primero)']]
              .map(([v, t]) => `<option value="${v}" ${sort === v ? 'selected' : ''}>${t}</option>`).join('')}
          </select></label>
      </div>
      <div class="chips filter" role="group" aria-label="Filtrar por género">
        <button class="chip-btn ${!genre ? 'on' : ''}" data-action="filter-genre" data-genre="">Todos</button>
        ${DB.genres.map(g => `<button class="chip-btn ${genre === g ? 'on' : ''}" data-action="filter-genre" data-genre="${esc(g)}">${esc(g)}</button>`).join('')}
      </div>
      <div id="catResults">${catalogResults(c)}</div>
    </div>`;
  }

  // ───────────────────────── vista: actividad ─────────────────────────
  function viewActivity(user) {
    const c = ctxFor(user);
    const log = DB.logFor(user.id);
    const srcs = DB.state.sources[user.id] || {};
    const cnt = { rate: 0, buy: 0, view: 0 };
    Object.keys(c.mine).forEach(id => { if (srcs[id]) cnt[srcs[id]]++; });
    const rows = Object.keys(c.mine).map(Number).sort((a, b) => DB.item(a).title.localeCompare(DB.item(b).title, 'es'));
    const time = ts => new Date(ts).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const verb = l => ({ rate: `Calificó con ${l.value}★`, buy: l.applied ? 'Compró (cuenta como 4★)' : 'Compró (se conserva tu calificación)', view: l.applied ? 'Vio (cuenta como 3★)' : 'Vio (se conserva tu calificación)', remove: 'Quitó su calificación' }[l.type]);
    return `<div class="wrap">
      <header class="page-head"><p class="eyebrow">Mi actividad</p><h1>Tus interacciones</h1></header>
      <div class="stat-row">
        <div class="stat card"><b>${c.n}</b><span>películas con calificación</span></div>
        <div class="stat card"><b>${cnt.rate}</b><span>por estrellas</span></div>
        <div class="stat card"><b>${cnt.buy}</b><span>compradas</span></div>
        <div class="stat card"><b>${cnt.view}</b><span>vistas</span></div>
      </div>
      <section class="card">
        <h2>Tus calificaciones</h2>
        ${rows.length ? `<div class="table-scroll"><table class="tbl"><thead><tr><th>Película</th><th>Calificación</th><th>Origen</th><th></th></tr></thead><tbody>
          ${rows.map(id => { const it = DB.item(id); return `<tr><td><button class="link-btn" data-action="open-movie" data-id="${id}">${esc(it.title)}</button></td>
            <td class="num">${c.mine[id]}★</td><td>${SRC_LABEL[srcs[id]] || '—'}</td>
            <td><button class="btn ghost small" data-action="remove-rating" data-id="${id}">Quitar</button></td></tr>`; }).join('')}
        </tbody></table></div>` : '<p class="empty">Aún no has interactuado con ninguna película. Abre una desde <a href="#/inicio">Inicio</a> o el <a href="#/catalogo">Catálogo</a>.</p>'}
      </section>
      <section class="card">
        <h2>Historial</h2>
        ${log.length ? `<ol class="history">${log.slice().reverse().slice(0, 30).map(l => `<li><time>${time(l.ts)}</time> ${verb(l)} · <b>${esc(DB.item(l.itemId).title)}</b></li>`).join('')}</ol>` : '<p class="empty">Sin movimientos todavía.</p>'}
      </section>
      <section class="card danger-zone">
        <h2>Zona de pruebas</h2>
        <p class="muted">Para repetir una demostración desde cero: borra todos los usuarios nuevos y sus interacciones y vuelve a cargar los datos simulados.</p>
        <button class="btn ghost" data-action="reset-db">Restablecer base de datos</button>
      </section>
    </div>`;
  }

  // ───────────────────────── vista: método ─────────────────────────
  function viewMethod(user) {
    const c = ctxFor(user);
    const m = MODE[c.mode];
    const recs = R.recommend(c);
    const sortedItems = DB.items.slice().sort((a, b) => a.title.localeCompare(b.title, 'es'));

    // matriz de calificaciones
    const cols = [user].concat(DB.users.filter(u => u.id !== user.id));
    const matrix = `<div class="matrix-wrap"><table class="matrix"><thead><tr>
        <th class="sticky">Película</th><th title="Promedio de la película (r̄ᵢ)">Prom.</th><th title="Número de calificaciones">N</th>
        ${cols.map((u, i) => `<th class="${i === 0 ? 'me' : ''}" title="${esc(u.name)}">${i === 0 ? 'Tú' : esc(shortName(u.name))}</th>`).join('')}
      </tr></thead><tbody>
      ${sortedItems.map(it => `<tr><th class="sticky" scope="row">${esc(it.title)}</th>
        <td class="avg">${f2(c.stats.mean[it.id])}</td><td class="cnt">${c.stats.count[it.id]}</td>
        ${cols.map((u, i) => { const v = (DB.ratings[u.id] || {})[it.id]; return v === undefined ? `<td class="r none ${i === 0 ? 'me' : ''}">·</td>` : `<td class="r r${v} ${i === 0 ? 'me' : ''}">${v}</td>`; }).join('')}
      </tr>`).join('')}
      </tbody></table></div>`;

    // similitud con otros usuarios
    const sims = c.sims.slice().sort((a, b) => (b.sim === null ? -9 : b.sim) - (a.sim === null ? -9 : a.sim));
    const best = sims.find(s => s.sim !== null) || sims[0];
    if (!ui.pairUser || !c.sims.find(s => s.userId === ui.pairUser)) ui.pairUser = best.userId;
    const pair = c.sims.find(s => s.userId === ui.pairUser);
    const simTable = `<div class="table-scroll"><table class="tbl"><thead><tr><th>Usuario</th><th class="num">En común</th><th class="num">Similitud</th><th>−1 · · · 0 · · · +1</th><th>Estado</th><th></th></tr></thead><tbody>
      ${sims.map(s => {
        const pos = s.sim === null ? 0 : Math.round(Math.abs(s.sim) * 50);
        const bar = s.sim === null ? '' : `<span class="simbar"><i class="${s.sim >= 0 ? 'pos' : 'neg'}" style="${s.sim >= 0 ? 'left:50%' : 'right:50%'};width:${pos}%"></i></span>`;
        const state = s.sim === null ? `<span class="pill gray">Descartado: menos de ${P.MIN_COMMON} en común</span>`
          : s.sim > 0 ? `<span class="pill ok">Vecino válido</span>` : `<span class="pill bad">Gustos opuestos</span>`;
        return `<tr class="${s.userId === ui.pairUser ? 'sel' : ''}"><td>${esc(s.name)}${s.simulated ? '' : ' <small class="muted">(registrado)</small>'}</td>
          <td class="num">${s.n}</td><td class="num"><b>${s.sim === null ? '—' : sg(s.sim)}</b></td><td>${bar}</td><td>${state}</td>
          <td><button class="btn ghost small" data-action="pick-pair" data-id="${s.userId}">Ver cálculo</button></td></tr>`;
      }).join('')}</tbody></table></div>`;

    const pairRows = pair.rows.slice().sort((a, b) => DB.item(a.itemId).title.localeCompare(DB.item(b.itemId).title, 'es'));
    const pairDetail = pair.n === 0
      ? `<p class="empty">Todavía no tienes películas en común con ${esc(pair.name)}. Califica algunas películas para ver el cálculo.</p>`
      : `<div class="table-scroll"><table class="tbl calc"><thead><tr><th>Película</th><th class="num">r̄ᵢ</th><th class="num">Tú (r<sub>u</sub>)</th><th class="num">${esc(shortName(pair.name))} (r<sub>v</sub>)</th><th class="num">a = r<sub>u</sub>−r̄ᵢ</th><th class="num">b = r<sub>v</sub>−r̄ᵢ</th><th class="num">a·b</th><th class="num">a²</th><th class="num">b²</th></tr></thead><tbody>
        ${pairRows.map(r => `<tr><td>${esc(DB.item(r.itemId).title)}</td><td class="num">${f2(r.mean)}</td><td class="num">${r.ru}</td><td class="num">${r.rv}</td><td class="num">${sg(r.a)}</td><td class="num">${sg(r.b)}</td><td class="num">${sg(r.ab)}</td><td class="num">${f2(r.a2)}</td><td class="num">${f2(r.b2)}</td></tr>`).join('')}
        <tr class="total"><td colspan="6">Sumas (Σ)</td><td class="num">${sg(pair.num)}</td><td class="num">${f2(pair.du)}</td><td class="num">${f2(pair.dv)}</td></tr>
      </tbody></table></div>
      <p class="formula-line">${pair.sim === null
        ? `Solo hay <b>${pair.n}</b> película(s) en común (se necesitan al menos ${P.MIN_COMMON}), por eso no se calcula la similitud.`
        : `sim = Σ(a·b) / (√Σa² · √Σb²) = ${sg(pair.num)} / (√${f2(pair.du)} · √${f2(pair.dv)}) = <b>${sg(pair.sim)}</b>`}</p>`;

    // predicción de una película
    const unrated = sortedItems.filter(i => c.mine[i.id] === undefined);
    if (!ui.predItem || c.mine[ui.predItem] !== undefined) ui.predItem = recs[0] ? recs[0].item.id : null;
    let predBlock = '<p class="empty">Ya calificaste todas las películas.</p>';
    if (ui.predItem) {
      const item = DB.item(ui.predItem);
      const s = R.scoreItem(c, item);
      const cf = s.cf;
      const nbTable = cf ? `<div class="table-scroll"><table class="tbl calc"><thead><tr><th>Vecino</th><th class="num">sim(u,v)</th><th class="num">r<sub>v</sub></th><th class="num">r̄ᵢ</th><th class="num">r<sub>v</sub>−r̄ᵢ</th><th class="num">sim·(r<sub>v</sub>−r̄ᵢ)</th></tr></thead><tbody>
          ${cf.neighbors.map(n => `<tr><td>${esc(n.name)}</td><td class="num">${sg(n.sim)}</td><td class="num">${n.r}</td><td class="num">${f2(cf.mean)}</td><td class="num">${sg(n.dev)}</td><td class="num">${sg(n.contrib)}</td></tr>`).join('')}
          <tr class="total"><td>Sumas (Σ)</td><td class="num">${f2(cf.den)}</td><td></td><td></td><td></td><td class="num">${sg(cf.num)}</td></tr>
        </tbody></table></div>
        <p class="formula-line">pred = r̄ᵢ + Σ sim·(r<sub>v</sub>−r̄ᵢ) / Σ sim = ${f2(cf.mean)} + ${sg(cf.num)} / ${f2(cf.den)} = <b>${f2(cf.raw)}</b>${cf.raw !== cf.pred ? ` → limitada a ${f2(cf.pred)} (escala 1–5)` : ''}</p>`
        : `<p class="empty">Ningún vecino con similitud positiva ha calificado esta película, así que no hay predicción colaborativa y se usa solo el puntaje por géneros.</p>`;
      predBlock = `<label class="field inline">Película a explicar
          <select id="predSelect">${unrated.map(i => `<option value="${i.id}" ${i.id === ui.predItem ? 'selected' : ''}>${esc(i.title)}</option>`).join('')}</select></label>
        <h3>1) Predicción colaborativa</h3>${nbTable}
        <h3>2) Puntaje de arranque en frío (por géneros)</h3>
        <p class="formula-line">Géneros de la película: ${esc(item.genres.join(', '))} · coinciden con los tuyos: <b>${s.cold.hits.length}</b> de ${item.genres.length}
          → afinidad = 1 + 4·${f2(s.cold.match)} = ${f2(s.cold.aff)}<br>
          frío = ${P.W_GENRE}·${f2(s.cold.aff)} + ${P.W_MEAN}·${f2(s.cold.mean)} (promedio de la película) = <b>${f2(s.cold.score)}</b></p>
        <h3>3) Mezcla final</h3>
        <p class="formula-line">α = mín(1, n/${P.FULL_AT}) = mín(1, ${c.n}/${P.FULL_AT}) = ${f2(c.alphaBase)}${s.alpha === 0 && c.alphaBase > 0 ? ' (α se aplica como 0 porque no hay predicción colaborativa para esta película)' : ''}<br>
          puntaje = α·pred + (1−α)·frío = ${f2(s.alpha)}·${cf ? f2(cf.pred) : '—'} + ${f2(1 - s.alpha)}·${f2(s.cold.score)} = <b>${f2(s.score)}</b></p>`;
    }

    return `<div class="wrap method">
      <header class="page-head"><p class="eyebrow">Módulo explicativo</p><h1>¿Cómo decide CineMatch qué recomendarte?</h1>
        <p class="lead">Método: <b>filtrado colaborativo basado en usuarios con similitud del coseno ajustado</b>. Aquí puedes ver las calificaciones, tu similitud con cada usuario y el cálculo paso a paso de cualquier recomendación.</p></header>

      <section class="card">
        <h2>El método en 6 pasos</h2>
        <ol class="steps">
          <li><b>Matriz de calificaciones.</b> Se parte de lo que cada usuario ha calificado (1–5). Las acciones <i>Ver</i> y <i>Comprar</i> cuentan como calificación implícita de 3 y 4; las estrellas son explícitas y mandan.</li>
          <li><b>Centrar por película.</b> A cada calificación se le resta el promedio de la película, r̄ᵢ. Así importa <i>cuánto te desvías</i> del promedio: dar 5★ a una película que todos aman dice poco; dar 5★ a una mal calificada dice mucho.</li>
          <li><b>Similitud del coseno ajustado</b> entre tú (u) y otro usuario (v), solo con las películas que ambos calificaron (mínimo ${P.MIN_COMMON}):
            <pre class="formula">sim(u,v) = Σᵢ (r_ui − r̄ᵢ)(r_vi − r̄ᵢ)  /  ( √Σᵢ(r_ui − r̄ᵢ)² · √Σᵢ(r_vi − r̄ᵢ)² )</pre>
            El resultado va de −1 (gustos opuestos) a +1 (gustos idénticos).</li>
          <li><b>Vecinos.</b> Para cada película que no has calificado se toman hasta K = ${P.K} usuarios con similitud positiva que sí la calificaron.</li>
          <li><b>Predicción.</b> Se promedia cuánto se desvió cada vecino de la media, ponderado por su similitud:
            <pre class="formula">pred(u,i) = r̄ᵢ + Σᵥ sim(u,v)·(r_vi − r̄ᵢ) / Σᵥ sim(u,v)</pre></li>
          <li><b>Arranque en frío.</b> Con pocas calificaciones propias no hay vecinos fiables, así que se usan los géneros elegidos al registrarte:
            <pre class="formula">frío(i) = ${P.W_GENRE}·(1 + 4·géneros_coincidentes/géneros_de_i) + ${P.W_MEAN}·r̄ᵢ
puntaje(i) = α·pred(u,i) + (1 − α)·frío(i),   α = mín(1, n / ${P.FULL_AT})</pre>
            n es tu número de calificaciones. Con n = 0 es 100 % géneros; con n ≥ ${P.FULL_AT} es 100 % similitud entre usuarios.</li>
        </ol>
        <p class="muted">Se recomiendan las películas que aún no has calificado, ordenadas por puntaje.</p>
      </section>

      <section class="card status ${m.cls}">
        <h2>Tu situación ahora</h2>
        <div class="stat-row tight">
          <div class="stat"><b>${m.short}</b><span>modo actual</span></div>
          <div class="stat"><b>${c.n}</b><span>tus calificaciones (n)</span></div>
          <div class="stat"><b>${c.validNeighbors}</b><span>vecinos con sim &gt; 0</span></div>
          <div class="stat"><b>${f2(c.alphaBase)}</b><span>α (peso colaborativo)</span></div>
        </div>
      </section>

      <section class="card" id="sec-ratings">
        <h2>Calificaciones de las películas</h2>
        <p class="muted">Filas: películas · Columnas: usuarios. «Prom.» es r̄ᵢ, el promedio que se usa para centrar. Tu columna aparece resaltada y se actualiza cuando interactúas.</p>
        ${matrix}
      </section>

      <section class="card" id="sec-sims">
        <h2>Tu similitud con otros usuarios</h2>
        ${c.n === 0 ? '<p class="callout">Aún no has calificado nada, por eso no hay similitudes. Abre una película y califícala (o pulsa Ver / Comprar) y vuelve aquí.</p>' : ''}
        ${simTable}
        <h3>Cálculo paso a paso: tú vs ${esc(pair.name)}</h3>
        ${pairDetail}
      </section>

      <section class="card" id="sec-pred">
        <h2>De dónde sale una recomendación</h2>
        ${predBlock}
      </section>
    </div>`;
  }

  // ───────────────────────── vista: acerca de ─────────────────────────
  function viewAbout() {
    const authors = ['Gutierrez Valdez José Guadalupe', 'Muñoz Carlon María Leticia', 'Verdugo Sevilla Angel Uriel'];
    return `<div class="wrap about">
      <header class="page-head"><p class="eyebrow">Acerca de</p><h1>CineMatch</h1>
        <p class="lead">Sistema de recomendación de películas desarrollado como <b>Tarea 12</b> de la materia <b>Sistemas de Apoyo a la Decisión</b>.</p></header>
      <section class="card">
        <h2>Autores</h2>
        <ul class="authors">${authors.map(a => `<li><span class="avatar" aria-hidden="true">${a[0]}</span>${a}</li>`).join('')}</ul>
      </section>
      <section class="card">
        <h2>¿Qué hace el sitio?</h2>
        <ul class="plain">
          <li>Un <b>catálogo de ${DB.items.length} películas</b> con título, descripción, precio y géneros.</li>
          <li><b>${DB.users.filter(u => u.simulated).length} usuarios simulados</b> con sus calificaciones, que sirven como base para comparar gustos.</li>
          <li>Un <b>registro</b> que pide géneros favoritos para dar recomendaciones desde el primer momento (evita el arranque en frío).</li>
          <li>Interacciones simuladas (<b>ver, comprar y calificar</b>) que actualizan las recomendaciones al instante.</li>
          <li>Un módulo que <b>explica el método</b>: similitud del coseno ajustado, calificaciones y similitud entre usuarios.</li>
        </ul>
      </section>
      <section class="card">
        <h2>Notas técnicas</h2>
        <ul class="plain">
          <li>Sitio estático hecho con HTML, CSS y JavaScript en archivos separados; no necesita servidor ni base de datos externa.</li>
          <li>La "base de datos" se simula con <code>localStorage</code>: los usuarios nuevos y sus interacciones se guardan en el navegador de cada visitante.</li>
          <li>Los usuarios, calificaciones y precios son datos ficticios creados para esta práctica.</li>
        </ul>
      </section>
    </div>`;
  }

  // ───────────────────────── modal de película ─────────────────────────
  function modalHTML(item) {
    const user = DB.activeUser();
    const c = ctxFor(user);
    const my = c.mine[item.id];
    const src = DB.sourceOf(user.id, item.id);
    const s = my === undefined ? R.scoreItem(c, item) : null;
    return `<div class="modal-in">
      <button class="close" data-action="close-modal" aria-label="Cerrar">✕</button>
      <div class="modal-poster">${posterImg(item)}</div>
      <div class="modal-body">
        <h2>${esc(item.title)}</h2>
        <p class="meta">${item.year} · Dirigida por ${esc(item.director)}</p>
        <p class="tags">${genreTags(item)}</p>
        <p class="desc">${esc(item.description)}</p>
        <p class="facts"><span><b>${f2(c.stats.mean[item.id])}★</b> promedio (${c.stats.count[item.id]} calif.)</span>
          ${s ? `<span class="pred-inline"><b>★ ${f2(s.score)}</b> estimada para ti</span>` : ''}
          <span><b>${money(item.price)}</b></span></p>
        <div class="rate-block">
          <p class="rate-label">${my === undefined ? 'Aún no la has calificado' : `Tu calificación: <b>${my}★</b> · origen: ${SRC_LABEL[src] || '—'}`}</p>
          <div class="stars" role="group" aria-label="Calificar de 1 a 5 estrellas">
            ${[1, 2, 3, 4, 5].map(n => `<button class="star ${my >= n ? 'on' : ''}" data-action="rate" data-id="${item.id}" data-value="${n}" aria-label="${n} estrella${n > 1 ? 's' : ''}" aria-pressed="${my === n}">★</button>`).join('')}
          </div>
        </div>
        <div class="actions">
          <button class="btn primary" data-action="view" data-id="${item.id}">▶ Ver ahora</button>
          <button class="btn accent" data-action="buy" data-id="${item.id}">Comprar · ${money(item.price)}</button>
        </div>
        <p class="hint">Ver cuenta como 3★ y comprar como 4★ si aún no calificas; tu calificación con estrellas siempre tiene prioridad.</p>
      </div>
    </div>`;
  }
  function openMovie(id) {
    ui.modalId = Number(id);
    const dlg = $('#modal');
    dlg.innerHTML = modalHTML(DB.item(id));
    if (!dlg.open) dlg.showModal();
  }
  function refreshModal() { if (ui.modalId && $('#modal').open) $('#modal').innerHTML = modalHTML(DB.item(ui.modalId)); }
  function closeModal() { const d = $('#modal'); if (d.open) d.close(); ui.modalId = null; }

  // ───────────────────────── acciones ─────────────────────────
  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 5200);
  }

  function interact(type, id, value) {
    const user = DB.activeUser();
    const item = DB.item(id);
    const before = R.recommend(ctxFor(user), 12).map(r => r.item.id);
    const res = DB.interact(user.id, id, type, value);
    const c = ctxFor(user);
    const after = R.recommend(c, 12).map(r => r.item.id);
    ui.newIds = after.filter(x => !before.includes(x));
    const what = {
      rate: `Calificaste «${item.title}» con ${res.value}★.`,
      buy: res.applied ? `Compraste «${item.title}» por ${money(item.price)} (cuenta como 4★).` : `Compraste «${item.title}»; se conserva tu calificación de ${res.value}★.`,
      view: res.applied ? `Viste «${item.title}» (cuenta como 3★).` : `Viste «${item.title}»; se conserva tu calificación de ${res.value}★.`
    }[type];
    render({ keepScroll: true });
    refreshModal();
    toast(`${what} Recomendaciones actualizadas (${MODE[c.mode].short}): ${ui.newIds.length} nueva(s) en tu top 12.`);
  }

  document.addEventListener('click', e => {
    const dlg = $('#modal');
    if (e.target === dlg) { closeModal(); return; }           // clic en el fondo
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const a = el.dataset.action, id = el.dataset.id;
    switch (a) {
      case 'open-movie': openMovie(id); break;
      case 'close-modal': closeModal(); break;
      case 'rate': interact('rate', id, el.dataset.value); break;
      case 'view': interact('view', id); break;
      case 'buy': interact('buy', id); break;
      case 'logout': DB.logout(); ui.newIds = []; closeModal(); location.hash = '#/inicio'; render(); window.scrollTo(0, 0); break;
      case 'switch-user': DB.setActive(id); ui.newIds = []; render(); window.scrollTo(0, 0); break;
      case 'filter-genre': ui.catalog.genre = el.dataset.genre; render({ keepScroll: true }); break;
      case 'pick-pair': ui.pairUser = id; render({ keepScroll: true }); break;
      case 'remove-rating': {
        const u = DB.activeUser(); const before = R.recommend(ctxFor(u), 12).map(r => r.item.id);
        DB.removeRating(u.id, id);
        ui.newIds = R.recommend(ctxFor(u), 12).map(r => r.item.id).filter(x => !before.includes(x));
        render({ keepScroll: true }); toast('Calificación eliminada. Recomendaciones actualizadas.'); break;
      }
      case 'reset-db':
        if (confirm('Se borrarán los usuarios nuevos y sus interacciones. ¿Continuar?')) {
          DB.reset(); ui.newIds = []; ui.pairUser = null; ui.predItem = null; closeModal();
          location.hash = '#/inicio'; render(); window.scrollTo(0, 0); toast('Base de datos restablecida.');
        }
        break;
    }
  });

  document.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-action=open-movie][role=button]')) {
      e.preventDefault(); openMovie(e.target.dataset.id);
    }
  });

  document.addEventListener('input', e => {
    if (e.target.id === 'catQ') {
      ui.catalog.q = e.target.value;
      $('#catResults').innerHTML = catalogResults(ctxFor(DB.activeUser()));
    }
  });
  document.addEventListener('change', e => {
    if (e.target.id === 'catSort') { ui.catalog.sort = e.target.value; $('#catResults').innerHTML = catalogResults(ctxFor(DB.activeUser())); }
    if (e.target.id === 'predSelect') { ui.predItem = Number(e.target.value); render({ keepScroll: true }); }
  });
  $('#modal').addEventListener('close', () => { ui.modalId = null; });

  render();
})();

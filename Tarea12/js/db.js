/*
 * CineMatch · "Base de datos" del navegador
 * ----------------------------------------------------------------------------
 * Simula una base de datos con localStorage. En la primera visita carga
 * (siembra) las películas y los usuarios simulados que vienen en data.js.
 * Los usuarios nuevos y sus interacciones se guardan en este navegador.
 */
(function (root) {
  'use strict';

  const KEY = 'cinematch.db.v1';
  const SRC = root.CINEMATCH_DATA;
  let memory = null;        // respaldo por si localStorage no está disponible
  let state = null;

  const IMPLICIT = { view: 3, buy: 4 };           // calificación implícita por acción
  const RANK = { view: 1, buy: 2, rate: 3 };      // jerarquía: explícita > compra > ver

  function readRaw() {
    try { return root.localStorage.getItem(KEY); } catch (e) { return memory; }
  }
  function writeRaw(s) {
    try { root.localStorage.setItem(KEY, s); } catch (e) { memory = s; }
  }

  function seed() {
    const ratings = {}, sources = {};
    const users = SRC.users.map(u => {
      ratings[u.id] = Object.assign({}, u.ratings);
      return { id: u.id, name: u.name, genres: u.genres.slice(), simulated: true };
    });
    return {
      version: SRC.version,
      items: JSON.parse(JSON.stringify(SRC.items)),
      users, ratings, sources, log: [],
      activeUserId: null, nextUserNumber: 1
    };
  }

  function save() { writeRaw(JSON.stringify(state)); }

  function init() {
    const raw = readRaw();
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.version === SRC.version && parsed.items && parsed.items.length === SRC.items.length) {
          state = parsed;
          return;
        }
      } catch (e) { /* datos corruptos: se vuelve a sembrar */ }
    }
    state = seed();
    save();
  }

  const DB = {
    init,
    get state() { return state; },
    get items() { return state.items; },
    get users() { return state.users; },
    get ratings() { return state.ratings; },
    get genres() { return SRC.genres; },

    item(id) { return state.items.find(i => i.id === Number(id)); },
    user(id) { return state.users.find(u => u.id === id); },
    activeUser() { return state.activeUserId ? DB.user(state.activeUserId) || null : null; },
    registeredUsers() { return state.users.filter(u => !u.simulated); },

    /** Alta de usuario nuevo. Los géneros son obligatorios (evitan el arranque en frío). */
    createUser(name, genres) {
      name = String(name || '').trim().replace(/\s+/g, ' ');
      if (!name) throw new Error('Escribe tu nombre.');
      if (!genres || genres.length < 3) throw new Error('Elige al menos 3 géneros.');
      const id = 'n' + state.nextUserNumber++;
      const user = { id, name, genres: genres.slice(), simulated: false, createdAt: Date.now() };
      state.users.push(user);
      state.ratings[id] = {};
      state.sources[id] = {};
      state.activeUserId = id;
      save();
      return user;
    },

    setActive(id) { state.activeUserId = id; save(); },
    logout() { state.activeUserId = null; save(); },

    /**
     * Registra una interacción.
     *  - 'view'  → calificación implícita 3 (solo si no hay una mejor)
     *  - 'buy'   → calificación implícita 4 (solo si no hay una explícita)
     *  - 'rate'  → calificación explícita 1–5 (siempre reemplaza)
     */
    interact(userId, itemId, type, value) {
      itemId = Number(itemId);
      const rs = state.ratings[userId] || (state.ratings[userId] = {});
      const ss = state.sources[userId] || (state.sources[userId] = {});
      const prevSrc = ss[itemId];
      let applied = false, newValue = rs[itemId];
      if (type === 'rate') {
        newValue = Math.min(5, Math.max(1, Math.round(Number(value))));
        rs[itemId] = newValue; ss[itemId] = 'rate'; applied = true;
      } else if (!prevSrc || RANK[type] > RANK[prevSrc]) {
        newValue = IMPLICIT[type];
        rs[itemId] = newValue; ss[itemId] = type; applied = true;
      }
      state.log.push({ userId, itemId, type, value: newValue, applied, ts: Date.now() });
      save();
      return { applied, value: rs[itemId], source: ss[itemId] };
    },

    removeRating(userId, itemId) {
      itemId = Number(itemId);
      delete state.ratings[userId][itemId];
      delete state.sources[userId][itemId];
      state.log.push({ userId, itemId, type: 'remove', value: null, applied: true, ts: Date.now() });
      save();
    },

    logFor(userId) { return state.log.filter(l => l.userId === userId); },
    sourceOf(userId, itemId) { return (state.sources[userId] || {})[itemId] || null; },

    /** Restablece la base: borra usuarios nuevos e interacciones y vuelve a sembrar. */
    reset() { state = seed(); save(); }
  };

  root.DB = DB;
})(window);

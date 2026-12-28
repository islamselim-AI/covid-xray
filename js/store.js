/* Case storage.
 *
 * Two backends behind one interface:
 *   firebase — Firestore + email/password auth, when window.FIREBASE_CONFIG is set
 *   local    — this browser's localStorage, used until the Firebase project exists
 *
 * Collections
 *   cases/{id}           patient fields, three probabilities, top class, model, createdAt, thumbnail
 *   caseImages/{id}      the larger compressed copy (base64 JPEG, ~1000 px)
 *   research_cases/{id}  one research record per case: prediction, doctor's review, probabilities
 */
(function () {
  const LOCAL_KEY = 'cxr_store_v2';
  const cfg = window.FIREBASE_CONFIG || null;

  const kind = cfg ? 'firebase' : 'local';
  let db = null, auth = null;

  /* ---------------- local backend ---------------- */
  const local = {
    readAll() {
      try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}'); } catch (e) { return {}; }
    },
    writeAll(all) { localStorage.setItem(LOCAL_KEY, JSON.stringify(all)); },
    col(name) { const all = this.readAll(); return all[name] || {}; },
    async put(name, id, data) {
      const all = this.readAll();
      all[name] = all[name] || {};
      all[name][id] = { ...(all[name][id] || {}), ...data, id };
      this.writeAll(all);
      return id;
    },
    async get(name, id) { const c = this.col(name); return c[id] || null; },
    async list(name) {
      const c = this.col(name);
      return Object.values(c).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    },
    async remove(name, id) {
      const all = this.readAll();
      if (all[name]) delete all[name][id];
      this.writeAll(all);
    },
  };

  /* ---------------- firebase backend ---------------- */
  const remote = {
    async put(name, id, data) {
      const { id: _drop, ...rest } = data;
      await db.collection(name).doc(id).set(rest, { merge: true });
      return id;
    },
    async get(name, id) {
      const doc = await db.collection(name).doc(id).get();
      return doc.exists ? { id: doc.id, ...doc.data() } : null;
    },
    async list(name) {
      const snap = await db.collection(name).orderBy('createdAt', 'desc').limit(500).get();
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    },
    async remove(name, id) { await db.collection(name).doc(id).delete(); },
  };

  const backend = kind === 'local' ? local : remote;

  /* ---------------- public interface ---------------- */
  const Store = {
    kind,
    ready: false,
    lastError: null,
    _authCbs: [],

    async init() {
      if (kind === 'local') {
        this.ready = true;
        this._emitAuth(null);
        return { kind, user: null };
      }
      try {
        firebase.initializeApp(cfg);
        auth = firebase.auth();
        db = firebase.firestore();
        auth.onAuthStateChanged((u) => this._emitAuth(u));
        this.ready = true;
        return { kind, user: auth.currentUser };
      } catch (e) {
        this.lastError = e && e.message ? e.message : String(e);
        throw e;
      }
    },

    _emitAuth(u) { this._authCbs.forEach((cb) => { try { cb(u); } catch (e) { console.error(e); } }); },
    onAuth(cb) { this._authCbs.push(cb); cb(this.user()); },
    user() { return auth && auth.currentUser ? auth.currentUser : null; },

    async signIn(email, password) {
      if (kind !== 'firebase') throw new Error('no-backend');
      await auth.signInWithEmailAndPassword(email, password);
    },
    async signOut() { if (kind === 'firebase') await auth.signOut(); },

    /* generic document API */
    put(name, id, data) {
      if (kind === 'firebase' && !this.user()) return Promise.reject(new Error('sign-in-required'));
      return backend.put(name, id, data);
    },
    get(name, id) {
      if (kind === 'firebase' && !this.user()) return Promise.reject(new Error('sign-in-required'));
      return backend.get(name, id);
    },
    list(name) {
      if (kind === 'firebase' && !this.user()) return Promise.reject(new Error('sign-in-required'));
      return backend.list(name);
    },
    remove(name, id) {
      if (kind === 'firebase' && !this.user()) return Promise.reject(new Error('sign-in-required'));
      return backend.remove(name, id);
    },

    /* Anonymous trial analysis.
     *
     * This is the only write that works without signing in, and it goes to its own
     * collection (`trial`) — never to cases / caseImages / research_cases, so trial
     * runs can never mix with the doctor's own records or his dashboard counts.
     * The Firestore rules allow create only on `trial` for a signed-out client,
     * deny read / update / delete, validate the document shape and cap its size.
     */
    async saveTrial(rec) {
      const id = 'trial-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
      if (kind === 'local') {
        await local.put('trial', id, { ...rec, id });
        return id;
      }
      const doc = Object.assign({}, rec, {
        serverTime: firebase.firestore.FieldValue.serverTimestamp(),
      });
      await db.collection('trial').doc(id).set(doc);
      return id;
    },

    /* cases */
    async saveCase(c) {
      const id = c.id || ('case-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8));
      await this.put('cases', id, { ...c, id });
      return id;
    },
    async listCases() { return this.list('cases'); },
    async getCase(id) { return this.get('cases', id); },
    async updateCase(id, c) { return this.put('cases', id, c); },
    async deleteCase(id) {
      await this.remove('research_cases', id).catch(() => {});
      await this.remove('caseImages', id).catch(() => {});
      return this.remove('cases', id);
    },

    /* research records */
    async saveResearch(id, rec) { return this.put('research_cases', id, { ...rec, id, caseId: id }); },
    async getResearch(id) { return this.get('research_cases', id); },
    async listResearch() { return this.list('research_cases'); },
    async updateResearch(id, patch) { return this.put('research_cases', id, patch); },
  };

  window.CXRStore = Store;
})();

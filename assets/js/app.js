/* COVID-19 chest X-ray demo — client-side inference, intake form, records.
   Preprocessing mirrors Islam Selim's Kaggle notebook exactly:
   RGB, resized to 150x150, pixels / 255, one image per prediction.

   Two modes, decided by whether anyone is signed in:
     trial  — a visitor may run TRIAL_LIMIT analyses with no account. Nothing is
              stored: not on the server (the rules deny it) and not in this
              browser's case store. Only a counter is kept, plus the language.
     full   — signed in: unlimited analyses, cases saved to the account. */

const CXR_CLASSES = [
  { key: 'cls.covid', en: 'COVID-19' },
  { key: 'cls.normal', en: 'Normal' },
  { key: 'cls.pneumonia', en: 'Viral Pneumonia' },
];

const CXR = {
  model: null,
  modelKind: null,
  ready: false,
  placeholder: false,
  meta: { model: 'CNN_Covid19_Xray_V1', input: 150, accuracy: null },
  image: null,          // {file, dataUrl, thumb}
  probs: null,
  caseData: null,       // the case currently on screen (saved or unsaved)
  savedId: null,
  dirty: false,
  records: [],
  nameEdited: false,
  trialResult: false,   // the result on screen came from a trial run
};
window.CXR = CXR;

const $ = (id) => document.getElementById(id);
const t = (k, v) => window.CXRI18N.t(k, v);
/* Plural-aware lookup: uses key.one when n is 1 and that form exists. */
const tn = (key, n, vars) => t((n === 1 && window.CXRI18N.hasKey(key + '.one')) ? key + '.one' : key, Object.assign({ n }, vars || {}));
const classLabel = (i) => (CXR_CLASSES[i] ? t(CXR_CLASSES[i].key) : '—');
const classLabelEn = (i) => (CXR_CLASSES[i] ? CXR_CLASSES[i].en : '—');
/* Secondary label only when it adds something (in English it would repeat). */
const classSub = (i) => {
  const en = classLabelEn(i);
  return en && en !== classLabel(i) ? ` <span class="muted small">(${esc(en)})</span>` : '';
};

/* ================= trial mode ================= */
const TRIAL = {
  LIMIT: 5,
  KEY: 'cxr_trial_v1',
  used: 0,

  /* Trial applies only when a real backend exists but nobody is signed in.
     With the local backend there is no account to sign in to, so a limit would
     lock the page with no way out. */
  active() {
    return window.CXRStore && window.CXRStore.kind === 'firebase' && !window.CXRStore.user();
  },
  load() {
    try {
      const raw = localStorage.getItem(this.KEY);
      const o = raw ? JSON.parse(raw) : null;
      this.used = o && Number.isFinite(Number(o.used)) ? Math.max(0, Number(o.used)) : 0;
    } catch (e) { /* private mode: keep the in-memory count */ }
  },
  save() {
    try { localStorage.setItem(this.KEY, JSON.stringify({ used: this.used, at: new Date().toISOString() })); } catch (e) { /* private mode */ }
  },
  remaining() { return Math.max(0, this.LIMIT - this.used); },
  canRun() { return this.remaining() > 0; },
  consume() { this.used += 1; this.save(); },
};

function renderStoreBanner() {
  const sb = $('store-banner');
  if (!sb) return;
  if (window.CXRStore && window.CXRStore.kind === 'local') {
    sb.classList.remove('hidden');
    sb.innerHTML = t('banner.localStore');
  } else {
    sb.classList.add('hidden');
  }
}

function renderTrialUI() {
  const on = TRIAL.active();
  const banner = $('trial-banner');
  const left = $('trial-left');
  const wall = $('trial-wall');
  const formNote = $('trial-form-note');
  const marks = document.querySelectorAll('.req-mark');

  if (banner) banner.classList.toggle('hidden', !on);
  if (formNote) formNote.classList.toggle('hidden', !on);
  marks.forEach((m) => m.classList.toggle('hidden', on));
  $('trial-result-note').classList.toggle('hidden', !(on && CXR.trialResult));

  if (!on) {
    if (left) left.classList.add('hidden');
    if (wall) wall.classList.add('hidden');
    if (banner) banner.textContent = '';
    return;
  }

  const remaining = TRIAL.remaining();
  if (banner) {
    banner.textContent = remaining > 0
      ? t('trial.banner', { left: remaining, limit: TRIAL.LIMIT })
      : t('trial.bannerZero');
  }

  const exhausted = remaining === 0;
  if (wall) wall.classList.toggle('hidden', !exhausted);
  if (exhausted) $('trial-wall-body').textContent = t('trial.wallBody', { limit: TRIAL.LIMIT });
}

/* ================= model ================= */
async function initModel() {
  try {
    const head = await fetch('model/PLACEHOLDER', { method: 'HEAD' });
    CXR.placeholder = head.ok;
  } catch (e) { /* no marker file -> real weights */ }

  try {
    const m = await fetch('model/meta.json');
    if (m.ok) Object.assign(CXR.meta, await m.json());
  } catch (e) { /* optional */ }

  renderFootModel();
  renderAboutResults();
  if (CXR.placeholder) $('banner-placeholder').classList.remove('hidden');

  await tf.ready();
  if (tf.getBackend() !== 'webgl') { try { await tf.setBackend('webgl'); } catch (e) {} }

  try {
    CXR.model = await tf.loadLayersModel('model/model.json');
    CXR.modelKind = 'layers';
  } catch (layersErr) {
    console.info('layers model not loadable, trying graph model:', layersErr && layersErr.message);
    CXR.model = await tf.loadGraphModel('model/model.json');
    CXR.modelKind = 'graph';
  }
  const warm = CXR.model.predict(tf.zeros([1, 150, 150, 3]));
  (Array.isArray(warm) ? warm : [warm]).forEach((t) => t.dispose());
  CXR.ready = true;
}

function renderFootModel() {
  const el = $('foot-who');
  if (el) el.textContent = t('foot.who', { model: (CXR.meta && CXR.meta.model) || 'CNN_Covid19_Xray_V1' });
}

/* ================= intake form ================= */
const REQUIRED = [
  { id: 'p-name', err: 'e-name', test: (v) => v.trim().length >= 2, msg: 'err.name' },
  { id: 'p-age', err: 'e-age', test: (v) => v !== '' && Number.isFinite(+v) && +v >= 0 && +v <= 120, msg: 'err.age' },
  { id: 'p-gender', err: 'e-gender', test: (v) => v === 'male' || v === 'female', msg: 'err.gender' },
  { id: 'p-file', err: 'e-file', test: (v) => v.trim().length >= 1, msg: 'err.file' },
  { id: 'p-date', err: 'e-date', test: (v) => /^\d{4}-\d{2}-\d{2}$/.test(v), msg: 'err.date' },
];

function validateForm(showErrors) {
  let ok = true;
  REQUIRED.forEach((f) => {
    const el = $(f.id);
    const good = f.test(el.value);
    if (!good) ok = false;
    const errEl = $(f.err);
    if (errEl) errEl.textContent = (!good && showErrors) ? t(f.msg) : '';
    el.classList.toggle('invalid', !good && !!showErrors);
  });
  return ok;
}

/* The stored field is `gender`. Records written before the rename carry `sex`,
   and the oldest ones carry the Arabic word, so every read accepts all three. */
function patGender(p) {
  if (!p) return '';
  return (p.gender != null && p.gender !== '') ? p.gender : (p.sex || '');
}
function genderKey(v) {
  if (v === 'male' || v === 'ذكر') return 'form.gender.male';
  if (v === 'female' || v === 'أنثى') return 'form.gender.female';
  return null;
}
function genderLabel(v) {
  const k = genderKey(v);
  return k ? t(k) : (v || '—');
}
function genderCanonical(v) {
  const k = genderKey(v);
  return k === 'form.gender.male' ? 'male' : k === 'form.gender.female' ? 'female' : (v || '');
}

function clearErrors() {
  REQUIRED.forEach((f) => {
    const errEl = $(f.err);
    if (errEl) errEl.textContent = '';
    const el = $(f.id);
    if (el) el.classList.remove('invalid');
  });
}

function readPatient() {
  return {
    name: $('p-name').value.trim(),
    age: $('p-age').value.trim(),
    gender: $('p-gender').value,
    fileNo: $('p-file').value.trim(),
    note: $('p-note').value.trim(),
    date: $('p-date').value,
    doctor: $('p-doc').value.trim(),
  };
}

function setLocked(cardId, locked, noteId, noteText) {
  const card = $(cardId);
  if (!card) return;
  card.classList.toggle('locked', locked);
  if (noteId) {
    const n = $(noteId);
    if (n) { n.classList.toggle('hidden', !locked); if (noteText && locked) n.textContent = noteText; }
  }
}

function refreshGates() {
  const trialOn = TRIAL.active();
  // In trial mode the patient fields are optional: the point is to try the model.
  if (trialOn) clearErrors();
  const formOk = trialOn ? true : validateForm(false);
  setLocked('card-upload', !formOk, 'lock-note', t('form.upload.lock'));
  const hasImage = !!CXR.image;
  setLocked('card-run', !(formOk && hasImage), 'run-lock-note', t('form.run.lock'));
  const trialAllows = !trialOn || TRIAL.canRun();
  $('run').disabled = !(CXR.ready && formOk && hasImage && $('consent').checked && trialAllows);
  if (CXR.caseData && !CXR.dirty) CXR.dirty = true;
  if (CXR.caseData) updateCaseFromForm();
  renderTrialUI();
}

function updateCaseFromForm() {
  if (!CXR.caseData) return;
  CXR.caseData.patient = readPatient();
  if (!CXR.nameEdited) $('fname').value = window.CXRReport.fileName(CXR.caseData);
  if (CXR.savedId) {
    $('save-state').innerHTML = `<span class="warn">${esc(t('save.changed'))}</span> ` +
      `<button id="resave" class="btn btn-ghost btn-small" type="button">${esc(t('save.updateBtn'))}</button>`;
    const b = $('resave');
    if (b) b.addEventListener('click', resaveCase);
  }
}

/* ================= image ================= */
const MAX_BYTES = 15 * 1024 * 1024;

function pickFile() { $('file').click(); }

/* A cheap sanity check on the uploaded image, before any inference.
   It answers one question: can this plausibly be a chest radiograph?
   Three things are measured on a 64x64 copy of the image:
     - proportions: an X-ray is roughly square-ish, never a thin strip
     - colour:      a radiograph is greyscale
     - contrast:    a blank, all-black or all-white frame has almost none
   Deliberately lenient: a real radiograph must always pass. It cannot tell a
   random-noise frame from a film, and it does not try to. */
function checkImage(img) {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) return { ok: false, reason: 'broken' };

  const minSide = Math.min(w, h);
  const maxSide = Math.max(w, h);
  if (maxSide > 12000) return { ok: false, reason: 'huge' };
  if (minSide / maxSide < 0.35) return { ok: false, reason: 'shape' };
  if (minSide < 96) return { ok: false, reason: 'small' };

  const S = 64;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, S, S);
  const px = ctx.getImageData(0, 0, S, S).data;

  let sum = 0, sumSq = 0, spread = 0;
  const n = S * S;
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i], g = px[i + 1], b = px[i + 2];
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    sum += y;
    sumSq += y * y;
    spread += Math.max(Math.abs(r - g), Math.abs(g - b), Math.abs(r - b));
  }
  const mean = sum / n;
  const sd = Math.sqrt(Math.max(0, sumSq / n - mean * mean));
  const colour = spread / n;

  if (colour > 12) return { ok: false, reason: 'colour', stats: { mean, sd, colour } };
  if (sd < 10) return { ok: false, reason: 'blank', stats: { mean, sd, colour } };
  if (mean < 10 || mean > 245) return { ok: false, reason: 'exposure', stats: { mean, sd, colour } };
  return { ok: true, stats: { mean, sd, colour } };
}

function setUploadNote(msg) {
  const n = $('upload-note');
  if (!n) return;
  if (!msg) { n.classList.add('hidden'); n.textContent = ''; return; }
  n.textContent = msg;
  n.classList.remove('hidden');
}

async function handleFile(file) {
  if (!file) return;
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return setNote(t('err.format'), true);
  if (file.size > MAX_BYTES) return setNote(t('err.size'), true);

  const dataUrl = await readAsDataURL(file);
  const img = await loadImage(dataUrl);

  const check = checkImage(img);
  // Diagnostics for the last upload (dimensions, verdict, measured statistics).
  CXR.lastCheck = Object.assign({ name: file.name, type: file.type, bytes: file.size,
    w: img.naturalWidth, h: img.naturalHeight }, check);
  if (!check.ok) {
    CXR.image = null;
    $('preview-box').classList.add('hidden');
    $('drop').classList.remove('hidden');
    setUploadNote(t('img.reject.' + check.reason));
    clearResult();
    refreshGates();
    return;
  }
  setUploadNote('');

  // One bounded working copy for everything downstream (preview, thumbnail, the
  // archived copy and the 150x150 model input). A huge but valid frame is
  // decoded once, reduced here, and the full-size bitmap is then dropped.
  const WORK_MAX = 1600;
  let workImg = img;
  if (Math.max(img.naturalWidth, img.naturalHeight) > WORK_MAX) {
    const scale = WORK_MAX / Math.max(img.naturalWidth, img.naturalHeight);
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    workImg = await loadImage(c.toDataURL('image/jpeg', 0.95));
  }

  const thumb = await makeThumb(workImg, 480);
  const full = await makeFullImage(workImg);

  CXR.image = {
    file, img: workImg, dataUrl: workImg.src, thumb, full,
    width: img.naturalWidth, height: img.naturalHeight,
  };
  $('preview').src = workImg.src;
  $('preview-box').classList.remove('hidden');
  $('drop').classList.add('hidden');
  $('file-meta').textContent = t('preview.meta', {
    name: file.name,
    w: img.naturalWidth,
    h: img.naturalHeight,
    mb: (file.size / 1024 / 1024).toFixed(2),
  });
  clearResult();
  setNote('');
  refreshGates();
}

function readAsDataURL(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}

function loadImage(src) {
  return new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = src;
  });
}

// Larger compressed copy kept in its own document. Adaptive: starts at 1000px / q0.85
// and steps down until the base64 payload is comfortably under Firestore's 1 MiB limit.
async function makeFullImage(img) {
  let maxSide = 1000;
  let q = 0.85;
  let dataUrl = '';
  for (let attempt = 0; attempt < 8; attempt++) {
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    dataUrl = c.toDataURL('image/jpeg', q);
    if (dataUrl.length <= 700000) break;      // ~700 KB base64, leaves room in the 1 MiB doc
    if (q > 0.55) { q = Math.round((q - 0.1) * 100) / 100; }
    else { maxSide = Math.round(maxSide * 0.8); q = 0.8; }
  }
  return { dataUrl, bytes: dataUrl.length, quality: q, maxSide };
}

function makeThumb(img, maxSide) {
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  return c.toDataURL('image/jpeg', 0.72);
}

/* ================= inference ================= */
/* Takes the already-decoded image element: re-decoding a large data URL here
   would hold a second full-size bitmap in memory (a 12000x12000 frame is about
   576 MB decoded), which can take the tab down on a phone. */
async function toModelInput(img) {
  const S = 150;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, S, S);
  const px = ctx.getImageData(0, 0, S, S).data;
  const arr = new Float32Array(S * S * 3);
  for (let i = 0, j = 0; i < px.length; i += 4, j += 3) {
    arr[j] = px[i] / 255;
    arr[j + 1] = px[i + 1] / 255;
    arr[j + 2] = px[i + 2] / 255;
  }
  return arr;
}

async function run() {
  const trialOn = TRIAL.active();
  if (!CXR.ready || !CXR.image) return;
  if (!trialOn && !validateForm(true)) return;
  if (trialOn && !TRIAL.canRun()) { renderTrialUI(); return; }

  $('run').disabled = true;
  $('run').textContent = t('form.run.running');
  setNote('');

  try {
    await new Promise((r) => setTimeout(r, 30));
    const input = await toModelInput(CXR.image.img || await loadImage(CXR.image.dataUrl));
    const probs = tf.tidy(() => {
      const tensor = tf.tensor4d(input, [1, 150, 150, 3]);
      const out = CXR.model.predict(tensor);
      const outT = Array.isArray(out) ? out[0] : out;
      return Array.from(outT.dataSync());
    });
    CXR.probs = probs;
    CXR.savedId = null;
    CXR.dirty = false;
    CXR.trialResult = trialOn;
    CXR.caseData = {
      patient: readPatient(),
      probs,
      top: probs.indexOf(Math.max(...probs)),
      model: CXR.meta.model || 'CNN_Covid19_Xray_V1',
      createdAt: new Date().toISOString(),
      imageThumb: CXR.image.thumb,
    };
    renderResult(probs);
    $('report-card').classList.remove('hidden');
    CXR.nameEdited = false;
    $('fname').value = window.CXRReport.fileName(CXR.caseData);

    if (trialOn) {
      TRIAL.consume();
      const st = $('save-state');
      st.className = 'save-state';
      st.textContent = '';
      saveTrialCase();
    } else {
      saveCurrentCase();
    }
  } catch (err) {
    setNote(t('err.run', { err: (err && err.message) || err }), true);
    console.error(err);
  } finally {
    $('run').textContent = t('form.run.btn');
    refreshGates();
  }
}

/* ================= result rendering ================= */
function renderResult(probs) {
  const top = probs.indexOf(Math.max(...probs));
  const sorted = [...probs].sort((a, b) => b - a);
  const gap = (sorted[0] - sorted[1]) * 100;

  $('verdict-class').textContent = classLabel(top);
  $('verdict-conf').textContent = `${(probs[top] * 100).toFixed(1)}% — ${confidenceLabel(probs[top])}`;

  const bars = $('bars');
  bars.innerHTML = '';
  CXR_CLASSES.forEach((c, i) => {
    const li = document.createElement('li');
    if (i === top) li.className = 'top';
    li.innerHTML =
      `<div class="bar-head"><span>${esc(t(c.key))}${classSub(i)}</span>` +
      `<span>${(probs[i] * 100).toFixed(1)}%</span></div>` +
      `<div class="bar-track"><div class="bar-fill" style="width:${(probs[i] * 100).toFixed(1)}%"></div></div>`;
    bars.appendChild(li);
  });

  $('interp-text').textContent = t('interp.' + top) + ' ' +
    t('interp.gap', { gap: gap.toFixed(1) }) +
    (gap < 15 ? t('interp.gapSmall') : '.');

  $('result-card').classList.remove('hidden');
  $('result-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function confidenceLabel(p) {
  if (p >= 0.8) return t('conf.high');
  if (p >= 0.6) return t('conf.mid');
  return t('conf.low');
}

function clearResult() {
  CXR.probs = null;
  CXR.caseData = null;
  CXR.savedId = null;
  CXR.trialResult = false;
  $('result-card').classList.add('hidden');
  $('report-card').classList.add('hidden');
  $('save-state').textContent = '';
  $('trial-result-note').classList.add('hidden');
}

function setNote(msg, isError) {
  const n = $('run-note');
  n.textContent = msg || '';
  n.style.color = isError ? '#B3261E' : 'var(--muted)';
  n.style.fontWeight = isError ? '600' : '400';
}

/* ================= saving ================= */
async function saveCurrentCase() {
  const st = $('save-state');
  if (!CXR.caseData) return;
  const Store = window.CXRStore;
  let id;
  try {
    id = await Store.saveCase(CXR.caseData);   // creates or merges the case doc
    CXR.savedId = id;
  } catch (e) {
    st.className = 'save-state warn';
    if (String(e.message) === 'sign-in-required') {
      st.innerHTML = esc(t('save.needSignIn'));
    } else {
      st.textContent = t('save.fail', { err: (e && e.message) || e });
    }
    return;
  }
  const full = CXR.image && CXR.image.full ? CXR.image.full : null;
  const res = await writeCaseParts(id, CXR.caseData, full, CXR.image || null, false);
  CXR.dirty = false;
  CXR.trialResult = false;
  $('trial-result-note').classList.add('hidden');
  reportSaveOutcome(st, res);
}

/* Anonymous trial run: image + result + time into the `trial` collection, with no
   account attached. Deliberately separate from cases / caseImages / research_cases,
   so a trial can never appear in the doctor's records or dashboard. A failed write
   never blocks the result already on screen; the page says so instead. */
function cleanPatient(p) {
  const cut = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
  return {
    name: cut(p.name, 120),
    age: cut(p.age, 10),
    gender: cut(patGender(p), 10),
    fileNo: cut(p.fileNo, 60),
    note: cut(p.note, 500),
    date: cut(p.date, 10),
    doctor: cut(p.doctor, 120),
  };
}

async function saveTrialCase() {
  if (!CXR.caseData || !CXR.trialResult) return;
  const full = CXR.image && CXR.image.full ? CXR.image.full : null;
  const thumb = CXR.image ? CXR.image.thumb : '';
  let image = full ? full.dataUrl : thumb;
  let imageBytes = full ? full.bytes : (thumb ? thumb.length : 0);
  if (image.length > 880000) { image = thumb; imageBytes = thumb ? thumb.length : 0; }

  const rec = {
    createdAt: CXR.caseData.createdAt,
    model: CXR.caseData.model,
    probs: CXR.caseData.probs,
    predictedIndex: CXR.caseData.top,
    predictedClass: classLabelEn(CXR.caseData.top),
    patient: cleanPatient(CXR.caseData.patient || {}),
    image,
    imageBytes,
    lang: window.CXRI18N.lang(),
  };
  try {
    await window.CXRStore.saveTrial(rec);
  } catch (e) {
    console.warn('trial save failed:', e && e.message ? e.message : e);
    const st = $('save-state');
    const note = $('trial-result-note');
    if (st && CXR.trialResult) {
      st.className = 'save-state warn';
      st.textContent = t('trial.resultNoteFail');
    }
    if (note && CXR.trialResult) {
      note.classList.remove('hidden');
      note.classList.add('trial-result-note-warn');
      note.textContent = t('trial.resultNoteFail');
    }
  }
}

/* Writes the image copy and the research record for a case, then stamps the case
 * document with what actually landed, so a half-saved case never looks complete
 * in the records list. Returns { failed, bytes, maxSide, quality }. */
async function writeCaseParts(id, caseData, full, img, keepReview) {
  const Store = window.CXRStore;
  const failed = [];
  let bytes = 0, maxSide = 0, quality = 0;
  if (full) {
    try {
      await Store.put('caseImages', id, {
        caseId: id,
        image: full.dataUrl,
        width: img ? img.width : 0,
        height: img ? img.height : 0,
        bytes: full.bytes,
        quality: full.quality,
        maxSide: full.maxSide,
        createdAt: caseData.createdAt,
      });
      bytes = full.bytes; maxSide = full.maxSide; quality = full.quality;
    } catch (e) { failed.push('image'); }
  }
  try {
    const rec = {
      caseId: id,
      createdAt: caseData.createdAt,
      model: caseData.model,
      predictedIndex: caseData.top,
      predictedClass: classLabelEn(caseData.top),
      probs: caseData.probs,
      patient: caseData.patient,
      imageDoc: 'caseImages/' + id,
      imageBytes: bytes,
    };
    if (!keepReview) rec.review = null;
    await Store.saveResearch(id, rec);
  } catch (e) { failed.push('research'); }

  const status = failed.length ? 'incomplete' : 'complete';
  try {
    await Store.put('cases', id, Object.assign({}, caseData, {
      id: id, storeStatus: status, missingParts: failed, savedAt: new Date().toISOString(),
    }));
  } catch (e) { /* the save line still reports the failure */ }
  return { failed, bytes, maxSide, quality };
}

function partFail(k) { return t(k === 'image' ? 'save.part.image' : 'save.part.research'); }
function partName(k) { return t(k === 'image' ? 'save.part.image' : 'save.part.research'); }

function reportSaveOutcome(st, res) {
  const local = window.CXRStore.kind === 'local';
  if (!res.failed.length) {
    st.className = 'save-state ok';
    st.textContent = (local ? t('save.okLocal') : t('save.ok'))
      + (res.bytes ? t('save.size', { kb: Math.round(res.bytes / 1024), px: res.maxSide, q: res.quality }) : '');
    return;
  }
  st.className = 'save-state warn';
  st.textContent = t('save.incomplete', { parts: res.failed.map(partFail).join('، ') });
}

async function resaveCase() {
  if (!CXR.savedId || !CXR.caseData) return;
  try {
    await window.CXRStore.updateCase(CXR.savedId, CXR.caseData);
    CXR.dirty = false;
    $('save-state').className = 'save-state ok';
    $('save-state').textContent = t('save.updated');
  } catch (e) {
    $('save-state').className = 'save-state warn';
    $('save-state').textContent = t('save.updateFail', { err: (e && e.message) || e });
  }
}

/* ================= tabs ================= */
function showView(which) {
  const isNew = which === 'new';
  const isRecords = which === 'records';
  const isDash = which === 'dash';
  $('view-new').classList.toggle('hidden', !isNew);
  $('view-records').classList.toggle('hidden', !isRecords);
  $('view-dash').classList.toggle('hidden', !isDash);
  $('tab-new').classList.toggle('active', isNew);
  $('tab-records').classList.toggle('active', isRecords);
  $('tab-dash').classList.toggle('active', isDash);
  if (isRecords) loadRecords();
  if (isDash) loadDashboard();
}

/* ================= records ================= */
async function loadRecords() {
  const status = $('rec-status');
  const list = $('rec-list');
  list.innerHTML = '';
  $('rec-detail').classList.add('hidden');

  if (window.CXRStore.kind === 'firebase' && !window.CXRStore.user()) {
    $('records-auth-note').classList.remove('hidden');
    status.textContent = '';
    return;
  }
  $('records-auth-note').classList.add('hidden');
  status.textContent = t('records.loading');
  try {
    CXR.records = await window.CXRStore.listCases();
    renderRecords();
    status.textContent = CXR.records.length ? tn('records.count', CXR.records.length) : t('records.none');
  } catch (e) {
    status.textContent = t('records.loadFail', { err: (e && e.message) || e });
  }
}

function renderRecords() {
  const q = ($('rec-search').value || '').trim().toLowerCase();
  const list = $('rec-list');
  list.innerHTML = '';
  const rows = CXR.records.filter((c) => {
    if (!q) return true;
    const p = c.patient || {};
    return (p.name || '').toLowerCase().includes(q) || (p.fileNo || '').toLowerCase().includes(q);
  });

  if (!rows.length) {
    list.innerHTML = `<li class="rec-empty">${esc(CXR.records.length ? t('records.noMatch') : t('records.none'))}</li>`;
    return;
  }

  rows.forEach((c) => {
    const p = c.patient || {};
    const probs = c.probs || [0];
    const top = (c.top != null) ? c.top : probs.indexOf(Math.max(...probs));
    const badge = c.storeStatus === 'incomplete'
      ? ` <span class="rec-badge-warn">${esc(t('records.badge', { parts: (c.missingParts || []).map(partName).join(' / ') || t('records.badgeParts') }))}</span>`
      : '';
    const li = document.createElement('li');
    li.className = 'rec-item';
    li.innerHTML = `
      <div class="rec-main">
        <p class="rec-name">${esc(p.name || t('records.nameEmpty'))} <span class="muted small">· ${esc(t('records.fileShort', { no: p.fileNo || '—' }))}</span>${badge}</p>
        <p class="muted small">${esc(formatDate(p.date))} · ${esc(classLabel(top))} ${((probs[top] || 0) * 100).toFixed(1)}% · ${esc(t('records.savedAt', { when: formatDateTime(c.createdAt) }))}</p>
      </div>
      <button class="btn btn-ghost btn-small" type="button">${esc(t('records.open'))}</button>`;
    li.querySelector('button').addEventListener('click', () => openCase(c.id));
    list.appendChild(li);
  });
}

/* Retry the missing parts of a half-saved case. The image copy can only be
 * retried while this browser still holds it in memory; after a reload it is gone
 * and the case keeps the thumbnail only. */
async function completeCase(id) {
  const st = $('rec-complete-state');
  const btn = $('rec-complete');
  if (btn) btn.disabled = true;
  if (st) st.textContent = t('records.completeRunning');
  const Store = window.CXRStore;
  let c;
  try {
    c = await Store.getCase(id);
  } catch (e) {
    if (st) st.textContent = t('records.completeFail', { err: (e && e.message) || e });
    if (btn) btn.disabled = false;
    return;
  }
  if (!c) { if (st) st.textContent = t('records.notFound'); return; }

  const imgDoc = await Store.get('caseImages', id).catch(() => null);
  let full = null, img = null;
  if (!imgDoc && CXR.image && CXR.image.full && CXR.savedId === id) {
    full = CXR.image.full; img = CXR.image;
  }
  const research = await Store.getResearch(id).catch(() => null);
  const res = await writeCaseParts(id, c, full, img, !!research);

  if (!res.failed.length) {
    if (st) st.textContent = t('records.completeDone');
  } else if (res.failed.indexOf('image') >= 0 && !full && !imgDoc) {
    if (st) st.textContent = t('records.completeImageGone');
  } else {
    if (st) st.textContent = t('records.completeStill', { parts: res.failed.map(partName).join(' / ') });
  }
  if (btn) btn.disabled = false;
  const done = !res.failed.length;
  await loadRecords();
  await openCase(id);
  if (done) {
    const host = document.querySelector('#rec-detail');
    if (host) {
      const note = document.createElement('div');
      note.className = 'complete-note';
      note.textContent = t('records.completeDone');
      const head = host.querySelector('.rec-detail-head');
      if (head && head.nextSibling) host.insertBefore(note, head.nextSibling);
      else host.insertBefore(note, host.firstChild);
    }
  }
}

async function openCase(id) {
  const detail = $('rec-detail');
  detail.innerHTML = t('records.loading');
  detail.classList.remove('hidden');
  let c;
  try {
    c = await window.CXRStore.getCase(id);
  } catch (e) {
    detail.textContent = t('records.openFail', { err: (e && e.message) || e });
    return;
  }
  if (!c) { detail.textContent = t('records.notFound'); return; }

  let research = null;
  let imgDoc = null;
  try {
    research = await window.CXRStore.getResearch(id);
    imgDoc = await window.CXRStore.get('caseImages', id);
  } catch (e) { /* research/image docs are optional */ }

  const p = c.patient || {};
  const probs = c.probs || [0, 0, 0];
  const top = (c.top != null) ? c.top : probs.indexOf(Math.max(...probs));
  const bars = CXR_CLASSES.map((cls, i) =>
    `<li class="${i === top ? 'top' : ''}">
       <div class="bar-head"><span>${esc(t(cls.key))}${classSub(i)}</span><span>${(probs[i] * 100).toFixed(1)}%</span></div>
       <div class="bar-track"><div class="bar-fill" style="width:${(probs[i] * 100).toFixed(1)}%"></div></div>
     </li>`).join('');

  const missing = (c.missingParts || []).map((k) => k === 'image' ? t('save.part.image') : t('save.part.research')).join('، ');

  detail.innerHTML = `
    <div class="rec-detail-head">
      <h3>${esc(p.name || t('records.nameEmpty'))}</h3>
      <button id="rec-close" class="btn btn-ghost btn-small" type="button">${esc(t('records.close'))}</button>
    </div>
    ${c.storeStatus === 'incomplete' ? `<div class="incomplete-note">
      <strong>${esc(t('records.incompleteTitle'))}</strong> ${esc(t('records.incompleteBody', { parts: missing || t('records.incompleteParts') }))}
      <div class="incomplete-actions">
        <button id="rec-complete" class="btn btn-secondary btn-small" type="button">${esc(t('records.completeBtn'))}</button>
        <span id="rec-complete-state" class="muted small"></span>
      </div>
    </div>` : ''}
    <div class="rec-detail-body">
      ${c.imageThumb ? `<img class="rec-thumb" src="${c.imageThumb}" alt="${esc(t('preview.alt'))}">` : ''}
      <div class="rec-fields">
        <p><span>${esc(t('records.age'))}:</span> ${esc(p.age || '—')} · <span>${esc(t('records.gender'))}:</span> ${esc(genderLabel(patGender(p)))}</p>
        <p><span>${esc(t('records.fileNo'))}:</span> ${esc(p.fileNo || '—')}</p>
        <p><span>${esc(t('records.date'))}:</span> ${esc(formatDate(p.date))}</p>
        <p><span>${esc(t('records.doctor'))}:</span> ${esc(p.doctor || '—')}</p>
        ${p.note ? `<p><span>${esc(t('records.complaint'))}:</span> ${esc(p.note)}</p>` : ''}
        <p class="muted small">${esc(t('records.savedOn', { when: formatDateTime(c.createdAt) }))} · ${esc(c.model || '—')}</p>
      </div>
    </div>
    <p class="verdict-inline">${esc(t('records.verdictInline'))} <strong>${esc(classLabel(top))}</strong> — ${(probs[top] * 100).toFixed(1)}%</p>
    <ul class="bars">${bars}</ul>
    <div class="review-box">
      <h3>${esc(t('review.title'))}</h3>
      <p class="muted small">${esc(t('review.note'))}</p>
      <div class="review-row">
        <label>${esc(t('review.verdictLabel'))}
          <select id="rev-verdict">
            <option value="">${esc(t('review.verdictNone'))}</option>
            <option value="correct">${esc(t('review.correct'))}</option>
            <option value="incorrect">${esc(t('review.incorrect'))}</option>
            <option value="unclear">${esc(t('review.unclear'))}</option>
          </select>
        </label>
        <label>${esc(t('review.classLabel'))}
          <select id="rev-class">
            <option value="">—</option>
            <option value="COVID-19">${esc(t('cls.covid'))} (COVID-19)</option>
            <option value="Normal">${esc(t('cls.normal'))} (Normal)</option>
            <option value="Viral Pneumonia">${esc(t('cls.pneumonia'))} (Viral Pneumonia)</option>
          </select>
        </label>
      </div>
      <label class="full">${esc(t('review.noteLabel'))}
        <textarea id="rev-note" rows="2" placeholder="${esc(t('review.notePh'))}"></textarea>
      </label>
      <div class="review-actions">
        <button id="rev-save" class="btn btn-primary btn-small" type="button">${esc(t('review.save'))}</button>
        <span id="rev-state" class="muted small"></span>
      </div>
    </div>

    <p class="muted small">${imgDoc
      ? esc(t('records.imageSaved', { kb: Math.round((imgDoc.bytes || 0) / 1024), px: imgDoc.maxSide || '—', q: imgDoc.quality || '—' }))
      : esc(t('records.imageNone'))}</p>

    <label class="fname-row" for="rec-fname">${esc(t('report.fname'))}
      <input id="rec-fname" type="text" autocomplete="off" spellcheck="false" dir="auto" value="${esc(window.CXRReport.fileName(c))}">
    </label>
    <div class="report-actions">
      <button id="rec-word" class="btn btn-primary" type="button">${esc(t('report.dlWord'))}</button>
      <button id="rec-pdf" class="btn btn-secondary" type="button">${esc(t('report.dlPdf'))}</button>
      <button id="rec-del" class="btn btn-ghost btn-small" type="button">${esc(t('records.deleteBtn'))}</button>
    </div>
  `;

  // prefill review
  const rv = (research && research.review) || null;
  $('rev-verdict').value = rv ? rv.verdict : '';
  $('rev-class').value = rv && rv.confirmedClass ? rv.confirmedClass : '';
  $('rev-note').value = rv && rv.note ? rv.note : '';
  if (rv) $('rev-state').textContent = t('review.lastReview', { when: formatDateTime(rv.reviewedAt) });

  const completeBtn = $('rec-complete');
  if (completeBtn) completeBtn.addEventListener('click', () => completeCase(id));

  $('rev-save').addEventListener('click', async () => {
    const verdict = $('rev-verdict').value;
    const confirmedClass = $('rev-class').value;
    const note = $('rev-note').value.trim();
    const state = $('rev-state');
    if (!verdict) { state.textContent = t('review.chooseFirst'); return; }
    if (verdict === 'incorrect' && !confirmedClass) { state.textContent = t('review.chooseClass'); return; }
    const review = {
      verdict,
      confirmedClass: verdict === 'correct' ? classLabelEn(top) : (confirmedClass || ''),
      note,
      reviewedAt: new Date().toISOString(),
    };
    try {
      if (research) {
        await window.CXRStore.updateResearch(id, { review });
      } else {
        await window.CXRStore.saveResearch(id, {
          caseId: id,
          createdAt: c.createdAt,
          model: c.model,
          predictedIndex: top,
          predictedClass: classLabelEn(top),
          probs,
          patient: p,
          imageDoc: 'caseImages/' + id,
          imageBytes: imgDoc ? imgDoc.bytes : 0,
          review,
        });
      }
      research = research || { review };
      research.review = review;
      state.textContent = t('review.saved', { when: formatDateTime(review.reviewedAt) });
    } catch (e) {
      state.textContent = t('review.fail', { err: (e && e.message) || e });
    }
  });

  $('rec-close').addEventListener('click', () => detail.classList.add('hidden'));
  $('rec-word').addEventListener('click', () => window.CXRReport.exportWord(c, $('rec-fname').value));
  $('rec-pdf').addEventListener('click', () => window.CXRReport.printReport(c, $('rec-fname').value));
  $('rec-del').addEventListener('click', async () => {
    if (!confirm(t('records.deleteConfirm'))) return;
    try {
      await window.CXRStore.deleteCase(id);
      detail.classList.add('hidden');
      loadRecords();
    } catch (e) { alert(t('records.deleteFail', { err: (e && e.message) || e })); }
  });
  detail.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

/* ================= dashboard ================= */
const CLASS_EN = ['COVID-19', 'Normal', 'Viral Pneumonia'];

function effectiveDoctorLabel(rec) {
  const r = rec.review;
  if (!r || !r.verdict) return null;
  if (r.verdict === 'unclear') return null;
  if (r.verdict === 'correct') return CLASS_EN[rec.predictedIndex];
  return r.confirmedClass || null;
}

function computeStats(rows) {
  const total = rows.length;
  const reviewed = rows.filter((r) => r.review && r.review.verdict);
  const decided = reviewed.filter((r) => effectiveDoctorLabel(r));
  const correct = reviewed.filter((r) => r.review.verdict === 'correct');
  const agreement = decided.length ? correct.length / decided.length : null;

  const confs = rows.map((r) => Math.max.apply(null, r.probs || [0])).filter((v) => typeof v === 'number');
  const avgConf = confs.length ? confs.reduce((a, b) => a + b, 0) / confs.length : null;
  const reviewedConfs = reviewed.map((r) => Math.max.apply(null, r.probs || [0]));
  const avgConfReviewed = reviewedConfs.length ? reviewedConfs.reduce((a, b) => a + b, 0) / reviewedConfs.length : null;

  const perClass = CLASS_EN.map((cls, i) => {
    const rowsOfClass = decided.filter((r) => r.predictedIndex === i);
    const ok = rowsOfClass.filter((r) => r.review.verdict === 'correct').length;
    return { cls, reviewed: rowsOfClass.length, correct: ok, acc: rowsOfClass.length ? ok / rowsOfClass.length : null };
  });

  const matrix = CLASS_EN.map(() => CLASS_EN.map(() => 0));
  decided.forEach((r) => {
    const doc = CLASS_EN.indexOf(effectiveDoctorLabel(r));
    if (doc >= 0 && r.predictedIndex >= 0) matrix[r.predictedIndex][doc] += 1;
  });

  const months = {};
  rows.forEach((r) => {
    const m = String(r.createdAt || '').slice(0, 7);
    if (!m) return;
    months[m] = months[m] || { total: 0, reviewed: 0 };
    months[m].total += 1;
    if (r.review && r.review.verdict) months[m].reviewed += 1;
  });

  return { total, reviewed: reviewed.length, decided: decided.length, agreement, avgConf, avgConfReviewed, perClass, matrix, months };
}

async function loadDashboard() {
  const status = $('dash-status');
  const cards = $('dash-cards');
  const body = $('dash-body');
  if (window.CXRStore.kind === 'firebase' && !window.CXRStore.user()) {
    status.textContent = t('dash.signIn');
    cards.innerHTML = '';
    body.innerHTML = '';
    return;
  }
  status.textContent = t('dash.loading');
  try {
    const rows = await window.CXRStore.listResearch();
    renderDashboard(rows);
    status.textContent = rows.length ? tn('dash.rows', rows.length) : t('dash.none');
  } catch (e) {
    status.textContent = t('dash.fail', { err: (e && e.message) || e });
  }
}

function renderAboutResults() {
  const box = $('about-results');
  if (!box) return;
  const m = CXR.meta || {};
  const acc = m.accuracy, f1 = m.macro_f1, per = m.per_class;
  if (typeof acc !== 'number' || !per) { box.classList.add('hidden'); return; }

  const cls = [
    ['Covid-19', 'cls.covid'],
    ['Normal', 'cls.normal'],
    ['Pneumonia', 'cls.pneumonia'],
  ];
  const recalls = cls.map(([en]) => (per[en] || {}).recall ?? 1);
  const minRecall = Math.min(...recalls);
  const rows = cls.map(([en, key]) => {
    const r = per[en] || {};
    const weakest = (typeof r.recall === 'number' && r.recall === minRecall);
    return `<tr class="${weakest ? 'weak' : ''}">
      <td>${esc(t(key))} <span class="muted small">(${en})</span></td>
      <td class="tnum">${(r.precision ?? 0).toFixed(3)}</td>
      <td class="tnum">${(r.recall ?? 0).toFixed(3)}${weakest ? ` <span class="weak-tag">${esc(t('about.weakest'))}</span>` : ''}</td>
      <td class="tnum">${(r.f1 ?? 0).toFixed(3)}</td>
      <td class="tnum">${r.support ?? '—'}</td>
    </tr>`;
  }).join('');

  $('about-headline').textContent = t('about.headline', { acc: (acc * 100).toFixed(2), f1: f1.toFixed(3) });
  $('about-metrics-body').innerHTML = rows;
  $('about-caveat').textContent = t('about.caveat');
  box.classList.remove('hidden');
}

function pctText(v) { return v == null ? '—' : (v * 100).toFixed(1) + '%'; }

function renderDashboard(rows) {
  const st = computeStats(rows);
  const cards = $('dash-cards');
  cards.innerHTML = `
    <div class="stat-card"><span class="stat-num">${st.total}</span><span class="stat-label">${esc(t('dash.total'))}</span></div>
    <div class="stat-card"><span class="stat-num">${st.reviewed}</span><span class="stat-label">${esc(t('dash.reviewed'))}</span></div>
    <div class="stat-card"><span class="stat-num">${st.reviewed ? pctText(st.agreement) : '—'}</span><span class="stat-label">${esc(st.reviewed ? (st.decided ? t('dash.agreementWith', { n: st.decided }) : t('dash.agreement')) : t('dash.noReviewed'))}</span></div>
    <div class="stat-card"><span class="stat-num">${pctText(st.avgConf)}</span><span class="stat-label">${esc(t('dash.avgConf'))}</span></div>
    <div class="stat-card"><span class="stat-num">${st.reviewed ? pctText(st.avgConfReviewed) : '—'}</span><span class="stat-label">${esc(t('dash.avgConfReviewed'))}</span></div>
  `;

  const perClassRows = st.perClass.map((c) => `
    <tr>
      <td>${esc(classLabel(CLASS_EN.indexOf(c.cls)))}${classSub(CLASS_EN.indexOf(c.cls))}</td>
      <td class="tnum">${c.reviewed}</td>
      <td class="tnum">${c.correct}</td>
      <td class="tnum">${pctText(c.acc)}</td>
    </tr>`).join('');

  const head = CXR_CLASSES.map((c, i) => `<th>${esc(t(c.key))}${c.en !== t(c.key) ? `<br><span class="muted small">${esc(c.en)}</span>` : ''}</th>`).join('');
  const matrixRows = st.matrix.map((row, i) => `
    <tr>
      <th>${esc(t(CXR_CLASSES[i].key))}${CXR_CLASSES[i].en !== t(CXR_CLASSES[i].key) ? `<br><span class="muted small">${esc(CXR_CLASSES[i].en)}</span>` : ''}</th>
      ${row.map((v) => `<td class="mx${v ? '' : ' zero'}">${v || '·'}</td>`).join('')}
    </tr>`).join('');

  const months = Object.keys(st.months).sort();
  const maxM = Math.max(1, ...months.map((m) => st.months[m].total));
  const locale = window.CXRI18N.lang() === 'ar' ? 'ar-EG' : 'en-GB';
  const monthName = (key) => {
    const parts = String(key).split('-');
    const d = new Date(Number(parts[0]), parseInt(parts[1], 10) - 1, 1);
    let name = key;
    try { name = d.toLocaleDateString(locale, { month: 'long' }); } catch (e) { /* fallback */ }
    return name + ' ' + parts[0];
  };
  const monthRows = months.map((m) => {
    const d = st.months[m];
    return `<li>
      <span class="m-label">${esc(monthName(m))}</span>
      <span class="m-bar" title="${esc(tn('dash.monthCount', d.total, { r: d.reviewed }))}"><i style="width:${(d.total / maxM) * 100}%"></i></span>
      <span class="m-val">${esc(tn('dash.monthCount', d.total, { r: d.reviewed }))}</span>
    </li>`;
  }).join('');
  const monthAxis = months.length ? `
    <div class="m-axis">
      <span class="m-axis-side">${maxM}</span>
      <span class="m-axis-title">${esc(t('dash.monthAxis'))}</span>
      <span class="m-axis-side">0</span>
    </div>` : '';

  $('dash-body').innerHTML = `
    <div class="dash-grid">
      <div class="dash-block">
        <h3>${esc(t('dash.perClassH'))}</h3>
        <table class="stat-table">
          <thead><tr><th>${esc(t('dash.classCol'))}</th><th class="tnum">${esc(t('dash.reviewedCol'))}</th><th class="tnum">${esc(t('dash.correctCol'))}</th><th class="tnum">${esc(t('dash.accCol'))}</th></tr></thead>
          <tbody>${perClassRows}</tbody>
        </table>
      </div>

      <div class="dash-block">
        <h3>${esc(t('dash.matrixH'))}</h3>
        <table class="stat-table matrix">
          <thead><tr><th class="corner">${esc(t('dash.matrixCorner'))}</th>${head}</tr></thead>
          <tbody>${matrixRows}</tbody>
        </table>
        <p class="muted small">${esc(t('dash.matrixNote'))}</p>
      </div>
    </div>

    <div class="dash-block">
      <h3>${esc(t('dash.monthH'))}</h3>
      ${monthAxis}
      <ul class="month-list">${monthRows || `<li class="muted small">${esc(t('dash.noData'))}</li>`}</ul>
    </div>

    <p class="dash-note">${esc(t('dash.footnote', { reviewed: st.reviewed, total: st.total }))}</p>
  `;
}

/* ================= research export ================= */
const EXPORT_COLUMNS = [
  'case_id', 'created_at', 'exam_date', 'patient_name', 'patient_age', 'patient_gender',
  'file_no', 'doctor', 'clinical_note', 'model_version',
  'predicted_class', 'predicted_probability_pct',
  'prob_covid19_pct', 'prob_normal_pct', 'prob_viral_pneumonia_pct',
  'review_verdict', 'doctor_label', 'review_note', 'reviewed_at',
  'image_doc', 'image_kb',
];

const VERDICT_EN = { correct: 'correct', incorrect: 'incorrect', unclear: 'unclear' };

function exportRow(r) {
  const p = r.patient || {};
  const probs = r.probs || [];
  const top = (r.predictedIndex != null) ? r.predictedIndex : probs.indexOf(Math.max.apply(null, probs));
  const rev = r.review || {};
  const num = (v) => (typeof v === 'number' ? (v * 100).toFixed(2) : '');
  return {
    case_id: r.caseId || r.id || '',
    created_at: r.createdAt || '',
    exam_date: p.date || '',
    patient_name: p.name || '',
    patient_age: p.age || '',
    patient_gender: genderCanonical(patGender(p)),
    file_no: p.fileNo || '',
    doctor: p.doctor || '',
    clinical_note: p.note || '',
    model_version: r.model || '',
    predicted_class: r.predictedClass || CLASS_EN[top] || '',
    predicted_probability_pct: num(probs[top]),
    prob_covid19_pct: num(probs[0]),
    prob_normal_pct: num(probs[1]),
    prob_viral_pneumonia_pct: num(probs[2]),
    review_verdict: rev.verdict ? (VERDICT_EN[rev.verdict] || rev.verdict) : 'not_reviewed',
    doctor_label: effectiveDoctorLabel(r) || '',
    review_note: rev.note || '',
    reviewed_at: rev.reviewedAt || '',
    image_doc: r.imageDoc || ('caseImages/' + (r.caseId || r.id || '')),
    image_kb: r.imageBytes ? Math.round(r.imageBytes / 1024) : '',
  };
}

function csvCell(v) {
  const s = String(v == null ? '' : v);
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

async function exportResearch(kind) {
  const btn = kind === 'csv' ? $('export-csv') : $('export-json');
  const label = btn.textContent;
  btn.disabled = true; btn.textContent = t('export.preparing');
  try {
    const rows = await window.CXRStore.listResearch();
    const data = rows.map(exportRow);
    const stamp = new Date().toISOString().slice(0, 10);
    if (kind === 'csv') {
      const head = EXPORT_COLUMNS.join(',');
      const lines = data.map((row) => EXPORT_COLUMNS.map((c) => csvCell(row[c])).join(','));
      const csv = '\uFEFF' + head + '\r\n' + lines.join('\r\n') + '\r\n';
      downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `covid-research-${stamp}.csv`);
    } else {
      const json = JSON.stringify(data, null, 2);
      downloadBlob(new Blob([json], { type: 'application/json;charset=utf-8' }), `covid-research-${stamp}.json`);
    }
  } catch (e) {
    alert(t('export.fail', { err: (e && e.message) || e }));
  } finally {
    btn.disabled = false; btn.textContent = label;
  }
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* ================= auth UI ================= */
function renderAuth(user) {
  const state = $('auth-state');
  const btn = $('auth-btn');
  if (window.CXRStore.kind === 'local') {
    state.textContent = t('auth.local');
    btn.classList.add('hidden');
    renderTrialUI();
    return;
  }
  if (user) {
    state.textContent = user.email || t('auth.signedOut');
    btn.textContent = t('auth.signOut');
    btn.onclick = async () => { await window.CXRStore.signOut(); };
    // A trial result on screen is still unsaved: offer it now that saving works.
    if (CXR.caseData && !CXR.savedId && CXR.trialResult) {
      const st = $('save-state');
      st.className = 'save-state warn';
      st.innerHTML = esc(t('trial.saveOffer')) + ' ' +
        `<button id="save-trial" class="btn btn-ghost btn-small" type="button">${esc(t('trial.saveOfferBtn'))}</button>`;
      const b = $('save-trial');
      if (b) b.addEventListener('click', () => { saveCurrentCase(); });
    }
  } else {
    state.textContent = t('auth.signedOut');
    btn.textContent = t('auth.signIn');
    btn.onclick = openAuthDialog;
  }
  $('records-auth-note').classList.toggle('hidden', !!user);
  renderTrialUI();
  refreshGates();
}

function openAuthDialog() {
  let dlg = document.getElementById('auth-dialog');
  if (!dlg) {
    dlg = document.createElement('div');
    dlg.id = 'auth-dialog';
    dlg.className = 'modal';
    dlg.innerHTML = `
      <div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <h3 id="auth-title"></h3>
        <p class="muted small" id="auth-note"></p>
        <label><span id="auth-email-label"></span><input id="auth-email" type="email" autocomplete="username"></label>
        <label><span id="auth-pass-label"></span><input id="auth-pass" type="password" autocomplete="current-password"></label>
        <p id="auth-err" class="err"></p>
        <div class="modal-actions">
          <button id="auth-cancel" class="btn btn-ghost" type="button"></button>
          <button id="auth-go" class="btn btn-primary" type="button"></button>
        </div>
      </div>`;
    document.body.appendChild(dlg);
    dlg.querySelector('#auth-cancel').addEventListener('click', () => dlg.classList.remove('open'));
    dlg.querySelector('#auth-go').addEventListener('click', doSignIn);
    dlg.querySelector('#auth-pass').addEventListener('keydown', (e) => { if (e.key === 'Enter') doSignIn(); });
  }
  $('auth-title').textContent = t('auth.dialogTitle');
  $('auth-note').textContent = t('auth.dialogNote');
  $('auth-email-label').textContent = t('auth.email');
  $('auth-pass-label').textContent = t('auth.password');
  $('auth-cancel').textContent = t('auth.cancel');
  $('auth-go').textContent = t('auth.enter');
  dlg.classList.add('open');
  setTimeout(() => { const e = document.getElementById('auth-email'); if (e) e.focus(); }, 30);
}

async function doSignIn() {
  const email = $('auth-email').value.trim();
  const pass = $('auth-pass').value;
  const err = $('auth-err');
  err.textContent = '';
  if (!email || !pass) { err.textContent = t('auth.empty'); return; }
  try {
    await window.CXRStore.signIn(email, pass);
    document.getElementById('auth-dialog').classList.remove('open');
    $('auth-pass').value = '';
    loadRecords();
  } catch (e) {
    err.textContent = t('auth.fail', { err: (e && e.message) || e });
  }
}

/* ================= helpers ================= */
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function formatDate(iso) {
  if (!iso) return '';
  const [y, m, d] = String(iso).split('-');
  return (y && m && d) ? `${d}/${m}/${y}` : String(iso);
}
function formatDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/* Re-render everything the language switch has to repaint. */
function relocalise() {
  renderFootModel();
  renderStoreBanner();
  renderAboutResults();
  renderAuth(window.CXRStore && window.CXRStore.user ? window.CXRStore.user() : null);
  if (CXR.probs) renderResult(CXR.probs);
  if (CXR.image) {
    const f = CXR.image.file;
    $('file-meta').textContent = t('preview.meta', {
      name: f.name, w: CXR.image.width, h: CXR.image.height, mb: (f.size / 1024 / 1024).toFixed(2),
    });
  }
  if (!$('view-records').classList.contains('hidden')) {
    $('rec-detail').classList.add('hidden');
    if (CXR.records.length) renderRecords();
  }
  if (!$('view-dash').classList.contains('hidden')) loadDashboard();
  if (CXR.caseData && !CXR.nameEdited) $('fname').value = window.CXRReport.fileName(CXR.caseData);
}

/* ================= wiring ================= */
document.addEventListener('DOMContentLoaded', async () => {
  window.CXRI18N.init();
  window.CXRI18N.onChange(relocalise);

  TRIAL.load();

  // default exam date = today
  const now = new Date();
  $('p-date').value = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

  const drop = $('drop');
  drop.addEventListener('click', () => { if (!$('card-upload').classList.contains('locked')) pickFile(); });
  drop.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!$('card-upload').classList.contains('locked')) pickFile(); }
  });
  $('file').addEventListener('change', (e) => handleFile(e.target.files[0]));
  $('change').addEventListener('click', pickFile);

  ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => {
    if ($('card-upload').classList.contains('locked')) return;
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) handleFile(f);
  });

  REQUIRED.forEach((f) => {
    const el = $(f.id);
    el.addEventListener('input', refreshGates);
    el.addEventListener('change', refreshGates);
    el.addEventListener('blur', () => { if (!TRIAL.active()) validateForm(true); });
  });
  $('p-note').addEventListener('input', refreshGates);
  $('p-doc').addEventListener('input', refreshGates);

  $('fname').addEventListener('input', () => { CXR.nameEdited = true; });
  $('consent').addEventListener('change', refreshGates);
  $('run').addEventListener('click', run);

  $('tab-new').addEventListener('click', () => showView('new'));
  $('tab-records').addEventListener('click', () => showView('records'));
  $('tab-dash').addEventListener('click', () => showView('dash'));
  $('export-csv').addEventListener('click', () => exportResearch('csv'));
  $('export-json').addEventListener('click', () => exportResearch('json'));
  $('rec-search').addEventListener('input', renderRecords);
  $('rec-refresh').addEventListener('click', loadRecords);
  $('trial-signin').addEventListener('click', openAuthDialog);

  // storage + auth
  try {
    await window.CXRStore.init();
    window.CXRStore.onAuth(renderAuth);
  } catch (e) {
    console.error('store init failed', e);
  }
  renderStoreBanner();
  renderTrialUI();

  try {
    await initModel();
    $('loading').classList.add('hidden');
    $('app').classList.remove('hidden');
    $('tabs').classList.remove('hidden');
    refreshGates();
  } catch (err) {
    $('loading').innerHTML =
      `<p><strong>${esc(t('loading.failTitle'))}</strong> ${t('loading.failBody')}</p>` +
      `<p class="muted small">${esc(err && err.message ? err.message : err)}</p>`;
    console.error(err);
  }
});

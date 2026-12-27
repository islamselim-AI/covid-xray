/* COVID-19 chest X-ray demo — client-side inference, intake form, records.
   Preprocessing mirrors Islam Selim's Kaggle notebook exactly:
   RGB, resized to 150x150, pixels / 255, one image per prediction. */

const CXR_CLASSES = [
  { ar: 'كوفيد-19', en: 'COVID-19' },
  { ar: 'طبيعي', en: 'Normal' },
  { ar: 'التهاب رئوي فيروسي', en: 'Viral Pneumonia' },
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
};
window.CXR = CXR;

const $ = (id) => document.getElementById(id);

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

  $('foot-model').textContent = CXR.meta.model || 'CNN_Covid19_Xray_V1';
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

/* ================= intake form ================= */
const REQUIRED = [
  { id: 'p-name', err: 'e-name', test: (v) => v.trim().length >= 2, msg: 'اكتب اسم المريض (حرفان على الأقل).' },
  { id: 'p-age', err: 'e-age', test: (v) => v !== '' && Number.isFinite(+v) && +v >= 0 && +v <= 120, msg: 'اكتب سنًا صحيحًا بين ٠ و١٢٠.' },
  { id: 'p-sex', err: 'e-sex', test: (v) => v === 'ذكر' || v === 'أنثى', msg: 'اختر الجنس.' },
  { id: 'p-file', err: 'e-file', test: (v) => v.trim().length >= 1, msg: 'اكتب رقم الملف أو المرجع.' },
  { id: 'p-date', err: 'e-date', test: (v) => /^\d{4}-\d{2}-\d{2}$/.test(v), msg: 'اختر تاريخ الأشعة.' },
];

function validateForm(showErrors) {
  let ok = true;
  REQUIRED.forEach((f) => {
    const el = $(f.id);
    const good = f.test(el.value);
    if (!good) ok = false;
    const errEl = $(f.err);
    if (errEl) errEl.textContent = (!good && showErrors) ? f.msg : '';
    el.classList.toggle('invalid', !good && !!showErrors);
  });
  return ok;
}

function readPatient() {
  return {
    name: $('p-name').value.trim(),
    age: $('p-age').value.trim(),
    sex: $('p-sex').value,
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
  const formOk = validateForm(false);
  setLocked('card-upload', !formOk, 'lock-note', 'أكمل بيانات المريض أولًا لفتح رفع الصورة.');
  const hasImage = !!CXR.image;
  setLocked('card-run', !(formOk && hasImage), 'run-lock-note', 'أكمل البيانات وارفع الصورة أولًا.');
  $('run').disabled = !(CXR.ready && formOk && hasImage && $('consent').checked);
  if (CXR.caseData && !CXR.dirty) CXR.dirty = true;
  if (CXR.caseData) updateCaseFromForm();
}

function updateCaseFromForm() {
  if (!CXR.caseData) return;
  CXR.caseData.patient = readPatient();
  if (!CXR.nameEdited) $('fname').value = window.CXRReport.fileName(CXR.caseData);
  if (CXR.savedId) {
    $('save-state').innerHTML = '<span class="warn">تغيّرت بيانات المريض بعد الحفظ.</span> ' +
      '<button id="resave" class="btn btn-ghost btn-small" type="button">تحديث الحالة المحفوظة</button>';
    const b = $('resave');
    if (b) b.addEventListener('click', resaveCase);
  }
}

/* ================= image ================= */
const MAX_BYTES = 15 * 1024 * 1024;

function pickFile() { $('file').click(); }

async function handleFile(file) {
  if (!file) return;
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return setNote('صيغة غير مدعومة. استخدم PNG أو JPG.', true);
  if (file.size > MAX_BYTES) return setNote('حجم الصورة أكبر من ١٥ ميجابايت.', true);

  const dataUrl = await readAsDataURL(file);
  const img = await loadImage(dataUrl);
  const thumb = await makeThumb(img, 480);
  const full = await makeFullImage(img);

  CXR.image = { file, dataUrl, thumb, full, width: img.naturalWidth, height: img.naturalHeight };
  $('preview').src = dataUrl;
  $('preview-box').classList.remove('hidden');
  $('drop').classList.add('hidden');
  $('file-meta').textContent =
    `${file.name} — ${img.naturalWidth}×${img.naturalHeight} بكسل — ${(file.size / 1024 / 1024).toFixed(2)} ميجابايت`;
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
async function toModelInput(dataUrl) {
  const img = await loadImage(dataUrl);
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
  if (!CXR.ready || !CXR.image || !validateForm(true)) return;
  $('run').disabled = true;
  $('run').textContent = 'جارٍ التحليل…';
  setNote('');

  try {
    await new Promise((r) => setTimeout(r, 30));
    const input = await toModelInput(CXR.image.dataUrl);
    const probs = tf.tidy(() => {
      const t = tf.tensor4d(input, [1, 150, 150, 3]);
      const out = CXR.model.predict(t);
      const tensor = Array.isArray(out) ? out[0] : out;
      return Array.from(tensor.dataSync());
    });
    CXR.probs = probs;
    CXR.savedId = null;
    CXR.dirty = false;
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
    saveCurrentCase();
  } catch (err) {
    setNote('حدث خطأ أثناء التحليل: ' + (err.message || err), true);
    console.error(err);
  } finally {
    $('run').textContent = 'تحليل الصورة';
    refreshGates();
  }
}

/* ================= result rendering ================= */
function renderResult(probs) {
  const top = probs.indexOf(Math.max(...probs));
  const sorted = [...probs].sort((a, b) => b - a);
  const gap = (sorted[0] - sorted[1]) * 100;

  $('verdict-class').textContent = CXR_CLASSES[top].ar;
  $('verdict-conf').textContent = `${(probs[top] * 100).toFixed(1)}% — ${confidenceLabel(probs[top])}`;

  const bars = $('bars');
  bars.innerHTML = '';
  CXR_CLASSES.forEach((c, i) => {
    const li = document.createElement('li');
    if (i === top) li.className = 'top';
    li.innerHTML =
      `<div class="bar-head"><span>${c.ar} <span class="muted small">(${c.en})</span></span>` +
      `<span>${(probs[i] * 100).toFixed(1)}%</span></div>` +
      `<div class="bar-track"><div class="bar-fill" style="width:${(probs[i] * 100).toFixed(1)}%"></div></div>`;
    bars.appendChild(li);
  });

  $('interp-text').textContent = INTERP[top] +
    ` الفارق بين أعلى احتمالين ${gap.toFixed(1)} نقطة مئوية` +
    (gap < 15 ? ' — وهو فارق صغير، أي أن النموذج غير حاسم في هذه الصورة.' : '.');

  $('result-card').classList.remove('hidden');
  $('result-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

const INTERP = [
  'النموذج أعطى أعلى احتمال للفئة الأقرب لنمط حالات كوفيد-19 في مجموعة البيانات البحثية. هذا لا يعني إصابة، فالنتيجة تحتاج تفسيرًا من طبيب مختص مع الفحص السريري والتحاليل.',
  'النموذج أعطى أعلى احتمال لأن الصورة أقرب إلى نمط الصور الطبيعية في مجموعة البيانات. هذا لا ينفي وجود مرض، فالنموذج لا يقرأ إلا الأنماط الثلاثة التي تدرّب عليها.',
  'النموذج أعطى أعلى احتمال للفئة الأقرب لنمط الالتهاب الرئوي الفيروسي في مجموعة البيانات. النتيجة استرشادية ولا تحدد نوع العدوى.',
];

function confidenceLabel(p) {
  if (p >= 0.8) return 'ثقة عالية من النموذج';
  if (p >= 0.6) return 'ثقة متوسطة من النموذج';
  return 'ثقة منخفضة — النتيجة غير حاسمة';
}

function clearResult() {
  CXR.probs = null;
  CXR.caseData = null;
  CXR.savedId = null;
  $('result-card').classList.add('hidden');
  $('report-card').classList.add('hidden');
  $('save-state').textContent = '';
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
      st.innerHTML = 'لم تُحفظ الحالة: سجّل الدخول من أعلى الصفحة لحفظها في السجل.';
    } else {
      st.textContent = 'تعذّر حفظ الحالة: ' + (e.message || e);
    }
    return;
  }
  const full = CXR.image && CXR.image.full ? CXR.image.full : null;
  const res = await writeCaseParts(id, CXR.caseData, full, CXR.image || null, false);
  CXR.dirty = false;
  reportSaveOutcome(st, res);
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
      predictedClass: CXR_CLASSES[caseData.top].en,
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

function partName(k) { return k === 'image' ? 'نسخة الصورة' : 'سجل البحث'; }
function partFail(k) { return k === 'image' ? 'نسخة الصورة لم تُحفظ' : 'سجل البحث لم يُحفظ'; }

function reportSaveOutcome(st, res) {
  const local = window.CXRStore.kind === 'local';
  if (!res.failed.length) {
    st.className = 'save-state ok';
    st.textContent = (local
      ? 'تم حفظ الحالة على هذا المتصفح فقط (قاعدة البيانات غير مربوطة بعد).'
      : 'تم حفظ الحالة في سجل الحالات.')
      + (res.bytes ? ` النسخة المضغوطة المحفوظة: ${Math.round(res.bytes / 1024)} كيلوبايت (${res.maxSide} بكسل، جودة ${res.quality}).` : '');
    return;
  }
  st.className = 'save-state warn';
  st.textContent = 'حُفظت بيانات الحالة، لكن الحفظ لم يكتمل: ' + res.failed.map(partFail).join('، ')
    + '. الحالة تظهر في السجل بعلامة «حفظ ناقص»، وداخلها زر «إكمال الحفظ».';
}

async function resaveCase() {
  if (!CXR.savedId || !CXR.caseData) return;
  try {
    await window.CXRStore.updateCase(CXR.savedId, CXR.caseData);
    CXR.dirty = false;
    $('save-state').className = 'save-state ok';
    $('save-state').textContent = 'تم تحديث الحالة المحفوظة.';
  } catch (e) {
    $('save-state').className = 'save-state warn';
    $('save-state').textContent = 'تعذّر التحديث: ' + (e.message || e);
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
  status.textContent = 'جارٍ التحميل…';
  try {
    CXR.records = await window.CXRStore.listCases();
    renderRecords();
    status.textContent = CXR.records.length ? `${CXR.records.length} حالة محفوظة` : 'لا توجد حالات محفوظة بعد.';
  } catch (e) {
    status.textContent = 'تعذّر تحميل الحالات: ' + (e.message || e);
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
    list.innerHTML = `<li class="rec-empty">${CXR.records.length ? 'لا نتائج مطابقة للبحث.' : 'لا توجد حالات محفوظة بعد.'}</li>`;
    return;
  }

  rows.forEach((c) => {
    const p = c.patient || {};
    const top = (c.top != null) ? c.top : (c.probs || []).indexOf(Math.max(...(c.probs || [0])));
    const li = document.createElement('li');
    li.className = 'rec-item';
    li.innerHTML = `
      <div class="rec-main">
        <p class="rec-name">${esc(p.name || 'بدون اسم')} <span class="muted small">· ملف ${esc(p.fileNo || '—')}</span>${c.storeStatus === 'incomplete' ? ` <span class="rec-badge-warn">حفظ ناقص: ${(c.missingParts || []).map(partName).join(' و ') || 'أجزاء ناقصة'}</span>` : ''}</p>
        <p class="muted small">${esc(formatDate(p.date))} · ${esc(CXR_CLASSES[top] ? CXR_CLASSES[top].ar : '—')} ${((c.probs && c.probs[top]) || 0 * 100).toFixed ? (c.probs[top] * 100).toFixed(1) : ''}% · حُفظت ${esc(formatDateTime(c.createdAt))}</p>
      </div>
      <button class="btn btn-ghost btn-small" type="button">فتح</button>`;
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
  if (st) st.textContent = 'جارٍ المحاولة…';
  const Store = window.CXRStore;
  let c;
  try {
    c = await Store.getCase(id);
  } catch (e) {
    if (st) st.textContent = 'تعذّر: ' + (e.message || e);
    if (btn) btn.disabled = false;
    return;
  }
  if (!c) { if (st) st.textContent = 'الحالة غير موجودة.'; return; }

  const imgDoc = await Store.get('caseImages', id).catch(() => null);
  let full = null, img = null;
  if (!imgDoc && CXR.image && CXR.image.full && CXR.savedId === id) {
    full = CXR.image.full; img = CXR.image;
  }
  const research = await Store.getResearch(id).catch(() => null);
  const res = await writeCaseParts(id, c, full, img, !!research);

  if (!res.failed.length) {
    if (st) st.textContent = 'اكتمل الحفظ الآن.';
  } else if (res.failed.indexOf('image') >= 0 && !full && !imgDoc) {
    if (st) st.textContent = 'باقٍ: نسخة الصورة. لم تعد في هذا المتصفح بعد إعادة التحميل، فالحالة تحتفظ بالصورة المصغّرة فقط. احذف الحالة وأعد حفظها من الصورة الأصلية لو أردت النسخة الكاملة.';
  } else {
    if (st) st.textContent = 'لم يكتمل بعد: ' + res.failed.map(partName).join(' و ') + '.';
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
      note.textContent = 'اكتمل الحفظ الآن: بيانات الحالة ونسخة الصورة وسجل البحث محفوظة.';
      const head = host.querySelector('.rec-detail-head');
      if (head && head.nextSibling) host.insertBefore(note, head.nextSibling);
      else host.insertBefore(note, host.firstChild);
    }
  }
}

async function openCase(id) {
  const detail = $('rec-detail');
  detail.innerHTML = 'جارٍ التحميل…';
  detail.classList.remove('hidden');
  let c;
  try {
    c = await window.CXRStore.getCase(id);
  } catch (e) {
    detail.textContent = 'تعذّر فتح الحالة: ' + (e.message || e);
    return;
  }
  if (!c) { detail.textContent = 'الحالة غير موجودة.'; return; }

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
       <div class="bar-head"><span>${cls.ar}</span><span>${(probs[i] * 100).toFixed(1)}%</span></div>
       <div class="bar-track"><div class="bar-fill" style="width:${(probs[i] * 100).toFixed(1)}%"></div></div>
     </li>`).join('');

  detail.innerHTML = `
    <div class="rec-detail-head">
      <h3>${esc(p.name || 'بدون اسم')}</h3>
      <button id="rec-close" class="btn btn-ghost btn-small" type="button">إغلاق</button>
    </div>
    ${c.storeStatus === 'incomplete' ? `<div class="incomplete-note">
      <strong>حفظ ناقص.</strong> بيانات الحالة والنتيجة محفوظتان، لكن ${(c.missingParts || []).map(k => k === 'image' ? 'نسخة الصورة لم تُحفظ' : 'سجل البحث لم يُحفظ').join('، ') || 'جزءًا من الملف لم يُحفظ'}. هذا الملف لا يصلح للأرشفة أو الإحصاء حتى يكتمل.
      <div class="incomplete-actions">
        <button id="rec-complete" class="btn btn-secondary btn-small" type="button">إكمال الحفظ</button>
        <span id="rec-complete-state" class="muted small"></span>
      </div>
    </div>` : ''}
    <div class="rec-detail-body">
      ${c.imageThumb ? `<img class="rec-thumb" src="${c.imageThumb}" alt="صورة الأشعة المحفوظة">` : ''}
      <div class="rec-fields">
        <p><span>السن:</span> ${esc(p.age || '—')} · <span>الجنس:</span> ${esc(p.sex || '—')}</p>
        <p><span>رقم الملف:</span> ${esc(p.fileNo || '—')}</p>
        <p><span>تاريخ الأشعة:</span> ${esc(formatDate(p.date))}</p>
        <p><span>الطبيب:</span> ${esc(p.doctor || '—')}</p>
        ${p.note ? `<p><span>الشكوى:</span> ${esc(p.note)}</p>` : ''}
        <p class="muted small">حُفظت في ${esc(formatDateTime(c.createdAt))} · النموذج: ${esc(c.model || '—')}</p>
      </div>
    </div>
    <p class="verdict-inline">الفئة الأعلى احتمالًا: <strong>${esc(CXR_CLASSES[top] ? CXR_CLASSES[top].ar : '—')}</strong> — ${(probs[top] * 100).toFixed(1)}%</p>
    <ul class="bars">${bars}</ul>
    <div class="review-box">
      <h3>مراجعة الطبيب</h3>
      <p class="muted small">هذه المراجعة هي اللي بتبني أرقام لوحة المتابعة، وبتدخل في ملف البحث.</p>
      <div class="review-row">
        <label>تقييم النتيجة
          <select id="rev-verdict">
            <option value="">— لم تُراجَع بعد —</option>
            <option value="correct">صح</option>
            <option value="incorrect">خطأ</option>
            <option value="unclear">غير محدد</option>
          </select>
        </label>
        <label>الفئة الصحيحة (لو النتيجة خطأ)
          <select id="rev-class">
            <option value="">—</option>
            <option value="COVID-19">كوفيد-19 (COVID-19)</option>
            <option value="Normal">طبيعي (Normal)</option>
            <option value="Viral Pneumonia">التهاب رئوي فيروسي (Viral Pneumonia)</option>
          </select>
        </label>
      </div>
      <label class="full">ملاحظة المراجعة
        <textarea id="rev-note" rows="2" placeholder="اختياري"></textarea>
      </label>
      <div class="review-actions">
        <button id="rev-save" class="btn btn-primary btn-small" type="button">حفظ المراجعة</button>
        <span id="rev-state" class="muted small"></span>
      </div>
    </div>

    <p class="muted small">${imgDoc ? `النسخة المحفوظة من الصورة: ${Math.round((imgDoc.bytes || 0) / 1024)} كيلوبايت (${imgDoc.maxSide || '—'} بكسل، جودة ${imgDoc.quality || '—'})` : 'لا توجد نسخة صورة محفوظة لهذه الحالة.'}</p>

    <label class="fname-row" for="rec-fname">اسم الملف
      <input id="rec-fname" type="text" autocomplete="off" spellcheck="false" dir="auto" value="${esc(window.CXRReport.fileName(c))}">
    </label>
    <div class="report-actions">
      <button id="rec-word" class="btn btn-primary" type="button">تحميل Word (.docx)</button>
      <button id="rec-pdf" class="btn btn-secondary" type="button">PDF (طباعة / حفظ كـ PDF)</button>
      <button id="rec-del" class="btn btn-ghost btn-small" type="button">حذف الحالة</button>
    </div>
  `;

  // prefill review
  const rv = (research && research.review) || null;
  $('rev-verdict').value = rv ? rv.verdict : '';
  $('rev-class').value = rv && rv.confirmedClass ? rv.confirmedClass : '';
  $('rev-note').value = rv && rv.note ? rv.note : '';
  if (rv) $('rev-state').textContent = 'آخر مراجعة: ' + formatDateTime(rv.reviewedAt);

  const completeBtn = $('rec-complete');
  if (completeBtn) completeBtn.addEventListener('click', () => completeCase(id));

  $('rev-save').addEventListener('click', async () => {
    const verdict = $('rev-verdict').value;
    const confirmedClass = $('rev-class').value;
    const note = $('rev-note').value.trim();
    const state = $('rev-state');
    if (!verdict) { state.textContent = 'اختر تقييمًا أولًا.'; return; }
    if (verdict === 'incorrect' && !confirmedClass) { state.textContent = 'اختر الفئة الصحيحة.'; return; }
    const review = {
      verdict,
      confirmedClass: verdict === 'correct' ? CXR_CLASSES[top].en : (confirmedClass || ''),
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
          predictedClass: CXR_CLASSES[top].en,
          probs,
          patient: p,
          imageDoc: 'caseImages/' + id,
          imageBytes: imgDoc ? imgDoc.bytes : 0,
          review,
        });
      }
      research = research || { review };
      research.review = review;
      state.textContent = 'تم حفظ المراجعة ' + formatDateTime(review.reviewedAt);
    } catch (e) {
      state.textContent = 'تعذّر الحفظ: ' + (e.message || e);
    }
  });

  $('rec-close').addEventListener('click', () => detail.classList.add('hidden'));
  $('rec-word').addEventListener('click', () => window.CXRReport.exportWord(c, $('rec-fname').value));
  $('rec-pdf').addEventListener('click', () => window.CXRReport.printReport(c, $('rec-fname').value));
  $('rec-del').addEventListener('click', async () => {
    if (!confirm('حذف هذه الحالة نهائيًا؟')) return;
    try {
      await window.CXRStore.deleteCase(id);
      detail.classList.add('hidden');
      loadRecords();
    } catch (e) { alert('تعذّر الحذف: ' + (e.message || e)); }
  });
  detail.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

/* ================= dashboard ================= */
const CLASS_EN = ['COVID-19', 'Normal', 'Viral Pneumonia'];
const CLASS_AR = ['كوفيد-19', 'طبيعي', 'التهاب رئوي فيروسي'];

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
    status.textContent = 'سجّل الدخول لعرض الأرقام.';
    cards.innerHTML = '';
    body.innerHTML = '';
    return;
  }
  status.textContent = 'جارٍ الحساب…';
  try {
    const rows = await window.CXRStore.listResearch();
    renderDashboard(rows);
    status.textContent = rows.length ? `${rows.length} حالة في ملف البحث` : 'لا توجد حالات في ملف البحث بعد.';
  } catch (e) {
    status.textContent = 'تعذّر تحميل الأرقام: ' + (e.message || e);
  }
}

function renderAboutResults() {
  const box = $('about-results');
  if (!box) return;
  const m = CXR.meta || {};
  const acc = m.accuracy, f1 = m.macro_f1, per = m.per_class;
  if (typeof acc !== 'number' || !per) { box.classList.add('hidden'); return; }

  const cls = [
    ['Covid-19', 'كوفيد-19'],
    ['Normal', 'طبيعي'],
    ['Pneumonia', 'التهاب رئوي فيروسي'],
  ];
  const rows = cls.map(([en, ar]) => {
    const r = per[en] || {};
    const weakest = (typeof r.recall === 'number' && r.recall === Math.min(...cls.map(([e]) => (per[e] || {}).recall ?? 1)));
    return `<tr class="${weakest ? 'weak' : ''}">
      <td>${ar} <span class="muted small">(${en})</span></td>
      <td class="tnum">${(r.precision ?? 0).toFixed(3)}</td>
      <td class="tnum">${(r.recall ?? 0).toFixed(3)}${weakest ? ' <span class="weak-tag">الأضعف</span>' : ''}</td>
      <td class="tnum">${(r.f1 ?? 0).toFixed(3)}</td>
      <td class="tnum">${r.support ?? '—'}</td>
    </tr>`;
  }).join('');

  $('about-headline').textContent =
    `دقة ${(acc * 100).toFixed(2)}٪ · ماكرو-F1 ${f1.toFixed(3)} — على تقسيم عشوائي طبقي (٨٠٪ تدريب / ٢٠٪ اختبار) من نفس هذه المجموعة.`;
  $('about-metrics-body').innerHTML = rows;
  $('about-caveat').textContent =
    'هذه الأرقام ليست تحققًا سريريًا: التقسيم عشوائي، فصور من نفس المصادر (بل ومن نفس المرضى أحيانًا) تقع في التدريب والاختبار معًا، ولذلك فالدقة أعلى من أداء النموذج على صور جديدة من مستشفى آخر. الأرقام مأخوذة من metrics.json بعد تشغيل دفتر Kaggle.';
  box.classList.remove('hidden');
}

function pctText(v) { return v == null ? '—' : (v * 100).toFixed(1) + '%'; }

function renderDashboard(rows) {
  const st = computeStats(rows);
  const cards = $('dash-cards');
  cards.innerHTML = `
    <div class="stat-card"><span class="stat-num">${st.total}</span><span class="stat-label">إجمالي الحالات</span></div>
    <div class="stat-card"><span class="stat-num">${st.reviewed}</span><span class="stat-label">حالات مُراجَعة</span></div>
    <div class="stat-card"><span class="stat-num">${st.reviewed ? pctText(st.agreement) : '—'}</span><span class="stat-label">${st.reviewed ? `اتفاق الموديل مع الطبيب${st.decided ? ` (${st.decided} حالة محسومة)` : ''}` : 'لا توجد حالات مُراجَعة بعد'}</span></div>
    <div class="stat-card"><span class="stat-num">${pctText(st.avgConf)}</span><span class="stat-label">متوسط ثقة الموديل</span></div>
    <div class="stat-card"><span class="stat-num">${st.reviewed ? pctText(st.avgConfReviewed) : '—'}</span><span class="stat-label">متوسط الثقة في الحالات المُراجَعة</span></div>
  `;

  const perClassRows = st.perClass.map((c) => `
    <tr>
      <td>${CLASS_AR[CLASS_EN.indexOf(c.cls)]} <span class="muted small">(${c.cls})</span></td>
      <td class="tnum">${c.reviewed}</td>
      <td class="tnum">${c.correct}</td>
      <td class="tnum">${pctText(c.acc)}</td>
    </tr>`).join('');

  const head = CLASS_AR.map((a, i) => `<th>${a}<br><span class="muted small">${CLASS_EN[i]}</span></th>`).join('');
  const matrixRows = st.matrix.map((row, i) => `
    <tr>
      <th>${CLASS_AR[i]}<br><span class="muted small">${CLASS_EN[i]}</span></th>
      ${row.map((v) => `<td class="mx${v ? '' : ' zero'}">${v || '·'}</td>`).join('')}
    </tr>`).join('');

  const months = Object.keys(st.months).sort();
  const maxM = Math.max(1, ...months.map((m) => st.months[m].total));
  const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const monthName = (key) => {
    const parts = String(key).split('-');
    const mi = parseInt(parts[1], 10) - 1;
    return (AR_MONTHS[mi] || key) + ' ' + parts[0];
  };
  const monthRows = months.map((m) => {
    const d = st.months[m];
    return `<li>
      <span class="m-label">${monthName(m)}</span>
      <span class="m-bar" title="${d.total} حالة"><i style="width:${(d.total / maxM) * 100}%"></i></span>
      <span class="m-val">${d.total} <span class="muted small">حالة (${d.reviewed} مُراجَعة)</span></span>
    </li>`;
  }).join('');
  const monthAxis = months.length ? `
    <div class="m-axis">
      <span class="m-axis-side">${maxM}</span>
      <span class="m-axis-title">عدد الحالات في الشهر</span>
      <span class="m-axis-side">0</span>
    </div>` : '';

  $('dash-body').innerHTML = `
    <div class="dash-grid">
      <div class="dash-block">
        <h3>دقة الموديل لكل فئة (حسب الفئة التي توقّعها الموديل، على الحالات المُراجَعة)</h3>
        <table class="stat-table">
          <thead><tr><th>الفئة</th><th class="tnum">رُوجعت</th><th class="tnum">صحيحة</th><th class="tnum">الدقة</th></tr></thead>
          <tbody>${perClassRows}</tbody>
        </table>
      </div>

      <div class="dash-block">
        <h3>مصفوفة الالتباس: الموديل × الطبيب</h3>
        <table class="stat-table matrix">
          <thead><tr><th class="corner">الموديل / الطبيب</th>${head}</tr></thead>
          <tbody>${matrixRows}</tbody>
        </table>
        <p class="muted small">الصفوف: ما توقعه الموديل. الأعمدة: ما أكده الطبيب. «غير محدد» مستبعدة من المصفوفة.</p>
      </div>
    </div>

    <div class="dash-block">
      <h3>التوزيع الشهري للحالات</h3>
      ${monthAxis}
      <ul class="month-list">${monthRows || '<li class="muted small">لا بيانات بعد.</li>'}</ul>
    </div>

    <p class="dash-note">هذه الأرقام محسوبة على الحالات التي راجعها الطبيب فقط (${st.reviewed} من ${st.total}). ليست نسبة دقة رسمية للموديل.</p>
  `;
}

/* ================= research export ================= */
const EXPORT_COLUMNS = [
  'case_id', 'created_at', 'exam_date', 'patient_name', 'patient_age', 'patient_sex',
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
    patient_sex: p.sex || '',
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
  btn.disabled = true; btn.textContent = 'جارٍ التجهيز…';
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
    alert('تعذّر التصدير: ' + (e.message || e));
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
    state.textContent = 'تخزين محلي (قاعدة البيانات غير مربوطة)';
    btn.classList.add('hidden');
    return;
  }
  if (user) {
    state.textContent = user.email || 'مسجّل الدخول';
    btn.textContent = 'تسجيل الخروج';
    btn.onclick = async () => { await window.CXRStore.signOut(); };
  } else {
    state.textContent = 'غير مسجّل الدخول';
    btn.textContent = 'تسجيل الدخول';
    btn.onclick = openAuthDialog;
  }
  $('records-auth-note').classList.toggle('hidden', !!user);
}

function openAuthDialog() {
  let dlg = document.getElementById('auth-dialog');
  if (!dlg) {
    dlg = document.createElement('div');
    dlg.id = 'auth-dialog';
    dlg.className = 'modal';
    dlg.innerHTML = `
      <div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <h3 id="auth-title">تسجيل الدخول</h3>
        <p class="muted small">حساب واحد للطبيب. تُحفظ الحالات في سجله على سيرفرات Google.</p>
        <label>البريد الإلكتروني<input id="auth-email" type="email" autocomplete="username"></label>
        <label>كلمة المرور<input id="auth-pass" type="password" autocomplete="current-password"></label>
        <p id="auth-err" class="err"></p>
        <div class="modal-actions">
          <button id="auth-cancel" class="btn btn-ghost" type="button">إلغاء</button>
          <button id="auth-go" class="btn btn-primary" type="button">دخول</button>
        </div>
      </div>`;
    document.body.appendChild(dlg);
    dlg.querySelector('#auth-cancel').addEventListener('click', () => dlg.classList.remove('open'));
    dlg.querySelector('#auth-go').addEventListener('click', doSignIn);
    dlg.querySelector('#auth-pass').addEventListener('keydown', (e) => { if (e.key === 'Enter') doSignIn(); });
  }
  dlg.classList.add('open');
  setTimeout(() => { const e = document.getElementById('auth-email'); if (e) e.focus(); }, 30);
}

async function doSignIn() {
  const email = $('auth-email').value.trim();
  const pass = $('auth-pass').value;
  const err = $('auth-err');
  err.textContent = '';
  if (!email || !pass) { err.textContent = 'أدخل البريد وكلمة المرور.'; return; }
  try {
    await window.CXRStore.signIn(email, pass);
    document.getElementById('auth-dialog').classList.remove('open');
    $('auth-pass').value = '';
    loadRecords();
  } catch (e) {
    err.textContent = 'تعذّر الدخول: ' + (e.message || e);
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

/* ================= wiring ================= */
document.addEventListener('DOMContentLoaded', async () => {
  // default exam date = today
  const t = new Date();
  $('p-date').value = new Date(t.getTime() - t.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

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
    el.addEventListener('blur', () => validateForm(true));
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

  // storage + auth
  try {
    await window.CXRStore.init();
    window.CXRStore.onAuth(renderAuth);
  } catch (e) {
    console.error('store init failed', e);
  }
  const sb = $('store-banner');
  if (window.CXRStore.kind === 'local') {
    sb.classList.remove('hidden');
    sb.innerHTML = '<strong>التخزين محلي الآن:</strong> سجل الحالات محفوظ على هذا المتصفح فقط، وقاعدة البيانات (Firebase) لم تُربط بعد.';
  } else {
    sb.classList.add('hidden');
  }

  try {
    await initModel();
    $('loading').classList.add('hidden');
    $('app').classList.remove('hidden');
    $('tabs').classList.remove('hidden');
    refreshGates();
  } catch (err) {
    $('loading').innerHTML =
      '<p><strong>تعذّر تحميل النموذج.</strong> تأكد أن مجلد <code>model/</code> موجود ويحتوي <code>model.json</code> والملفات المرافقة.</p>' +
      '<p class="muted small">' + esc(err && err.message ? err.message : err) + '</p>';
    console.error(err);
  }
});

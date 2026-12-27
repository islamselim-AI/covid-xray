/* Report generation — Word (.docx) and print-to-PDF. Runs entirely in the browser.
   Works for the case on screen and for any case reopened from the records list.

   The report is written in the interface language (Arabic RTL or English LTR);
   both disclaimers are always printed, so a report that leaves the device carries
   the warning in either language. */

(function () {
  const D = window.docx; // docx UMD bundle -> global `docx`

  const t = (k, v) => window.CXRI18N.t(k, v);
  const lang = () => window.CXRI18N.lang();
  const isRtl = () => window.CXRI18N.dir() === 'rtl';

  const CLASSES = [
    { key: 'cls.covid', en: 'COVID-19' },
    { key: 'cls.normal', en: 'Normal' },
    { key: 'cls.pneumonia', en: 'Viral Pneumonia' },
  ];

  const DISCLAIMER_AR =
    'هذه النتيجة استرشادية فقط، وليست تشخيصًا طبيًا، ولا تُعد بديلًا عن الفحص السريري أو التحاليل المعملية أو الأشعة المقطعية. ' +
    'يجب مراجعة طبيب مختص قبل اتخاذ أي قرار طبي. الأداة نموذج بحثي/تعليمي غير معتمد من أي جهة تنظيمية.';
  const DISCLAIMER_EN =
    'Research and teaching demonstration only. Not a medical device. Not a diagnosis. A qualified physician must review every result.';

  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const pad = (n) => String(n).padStart(2, '0');
  const now = () => {
    const d = new Date();
    return { date: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
  };

  const pct = (v) => (v * 100).toFixed(1) + '%';

  function confidenceLabel(p) {
    if (p >= 0.8) return t('conf.high');
    if (p >= 0.6) return t('conf.mid');
    return t('conf.low');
  }

  function formatDate(iso) {
    if (!iso) return '';
    const [y, m, d] = String(iso).split('-');
    return (y && m && d) ? `${d}/${m}/${y}` : String(iso);
  }

  /* The field is `gender`; older records carry `sex`, the oldest the Arabic word. */
  function patGender(p) {
    if (!p) return '';
    return (p.gender != null && p.gender !== '') ? p.gender : (p.sex || '');
  }
  function genderText(v) {
    if (v === 'male' || v === 'ذكر') return t('form.gender.male');
    if (v === 'female' || v === 'أنثى') return t('form.gender.female');
    return v || '—';
  }

  function classLabel(i) { return CLASSES[i] ? t(CLASSES[i].key) : '—'; }

  /* ---------------- case normalisation ---------------- */
  function normalise(c) {
    const src = c || (window.CXR && window.CXR.caseData);
    if (!src || !src.probs) return null;
    const probs = src.probs.slice();
    const top = (src.top != null) ? src.top : probs.indexOf(Math.max(...probs));
    const sorted = [...probs].sort((a, b) => b - a);
    const fromRecords = !!(c && (c.id || c.caseId));
    return {
      probs,
      top,
      topLabel: classLabel(top),
      topEn: CLASSES[top] ? CLASSES[top].en : '—',
      conf: probs[top],
      confLabel: confidenceLabel(probs[top]),
      gap: (sorted[0] - sorted[1]) * 100,
      patient: normalisePatient(src.patient),
      image: src.imageThumb || src.image || null,
      model: src.model || (window.CXR && window.CXR.meta && window.CXR.meta.model) || 'CNN_Covid19_Xray_V1',
      createdAt: src.createdAt || new Date().toISOString(),
      placeholder: !!(window.CXR && window.CXR.placeholder),
      trial: !fromRecords && !!(window.CXR && window.CXR.trialResult),
    };
  }

  function normalisePatient(p) {
    if (!p) return {};
    const out = Object.assign({}, p);
    if ((out.gender == null || out.gender === '') && out.sex) out.gender = out.sex;
    return out;
  }

  /* ---------------- file name ---------------- */
  function slugName(name) {
    const cleaned = String(name || '')
      .trim()
      .replace(/[\\/:*?"<>|]+/g, ' ')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40);
    return cleaned || 'Patient';
  }

  // strip characters that are illegal in file names on Windows/Android
  function cleanName(n) {
    return String(n || '').replace(/[\\/:*?"<>|\u0000-\u001F]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  }

  function fileName(c) {
    const s = normalise(c);
    if (!s) return 'COVID-Report.pdf';
    const date = s.patient.date || s.createdAt.slice(0, 10);
    return `COVID-Report-${slugName(s.patient.name)}-${date}`;
  }

  /* ---------------- image -> PNG bytes (for the .docx) ---------------- */
  function imageBytes(dataUrl, maxSide = 560) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));
        const cv = document.createElement('canvas');
        cv.width = w; cv.height = h;
        const ctx = cv.getContext('2d');
        ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        cv.toBlob((blob) => {
          if (!blob) return reject(new Error('image encode failed'));
          blob.arrayBuffer().then((buf) => resolve({ bytes: new Uint8Array(buf), w, h }));
        }, 'image/png');
      };
      img.onerror = reject;
      img.src = dataUrl;
    });
  }

  /* ---------------- Word ---------------- */
  async function exportWord(caseObj, nameOverride) {
    const s = normalise(caseObj);
    if (!s || !D) return;
    const btn = document.getElementById('dl-word');
    const label = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = t('r.wordPreparing'); }

    try {
      const rtl = isRtl();
      const t0 = now();
      const navy = '0B2545', blue = '1B5FBF', sky = 'E9F2FB', line = 'C9D9EC';
      const ALIGN = rtl ? D.AlignmentType.RIGHT : D.AlignmentType.LEFT;
      const HANG = rtl ? { right: 240, hanging: 240 } : { left: 240, hanging: 240 };

      const run = (text, o = {}) => new D.TextRun({
        text, rightToLeft: rtl, font: 'Arial',
        size: o.size || 22, bold: !!o.bold, color: o.color || '111111', italics: !!o.italics,
      });
      const para = (text, o = {}) => new D.Paragraph({
        bidirectional: rtl,
        alignment: o.align || ALIGN,
        spacing: { after: o.after == null ? 90 : o.after, before: o.before || 0 },
        children: Array.isArray(text) ? text : [run(text, o)],
      });
      const cell = (text, o = {}) => new D.TableCell({
        shading: o.fill ? { type: D.ShadingType.CLEAR, fill: o.fill } : undefined,
        width: o.width ? { size: o.width, type: D.WidthType.PERCENTAGE } : undefined,
        margins: { top: 36, bottom: 36, left: 100, right: 100 },
        children: [para(text, { size: o.size || 20, bold: !!o.bold, align: o.align || ALIGN })],
      });
      const kv = (k, v) => new D.TableRow({
        children: [cell(k, { fill: sky, width: 30, bold: true }), cell(v || '—', { width: 70 })],
      });

      const children = [];

      children.push(para(t('r.title'), { size: 30, bold: true, color: navy, after: 30 }));
      children.push(para(t('r.sub'), { size: 19, color: '5B6C87', after: 30 }));
      children.push(para(t('r.modelLine'), { size: 16, color: '5B6C87', after: 100 }));

      if (s.placeholder) {
        children.push(new D.Table({
          width: { size: 100, type: D.WidthType.PERCENTAGE },
          rows: [new D.TableRow({
            children: [cell(t('r.placeholderCell'), { fill: 'FFF4E0', bold: true, size: 20 })],
          })],
        }));
      }
      if (s.trial) {
        children.push(new D.Table({
          width: { size: 100, type: D.WidthType.PERCENTAGE },
          rows: [new D.TableRow({
            children: [cell(t('r.trialTag'), { fill: 'FFF4E0', bold: true, size: 20 })],
          })],
        }));
      }

      children.push(para(t('r.patientH'), { size: 24, bold: true, color: navy, after: 40, before: 110 }));

      const patientTable = new D.Table({
        width: { size: 100, type: D.WidthType.PERCENTAGE },
        borders: borders(line),
        rows: [
          kv(t('r.name'), s.patient.name),
          kv(t('r.age'), s.patient.age),
          kv(t('r.gender'), patGender(s.patient) ? genderText(patGender(s.patient)) : ''),
          kv(t('r.fileNo'), s.patient.fileNo),
          kv(t('r.date'), formatDate(s.patient.date)),
          kv(t('r.doctor'), s.patient.doctor),
        ],
      });

      const imageCellChildren = [];
      if (s.image) {
        const { bytes, w, h } = await imageBytes(s.image, 560);
        const widthPt = 100;
        const heightPt = Math.round((h / w) * widthPt);
        imageCellChildren.push(new D.Paragraph({
          alignment: D.AlignmentType.CENTER,
          spacing: { after: 40 },
          children: [new D.ImageRun({ data: bytes, type: 'png', transformation: { width: widthPt, height: heightPt } })],
        }));
        imageCellChildren.push(para(t('r.imageCap'), { size: 16, color: '5B6C87', align: D.AlignmentType.CENTER, after: 0 }));
      }

      children.push(new D.Table({
        width: { size: 100, type: D.WidthType.PERCENTAGE },
        borders: noBorders(),
        visuallyRightToLeft: rtl,
        rows: [new D.TableRow({
          children: [
            new D.TableCell({
              width: { size: 62, type: D.WidthType.PERCENTAGE },
              margins: { top: 0, bottom: 0, left: 120, right: 0 },
              children: [patientTable],
            }),
            new D.TableCell({
              width: { size: 38, type: D.WidthType.PERCENTAGE },
              margins: { top: 0, bottom: 0, left: 0, right: 120 },
              children: imageCellChildren.length ? imageCellChildren : [para('')],
            }),
          ],
        })],
      }));

      if (s.patient.note) {
        children.push(new D.Table({
          width: { size: 100, type: D.WidthType.PERCENTAGE },
          borders: borders(line),
          rows: [new D.TableRow({
            children: [
              cell(t('r.complaintH'), { fill: sky, width: 22, bold: true }),
              cell(s.patient.note, { width: 78 }),
            ],
          })],
        }));
      }

      children.push(para(t('r.resultH'), { size: 24, bold: true, color: navy, after: 40, before: 110 }));
      children.push(new D.Table({
        width: { size: 100, type: D.WidthType.PERCENTAGE },
        borders: borders(line),
        rows: [
          new D.TableRow({
            children: [
              cell(t('r.topClass'), { fill: sky, width: 40, bold: true }),
              cell(s.topEn !== s.topLabel ? `${s.topLabel} (${s.topEn})` : s.topLabel, { width: 30, bold: true, color: blue }),
              cell(pct(s.conf), { width: 30, bold: true }),
            ],
          }),
          new D.TableRow({
            children: [cell(t('r.conf'), { fill: sky, width: 40, bold: true }), cell(s.confLabel, { width: 60 })],
          }),
        ],
      }));

      const probRows = [new D.TableRow({
        tableHeader: true,
        children: [
          cell(t('r.classCol'), { fill: sky, bold: true, width: 55 }),
          cell(t('r.probCol'), { fill: sky, bold: true, width: 25 }),
          cell(t('r.diffCol'), { fill: sky, bold: true, width: 20 }),
        ],
      })];
      s.probs.forEach((p, i) => {
        const diff = (s.conf - p) * 100;
        probRows.push(new D.TableRow({
          children: [
            cell(CLASSES[i].en !== classLabel(i) ? `${classLabel(i)} (${CLASSES[i].en})` : classLabel(i), { bold: i === s.top }),
            cell(pct(p), { bold: i === s.top }),
            cell(i === s.top ? '—' : t('r.points', { n: diff.toFixed(1) })),
          ],
        }));
      });
      children.push(new D.Table({ width: { size: 100, type: D.WidthType.PERCENTAGE }, borders: borders(line), rows: probRows }));

      children.push(para(t('r.readH'), { size: 24, bold: true, color: navy, after: 40, before: 110 }));
      children.push(para(t('interp.' + s.top) + ' ' + t('interp.gap', { gap: s.gap.toFixed(1) }) +
        (s.gap < 15 ? t('interp.gapSmall') : '.')));

      children.push(para(t('r.limitsH'), { size: 24, bold: true, color: navy, after: 40, before: 110 }));
      [1, 2, 3, 4].forEach((n) => children.push(new D.Paragraph({
        bidirectional: rtl,
        alignment: ALIGN,
        indent: HANG,
        spacing: { after: 18 },
        children: [run('•  ' + t('result.limits.' + n), { size: 19 })],
      })));

      children.push(new D.Table({
        width: { size: 100, type: D.WidthType.PERCENTAGE },
        borders: borders('E9B44C'),
        rows: [new D.TableRow({
          children: [new D.TableCell({
            shading: { type: D.ShadingType.CLEAR, fill: 'FFF8E8' },
            margins: { top: 140, bottom: 140, left: 160, right: 160 },
            children: [
              para(t('r.discH'), { bold: true, size: 22, color: '7A4E00', after: 60 }),
              para(rtl ? DISCLAIMER_AR : DISCLAIMER_EN, { size: 20, color: '4A3200' }),
              new D.Paragraph({
                alignment: rtl ? D.AlignmentType.LEFT : D.AlignmentType.RIGHT,
                bidirectional: !rtl,
                spacing: { before: 60 },
                children: [new D.TextRun({
                  text: rtl ? DISCLAIMER_EN : DISCLAIMER_AR,
                  size: 16, color: '6B5220', italics: true, rightToLeft: !rtl, font: 'Arial',
                })],
              }),
            ],
          })],
        })],
      }));

      children.push(para('', { after: 20 }));
      children.push(new D.Table({
        width: { size: 100, type: D.WidthType.PERCENTAGE },
        borders: noBorders(),
        rows: [new D.TableRow({
          children: [
            cell(t('r.signDoctor'), { width: 55 }),
            cell(t('r.signDate'), { width: 45 }),
          ],
        })],
      }));

      const footer = new D.Footer({
        children: [
          new D.Paragraph({
            bidirectional: rtl,
            alignment: D.AlignmentType.CENTER,
            border: { top: { style: D.BorderStyle.SINGLE, size: 4, color: line, space: 6 } },
            children: [new D.TextRun({
              text: DISCLAIMER_AR + '  |  ' + DISCLAIMER_EN,
              rightToLeft: rtl, font: 'Arial', size: 14, color: '6B5220',
            })],
          }),
          new D.Paragraph({
            bidirectional: rtl,
            alignment: D.AlignmentType.CENTER,
            children: [new D.TextRun({
              text: t('r.footModel', { model: s.model, when: `${t0.date} ${t0.time}` }),
              rightToLeft: rtl, font: 'Arial', size: 14, color: '5B6C87',
            })],
          }),
        ],
      });

      const doc = new D.Document({
        creator: 'COVID-19 X-ray research demo',
        title: t('r.title'),
        styles: {
          default: { document: { run: { font: 'Arial', size: 22 }, paragraph: { bidirectional: rtl, alignment: ALIGN } } },
        },
        sections: [{
          properties: { page: { margin: { top: 900, right: 850, bottom: 900, left: 850 } } },
          footers: { default: footer },
          children,
        }],
      });

      const blob = await D.Packer.toBlob(doc);
      const base = cleanName(nameOverride) || fileName(s);
      download(blob, base + '.docx');
    } catch (err) {
      console.error(err);
      alert(t('r.wordFail', { err: (err && err.message) || err }));
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = label; }
    }
  }

  function noBorders() {
    const n = { style: D.BorderStyle.NONE, size: 0, color: 'FFFFFF' };
    return { top: n, bottom: n, left: n, right: n, insideHorizontal: n, insideVertical: n };
  }

  function borders(color) {
    const b = { style: D.BorderStyle.SINGLE, size: 4, color };
    return { top: b, bottom: b, left: b, right: b, insideHorizontal: b, insideVertical: b };
  }

  function download(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  /* ---------------- print -> PDF ---------------- */
  function printReport(caseObj, nameOverride) {
    const s = normalise(caseObj);
    if (!s) return;
    const t0 = now();
    const p = s.patient;
    const base = cleanName(nameOverride) || fileName(s);

    const row = (k, v) => `<tr><th>${esc(k)}</th><td>${esc(v || '—')}</td></tr>`;
    const probRows = s.probs.map((v, i) =>
      `<tr class="${i === s.top ? 'pr-top' : ''}"><td>${esc(CLASSES[i].en !== classLabel(i) ? `${classLabel(i)} (${CLASSES[i].en})` : classLabel(i))}</td>` +
      `<td class="pr-num">${pct(v)}</td></tr>`).join('');

    const host = document.getElementById('print-report');
    host.setAttribute('dir', window.CXRI18N.dir());
    host.innerHTML = `
      <div class="pr-head">
        <div>
          <h1>${esc(t('r.title'))}</h1>
          <p class="pr-sub">${esc(t('r.sub'))}</p>
          <p class="pr-sub pr-sub-model">${t('r.modelLineShort')}</p>
        </div>
        <div class="pr-tag">${esc(s.trial ? t('r.trialTag') : (s.placeholder ? t('r.placeholder') : t('r.tag')))}</div>
      </div>

      <div class="pr-band">
        <span class="pr-class">${esc(s.topLabel)}${s.topEn !== s.topLabel ? ` <span style="font-weight:400;font-size:11pt">(${esc(s.topEn)})</span>` : ''}</span>
        <span class="pr-conf">${pct(s.conf)} — ${esc(s.confLabel)}</span>
      </div>

      <div class="pr-body">
        <div class="pr-img">
          ${s.image ? `<img src="${s.image}" alt="${esc(t('r.imageAlt'))}">` : ''}
          <p class="pr-cap">${esc(t('r.imageCap'))}</p>
        </div>
        <div class="pr-main">
          <div class="pr-sec">
            <h2>${esc(t('r.patientH'))}</h2>
            <table class="pr-table">
              ${row(t('r.name'), p.name)}
              ${row(t('r.age'), p.age)}
              ${row(t('r.gender'), patGender(p) ? genderText(patGender(p)) : '')}
              ${row(t('r.fileNo'), p.fileNo)}
              ${row(t('r.date'), formatDate(p.date))}
              ${row(t('r.doctor'), p.doctor)}
            </table>
          </div>

          <div class="pr-sec">
            <h2>${esc(t('r.probsH'))}</h2>
            <table class="pr-probs">
              <tr><th>${esc(t('r.classCol'))}</th><th style="width:26%">${esc(t('r.probCol'))}</th></tr>
              ${probRows}
            </table>
            <p class="pr-note">${esc(t('interp.gap', { gap: s.gap.toFixed(1) }))}${s.gap < 15 ? esc(t('interp.gapSmall')) : '.'}</p>
          </div>
        </div>
      </div>

      ${p.note ? `<div class="pr-sec pr-avoid" style="margin-top:8px">
        <h2>${esc(t('r.complaintH'))}</h2>
        <p class="pr-note">${esc(p.note)}</p>
      </div>` : ''}

      <div class="pr-sec pr-avoid" style="margin-top:8px">
        <h2>${esc(t('r.readH'))}</h2>
        <p class="pr-note">${esc(t('interp.' + s.top))}</p>
      </div>

      <div class="pr-sec pr-avoid">
        <h2>${esc(t('r.limitsH'))}</h2>
        <div class="pr-note"><ul>${[1, 2, 3, 4].map((n) => `<li>${esc(t('result.limits.' + n))}</li>`).join('')}</ul></div>
      </div>

      <div class="pr-disclaimer pr-avoid">
        <strong>${esc(t('r.discH'))}</strong>
        ${esc(isRtl() ? DISCLAIMER_AR : DISCLAIMER_EN)}
        <p class="en" dir="${isRtl() ? 'ltr' : 'rtl'}">${esc(isRtl() ? DISCLAIMER_EN : DISCLAIMER_AR)}</p>
      </div>

      <div class="pr-sign">
        <div>${esc(t('r.signDoctorShort'))}</div>
        <div>${esc(t('r.signDateShort'))}</div>
      </div>

      <div class="pr-foot">
        ${esc(isRtl() ? DISCLAIMER_AR : DISCLAIMER_EN)}
        <br>${esc(t('r.footModel', { model: s.model, when: `${t0.date} ${t0.time}` }))} · Not a medical device — research use only.
      </div>
    `;

    // The browser uses the document title as the default "Save as PDF" file name.
    const prevTitle = document.title;
    document.title = base;
    const restore = () => { document.title = prevTitle; window.removeEventListener('afterprint', restore); };
    window.addEventListener('afterprint', restore);
    setTimeout(() => { window.print(); setTimeout(restore, 1500); }, 30);
  }

  /* ---------------- wiring ---------------- */
  document.addEventListener('DOMContentLoaded', () => {
    const w = document.getElementById('dl-word');
    const p = document.getElementById('dl-pdf');
    if (w) w.addEventListener('click', () => exportWord(null, currentName()));
    if (p) p.addEventListener('click', () => printReport(null, currentName()));
  });

  function currentName() {
    const el = document.getElementById('fname');
    return el ? el.value : '';
  }

  window.CXRReport = { exportWord, printReport, fileName, normalise, cleanName };
})();

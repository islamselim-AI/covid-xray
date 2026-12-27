/* Report generation — Word (.docx) and print-to-PDF. Runs entirely in the browser.
   Works for the case on screen and for any case reopened from the records list. */

(function () {
  const D = window.docx; // docx UMD bundle -> global `docx`

  const DISCLAIMER_AR =
    'هذه النتيجة استرشادية فقط، وليست تشخيصًا طبيًا، ولا تُعد بديلًا عن الفحص السريري أو التحاليل المعملية أو الأشعة المقطعية. ' +
    'يجب مراجعة طبيب مختص قبل اتخاذ أي قرار طبي. الأداة نموذج بحثي/تعليمي غير معتمد من أي جهة تنظيمية.';
  const DISCLAIMER_EN =
    'Research and teaching demonstration only. Not a medical device. Not a diagnosis. A qualified physician must review every result.';

  const LIMITS = [
    'النموذج يعرف ثلاث فئات فقط (كوفيد-19، طبيعي، التهاب رئوي فيروسي)، ولا يعرف «عتامة الرئة» (Lung Opacity).',
    'مدرَّب على مجموعة بيانات بحثية عامة (COVID-19 Radiography Database)؛ الأداء ينخفض عادةً على صور من جهاز أو مستشفى آخر.',
    'الأشعة السينية للصدر ليست اختبارًا تشخيصيًا لكوفيد-19؛ التشخيص يعتمد على الفحص السريري والتحاليل المعملية.',
    'درجة الثقة هي مخرجات النموذج (softmax) وليست معايرة إحصائيًا، ولا تُقرأ كاحتمال سريري.',
  ];

  const CLASSES = [
    { ar: 'كوفيد-19', en: 'COVID-19' },
    { ar: 'طبيعي', en: 'Normal' },
    { ar: 'التهاب رئوي فيروسي', en: 'Viral Pneumonia' },
  ];

  const INTERP = [
    'النموذج أعطى أعلى احتمال للفئة الأقرب لنمط حالات كوفيد-19 في مجموعة البيانات البحثية. هذا لا يعني إصابة؛ النتيجة تحتاج تفسيرًا من طبيب مختص مع الفحص السريري والتحاليل.',
    'النموذج أعطى أعلى احتمال لأن الصورة أقرب إلى نمط الصور الطبيعية في مجموعة البيانات. هذا لا ينفي وجود مرض؛ فالنموذج لا يقرأ إلا الأنماط الثلاثة التي تدرّب عليها.',
    'النموذج أعطى أعلى احتمال للفئة الأقرب لنمط الالتهاب الرئوي الفيروسي في مجموعة البيانات. النتيجة استرشادية ولا تحدد نوع العدوى.',
  ];

  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const pad = (n) => String(n).padStart(2, '0');
  const now = () => {
    const d = new Date();
    return { date: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
  };

  const pct = (v) => (v * 100).toFixed(1) + '%';

  function confidenceLabel(p) {
    if (p >= 0.8) return 'ثقة عالية من النموذج';
    if (p >= 0.6) return 'ثقة متوسطة من النموذج';
    return 'ثقة منخفضة — النتيجة غير حاسمة';
  }

  function formatDate(iso) {
    if (!iso) return '';
    const [y, m, d] = String(iso).split('-');
    return (y && m && d) ? `${d}/${m}/${y}` : String(iso);
  }

  /* ---------------- case normalisation ---------------- */
  function normalise(c) {
    const src = c || (window.CXR && window.CXR.caseData);
    if (!src || !src.probs) return null;
    const probs = src.probs.slice();
    const top = (src.top != null) ? src.top : probs.indexOf(Math.max(...probs));
    const sorted = [...probs].sort((a, b) => b - a);
    return {
      probs,
      top,
      topAr: CLASSES[top].ar,
      topEn: CLASSES[top].en,
      conf: probs[top],
      confLabel: confidenceLabel(probs[top]),
      gap: (sorted[0] - sorted[1]) * 100,
      patient: src.patient || {},
      image: src.imageThumb || src.image || null,
      model: src.model || (window.CXR && window.CXR.meta && window.CXR.meta.model) || 'CNN_Covid19_Xray_V1',
      createdAt: src.createdAt || new Date().toISOString(),
      placeholder: !!(window.CXR && window.CXR.placeholder),
    };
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
    if (btn) { btn.disabled = true; btn.textContent = 'جارٍ تجهيز الملف…'; }

    try {
      const t = now();
      const navy = '0B2545', blue = '1B5FBF', sky = 'E9F2FB', line = 'C9D9EC';
      const R = D.AlignmentType.RIGHT;

      const run = (text, o = {}) => new D.TextRun({
        text, rightToLeft: true, font: 'Arial',
        size: o.size || 22, bold: !!o.bold, color: o.color || '111111', italics: !!o.italics,
      });
      const para = (text, o = {}) => new D.Paragraph({
        bidirectional: true,
        alignment: o.align || R,
        spacing: { after: o.after == null ? 90 : o.after, before: o.before || 0 },
        children: Array.isArray(text) ? text : [run(text, o)],
      });
      const cell = (text, o = {}) => new D.TableCell({
        shading: o.fill ? { type: D.ShadingType.CLEAR, fill: o.fill } : undefined,
        width: o.width ? { size: o.width, type: D.WidthType.PERCENTAGE } : undefined,
        margins: { top: 36, bottom: 36, left: 100, right: 100 },
        children: [para(text, { size: o.size || 20, bold: !!o.bold, align: o.align || R })],
      });
      const kv = (k, v) => new D.TableRow({
        children: [cell(k, { fill: sky, width: 30, bold: true }), cell(v || '—', { width: 70 })],
      });

      const children = [];

      children.push(para('تقرير تحليل أشعة صدر سينية', { size: 30, bold: true, color: navy, after: 30 }));
      children.push(para('نتيجة نموذج تعلّم عميق — استرشادية فقط، وليست تشخيصًا طبيًا', { size: 19, color: '5B6C87', after: 30 }));
      children.push(para('النموذج: شبكة تلافيفية CNN من مشروع إسلام أحمد سليم — ثلاث فئات فقط: COVID-19 / Normal / Viral Pneumonia — مدرَّب على COVID-19 Radiography Database. النموذج ليس جهازًا طبيًا، ولا يعرف أي حالة خارج هذه الفئات الثلاث.',
        { size: 16, color: '5B6C87', after: 100 }));

      if (s.placeholder) {
        children.push(new D.Table({
          width: { size: 100, type: D.WidthType.PERCENTAGE },
          rows: [new D.TableRow({
            children: [cell('نسخة تجريبية: الموديل غير مدرَّب بعد، والأرقام في هذا التقرير ليست نتيجة حقيقية.', { fill: 'FFF4E0', bold: true, size: 20 })],
          })],
        }));
      }

      children.push(para('بيانات المريض والفحص', { size: 24, bold: true, color: navy, after: 40, before: 110 }));

      const patientTable = new D.Table({
        width: { size: 100, type: D.WidthType.PERCENTAGE },
        borders: borders(line),
        rows: [
          kv('اسم المريض', s.patient.name),
          kv('السن', s.patient.age),
          kv('الجنس', s.patient.sex),
          kv('رقم الملف', s.patient.fileNo),
          kv('تاريخ الأشعة', formatDate(s.patient.date)),
          kv('اسم الطبيب', s.patient.doctor),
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
        imageCellChildren.push(para('صورة الأشعة المرفوعة', { size: 16, color: '5B6C87', align: D.AlignmentType.CENTER, after: 0 }));
      }

      children.push(new D.Table({
        width: { size: 100, type: D.WidthType.PERCENTAGE },
        borders: noBorders(),
        visuallyRightToLeft: true,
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
              cell('الشكوى / ملاحظة سريرية', { fill: sky, width: 22, bold: true }),
              cell(s.patient.note, { width: 78 }),
            ],
          })],
        }));
      }

      children.push(para('نتيجة النموذج', { size: 24, bold: true, color: navy, after: 40, before: 110 }));
      children.push(new D.Table({
        width: { size: 100, type: D.WidthType.PERCENTAGE },
        borders: borders(line),
        rows: [
          new D.TableRow({
            children: [
              cell('الفئة الأعلى احتمالًا', { fill: sky, width: 40, bold: true }),
              cell(`${s.topAr} (${s.topEn})`, { width: 30, bold: true, color: blue }),
              cell(pct(s.conf), { width: 30, bold: true }),
            ],
          }),
          new D.TableRow({
            children: [cell('درجة الثقة', { fill: sky, width: 40, bold: true }), cell(s.confLabel, { width: 60 })],
          }),
        ],
      }));

      const probRows = [new D.TableRow({
        tableHeader: true,
        children: [
          cell('الفئة', { fill: sky, bold: true, width: 55 }),
          cell('الاحتمال', { fill: sky, bold: true, width: 25 }),
          cell('الفارق عن الأعلى', { fill: sky, bold: true, width: 20 }),
        ],
      })];
      s.probs.forEach((p, i) => {
        const diff = (s.conf - p) * 100;
        probRows.push(new D.TableRow({
          children: [
            cell(`${CLASSES[i].ar} (${CLASSES[i].en})`, { bold: i === s.top }),
            cell(pct(p), { bold: i === s.top }),
            cell(i === s.top ? '—' : diff.toFixed(1) + ' نقطة'),
          ],
        }));
      });
      children.push(new D.Table({ width: { size: 100, type: D.WidthType.PERCENTAGE }, borders: borders(line), rows: probRows }));

      children.push(para('قراءة النتيجة', { size: 24, bold: true, color: navy, after: 40, before: 110 }));
      children.push(para(INTERP[s.top] +
        ` الفارق بين أعلى احتمالين ${s.gap.toFixed(1)} نقطة مئوية` +
        (s.gap < 15 ? '، وهو فارق صغير، أي أن النموذج غير حاسم في هذه الصورة.' : '.')));

      children.push(para('حدود الاستخدام', { size: 24, bold: true, color: navy, after: 40, before: 110 }));
      LIMITS.forEach((l) => children.push(new D.Paragraph({
        bidirectional: true,
        alignment: R,
        indent: { right: 240, hanging: 240 },
        spacing: { after: 18 },
        children: [run('•  ' + l, { size: 19 })],
      })));

      children.push(new D.Table({
        width: { size: 100, type: D.WidthType.PERCENTAGE },
        borders: borders('E9B44C'),
        rows: [new D.TableRow({
          children: [new D.TableCell({
            shading: { type: D.ShadingType.CLEAR, fill: 'FFF8E8' },
            margins: { top: 140, bottom: 140, left: 160, right: 160 },
            children: [
              para('إخلاء مسؤولية', { bold: true, size: 22, color: '7A4E00', after: 60 }),
              para(DISCLAIMER_AR, { size: 20, color: '4A3200' }),
              new D.Paragraph({
                alignment: D.AlignmentType.LEFT,
                spacing: { before: 60 },
                children: [new D.TextRun({ text: DISCLAIMER_EN, size: 16, color: '6B5220', italics: true })],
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
            cell('توقيع الطبيب المراجع: ......................................', { width: 55 }),
            cell('التاريخ: ....... / ....... / ...........', { width: 45 }),
          ],
        })],
      }));

      const footer = new D.Footer({
        children: [
          new D.Paragraph({
            bidirectional: true,
            alignment: D.AlignmentType.CENTER,
            border: { top: { style: D.BorderStyle.SINGLE, size: 4, color: line, space: 6 } },
            children: [new D.TextRun({
              text: DISCLAIMER_AR + '  |  ' + DISCLAIMER_EN,
              rightToLeft: true, font: 'Arial', size: 14, color: '6B5220',
            })],
          }),
          new D.Paragraph({
            bidirectional: true,
            alignment: D.AlignmentType.CENTER,
            children: [new D.TextRun({
              text: `النموذج: ${s.model} (ملكية فكرية لإسلام أحمد سليم) · المدخل 150×150 · الفئات: COVID-19 / Normal / Viral Pneumonia · أُنشئ التقرير: ${t.date} ${t.time}`,
              rightToLeft: true, font: 'Arial', size: 14, color: '5B6C87',
            })],
          }),
        ],
      });

      const doc = new D.Document({
        creator: 'COVID-19 X-ray research demo',
        title: 'تقرير تحليل أشعة صدر سينية',
        styles: {
          default: { document: { run: { font: 'Arial', size: 22 }, paragraph: { bidirectional: true, alignment: R } } },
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
      alert('تعذّر إنشاء ملف Word: ' + (err.message || err));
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
    const t = now();
    const p = s.patient;
    const base = cleanName(nameOverride) || fileName(s);

    const row = (k, v) => `<tr><th>${esc(k)}</th><td>${esc(v || '—')}</td></tr>`;
    const probRows = s.probs.map((v, i) =>
      `<tr class="${i === s.top ? 'pr-top' : ''}"><td>${esc(CLASSES[i].ar)} (${esc(CLASSES[i].en)})</td>` +
      `<td class="pr-num">${pct(v)}</td></tr>`).join('');

    document.getElementById('print-report').innerHTML = `
      <div class="pr-head">
        <div>
          <h1>تقرير تحليل أشعة صدر سينية</h1>
          <p class="pr-sub">نتيجة نموذج تعلّم عميق — استرشادية فقط، وليست تشخيصًا طبيًا</p>
          <p class="pr-sub pr-sub-model">CNN — مشروع إسلام أحمد سليم · ثلاث فئات: <span dir="ltr">COVID-19 / Normal / Viral Pneumonia</span> · <span dir="ltr">COVID-19 Radiography Database</span></p>
        </div>
        <div class="pr-tag">${s.placeholder ? 'نسخة تجريبية — موديل غير مدرَّب' : 'أداة بحثية / تعليمية'}</div>
      </div>

      <div class="pr-band">
        <span class="pr-class">${esc(s.topAr)} <span style="font-weight:400;font-size:11pt">(${esc(s.topEn)})</span></span>
        <span class="pr-conf">${pct(s.conf)} — ${esc(s.confLabel)}</span>
      </div>

      <div class="pr-body">
        <div class="pr-img">
          ${s.image ? `<img src="${s.image}" alt="صورة الأشعة">` : ''}
          <p class="pr-cap">صورة الأشعة المرفوعة</p>
        </div>
        <div class="pr-main">
          <div class="pr-sec">
            <h2>بيانات المريض والفحص</h2>
            <table class="pr-table">
              ${row('اسم المريض', p.name)}
              ${row('السن', p.age)}
              ${row('الجنس', p.sex)}
              ${row('رقم الملف', p.fileNo)}
              ${row('تاريخ الأشعة', formatDate(p.date))}
              ${row('اسم الطبيب', p.doctor)}
            </table>
          </div>

          <div class="pr-sec">
            <h2>احتمالات النموذج</h2>
            <table class="pr-probs">
              <tr><th>الفئة</th><th style="width:26%">الاحتمال</th></tr>
              ${probRows}
            </table>
            <p class="pr-note">الفارق بين أعلى احتمالين ${s.gap.toFixed(1)} نقطة مئوية${s.gap < 15 ? ' — فارق صغير، أي أن النموذج غير حاسم في هذه الصورة.' : '.'}</p>
          </div>
        </div>
      </div>

      ${p.note ? `<div class="pr-sec pr-avoid" style="margin-top:8px">
        <h2>الشكوى / ملاحظة سريرية</h2>
        <p class="pr-note">${esc(p.note)}</p>
      </div>` : ''}

      <div class="pr-sec pr-avoid" style="margin-top:8px">
        <h2>قراءة النتيجة</h2>
        <p class="pr-note">${esc(INTERP[s.top])}</p>
      </div>

      <div class="pr-sec pr-avoid">
        <h2>حدود الاستخدام</h2>
        <div class="pr-note"><ul>${LIMITS.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></div>
      </div>

      <div class="pr-disclaimer pr-avoid">
        <strong>إخلاء مسؤولية</strong>
        ${esc(DISCLAIMER_AR)}
        <p class="en">${esc(DISCLAIMER_EN)}</p>
      </div>

      <div class="pr-sign">
        <div>توقيع الطبيب المراجع</div>
        <div>التاريخ</div>
      </div>

      <div class="pr-foot">
        إخلاء مسؤولية: هذه النتيجة استرشادية فقط وليست تشخيصًا طبيًا، ولا تُغني عن مراجعة طبيب مختص. الأداة بحثية/تعليمية وغير معتمدة من أي جهة تنظيمية.
        <br>النموذج: ${esc(s.model)} — ملكية فكرية لإسلام أحمد سليم · المدخل 150×150 · أُنشئ: ${t.date} ${t.time} · Not a medical device — research use only.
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

/* Interface languages.
 *
 * Adding a language = adding one entry to LANGS and one object to DICT with the
 * same keys. Nothing else in the app has to change: the markup carries
 * data-i18n keys, and every script string goes through t().
 *
 * Markup hooks
 *   data-i18n="key"        -> textContent
 *   data-i18n-html="key"   -> innerHTML (only for strings that carry <strong> etc.)
 *   data-i18n-ph="key"     -> placeholder
 *   data-i18n-aria="key"   -> aria-label
 *   data-i18n-title="key"  -> title attribute
 *
 * A missing key falls back to English, then to the key itself, so a new
 * language can be added incrementally without blanking the page.
 */
(function () {
  'use strict';

  const LANGS = [
    { code: 'ar', label: 'العربية', short: 'ع', dir: 'rtl' },
    { code: 'en', label: 'English', short: 'EN', dir: 'ltr' },
  ];
  const DEFAULT_LANG = 'ar';
  const FALLBACK = 'en';
  const STORE_KEY = 'cxr_lang';

  const DICT = {
    /* ============================== العربية ============================== */
    ar: {
      'page.title': 'تحليل أشعة الصدر — أداة بحثية',
      'page.desc': 'أداة بحثية وتعليمية لتحليل صور الأشعة السينية للصدر بنموذج تعلّم عميق. النتيجة استرشادية فقط وليست تشخيصًا طبيًا.',
      'lang.label': 'اللغة',
      'lang.switch': 'تغيير لغة الموقع',
      'num.1': '١', 'num.2': '٢', 'num.3': '٣', 'num.4': '٤', 'num.5': '٥',

      'head.badge': 'أداة بحثية وتعليمية',
      'head.h1': 'تحليل أشعة الصدر السينية',
      'head.sub': 'نموذج تعلّم عميق من مشروع <strong><span class="nm">إسلام أحمد سليم</span> - <span class="nm" dir="ltr">Islam Selim</span></strong> على Kaggle — يصنّف الصورة إلى ثلاثة احتمالات: كوفيد-19، طبيعي، التهاب رئوي فيروسي.',

      'auth.signedOut': 'غير مسجّل الدخول',
      'auth.signIn': 'تسجيل الدخول',
      'auth.signOut': 'تسجيل الخروج',
      'auth.local': 'تخزين محلي (قاعدة البيانات غير مربوطة)',
      'auth.dialogTitle': 'تسجيل الدخول',
      'auth.dialogNote': 'حساب واحد للطبيب. تُحفظ الحالات في سجله على سيرفرات Google.',
      'auth.email': 'البريد الإلكتروني',
      'auth.password': 'كلمة المرور',
      'auth.cancel': 'إلغاء',
      'auth.enter': 'دخول',
      'auth.empty': 'أدخل البريد وكلمة المرور.',
      'auth.fail': 'تعذّر الدخول: {err}',

      'trial.banner': 'وضع التجربة: بقي لك {left} من {limit} تحليلات قبل التسجيل. تُحفظ كل تجربة في جدول منفصل بدون حساب.',
      'trial.bannerZero': 'وضع التجربة: انتهت التحليلات التجريبية. تُحفظ كل تجربة في جدول منفصل بدون حساب.',
      'trial.left': 'بقيت لك {left} من {limit} تحليلات في وضع التجربة.',
      'trial.wallTitle': 'انتهت التحليلات التجريبية الخمسة',
      'trial.wallBody': 'جرّبت الأداة على {limit} صور. لمتابعة العمل سجّل الدخول بحسابك: تُحفظ كل حالة بعد ذلك في سجلك مع صورتها وسجل البحث، ويمكنك فتحها لاحقًا، وتصدير ملف البحث بصيغة CSV أو JSON، ومشاهدة لوحة المتابعة.',
      'trial.wallBtn': 'تسجيل الدخول والمتابعة',
      'trial.wallNote': 'التحليل بعد التسجيل غير محدود. يحفظ الحساب الحالات على سيرفرات Google باسمك.',
      'trial.resultNote': 'نتيجة تجريبية: تُحفظ في جدول التجارب داخل قاعدة البيانات بدون حساب. لا تدخل سجل الحالات ولا لوحة المتابعة.',
      'trial.resultNoteFail': 'نتيجة تجريبية: تعذّر حفظها في جدول التجارب الآن. النتيجة معروضة على الشاشة فقط.',
      'trial.saveOffer': 'نتيجة التجربة هذه غير محفوظة في سجلك. هل تريد حفظها فيه؟',
      'trial.saveOfferBtn': 'احفظ الحالة',
      'trial.optional': 'في وضع التجربة لا يلزم إدخال بيانات المريض — الصورة كافية. أي بيانات تكتبها هنا تُحفظ مع الحالة التجريبية في قاعدة البيانات.',

      'banner.placeholderTitle': 'نسخة تجريبية — الموديل غير مدرَّب بعد.',
      'banner.placeholderBody': 'الأرقام المعروضة هنا ليست نتيجة حقيقية، ولا يجوز استخدامها أو عرضها كتحليل. سيُستبدل ملف الموديل بأوزان النموذج المدرَّب.',
      'banner.disclaimerTitle': 'تنبيه دائم:',
      'banner.disclaimerBody': 'هذه الأداة ليست جهازًا طبيًا، ولا تُصدر تشخيصًا. النتيجة استرشادية فقط، ويجب مراجعة طبيب مختص.',
      'banner.localStore': '<strong>التخزين محلي الآن:</strong> سجل الحالات محفوظ على هذا المتصفح فقط، وقاعدة البيانات (Firebase) لم تُربط بعد.',

      'loading.title': 'جارٍ تحميل النموذج…',
      'loading.note': 'المرة الأولى قد تأخذ بعض الوقت (حجم الموديل كبير).',
      'loading.failTitle': 'تعذّر تحميل النموذج.',
      'loading.failBody': 'تأكد أن مجلد <code>model/</code> موجود ويحتوي <code>model.json</code> والملفات المرافقة.',

      'tabs.new': 'تحليل جديد',
      'tabs.records': 'الحالات السابقة',
      'tabs.dash': 'لوحة المتابعة',
      'tabs.aria': 'أقسام الأداة',

      'flow.warnTitle': 'قبل أن تجرّب:',
      'flow.warnBody': 'هذا النموذج دُرِّب وقِيست دقته على صور من مجموعة بياناته البحثية فقط. على أي صورة من جهاز أو مستشفى آخر — بما فيها أشعة مرضاك — النتيجة غير موثوقة، وقد يعطي درجة عالية جدًا وهو مخطئ. لذلك ترفض الأداة الصور الفارغة أو الملوّنة أو ذات المقاس غير المنطقي قبل التحليل.',

      'img.reject.small': 'لم تُقبل الصورة: أبعادها صغيرة جدًا على أن تكون أشعة سينية (أقل من ٩٦ بكسل).',
      'img.reject.huge': 'لم تُقبل الصورة: أبعادها أكبر من الحد المسموح (١٢٠٠٠ بكسل).',
      'img.reject.shape': 'لم تُقبل الصورة: نسبة الأبعاد غير منطقية لأشعة صدر.',
      'img.reject.colour': 'لم تُقبل الصورة: ملوّنة، وأشعة الصدر السينية تكون رمادية. ارفع ملف الأشعة نفسه لا صورة ملتقطة بكاميرا.',
      'img.reject.blank': 'لم تُقبل الصورة: فارغة أو بلا تفاصيل كافية (تباين ضعيف جدًا).',
      'img.reject.exposure': 'لم تُقبل الصورة: سوداء أو بيضاء بالكامل تقريبًا.',
      'img.reject.broken': 'لم تُقبل الصورة: تعذّر قراءتها.',

      'form.patient.h': 'بيانات المريض',
      'form.patient.note': 'تُكتب هذه البيانات في التقرير وتُستخدم في اسم الملف. الحقول المعلَّمة بـ <span class="req">*</span> مطلوبة قبل رفع الصورة.',
      'form.name': 'اسم المريض',
      'form.name.ph': 'الاسم كما سيظهر في التقرير',
      'form.age': 'السن',
      'form.age.ph': 'بالسنوات',
      'form.sex': 'الجنس',
      'form.sex.choose': '— اختر —',
      'form.sex.male': 'ذكر',
      'form.sex.female': 'أنثى',
      'form.file': 'رقم الملف / المرجع',
      'form.file.ph': 'مثال: A-1024',
      'form.date': 'تاريخ الأشعة',
      'form.doctor': 'اسم الطبيب',
      'form.doctor.ph': 'اختياري',
      'form.note': 'الشكوى / ملاحظة سريرية',
      'form.note.ph': 'اختياري — تُكتب في التقرير كما هي (حتى ٥٠٠ حرف)',
      'form.optionalTag': 'اختياري في وضع التجربة',

      'err.name': 'اكتب اسم المريض (حرفان على الأقل).',
      'err.age': 'اكتب سنًا صحيحًا بين ٠ و١٢٠.',
      'err.sex': 'اختر الجنس.',
      'err.file': 'اكتب رقم الملف أو المرجع.',
      'err.date': 'اختر تاريخ الأشعة.',

      'form.upload.h': 'صورة الأشعة',
      'form.upload.lock': 'أكمل بيانات المريض أولًا لفتح رفع الصورة.',
      'drop.main': 'اسحب صورة الأشعة وأفلتها هنا، أو اضغط للاختيار',
      'drop.hint1': 'PNG أو JPG — حتى ١٥ ميجابايت.',
      'drop.hint2': 'الأداة تفترض أن الصورة أشعة سينية للصدر؛ أي صورة أخرى ستُصنَّف داخل الفئات الثلاث بلا معنى.',
      'drop.aria': 'اختيار صورة أشعة من الجهاز',
      'preview.alt': 'معاينة صورة الأشعة المرفوعة',
      'preview.change': 'تغيير الصورة',
      'preview.meta': '{name} — {w}×{h} بكسل — {mb} ميجابايت',

      'form.run.h': 'الإقرار والتحليل',
      'form.consent': 'أقر بأن هذه الأداة للاسترشاد البحثي والتعليمي فقط، وأن نتيجتها ليست تشخيصًا طبيًا ولا تُغني عن مراجعة طبيب مختص.',
      'form.run.lock': 'أكمل البيانات وارفع الصورة أولًا.',
      'form.run.btn': 'تحليل الصورة',
      'form.run.running': 'جارٍ التحليل…',
      'err.format': 'صيغة غير مدعومة. استخدم PNG أو JPG.',
      'err.size': 'حجم الصورة أكبر من ١٥ ميجابايت.',
      'err.run': 'حدث خطأ أثناء التحليل: {err}',

      'result.h': 'النتيجة',
      'result.verdictLabel': 'الفئة الأعلى احتمالًا',
      'result.interpTitle': 'ماذا تعني هذه النتيجة؟',
      'result.softmax': 'درجة الثقة هي مخرجات النموذج (softmax) وليست معايرة إحصائيًا، فلا تُقرأ كاحتمال سريري.',
      'result.limitsTitle': 'حدود يجب قراءتها قبل أي استخدام',
      'result.limits.1': 'النموذج يعرف ثلاث فئات فقط: كوفيد-19، طبيعي، التهاب رئوي فيروسي. لا يعرف «عتامة الرئة» (Lung Opacity)، وأي صورة من هذا النوع ستُصنَّف قسرًا داخل الفئات الثلاث.',
      'result.limits.2': 'مدرَّب على مجموعة بيانات بحثية عامة (COVID-19 Radiography Database) مجمَّعة من مصادر ومستشفيات مختلفة؛ الأداء عادةً ينخفض على صور من جهاز أو مستشفى آخر.',
      'result.limits.3': 'الأشعة السينية للصدر ليست اختبارًا تشخيصيًا لكوفيد-19؛ التشخيص يعتمد على الفحص السريري والتحاليل المعملية.',
      'result.limits.4': 'النموذج لا يقرأ أي شيء غير الرئة في الصورة، ولا يصلح لتقييم أي مرض آخر.',
      'result.discTitle': 'إخلاء مسؤولية',
      'result.discText': 'هذه النتيجة استرشادية فقط، وليست تشخيصًا طبيًا، ولا تُعد بديلًا عن الفحص السريري أو التحاليل المعملية أو الأشعة المقطعية. يجب مراجعة طبيب مختص قبل اتخاذ أي قرار طبي. الأداة نموذج بحثي/تعليمي غير معتمد من أي جهة تنظيمية.',

      'interp.0': 'النموذج أعطى أعلى احتمال للفئة الأقرب لنمط حالات كوفيد-19 في مجموعة البيانات البحثية. هذا لا يعني إصابة، فالنتيجة تحتاج تفسيرًا من طبيب مختص مع الفحص السريري والتحاليل.',
      'interp.1': 'النموذج أعطى أعلى احتمال لأن الصورة أقرب إلى نمط الصور الطبيعية في مجموعة البيانات. هذا لا ينفي وجود مرض، فالنموذج لا يقرأ إلا الأنماط الثلاثة التي تدرّب عليها.',
      'interp.2': 'النموذج أعطى أعلى احتمال للفئة الأقرب لنمط الالتهاب الرئوي الفيروسي في مجموعة البيانات. النتيجة استرشادية ولا تحدد نوع العدوى.',
      'interp.gap': 'الفارق بين أعلى احتمالين {gap} نقطة مئوية',
      'interp.gapSmall': ' — وهو فارق صغير، أي أن النموذج غير حاسم في هذه الصورة.',
      'conf.high': 'ثقة عالية من النموذج',
      'conf.mid': 'ثقة متوسطة من النموذج',
      'conf.low': 'ثقة منخفضة — النتيجة غير حاسمة',

      'report.h': 'التقرير',
      'report.fname': 'اسم الملف',
      'report.fnameNote': 'الاسم مقترح من اسم المريض وتاريخ الأشعة، ويمكنك تعديله قبل التنزيل. بعض الأجهزة لا تحفظ الأسماء العربية عند التنزيل؛ لو ظهر الملف باسم «download» اكتب هنا اسمًا لاتينيًا وأعد التنزيل.',
      'report.dlWord': 'تحميل Word (.docx)',
      'report.dlPdf': 'PDF (طباعة / حفظ كـ PDF)',
      'report.pdfNote': 'زر PDF يفتح نافذة الطباعة: اختر «حفظ كـ PDF» كوجهة. اسم الملف مقترح من اسم المريض وتاريخ الأشعة.',

      'save.okLocal': 'تم حفظ الحالة على هذا المتصفح فقط (قاعدة البيانات غير مربوطة بعد).',
      'save.ok': 'تم حفظ الحالة في سجل الحالات.',
      'save.size': ' النسخة المضغوطة المحفوظة: {kb} كيلوبايت ({px} بكسل، جودة {q}).',
      'save.needSignIn': 'لم تُحفظ الحالة: سجّل الدخول من أعلى الصفحة لحفظها في السجل.',
      'save.fail': 'تعذّر حفظ الحالة: {err}',
      'save.incomplete': 'حُفظت بيانات الحالة، لكن الحفظ لم يكتمل: {parts}. الحالة تظهر في السجل بعلامة «حفظ ناقص»، وداخلها زر «إكمال الحفظ».',
      'save.part.image': 'نسخة الصورة لم تُحفظ',
      'save.part.research': 'سجل البحث لم يُحفظ',
      'save.changed': 'تغيّرت بيانات المريض بعد الحفظ.',
      'save.updateBtn': 'تحديث الحالة المحفوظة',
      'save.updated': 'تم تحديث الحالة المحفوظة.',
      'save.updateFail': 'تعذّر التحديث: {err}',

      'records.h': 'الحالات السابقة',
      'records.privacy': 'الحالات تُحفظ على سيرفرات Google تحت حساب الطبيب، وليست على الجهاز. الصورة تُحفظ مصغَّرة داخل السجل.',
      'records.authNote': 'سجّل الدخول من أعلى الصفحة لعرض الحالات المحفوظة.',
      'records.search': 'ابحث بالاسم أو رقم الملف…',
      'records.refresh': 'تحديث',
      'records.exportLabel': 'تصدير ملف البحث:',
      'records.csv': 'CSV (إكسل)',
      'records.json': 'JSON',
      'records.loading': 'جارٍ التحميل…',
      'records.count': '{n} حالة محفوظة',
      'records.count.one': '{n} حالة محفوظة',
      'records.none': 'لا توجد حالات محفوظة بعد.',
      'records.noMatch': 'لا نتائج مطابقة للبحث.',
      'records.open': 'فتح',
      'records.nameEmpty': 'بدون اسم',
      'records.fileShort': 'ملف {no}',
      'records.savedAt': 'حُفظت {when}',
      'records.loadFail': 'تعذّر تحميل الحالات: {err}',
      'records.badge': 'حفظ ناقص: {parts}',
      'records.badgeParts': 'أجزاء ناقصة',
      'records.close': 'إغلاق',
      'records.openFail': 'تعذّر فتح الحالة: {err}',
      'records.notFound': 'الحالة غير موجودة.',
      'records.incompleteTitle': 'حفظ ناقص.',
      'records.incompleteBody': 'بيانات الحالة والنتيجة محفوظتان، لكن {parts}. هذا الملف لا يصلح للأرشفة أو الإحصاء حتى يكتمل.',
      'records.incompleteParts': 'جزءًا من الملف لم يُحفظ',
      'records.completeBtn': 'إكمال الحفظ',
      'records.completeRunning': 'جارٍ المحاولة…',
      'records.completeDone': 'اكتمل الحفظ الآن: بيانات الحالة ونسخة الصورة وسجل البحث محفوظة.',
      'records.completeStill': 'لم يكتمل بعد: {parts}.',
      'records.completeImageGone': 'باقٍ: نسخة الصورة. لم تعد في هذا المتصفح بعد إعادة التحميل، فالحالة تحتفظ بالصورة المصغّرة فقط. احذف الحالة وأعد حفظها من الصورة الأصلية لو أردت النسخة الكاملة.',
      'records.completeFail': 'تعذّر: {err}',
      'records.deleteBtn': 'حذف الحالة',
      'records.deleteConfirm': 'حذف هذه الحالة نهائيًا؟',
      'records.deleteFail': 'تعذّر الحذف: {err}',
      'records.imageSaved': 'النسخة المحفوظة من الصورة: {kb} كيلوبايت ({px} بكسل، جودة {q})',
      'records.imageNone': 'لا توجد نسخة صورة محفوظة لهذه الحالة.',
      'records.age': 'السن',
      'records.sex': 'الجنس',
      'records.fileNo': 'رقم الملف',
      'records.date': 'تاريخ الأشعة',
      'records.doctor': 'الطبيب',
      'records.complaint': 'الشكوى',
      'records.savedOn': 'حُفظت في {when}',
      'records.verdictInline': 'الفئة الأعلى احتمالًا:',
      'records.searchTitle': 'ابحث في الحالات',

      'review.title': 'مراجعة الطبيب',
      'review.note': 'هذه المراجعة هي اللي بتبني أرقام لوحة المتابعة، وبتدخل في ملف البحث.',
      'review.verdictLabel': 'تقييم النتيجة',
      'review.verdictNone': '— لم تُراجَع بعد —',
      'review.correct': 'صح',
      'review.incorrect': 'خطأ',
      'review.unclear': 'غير محدد',
      'review.classLabel': 'الفئة الصحيحة (لو النتيجة خطأ)',
      'review.noteLabel': 'ملاحظة المراجعة',
      'review.notePh': 'اختياري',
      'review.save': 'حفظ المراجعة',
      'review.chooseFirst': 'اختر تقييمًا أولًا.',
      'review.chooseClass': 'اختر الفئة الصحيحة.',
      'review.saved': 'تم حفظ المراجعة {when}',
      'review.lastReview': 'آخر مراجعة: {when}',
      'review.fail': 'تعذّر الحفظ: {err}',

      'export.preparing': 'جارٍ التجهيز…',
      'export.fail': 'تعذّر التصدير: {err}',

      'dash.h': 'لوحة المتابعة',
      'dash.note': 'كل الأرقام هنا محسوبة على <strong>الحالات التي راجعها الطبيب فقط</strong>. ليست نسبة دقة رسمية للموديل، وتتحسن دقتها كلما زاد عدد المراجعات.',
      'dash.signIn': 'سجّل الدخول لعرض الأرقام.',
      'dash.loading': 'جارٍ الحساب…',
      'dash.rows': '{n} حالة في ملف البحث',
      'dash.rows.one': '{n} حالة في ملف البحث',
      'dash.none': 'لا توجد حالات في ملف البحث بعد.',
      'dash.fail': 'تعذّر تحميل الأرقام: {err}',
      'dash.total': 'إجمالي الحالات',
      'dash.reviewed': 'حالات مُراجَعة',
      'dash.agreement': 'اتفاق الموديل مع الطبيب',
      'dash.agreementWith': 'اتفاق الموديل مع الطبيب ({n} حالة محسومة)',
      'dash.noReviewed': 'لا توجد حالات مُراجَعة بعد',
      'dash.avgConf': 'متوسط ثقة الموديل',
      'dash.avgConfReviewed': 'متوسط الثقة في الحالات المُراجَعة',
      'dash.perClassH': 'دقة الموديل لكل فئة (حسب الفئة التي توقّعها الموديل، على الحالات المُراجَعة)',
      'dash.classCol': 'الفئة',
      'dash.reviewedCol': 'رُوجعت',
      'dash.correctCol': 'صحيحة',
      'dash.accCol': 'الدقة',
      'dash.matrixH': 'مصفوفة الالتباس: الموديل × الطبيب',
      'dash.matrixCorner': 'الموديل / الطبيب',
      'dash.matrixNote': 'الصفوف: ما توقعه الموديل. الأعمدة: ما أكده الطبيب. «غير محدد» مستبعدة من المصفوفة.',
      'dash.monthH': 'التوزيع الشهري للحالات',
      'dash.monthAxis': 'عدد الحالات في الشهر',
      'dash.monthCount': '{n} حالة ({r} مُراجَعة)',
      'dash.monthCount.one': '{n} حالة ({r} مُراجَعة)',
      'dash.noData': 'لا بيانات بعد.',
      'dash.footnote': 'هذه الأرقام محسوبة على الحالات التي راجعها الطبيب فقط ({reviewed} من {total}). ليست نسبة دقة رسمية للموديل.',

      'about.h': 'عن الأداة والنموذج',
      'about.lead': 'أداة بحثية وتعليمية بُنيت حول نموذج تعلّم عميق من مشروع <strong>إسلام أحمد سليم (Islam Selim)</strong> على Kaggle. ترفع صورة أشعة سينية للصدر، فيعطي النموذج درجة لكل فئة من ثلاث فئات، ثم يُجمَّع ذلك في تقرير. <strong>النتيجة استرشادية فقط، وليست تشخيصًا طبيًا.</strong>',
      'about.modelH': 'ما هو النموذج',
      'about.model.1': 'شبكة تلافيفية (CNN) مبنية من الصفر، بلا نقل تعلّم ولا نموذج جاهز.',
      'about.model.2': 'ثلاث طبقات تلافيف (٣٢، ٦٤، ١٢٨ مرشّحًا)، ثم طبقة كثيفة، ثم مخرج من ثلاث فئات.',
      'about.model.3': 'المدخل: صورة بمقاس ١٥٠×١٥٠ بكسل، ثلاث قنوات، مقسومة على ٢٥٥.',
      'about.model.4': 'مدرَّب على مجموعة بيانات <span class="ltr" dir="ltr">COVID-19 Radiography Database</span> المنشورة على Kaggle (استخدام أكاديمي غير تجاري).',
      'about.classesH': 'ثلاث فئات فقط — ولا شيء غيرها',
      'about.classes.1': '<span class="ltr" dir="ltr">COVID-19</span> · طبيعي · التهاب رئوي فيروسي.',
      'about.classes.2': 'ليس كاشفًا عامًا لأمراض الصدر: لا يعرف عتامة الرئة (<span class="ltr" dir="ltr">Lung Opacity</span>)، ولا الالتهاب البكتيري، ولا الكسور، ولا الأورام.',
      'about.classes.3': 'أي صورة لا تنتمي للفئات الثلاث ستُصنَّف داخلها قسرًا، والنتيجة بلا معنى.',
      'about.numbersH': 'ماذا تعني الأرقام',
      'about.numbers.1': 'كل رقم درجة يوزّعها النموذج على الفئات الثلاث، ومجموعها ١٠٠٪، وليست احتمالات سريرية معايرة.',
      'about.numbers.2': 'الفارق الصغير بين أعلى فئتين يعني أن النموذج غير حاسم في هذه الصورة.',
      'about.numbers.3': 'درجة الثقة تصف مخرجات النموذج، ولا تصف دقته على حالة هذا المريض.',
      'about.resultsH': 'نتائج النموذج على مجموعة الاختبار',
      'about.headline': 'دقة {acc}٪ · ماكرو-F1 {f1} — على تقسيم عشوائي طبقي (٨٠٪ تدريب / ٢٠٪ اختبار) من نفس هذه المجموعة.',
      'about.precisionCol': 'الدقة (precision)',
      'about.recallCol': 'الاستدعاء (recall)',
      'about.supportCol': 'عدد صور الاختبار',
      'about.weakest': 'الأضعف',
      'about.caveat': 'هذه الأرقام ليست تحققًا سريريًا: التقسيم عشوائي، فصور من نفس المصادر (بل ومن نفس المرضى أحيانًا) تقع في التدريب والاختبار معًا، ولذلك فالدقة أعلى من أداء النموذج على صور جديدة من مستشفى آخر. الأرقام مأخوذة من metrics.json بعد تشغيل دفتر Kaggle.',
      'about.limitsH': 'حدود يجب أن تُقرأ قبل الاستخدام',
      'about.limits.1': 'مجموعة البيانات بحثية، مجمَّعة من مصادر ومستشفيات وأجهزة مختلفة؛ والأداء ينخفض عادةً على صور من جهاز أو مستشفى آخر.',
      'about.limits.2': 'النموذج مدرَّب حديثًا، لكن صور المجموعة من حقبة كوفيد (٢٠٢٠)، والمظاهر الرئوية لكوفيد على الأشعة السينية تتداخل مع التهابات فيروسية أخرى.',
      'about.limits.3': 'الأشعة السينية للصدر ليست اختبارًا تشخيصيًا لكوفيد-١٩؛ التشخيص يعتمد على الفحص السريري والتحاليل المعملية.',
      'about.limits.4': 'الأداة ليست جهازًا طبيًا، وغير معتمدة من أي جهة تنظيمية، ولا تصلح لاتخاذ قرار طبي.',
      'about.ownerH': 'الملكية والاستخدام',
      'about.ownerText': 'النموذج والمشروع <strong>ملك فكري لإسلام أحمد سليم</strong>، ويجوز له استخدامه في محاضراته ولأي غرض آخر. هذا الموقع عرض بحثي وتعليمي للنموذج، وليس جهازًا طبيًا ولا يُصدر تشخيصًا، ولا يُغني عن مراجعة طبيب مختص.',

      'foot.strong': 'أداة بحثية وتعليمية — ليست جهازًا طبيًا ولا تُصدر تشخيصًا.',
      'foot.owner': 'النموذج والمشروع ملك فكري لإسلام أحمد سليم (Islam Selim) — عرض بحثي/تعليمي، ويجوز استخدامه في المحاضرات ولأي غرض آخر.',
      'foot.model': 'النموذج: {model} · المدخل ١٥٠×١٥٠ بكسل · الفئات: كوفيد-١٩ / طبيعي / التهاب رئوي فيروسي',
      'foot.data': 'البيانات: COVID-19 Radiography Database (Kaggle) — للاستخدام الأكاديمي غير التجاري. الكود: Apache-2.0.',

      /* ---- generated report (Word + print) ---- */
      'r.title': 'تقرير تحليل أشعة صدر سينية',
      'r.sub': 'نتيجة نموذج تعلّم عميق — استرشادية فقط، وليست تشخيصًا طبيًا',
      'r.modelLine': 'النموذج: شبكة تلافيفية CNN من مشروع إسلام أحمد سليم — ثلاث فئات فقط: COVID-19 / Normal / Viral Pneumonia — مدرَّب على COVID-19 Radiography Database. النموذج ليس جهازًا طبيًا، ولا يعرف أي حالة خارج هذه الفئات الثلاث.',
      'r.modelLineShort': 'CNN — مشروع إسلام أحمد سليم · ثلاث فئات: <span dir="ltr">COVID-19 / Normal / Viral Pneumonia</span> · <span dir="ltr">COVID-19 Radiography Database</span>',
      'r.trialTag': 'تحليل تجريبي',
      'r.tag': 'أداة بحثية / تعليمية',
      'r.placeholder': 'نسخة تجريبية — موديل غير مدرَّب',
      'r.placeholderCell': 'نسخة تجريبية: الموديل غير مدرَّب بعد، والأرقام في هذا التقرير ليست نتيجة حقيقية.',
      'r.patientH': 'بيانات المريض والفحص',
      'r.name': 'اسم المريض',
      'r.age': 'السن',
      'r.sex': 'الجنس',
      'r.fileNo': 'رقم الملف',
      'r.date': 'تاريخ الأشعة',
      'r.doctor': 'اسم الطبيب',
      'r.imageCap': 'صورة الأشعة المرفوعة',
      'r.resultH': 'نتيجة النموذج',
      'r.topClass': 'الفئة الأعلى احتمالًا',
      'r.conf': 'درجة الثقة',
      'r.probsH': 'احتمالات النموذج',
      'r.classCol': 'الفئة',
      'r.probCol': 'الاحتمال',
      'r.diffCol': 'الفارق عن الأعلى',
      'r.points': '{n} نقطة',
      'r.readH': 'قراءة النتيجة',
      'r.limitsH': 'حدود الاستخدام',
      'r.discH': 'إخلاء مسؤولية',
      'r.complaintH': 'الشكوى / ملاحظة سريرية',
      'r.signDoctor': 'توقيع الطبيب المراجع: ......................................',
      'r.signDate': 'التاريخ: ....... / ....... / ...........',
      'r.signDoctorShort': 'توقيع الطبيب المراجع',
      'r.signDateShort': 'التاريخ',
      'r.footModel': 'النموذج: {model} — ملكية فكرية لإسلام أحمد سليم · المدخل 150×150 · أُنشئ: {when}',
      'r.wordPreparing': 'جارٍ تجهيز الملف…',
      'r.wordFail': 'تعذّر إنشاء ملف Word: {err}',
      'r.imageAlt': 'صورة الأشعة',

      'cls.covid': 'كوفيد-19',
      'cls.normal': 'طبيعي',
      'cls.pneumonia': 'التهاب رئوي فيروسي',
    },

    /* ============================== English ============================== */
    en: {
      'page.title': 'Chest X-ray analysis — research tool',
      'page.desc': 'A research and teaching tool that analyses chest X-ray images with a deep-learning model. The result is a guide only, not a medical diagnosis.',
      'lang.label': 'Language',
      'lang.switch': 'Change site language',
      'num.1': '1', 'num.2': '2', 'num.3': '3', 'num.4': '4', 'num.5': '5',

      'head.badge': 'Research & teaching tool',
      'head.h1': 'Chest X-ray analysis',
      'head.sub': 'A deep-learning model from the Kaggle project of <strong><span class="nm">Islam Ahmad Selim</span> - <span class="nm" dir="rtl">إسلام أحمد سليم</span></strong>. It sorts an image into three possibilities: COVID-19, Normal, Viral Pneumonia.',

      'auth.signedOut': 'Signed out',
      'auth.signIn': 'Sign in',
      'auth.signOut': 'Sign out',
      'auth.local': 'Local storage (database not connected)',
      'auth.dialogTitle': 'Sign in',
      'auth.dialogNote': 'One account for the doctor. Cases are saved to that account on Google servers.',
      'auth.email': 'Email',
      'auth.password': 'Password',
      'auth.cancel': 'Cancel',
      'auth.enter': 'Sign in',
      'auth.empty': 'Enter your email and password.',
      'auth.fail': 'Sign-in failed: {err}',

      'trial.banner': 'Trial mode: {left} of {limit} analyses left before sign-in. Each trial is stored in a separate table without an account.',
      'trial.bannerZero': 'Trial mode: no analyses left. Each trial is stored in a separate table without an account.',
      'trial.left': '{left} of {limit} trial analyses left.',
      'trial.wallTitle': 'Your five trial analyses are used up',
      'trial.wallBody': 'You have run the tool on {limit} images. To keep going, sign in with your account: every case is then saved to your record with its image and research entry, you can reopen it later, export CSV and JSON, and see the dashboard.',
      'trial.wallBtn': 'Sign in and continue',
      'trial.wallNote': 'Analysis is unlimited once you sign in. The account stores cases on Google servers under your name.',
      'trial.resultNote': 'Trial result: stored in a separate trial table in the database without an account. It does not go into the case log or the dashboard.',
      'trial.resultNoteFail': 'Trial result: it could not be stored in the trial table just now. The result is on screen only.',
      'trial.saveOffer': 'This trial result is not in your records yet. Save it there?',
      'trial.saveOfferBtn': 'Save this case',
      'trial.optional': 'In trial mode the patient fields are optional — the image is enough. Anything you type here is stored with the trial case in the database.',

      'banner.placeholderTitle': 'Demo build — the model is not trained yet.',
      'banner.placeholderBody': 'The numbers shown here are not a real result and must not be used or presented as an analysis. The model file will be replaced with the trained weights.',
      'banner.disclaimerTitle': 'Permanent notice:',
      'banner.disclaimerBody': 'This tool is not a medical device and does not diagnose. The result is a guide only, and a qualified physician must review it.',
      'banner.localStore': '<strong>Local storage only:</strong> the case log is kept in this browser and the database (Firebase) is not connected yet.',

      'loading.title': 'Loading the model…',
      'loading.note': 'The first visit can take a moment (the model file is large).',
      'loading.failTitle': 'The model could not be loaded.',
      'loading.failBody': 'Check that the <code>model/</code> folder exists and holds <code>model.json</code> and its shards.',

      'tabs.new': 'New analysis',
      'tabs.records': 'Saved cases',
      'tabs.dash': 'Dashboard',
      'tabs.aria': 'Tool sections',

      'flow.warnTitle': 'Before you try:',
      'flow.warnBody': 'This model was trained and measured on images from its research dataset only. On any image from another machine or another hospital — including your own patients\' films — the result is not reliable, and it can give a very high score and still be wrong. The tool therefore refuses blank, coloured or oddly sized images before it runs.',

      'img.reject.small': 'Image not accepted: too small to be a chest X-ray (under 96 px).',
      'img.reject.huge': 'Image not accepted: larger than the allowed limit (12,000 px).',
      'img.reject.shape': 'Image not accepted: its proportions are not plausible for a chest X-ray.',
      'img.reject.colour': 'Image not accepted: it is in colour, and a chest X-ray is greyscale. Upload the X-ray file itself, not a camera photo.',
      'img.reject.blank': 'Image not accepted: blank, or without enough detail (almost no contrast).',
      'img.reject.exposure': 'Image not accepted: almost entirely black or white.',
      'img.reject.broken': 'Image not accepted: it could not be read.',

      'form.patient.h': 'Patient details',
      'form.patient.note': 'These details are written into the report and used in the file name. Fields marked <span class="req">*</span> are required before the image can be uploaded.',
      'form.name': 'Patient name',
      'form.name.ph': 'The name as it will appear in the report',
      'form.age': 'Age',
      'form.age.ph': 'in years',
      'form.sex': 'Sex',
      'form.sex.choose': '— choose —',
      'form.sex.male': 'Male',
      'form.sex.female': 'Female',
      'form.file': 'File / reference number',
      'form.file.ph': 'e.g. A-1024',
      'form.date': 'X-ray date',
      'form.doctor': 'Doctor',
      'form.doctor.ph': 'optional',
      'form.note': 'Complaint / clinical note',
      'form.note.ph': 'optional — copied into the report as written (up to 500 characters)',
      'form.optionalTag': 'optional in trial mode',

      'err.name': 'Enter the patient name (at least two letters).',
      'err.age': 'Enter a whole age between 0 and 120.',
      'err.sex': 'Choose the sex.',
      'err.file': 'Enter the file or reference number.',
      'err.date': 'Choose the X-ray date.',

      'form.upload.h': 'X-ray image',
      'form.upload.lock': 'Complete the patient details first to unlock the upload.',
      'drop.main': 'Drag the X-ray here, or click to choose a file',
      'drop.hint1': 'PNG or JPG — up to 15 MB.',
      'drop.hint2': 'The tool assumes a chest X-ray; any other image is forced into the three classes and the result is meaningless.',
      'drop.aria': 'Choose an X-ray image from the device',
      'preview.alt': 'Preview of the uploaded X-ray',
      'preview.change': 'Change image',
      'preview.meta': '{name} — {w}×{h} px — {mb} MB',

      'form.run.h': 'Consent and analysis',
      'form.consent': 'I understand this tool is for research and teaching guidance only, that its result is not a medical diagnosis, and that it does not replace review by a qualified physician.',
      'form.run.lock': 'Complete the details and upload the image first.',
      'form.run.btn': 'Analyse image',
      'form.run.running': 'Analysing…',
      'err.format': 'Unsupported format. Use PNG or JPG.',
      'err.size': 'The image is larger than 15 MB.',
      'err.run': 'The analysis failed: {err}',

      'result.h': 'Result',
      'result.verdictLabel': 'Most likely class',
      'result.interpTitle': 'What does this result mean?',
      'result.softmax': 'The confidence figure is the model\'s softmax output, not a calibrated probability, so it must not be read as a clinical probability.',
      'result.limitsTitle': 'Limits to read before any use',
      'result.limits.1': 'The model knows three classes only: COVID-19, Normal, Viral Pneumonia. It does not know Lung Opacity, and any such image is forced into one of the three.',
      'result.limits.2': 'It is trained on a public research dataset (COVID-19 Radiography Database) collected from different sources and hospitals; performance usually drops on images from another machine or hospital.',
      'result.limits.3': 'A chest X-ray is not a diagnostic test for COVID-19; diagnosis rests on the clinical examination and laboratory tests.',
      'result.limits.4': 'The model reads nothing but the lungs in the image, and is not usable for any other disease.',
      'result.discTitle': 'Disclaimer',
      'result.discText': 'This result is a guide only. It is not a medical diagnosis and is no substitute for the clinical examination, laboratory tests or a CT scan. A qualified physician must review it before any medical decision. The tool is a research/teaching model, not approved by any regulator.',

      'interp.0': 'The model gave its highest score to the class closest to the COVID-19 pattern in the research dataset. That does not mean infection: the result needs a physician\'s interpretation alongside the clinical examination and laboratory tests.',
      'interp.1': 'The model gave its highest score because the image is closest to the normal pattern in the dataset. That does not rule out disease: the model only reads the three patterns it was trained on.',
      'interp.2': 'The model gave its highest score to the class closest to the viral pneumonia pattern in the dataset. The result is a guide and does not identify the infection.',
      'interp.gap': 'The gap between the top two scores is {gap} percentage points',
      'interp.gapSmall': ' — a small gap, meaning the model is not decisive on this image.',
      'conf.high': 'high model confidence',
      'conf.mid': 'moderate model confidence',
      'conf.low': 'low confidence — the result is not decisive',

      'report.h': 'Report',
      'report.fname': 'File name',
      'report.fnameNote': 'The name is suggested from the patient name and X-ray date and can be edited before download. Some devices do not keep Arabic names on download; if the file arrives as "download", type a Latin name here and download again.',
      'report.dlWord': 'Download Word (.docx)',
      'report.dlPdf': 'PDF (print / save as PDF)',
      'report.pdfNote': 'The PDF button opens the print dialog: choose "Save as PDF" as the destination. The file name is suggested from the patient name and X-ray date.',

      'save.okLocal': 'The case was saved in this browser only (the database is not connected yet).',
      'save.ok': 'The case was saved to the case log.',
      'save.size': ' Stored compressed copy: {kb} KB ({px} px, quality {q}).',
      'save.needSignIn': 'Not saved: sign in from the top of the page to store this case.',
      'save.fail': 'The case could not be saved: {err}',
      'save.incomplete': 'The case data was saved but the save is incomplete: {parts}. The case shows in the log with an "incomplete save" badge and a "complete the save" button.',
      'save.part.image': 'the image copy was not saved',
      'save.part.research': 'the research record was not saved',
      'save.changed': 'The patient details changed after saving.',
      'save.updateBtn': 'Update the saved case',
      'save.updated': 'The saved case was updated.',
      'save.updateFail': 'Update failed: {err}',

      'records.h': 'Saved cases',
      'records.privacy': 'Cases are stored on Google servers under the doctor\'s account, not on the device. The image is kept as a small copy inside the record.',
      'records.authNote': 'Sign in from the top of the page to see saved cases.',
      'records.search': 'Search by name or file number…',
      'records.refresh': 'Refresh',
      'records.exportLabel': 'Export the research file:',
      'records.csv': 'CSV (Excel)',
      'records.json': 'JSON',
      'records.loading': 'Loading…',
      'records.count': '{n} saved cases',
      'records.count.one': '{n} saved case',
      'records.none': 'No saved cases yet.',
      'records.noMatch': 'No cases match the search.',
      'records.open': 'Open',
      'records.nameEmpty': 'No name',
      'records.fileShort': 'file {no}',
      'records.savedAt': 'saved {when}',
      'records.loadFail': 'The cases could not be loaded: {err}',
      'records.badge': 'incomplete save: {parts}',
      'records.badgeParts': 'missing parts',
      'records.close': 'Close',
      'records.openFail': 'The case could not be opened: {err}',
      'records.notFound': 'The case does not exist.',
      'records.incompleteTitle': 'Incomplete save.',
      'records.incompleteBody': 'The case data and result are saved, but {parts}. This record is not fit for archiving or statistics until it is complete.',
      'records.incompleteParts': 'part of the record was not saved',
      'records.completeBtn': 'Complete the save',
      'records.completeRunning': 'Retrying…',
      'records.completeDone': 'The save is complete now: case data, image copy and research record are all stored.',
      'records.completeStill': 'Still incomplete: {parts}.',
      'records.completeImageGone': 'Remaining: the image copy. It is no longer in this browser after the reload, so the case keeps only the thumbnail. Delete the case and save it again from the original image if you want the full copy.',
      'records.completeFail': 'Failed: {err}',
      'records.deleteBtn': 'Delete case',
      'records.deleteConfirm': 'Delete this case permanently?',
      'records.deleteFail': 'Delete failed: {err}',
      'records.imageSaved': 'Stored image copy: {kb} KB ({px} px, quality {q})',
      'records.imageNone': 'No stored image copy for this case.',
      'records.age': 'Age',
      'records.sex': 'Sex',
      'records.fileNo': 'File no.',
      'records.date': 'X-ray date',
      'records.doctor': 'Doctor',
      'records.complaint': 'Complaint',
      'records.savedOn': 'saved {when}',
      'records.verdictInline': 'Most likely class:',
      'records.searchTitle': 'Search the cases',

      'review.title': 'Doctor review',
      'review.note': 'This review is what builds the dashboard numbers and goes into the research file.',
      'review.verdictLabel': 'Verdict',
      'review.verdictNone': '— not reviewed yet —',
      'review.correct': 'Correct',
      'review.incorrect': 'Wrong',
      'review.unclear': 'Unclear',
      'review.classLabel': 'Correct class (if the result is wrong)',
      'review.noteLabel': 'Review note',
      'review.notePh': 'optional',
      'review.save': 'Save review',
      'review.chooseFirst': 'Choose a verdict first.',
      'review.chooseClass': 'Choose the correct class.',
      'review.saved': 'Review saved {when}',
      'review.lastReview': 'Last review: {when}',
      'review.fail': 'Save failed: {err}',

      'export.preparing': 'Preparing…',
      'export.fail': 'Export failed: {err}',

      'dash.h': 'Dashboard',
      'dash.note': 'Every figure here is computed on <strong>reviewed cases only</strong>. It is not an official accuracy figure for the model, and it improves as reviews accumulate.',
      'dash.signIn': 'Sign in to see the numbers.',
      'dash.loading': 'Calculating…',
      'dash.rows': '{n} cases in the research file',
      'dash.rows.one': '{n} case in the research file',
      'dash.none': 'No cases in the research file yet.',
      'dash.fail': 'The numbers could not be loaded: {err}',
      'dash.total': 'Total cases',
      'dash.reviewed': 'Reviewed cases',
      'dash.agreement': 'Model agreement with the doctor',
      'dash.agreementWith': 'Model agreement with the doctor ({n} decided)',
      'dash.noReviewed': 'No reviewed cases yet',
      'dash.avgConf': 'Average model confidence',
      'dash.avgConfReviewed': 'Average confidence on reviewed cases',
      'dash.perClassH': 'Model accuracy per class (by predicted class, on reviewed cases)',
      'dash.classCol': 'Class',
      'dash.reviewedCol': 'Reviewed',
      'dash.correctCol': 'Correct',
      'dash.accCol': 'Accuracy',
      'dash.matrixH': 'Confusion matrix: model × doctor',
      'dash.matrixCorner': 'Model / doctor',
      'dash.matrixNote': 'Rows: what the model predicted. Columns: what the doctor confirmed. "Unclear" is left out of the matrix.',
      'dash.monthH': 'Cases by month',
      'dash.monthAxis': 'cases per month',
      'dash.monthCount': '{n} cases ({r} reviewed)',
      'dash.monthCount.one': '{n} case ({r} reviewed)',
      'dash.noData': 'No data yet.',
      'dash.footnote': 'These figures are computed on reviewed cases only ({reviewed} of {total}). They are not an official accuracy figure for the model.',

      'about.h': 'About the tool and the model',
      'about.lead': 'A research and teaching tool built around a deep-learning model from <strong>Islam Selim</strong>\'s Kaggle project. You upload a chest X-ray; the model gives a score for each of three classes, and that is put together into a report. <strong>The result is a guide only, not a medical diagnosis.</strong>',
      'about.modelH': 'What the model is',
      'about.model.1': 'A convolutional neural network (CNN) built from scratch — no transfer learning, no pretrained backbone.',
      'about.model.2': 'Three convolution layers (32, 64, 128 filters), then a dense layer, then a three-class output.',
      'about.model.3': 'Input: a 150×150 pixel image, three channels, pixels divided by 255.',
      'about.model.4': 'Trained on the <span class="ltr" dir="ltr">COVID-19 Radiography Database</span> published on Kaggle (academic, non-commercial use).',
      'about.classesH': 'Three classes only — nothing else',
      'about.classes.1': '<span class="ltr" dir="ltr">COVID-19</span> · Normal · Viral Pneumonia.',
      'about.classes.2': 'It is not a general chest-disease detector: it does not know <span class="ltr" dir="ltr">Lung Opacity</span>, bacterial pneumonia, fractures or tumours.',
      'about.classes.3': 'Any image outside those three classes is forced into one of them, and the result is meaningless.',
      'about.numbersH': 'What the numbers mean',
      'about.numbers.1': 'Each number is a score the model spreads over the three classes; they add up to 100% and are not calibrated clinical probabilities.',
      'about.numbers.2': 'A small gap between the top two classes means the model is not decisive on that image.',
      'about.numbers.3': 'The confidence figure describes the model\'s output, not its accuracy for this patient.',
      'about.resultsH': 'Model results on the test set',
      'about.headline': 'Accuracy {acc}% · macro-F1 {f1} — on a random stratified split (80% train / 20% test) of this same dataset.',
      'about.precisionCol': 'Precision',
      'about.recallCol': 'Recall',
      'about.supportCol': 'Test images',
      'about.weakest': 'weakest',
      'about.caveat': 'These figures are not clinical validation: the split is random, so images from the same sources (sometimes the same patients) sit in both the training and the test set, which makes the accuracy higher than the model\'s performance on new images from another hospital. The figures come from metrics.json after a Kaggle run.',
      'about.limitsH': 'Limits to read before use',
      'about.limits.1': 'The dataset is a research collection gathered from different sources, hospitals and machines; performance usually drops on images from another machine or hospital.',
      'about.limits.2': 'The model is newly trained, but the dataset images come from the COVID era (2020), and the lung appearance of COVID on an X-ray overlaps with other viral infections.',
      'about.limits.3': 'A chest X-ray is not a diagnostic test for COVID-19; diagnosis rests on the clinical examination and laboratory tests.',
      'about.limits.4': 'The tool is not a medical device, is not approved by any regulator, and must not be used to make a medical decision.',
      'about.ownerH': 'Ownership and use',
      'about.ownerText': 'The model and the project are the <strong>intellectual property of Islam Selim</strong>, who may use them in his lectures and for any other purpose. This site is a research and teaching demonstration of the model: it is not a medical device, it does not diagnose, and it does not replace review by a qualified physician.',

      'foot.strong': 'A research and teaching tool — not a medical device, and it does not diagnose.',
      'foot.owner': 'The model and project are the intellectual property of Islam Selim — a research/teaching demonstration, free to use in lectures and for any other purpose.',
      'foot.model': 'Model: {model} · input 150×150 px · classes: COVID-19 / Normal / Viral Pneumonia',
      'foot.data': 'Data: COVID-19 Radiography Database (Kaggle) — academic, non-commercial use. Code: Apache-2.0.',

      'r.title': 'Chest X-ray analysis report',
      'r.sub': 'Deep-learning model result — a guide only, not a medical diagnosis',
      'r.modelLine': 'Model: a CNN from Islam Selim\'s project — three classes only: COVID-19 / Normal / Viral Pneumonia — trained on the COVID-19 Radiography Database. It is not a medical device and knows nothing outside these three classes.',
      'r.modelLineShort': 'CNN — Islam Selim\'s project · three classes: <span dir="ltr">COVID-19 / Normal / Viral Pneumonia</span> · <span dir="ltr">COVID-19 Radiography Database</span>',
      'r.trialTag': 'Trial analysis',
      'r.tag': 'Research / teaching tool',
      'r.placeholder': 'Demo build — untrained model',
      'r.placeholderCell': 'Demo build: the model is not trained yet and the numbers in this report are not a real result.',
      'r.patientH': 'Patient and examination',
      'r.name': 'Patient name',
      'r.age': 'Age',
      'r.sex': 'Sex',
      'r.fileNo': 'File no.',
      'r.date': 'X-ray date',
      'r.doctor': 'Doctor',
      'r.imageCap': 'Uploaded X-ray',
      'r.resultH': 'Model result',
      'r.topClass': 'Most likely class',
      'r.conf': 'Confidence',
      'r.probsH': 'Model probabilities',
      'r.classCol': 'Class',
      'r.probCol': 'Probability',
      'r.diffCol': 'Gap to the top',
      'r.points': '{n} points',
      'r.readH': 'Reading the result',
      'r.limitsH': 'Limits of use',
      'r.discH': 'Disclaimer',
      'r.complaintH': 'Complaint / clinical note',
      'r.signDoctor': 'Reviewing doctor\'s signature: ......................................',
      'r.signDate': 'Date: ....... / ....... / ...........',
      'r.signDoctorShort': 'Reviewing doctor\'s signature',
      'r.signDateShort': 'Date',
      'r.footModel': 'Model: {model} — intellectual property of Islam Selim · input 150×150 · generated: {when}',
      'r.wordPreparing': 'Preparing the file…',
      'r.wordFail': 'The Word file could not be created: {err}',
      'r.imageAlt': 'X-ray image',

      'cls.covid': 'COVID-19',
      'cls.normal': 'Normal',
      'cls.pneumonia': 'Viral Pneumonia',
    },
  };

  const listeners = [];
  let current = DEFAULT_LANG;

  function has(code) { return Object.prototype.hasOwnProperty.call(DICT, code); }
  function dirOf(code) {
    const l = LANGS.find((x) => x.code === code);
    return l ? l.dir : 'ltr';
  }

  function normalise(code) {
    if (!code) return null;
    const c = String(code).toLowerCase().split(/[-_]/)[0];
    return has(c) ? c : null;
  }

  /* Does the *current* language define this key? Used for optional forms
     such as plurals, where falling back to English would be wrong. */
  function hasKey(key) {
    const table = DICT[current] || {};
    return Object.prototype.hasOwnProperty.call(table, key);
  }

  function t(key, vars) {
    const table = DICT[current] || {};
    let s = table[key];
    if (s == null) s = (DICT[FALLBACK] || {})[key];
    if (s == null) return key;
    if (vars) {
      Object.keys(vars).forEach((k) => {
        s = s.split('{' + k + '}').join(String(vars[k]));
      });
    }
    return s;
  }

  function apply(root) {
    const scope = root || document;
    scope.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = t(el.getAttribute('data-i18n'));
    });
    scope.querySelectorAll('[data-i18n-html]').forEach((el) => {
      el.innerHTML = t(el.getAttribute('data-i18n-html'));
    });
    scope.querySelectorAll('[data-i18n-ph]').forEach((el) => {
      el.setAttribute('placeholder', t(el.getAttribute('data-i18n-ph')));
    });
    scope.querySelectorAll('[data-i18n-aria]').forEach((el) => {
      el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria')));
    });
    scope.querySelectorAll('[data-i18n-title]').forEach((el) => {
      el.setAttribute('title', t(el.getAttribute('data-i18n-title')));
    });

    const html = document.documentElement;
    html.setAttribute('lang', current);
    html.setAttribute('dir', dirOf(current));
    document.title = t('page.title');
    const desc = document.querySelector('meta[name="description"]');
    if (desc) desc.setAttribute('content', t('page.desc'));

    document.querySelectorAll('.lang-btn').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-lang') === current));
    });
  }

  function setLang(code, opts) {
    const next = normalise(code) || DEFAULT_LANG;
    const changed = next !== current;
    current = next;
    try { localStorage.setItem(STORE_KEY, current); } catch (e) { /* private mode */ }
    apply();
    if (changed) listeners.forEach((fn) => { try { fn(current); } catch (e) { console.error(e); } });
    if (opts && opts.silent) return current;
    return current;
  }

  function init() {
    let code = null;
    try { code = new URLSearchParams(location.search).get('lang'); } catch (e) { /* older browser */ }
    code = normalise(code);
    if (!code) {
      try { code = normalise(localStorage.getItem(STORE_KEY)); } catch (e) { /* private mode */ }
    }
    if (!code) {
      const nav = (navigator.languages && navigator.languages[0]) || navigator.language || '';
      code = normalise(nav) || DEFAULT_LANG;
    }
    current = code;
    apply();
    document.querySelectorAll('.lang-btn').forEach((b) => {
      b.addEventListener('click', () => setLang(b.getAttribute('data-lang')));
    });
  }

  window.CXRI18N = {
    LANGS,
    t,
    apply,
    init,
    setLang,
    lang: () => current,
    dir: () => dirOf(current),
    onChange: (fn) => listeners.push(fn),
    has,
    hasKey,
  };
  window.t = t;
})();

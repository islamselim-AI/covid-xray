# عرض بحث أشعة الصدر لكوفيد-19

**عرض بحثي تفاعلي: نموذج TensorFlow.js بيصنّف صور أشعة الصدر، مع تقارير وشروحات بالعربي والإنجليزي.**

Interactive research demo: a TensorFlow.js model classifies chest X-ray images, with reports and explanations in Arabic and English.

## الرابط الحي / Live site

https://islamselim-ai.github.io/covid-xray/

## شكل المجلدات / Folder structure

```
├── css/
│   ├── print.css
│   └── style.css
├── fonts/
│   ├── cairo-0.woff2
│   ├── cairo-1.woff2
│   ├── cairo-2.woff2
│   └── cairo.css
├── js/
│   ├── vendor/
│   │   ├── docx.iife.js
│   │   ├── firebase-app-compat.js
│   │   ├── firebase-auth-compat.js
│   │   ├── firebase-firestore-compat.js
│   │   └── tf.min.js
│   ├── app.js
│   ├── firebase-config.js
│   ├── i18n.js
│   ├── report.js
│   └── store.js
├── model/
│   ├── group1-shard1of9.bin
│   ├── group1-shard2of9.bin
│   ├── group1-shard3of9.bin
│   ├── group1-shard4of9.bin
│   ├── group1-shard5of9.bin
│   ├── group1-shard6of9.bin
│   ├── group1-shard7of9.bin
│   ├── group1-shard8of9.bin
│   ├── group1-shard9of9.bin
│   ├── meta.json
│   └── model.json
├── firestore.rules
└── index.html
```

## قاعدة إضافة أي ملف جديد / Where a new file goes

| النوع / Type | المكان / Folder |
|---|---|
| الصفحة الرئيسية / Main page | `index.html` في جذر المستودع — لازم يفضل في الجذر عشان GitHub Pages يفتحه |
| صفحات HTML تانية / Other HTML pages | `html/` |
| ملفات التنسيق / Stylesheets | `css/` |
| ملفات JavaScript | `js/` (مكتبات خارجية في `js/vendor/`) |
| صور / Images | `images/` |
| فيديو / Videos | `videos/` |
| ملفات PDF ومستندات / Documents | `docs/` |
| خطوط / Fonts | `fonts/` |

> كل ملف جديد لازم يتحط في مجلده، وكل رابط في الصفحات يشاور على المسار الجديد.

> Every new file goes in its folder, and every reference in the pages must point at the new path.


## ملاحظات / Notes

مجلد `model/` فيه أوزان النموذج (`.bin` و`model.json`) وسبقاه كده لأنه ملفات بيانات مش كود. `firestore.rules` في الجذر لأنه إعداد Firebase. مكتبات الطرف الثالث في `js/vendor/` زي ما هي.

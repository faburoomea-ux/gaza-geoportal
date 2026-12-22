# Gaza GeoPortal (نسخة مجانية بلا خادم)

## النشر (مرة واحدة)
1. أنشئ حساباً على github.com ثم مستودعاً عاماً (Public) باسم gaza-geoportal.
2. Add file ثم Upload files: ارفع **محتويات** هذا المجلد، ومنها مجلد data.
3. Settings ثم Pages: اختر Deploy from a branch، ثم main و / (root)، ثم Save.
4. رابط موقعك: https://USERNAME.github.io/gaza-geoportal/

## مفتاح الرفع
Settings (الحساب) ثم Developer settings ثم Personal access tokens ثم Fine-grained tokens.
اختر هذا المستودع فقط، وصلاحية Contents: Read and write، ومدة انتهاء قصيرة.
لا تشارك المفتاح ولا تضعه داخل أي ملف.

## رفع طبقة
افتح "إدارة الطبقات"، الصق المفتاح، املأ الحقول، اختر الملف، ثم "نشر الطبقة".
من QGIS: Export ثم Save Features As، الصيغة GeoJSON، والإحداثيات EPSG:4326.

**تنبيه:** كل ما تنشره علني، ويبقى في سجل المستودع حتى بعد حذفه من الموقع.

# لوما (Luma)

## النشر على Railway
1. ارفع هذا المجلد إلى مستودع GitHub، ثم في Railway: New Project ← Deploy from GitHub.
2. أضف **Volume** وثبّته على المسار `/data` (بدونه تضيع البيانات عند كل نشر).
3. في Variables أضف:
   - `DATA_DIR=/data`
   - `ADMIN_PASS=كلمة-مرور-قوية` (الافتراضي admin2026 للتجربة فقط، غيّره قبل الإطلاق)
4. من Settings ← Networking اضغط Generate Domain.

## ملاحظات
- التخزين ملف `db.json` على الـ Volume: يكفي لآلاف الحسابات، شغّل نسخة واحدة فقط من الخدمة.
- خذ نسخة احتياطية من `/data/db.json` دورياً.
- التشغيل المحلي: `npm install && npm start` ثم افتح http://localhost:3000

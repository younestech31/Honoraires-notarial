# حاسبة الموثق — تطبيق موبايل أصلي

Native Android/iOS app built with React Native and Expo SDK 58.

## النطاق
- تطبيق هاتف أصلي (ليس موقعاً ولا PWA).
- واجهة عربية RTL من شاشة واحدة.
- اختيار نوع العملية وإدخال القيمة.
- تفاصيل تعليمية اختيارية للنسب والشرائح.
- تصميم محلي دون اعتماد على خادم أو اتصال إنترنت.
- ملف التعريفة المصدر محفوظ دون تعديل.

## الحالة
الواجهة الأصلية موجودة، لكن محرك الحسابات لم يُفعّل بعد. لا تعرض النسخة الحالية أي مبالغ محسوبة، لأن قواعد الشرائح وبعض الرسوم تحتاج إلى تدقيق قبل استخدامها مهنياً.

## متطلبات التطوير
- Node.js 22.13 أو أحدث من سلسلة LTS المدعومة.
- Android Studio + Android SDK لبناء Android محلياً.
- Xcode على macOS لبناء iOS محلياً.
- EAS CLI لبناء APK/AAB عن بعد.

## الأوامر
```bash
npm install
npx expo start
npx expo run:android
npx expo-doctor
```

## بناء Android APK
```bash
npx eas-cli build --platform android --profile preview
```

الملف الناتج من ملف preview يكون APK للتثبيت المباشر. أما production فينتج Android App Bundle للنشر في Google Play.

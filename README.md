# Referal Hamyon + Telegram Mini App

## Funksiyalar
- Telegram bot va Mini App
- Birinchi marta referal havola orqali kirgan har bir yangi foydalanuvchi uchun taklif qiluvchiga 30 000 so‘m
- Hamyon balansi, takliflar statistikasi
- Pul yechish so‘rovi; kanal a’zoligi serverda tekshiriladi
- Admin Telegram orqali so‘rovni tasdiqlaydi yoki rad etadi
- Avto Test bo‘limi (namunaviy savollar; rasmiy imtihon bazasi emas)

## Render sozlash
1. GitHub'dagi ushbu repository'ni Render'ga ulang.
2. Render'da Blueprint orqali `render.yaml` ni tanlang.
3. Environment qiymatlari:
   - `BOT_TOKEN` — @BotFather bergan token
   - `BOT_USERNAME` — bot username, @ belgisiz
   - `ADMIN_ID` — Telegram raqamli ID
   - `APP_URL` — Render URL
   - `DATABASE_URL` — Render PostgreSQL Internal Database URL
4. Deploy qiling. Botni Telegram'da `/start` qiling.
5. Mini App ichidagi admin sozlamasidan majburiy kanal username'ini kiriting.
6. Botni majburiy kanalga administrator qilib qo‘ying.

## Admin buyruqlari
- `/id` — Telegram ID
- `/admin` — statistika
- `/pending` — pul yechish so‘rovlari

## Muhim
- Tokenlarni GitHub'ga joylamang. Faqat Render Environment Variables'ga kiriting.
- Botni majburiy kanalga administrator qilish shart.
- Hozircha pul avtomatik jo‘natilmaydi: admin real to‘lovni amalga oshirib, so‘rovni “to‘landi” deb belgilaydi.
- Referal mukofoti faqat yangi Telegram ID birinchi marta botga kirganda bir marta beriladi.
- 30 000 so‘mlik mukofotlar real daromad manbasi va moliyaviy zaxira bilan qoplanishi kerak.

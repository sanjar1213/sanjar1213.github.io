# Chat-bot serveri (Cloudflare Worker)

Lojuvard va Hisobchi saytlaridagi AI chat-bot shu Worker orqali ishlaydi.
GitHub Pages faqat statik fayllarni beradi va API kalitni yashira olmaydi, shuning uchun
brauzer Worker'ga yozadi, Worker esa kalitni maxfiy saqlagan holda Claude'ga so'rov yuboradi.

```
Brauzer (chat-widget.js)  →  Worker (/chat)  →  Claude API
```

## Nima kerak

- [Cloudflare](https://dash.cloudflare.com/sign-up) hisobi (bepul tarif yetadi)
- [Claude Console](https://platform.claude.com) hisobi va API kalit (pullik: har bir javob uchun pul yechiladi)
- Kompyuteringizda Node.js 20+

## O'rnatish (bir marta)

1. Bog'liqliklarni o'rnating:

   ```bash
   cd chat-worker
   npm install
   ```

2. Cloudflare'ga kiring (brauzer ochiladi):

   ```bash
   npx wrangler login
   ```

3. API kalitni maxfiy kalit sifatida qo'shing (kalitni so'raganda joylang):

   ```bash
   npx wrangler secret put ANTHROPIC_API_KEY
   ```

4. Worker'ni joylang:

   ```bash
   npx wrangler deploy
   ```

   Oxirida manzil chiqadi, masalan: `https://sanjar-chat.sizning-nomingiz.workers.dev`

5. Shu manzilga `/chat` qo'shib, repo ildizidagi `chat-widget.js` faylidagi `ENDPOINT` ga yozing:

   ```js
   const ENDPOINT = 'https://sanjar-chat.sizning-nomingiz.workers.dev/chat';
   ```

   Commit qilib push qiling. Bir-ikki daqiqadan keyin saytdagi chat ishlaydi.

## Sozlamalar

- **Botning bilimi** — `src/prompts.js`. Saytda narx, mahsulot yoki tarif o'zgarsa, shu faylni ham yangilang va `npx wrangler deploy` qiling.
- **Ruxsat berilgan saytlar** — `wrangler.toml` dagi `ALLOWED_ORIGINS`. Boshqa domenga ko'chsangiz, shu ro'yxatga qo'shing.
- **Model va uzunlik** — `src/index.js` boshidagi `MODEL`, `MAX_TOKENS`, `MAX_TURNS`.

## Lokal sinash

```bash
echo "ANTHROPIC_API_KEY=kalitingiz" > .dev.vars   # .gitignore da, commit qilinmaydi
npx wrangler dev
```

Worker `http://localhost:8787/chat` da ishlaydi. Saytni `python3 -m http.server 8000` bilan oching.
Eslatma: sahifalardagi CSP faqat `*.workers.dev` ga ulanishga ruxsat beradi, shuning uchun
lokal Worker bilan sinashda CSP qatoriga vaqtincha `http://localhost:8787` qo'shing.

## Xarajat va himoya

- Har bir javob API hisobingizdan pul yechadi. [Console](https://platform.claude.com) da oylik xarajat chegarasini (spend limit) albatta qo'ying.
- Worker faqat `ALLOWED_ORIGINS` dagi saytlardan kelgan so'rovlarni qabul qiladi, xabar uzunligi va tarixini cheklaydi,
  bitta IP dan daqiqasiga 20 tadan ortiq so'rovni rad etadi. Bu oddiy suiiste'mollarni to'xtatadi, lekin to'liq himoya emas
  (Origin sarlavhasini soxtalashtirish mumkin). Kuchliroq cheklov kerak bo'lsa, Cloudflare'dagi Rate Limiting yoki Turnstile'dan foydalaning.
- Model so'rovni rad etsa, server avtomatik boshqa modelda qayta urinadi (`fallbacks: "default"`).

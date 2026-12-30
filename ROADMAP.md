# DAVID V1 — Roadmap / Agent Guide / Architecture Map

> **قاعدة مهمة:** أي Agent مستقبلي (Replit / Claude / ChatGPT / Copilot) يجب أن يقرأ هذا الملف أولاً، ثم يقرأ `config.json` و`src/engine/handlerEvents.js` و`src/engine/loader.js` قبل تعديل أي شيء.

## 1. هوية المشروع

- الاسم: **DAVID V1**
- المطور: **DJAMEL**
- النوع: Facebook Messenger Group Chat Bot
- اللغة: العربية أساساً
- Prefix: `/`
- Node: **20.x**
- التشغيل: `node index.js`
- المحرك: `David.js`
- Dashboard: `src/dashboard/`
- Commands: `src/commands/`
- Engine: `src/engine/`
- Protection: `src/protection/`
- Utilities: `src/utils/`
- Persistent data: `database/data/` و`data/`

## 2. أهم قاعدة في المشروع

**لا تعِد بناء DAVID من الصفر. لا تحذف ميزة تعمل لمجرد أن هناك طريقة أخرى لكتابتها.**

قبل تعديل أي أمر:
1. اقرأ الملف بالكامل.
2. اقرأ `handlerEvents.js` لمعرفة دورة الرسائل والصلاحيات.
3. اقرأ `loader.js` لمعرفة Module API.
4. اقرأ الملفات التي يعتمد عليها الأمر.
5. عدّل أقل عدد ممكن من الملفات.
6. شغّل `node --check` على كل ملف JS معدل.
7. لا تكسر Dashboard أو Railway أو Android/Termux integration.

## 3. خريطة التشغيل

```text
index.js
  └─ watchdog / launcher
      └─ David.js
          ├─ config.json
          ├─ account.txt                  ← سرّي، لا ترفعه إلى GitHub
          ├─ Djamel-fca/
          ├─ src/engine/core.js           ← Globals
          ├─ src/engine/loader.js         ← تحميل الأوامر
          ├─ src/engine/handlerEvents.js  ← قلب الرسائل والصلاحيات
          ├─ src/commands/*.js             ← الأوامر
          ├─ src/protection/*.js           ← الحماية والاتصال
          ├─ src/utils/chatMemory.js       ← ذاكرة الدردشة
          ├─ src/utils/cmdControl.js       ← قفل أوامر حسب الغروب
          └─ src/dashboard/server.js       ← لوحة التحكم
```

## 4. دورة الرسالة

```text
Facebook Event
   ↓
handlerEvents.js
   ↓
Duplicate Guard
   ↓
Dashboard stats
   ↓
Chat Memory (رسائل غير الأوامر)
   ↓
onEvent hooks
   ↓
onChat hooks
   │      ├─ rank → XP
   │      └─ ai   → Smart/Always chat
   ↓
Prefix parser
   ↓
Command lookup + aliases
   ↓
Permission check
   ↓
Flood/Spam protection
   ↓
Thread command control
   ↓
onStart()
```

## 5. نظام الصلاحيات

- `role: 0` = مستخدم عادي.
- `role: 1` = Admin Lv1.
- `role: 2` = Admin.
- `role: 3` = Owner / Super Admin.

المستوى الفعلي يأتي من:
- `config.json`
- `database/data/adminLevels.json`
- `handlerEvents.js`

### `/lock`

```text
/lock on
/lock off
/lock status
```

- `on`: أوامر `role: 0` للأدمن فقط.
- `off`: أوامر `role: 0` للعامة.
- `role: 1/2/3` تبقى محمية حسب المستوى.
- أوامر مثل `angel`, `divel`, `nm`, `nick`, `kick`, `addadmin`, `addlock`, `ban`, `warn`, `badwords`, `lock`, `chatmode`, `memory` تبقى إدارية.

**مهم:** `/lock off` لا يعني فتح أوامر الإدارة الحساسة.

## 6. DAVID AI — النظام الجديد

الملفات الأساسية:

```text
src/commands/ai.js
src/commands/chatmode.js
src/commands/memory.js
src/utils/chatMemory.js
```

### 6.1 ذاكرة المجموعة

`chatMemory.js` يحفظ:
- آخر الرسائل في الغروب.
- أسماء المستخدمين عندما تتوفر.
- معرف المستخدم.
- آخر ظهور.
- وضع الدردشة.

الحدود:
- تقريباً 80 رسالة لكل غروب.
- حتى 150 مستخدم معروف لكل غروب.
- تنظيف الغروبات القديمة تلقائياً.
- حفظ JSON بشكل مؤجل وatomic لتقليل ضغط Railway.

الملف:

```text
database/data/chatMemory.json
```

### 6.2 فهم الأشخاص

عند استخدام AI، DAVID يحاول قراءة `getThreadInfo()` وحفظ أسماء أعضاء الغروب في الذاكرة.

لذلك إذا قال شخص:

```text
اسمي أحمد
```

ثم سأل شخص آخر:

```text
DAVID ماذا تعرف عن أحمد؟
```

يستطيع النظام استخدام سجل الرسائل والأسماء الموجودة في الذاكرة، لكن يجب ألا يخترع معلومة غير موجودة.

### 6.3 طرق التفاعل

#### `/ai`

```text
/ai ما هو JavaScript؟
```

#### مناداة DAVID

```text
DAVID كيف حالك؟
```

#### الرد على رسالة DAVID

يمكن الرد مباشرة على رسالة DAVID وسيعتبرها رسالة موجهة إليه.

### 6.4 Chat Mode

```text
/chatmode smart
/chatmode always
/chatmode off
/chatmode status
```

- `smart`: الوضع الافتراضي. DAVID يرد عند مناداته أو الرد عليه.
- `always`: مشاركة تلقائية مع cooldown حتى لا يتحول الغروب إلى Spam.
- `off`: إيقاف الرد التلقائي.

`chatmode` إداري.

### 6.5 مزودو AI

الأولوية في `auto`:

```text
Anthropic (إذا API key موجود)
       ↓
OpenAI-compatible (إذا API key موجود)
       ↓
YouAI fallback
```

الاختيار اليدوي:

```text
AI_PROVIDER=anthropic
AI_PROVIDER=openai
AI_PROVIDER=youai
AI_PROVIDER=auto
```

**لا تضع أي API key في `config.json` أو GitHub.** استخدم Railway Variables.

الملف `.env.example` يوضح جميع المتغيرات.

## 7. Memory Commands

```text
/memory stats
/memory clear
```

- `stats`: إحصائيات الذاكرة.
- `clear`: مسح ذاكرة الغروب الحالي.

إدارية لتجنب مسح الذاكرة بالخطأ من العامة.

## 8. Economy

الملف:

```text
src/commands/economy.js
database/data/economy.json
```

الأوامر:

```text
/balance
/daily
/bet 100
/slot 100
/pay @user 100
/top
```

العملة افتراضية داخل البوت فقط، وليست أموالاً حقيقية.

يجب الحفاظ على:
- cooldowns.
- atomic save.
- منع الرصيد السالب.
- منع التحويل للنفس.
- منع المبلغ الأكبر من الرصيد.

## 9. Media

### Song

```text
/song اسم الأغنية
```

المكونات:
- `yt-search`
- `@distube/ytdl-core`
- `ffmpeg-static`
- `axios`

`ffmpeg-static` هو المسار المفضل في Railway بدل الاعتماد على binary خارجي في PATH.

### Video

```text
/video رابط أو بحث
```

يستخدم YouTube search + Cobalt-compatible API/fallback.

### TikTok

```text
/tiktok رابط
```

يعتمد على API خارجي قابل للتغيير من `config.json` / Environment Variable حسب الأمر.

### Pinterest

```text
/pinterest بحث
```

يحافظ على وظيفة البحث الحالية مع تنظيف الملفات المؤقتة.

## 10. Uptime GIF

```text
/uptime
```

يعتمد على:
- `sharp`
- `gif-encoder`

ولا يحتاج ImageMagick أو FFmpeg للنظام لهذا الأمر.

الهدف: Dashboard متحرك أسود/أزرق/أبيض بأسلوب DAVID V1.

`gif-encoder` يقبل RGBA frames مباشرة، لذلك لا يجب إضافة `canvas` إلا إذا كان هناك سبب واضح.

## 11. Railway

الملفات المهمة:

```text
railway.json
railway.toml
nixpacks.toml
Procfile
.nvmrc
```

Node: 20.x

Start:

```bash
node index.js
```

Install:

```bash
npm install --legacy-peer-deps --no-audit --no-fund
```

Dashboard يستخدم `process.env.PORT`.

لا تعتمد على برامج موجودة فقط على جهاز المطور.

## 12. Dashboard

المجلد:

```text
src/dashboard/
```

**لا تعِد كتابة `index.html` بالكامل.**

حافظ على:
- Drawer.
- Messenger chat.
- Socket.IO.
- Bot controls.
- Logs.
- Railway support.
- Android/Termux integration.

إذا وجدت bug في التنقل أو swipe، أصلحه موضعياً.

## 13. Protection

الحماية الحالية تشمل:
- duplicate guard.
- inbound rate limit.
- spam/flood limits.
- outgoing throttle.
- human typing.
- MQTT health check.
- keep alive.
- session refresh.

لا تستخدم هذه الأنظمة لإخفاء سلوك ضار أو للتحايل على سياسات منصة خارجية. الهدف هنا الاستقرار وتقليل الأعطال والتكرار.

## 14. مستقبل AI

عند تطوير AI لاحقاً، اتبع هذا التسلسل:

```text
Message
  ↓
Intent / addressed-to-DAVID
  ↓
Group memory retrieval
  ↓
Member/name retrieval
  ↓
Recent conversation
  ↓
AI provider
  ↓
Short natural answer
  ↓
Store response in memory
```

التطويرات المستقبلية المقترحة:

### Phase A — Stability
- منع crash من أي أمر.
- graceful shutdown.
- reconnect backoff.
- تنظيف الملفات المؤقتة.

### Phase B — Memory 2.0
- استخراج facts صريحة مثل الاسم والهوايات عندما يذكرها المستخدم بوضوح.
- تلخيص المحادثات القديمة بدلاً من تخزين كل شيء.
- TTL للحقائق.
- `/memory user @user`.

### Phase C — AI Providers
- Anthropic.
- OpenAI-compatible.
- fallback API.
- قياس زمن الاستجابة.
- circuit breaker عند فشل API.

### Phase D — Group Intelligence
- فهم موضوع المحادثة الحالي.
- تذكر قرارات المجموعة.
- تمييز المستخدمين دون اختلاق معلومات.
- منع تكرار نفس الإجابة.

### Phase E — Dashboard
- صفحة AI Memory.
- إحصائيات AI.
- اختيار provider.
- مراقبة API latency/errors.
- زر لمسح ذاكرة غروب محدد.

## 15. قواعد Environment Variables

أهم المتغيرات:

```text
AI_PROVIDER
ANTHROPIC_API_KEY
ANTHROPIC_MODEL
OPENAI_API_KEY
OPENAI_MODEL
OPENAI_BASE_URL
YOUAI_URL
AI_HISTORY
AI_MAX_TOKENS
AI_TIMEOUT_MS
AI_ALWAYS_COOLDOWN_MS
```

الأسرار يجب أن تبقى في Railway Variables.

## 16. Checklist قبل Release

- [ ] `npm install` ناجح.
- [ ] `node --check` لكل JS معدل.
- [ ] Dashboard يعمل.
- [ ] `/help` يعمل.
- [ ] `/uptime` يرسل GIF.
- [ ] `/lock off` يفتح role 0 للعامة.
- [ ] `/lock on` يعيد القفل.
- [ ] `angel/divel/nm/nick` تبقى محمية.
- [ ] `/ai` يعمل.
- [ ] مناداة DAVID تعمل.
- [ ] الرد على رسالة DAVID يعمل.
- [ ] `/chatmode` يعمل.
- [ ] ذاكرة المجموعة تحفظ وتُقص تلقائياً.
- [ ] `/memory clear` يعمل للأدمن.
- [ ] `/song` يجد FFmpeg عبر `ffmpeg-static`.
- [ ] `/video` و`/tiktok` ينظفان الملفات المؤقتة.
- [ ] لا توجد tokens/cookies/API keys في Git.

## 17. فلسفة DAVID V1

**DAVID = سريع + طبيعي + مفيد + جميل + مستقر + قابل للصيانة.**

الإضافات الجديدة يجب أن تحسن تجربة الغروب، لا أن تزيد التعقيد بلا حاجة.

## v2.3.0 maintenance notes
- `/lock on` is now a silent lock for non-admin command attempts and blocks chat hooks from answering those attempts.
- Owner protection is explicit and auditable through `OWNER_ID`; it does not use anti-agent or hidden persistence behavior.
- Removed the obsolete default `co.wuk.sh` media endpoint. Media fallback is now opt-in through `COBALT_API_URL`.
- `/uptime` GIF rendering now explicitly produces RGBA frames and fixes the footer interpolation bug.
- `/imagegen` validates that providers actually returned an image before sending it.
- AI fallback no longer calls an undocumented free endpoint unless `YOUAI_URL` is explicitly configured.


## v2.3.0 maintenance notes
- `/lock on` is now a silent lock for non-admin command attempts and blocks chat hooks from answering those attempts.
- Owner protection is explicit and auditable through `OWNER_ID`; it does not use anti-agent or hidden persistence behavior.
- Removed the obsolete default `co.wuk.sh` media endpoint. Media fallback is now opt-in through `COBALT_API_URL`.
- `/uptime` GIF rendering now explicitly produces RGBA frames and fixes the footer interpolation bug.
- `/imagegen` validates that providers actually returned an image before sending it.
- AI fallback no longer calls an undocumented free endpoint unless `YOUAI_URL` is explicitly configured.

## v2.4 Media + Dashboard hardening

- Unified media engine: `src/utils/mediaDownloader.js`.
- Railway uses Docker + Node 20 + Python 3 + FFmpeg + yt-dlp.
- `/song` supports YouTube/YouTube Music and public SoundCloud downloads; Spotify links are resolved to track metadata and then searched on YouTube. Direct Spotify audio extraction is intentionally not claimed because Spotify does not expose track audio through this metadata flow.
- `/video` uses the same yt-dlp engine and supports public sites handled by yt-dlp.
- `/tiktok` tries yt-dlp for direct URLs and keeps the configurable TikWM fallback for search.
- Dashboard AI has bounded concurrency and hard request timeouts so a stuck provider cannot keep the UI spinner forever.
- Claude.ai web/free subscriptions are not used as API credentials. Claude API access requires Anthropic API credentials; the dashboard labels providers accurately.
- Dashboard file browser now scans deeper, includes Android/config source types, and provides client-side file search.
- Secrets remain in Railway Variables and are never written into the repository.

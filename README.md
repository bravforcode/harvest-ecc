<div align="center">

# 🌾 Harvest Trend · รู้ทันราคา

**เครื่องมือตรวจราคาพืชผลหน้าสวน 77 จังหวัด · 25 พืชหลัก**
**แนะนำจังหวะเก็บเกี่ยว/ขาย ใน 2 แตะ — ใช้ได้แม้ไม่มีเน็ต**

[![Deployed on Vercel](https://img.shields.io/badge/deployed%20on-Vercel-000000?logo=vercel&logoColor=white)](https://harvest-ecc.vercel.app)
[![PWA](https://img.shields.io/badge/PWA-ready-2C4A24?logo=pwa&logoColor=white)](https://harvest-ecc.vercel.app)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite 8](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev)
[![Tailwind CSS 4](https://img.shields.io/badge/Tailwind-4-38BDF8?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![LINE OA](https://img.shields.io/badge/LINE%20OA-integrated-06C755?logo=line&logoColor=white)](https://line.me)
[![Supabase](https://img.shields.io/badge/Supabase-sync-3ECF8E?logo=supabase&logoColor=white)](https://supabase.com)
[![Tests](https://img.shields.io/badge/tests-630%20checks-4CAF50)](https://github.com/bravforcode/harvest-ecc/actions)

<img src="public/og-image.png" alt="Harvest Trend — รู้ทันราคา" width="640">

**EEC-SDG Hackathon & Pitching 2026 · Track 5 Smart Agriculture & Food Security**

</div>

---

## ✨ คุณสมบัติ (Features)

| | |
|---|---|
| 🗺️ **77 จังหวัด · 25 พืชหลัก** | ทุเรียน ยางพารา มันสำปะหลัง ข้าว ข้าวโพด อ้อย ปาล์ม เงาะ มังคุด ลำไย หมู ไข่ไก่ ไก่เนื้อ โคเนื้อ กุ้ง ปลานิล นมดิบ กาแฟ มะพร้าว สับปะรด หอมหัวใหญ่ หอมแดง กระเทียม มะม่วง กล้วย |
| ⚡ **2 แตะ ได้คำตอบ** | เลือกจังหวัด → เลือกพืช → อ่านคำแนะนำจังหวะขาย พร้อมเหตุผล ภาษาชาวบ้าน ไม่ต้องมีความรู้เฉพาะทาง |
| 🧠 **ระบบตัดสินใจ 4 สัญญาณ** | ราคา (40%) + อุปทานตามฤดูกาล (25%) + จังหวะเก็บเกี่ยว (20%) + สภาพอากาศ (15%) → ระดับคำแนะนำ 3 ระดับ พร้อมความมั่นใจ |
| 📱 **PWA ใช้ได้ offline** | Service worker แบบ network-first, manifest, ติดตั้งลงหน้าจอได้ ใช้ในแอป LINE/Facebook ได้ |
| 📈 **กราฟราคา 26 สัปดาห์** | ดูแนวโน้มย้อนหลัง + คาดการณ์ 4 สัปดาห์ข้างหน้า |
| 🔔 **แจ้งเตือน Web Push** | ตั้งเกณฑ์ราคาเป้าหมาย ระบบเตือนเมื่อราคาถึงจุดที่ต้องการ (VAPID, cron รายวัน) |
| 💬 **LINE OA Bot** | พิมพ์ถาม เช่น "ราคา ระยอง ทุเรียน" ได้คำตอบทันที + ล็อกอินด้วย LINE เพื่อซิงก์รายการเฝ้าระวัง |
| 📍 **แผนที่ราคา** | Heatmap ราคารายจังหวัด + ดูราคาใกล้เคียง |
| 🧮 **เครื่องคำนวณต้นทุน** | คำนวณต้นทุน/กำไร ช่วยตัดสินใจขาย |
| 📝 **รายงานราคาจากเกษตรกร** | เกษตรกรแชร์ราคาหน้าสวนจริง (ซิงก์ Supabase, ไม่เก็บ GPS) |
| 🌦️ **สภาพอากาศจริงจาก TMD** | ดึงสถานีกรมอุตุนิยมวิทยารายจังหวัดแบบเรียลไทม์ (81 จังหวัด 1 request, cache 30 นาที) — ป้อนสัญญาณ Weather 15% |
| 🌾 **ราคาหน้าสวน 2 แหล่งรัฐ** | ธปท. (BOT) + สมาคมผู้ค้าสินค้าเกษตร (NABC) รายสัปดาห์ ผ่าน `/api/nabc` — ข้อมูลรัฐ เชื่อถือได้ |
| 🌐 **ไทย / อังกฤษ** | สลับภาษาได้ + ปรับขนาดตัวอักษร A− / A+ |
| ♿ **เข้าถึงได้ทุกคน** | Skip-link, focus-visible, aria-live, prefers-reduced-motion, คอนทราสต์ ≥ 4.5:1 |

---

## 🎯 วิธีใช้งาน (How It Works)

```
① เลือกจังหวัด          → ② เลือกพืช          → ③ อ่านคำแนะนำ
   ค้นหา / 6 ภาค / GPS     เน้นพื้นที่ผลิตหลัก      ระดับคำแนะนำ + เหตุผล + ความมั่นใจ
```

**ระดับคำแนะนำ 3 ระดับ:**
- 🟢 **ขายได้เลย** — ราคาดี จังหวะเหมาะสม
- 🟡 **รอได้** — ราคามีแนวโน้มดีขึ้น รออีกนิด
- 🔴 **รีบขาย** — ราคากำลังลง เก็บเกี่ยวแล้วขายทันที

ทุกคำแนะนำมาพร้อม **เหตุผล** จากสัญญาณทั้ง 4 และป้ายแหล่งข้อมูล — **ซื่อสัตย์ต่อข้อมูล**: ข้อมูลจำลองติดป้ายชัดเจน ข้อมูลจริงจากแหล่งรัฐติดป้ายแหล่งที่มา

---

## 🧠 ระบบตัดสินใจ (Verdict Engine)

| สัญญาณ | น้ำหนัก | แหล่งข้อมูล |
|---|---|---|
| 📈 ราคา (Price momentum) | 40% | ราคาหน้าสวนจริงจาก ธปท. (BOT) ผ่าน `/api` |
| 🌾 อุปทานตามฤดูกาล (Seasonal supply) | 25% | ปฏิทินฤดูกาลผลิต 25 พืช |
| ⏰ จังหวะเก็บเกี่ยว (Harvest timing) | 20% | ระยะเวลาเก็บเกี่ยวต่อจังหวัด |
| 🌦️ สภาพอากาศ (Weather) | 15% | สถานี TMD รายจังหวัดแบบเรียลไทม์ (ผ่าน `/api/weather`) |

> ระบบเป็น **deterministic engine** — โค้ดล้วน ไม่มี AI มั่ว ตรวจสอบได้ทุกขั้นตอน

---

## 🛠️ เทคโนโลยี (Tech Stack)

| ชั้น | เทคโนโลยี |
|---|---|
| **Frontend** | React 19 · TypeScript · Vite 8 · Tailwind CSS 4 · React Router 7 · Leaflet (แผนที่) · Motion |
| **PWA** | vite-plugin-pwa · Workbox · Service Worker (network-first) |
| **Backend** | Vercel Serverless Functions (Node.js) |
| **Database** | Supabase (PostgreSQL + RLS) — ซิงก์ watchlist + รายงานสาธารณะ |
| **LINE** | Messaging API (webhook + flex reply) · LINE Login · Rich Menu |
| **Push** | Web Push API + VAPID · Vercel Cron รายวัน |
| **Fonts** | Sarabun + Noto Sans Thai |

---

## 📁 โครงสร้างโปรเจกต์ (Project Structure)

```
harvest-ecc/
├── src/                    # React app (mobile-first PWA)
│   ├── pages/              # Home · Chart · Map · Cost · Watch · Report · About · LINE
│   ├── components/         # VerdictCard · PriceChart · SeasonCalendar · PushToggle …
│   ├── lib/                # engine.ts (ระบบตัดสินใจ) · data.ts (77 จว. 25 พืช) · i18n · supabase
│   └── sw.ts               # Service Worker
├── api/                    # Vercel Serverless Functions
│   ├── prices.js           # ราคาจริงจาก BOT (ธปท.) + data.go.th
│   ├── weather.js          # TMD weather proxy (81 จังหวัด, cache 30 นาที)
│   ├── nabc.js             # ราคาหน้าสวนรายสัปดาห์จาก NABC
│   ├── line-webhook.js     # LINE OA Bot (flex reply, signature timing-safe)
│   ├── line-login.js       # LINE Login
│   ├── push.js             # Web Push (VAPID)
│   ├── push-check.js       # Cron รายวัน ตรวจเกณฑ์ราคา
│   ├── watch-sync.js       # ซิงก์ watchlist กับ Supabase
│   └── _sentry.js          # Sentry error monitoring (server)
├── supabase/               # schema + migrations
├── scripts/                # gen-vapid · set-rich-menu · fetch-costs
├── tests/                  # 630 checks (9 ชุดเทส — ดูตาราง Testing)
├── docs/                   # SUPABASE-SETUP · LINE-LOGIN-SETUP · PUSH-SETUP
└── public/                 # icons · og-image · sitemap · robots
```

---

## 🚀 เริ่มต้นใช้งาน (Getting Started)

**ความต้องการ:** Node.js ≥ 18

```bash
# ติดตั้ง dependencies
npm install

# รัน dev server
npm run dev

# build สำหรับ production
npm run build

# รันเทส (630 checks)
npm test
```

---

## 🔐 ตัวแปรสภาพแวดล้อม (Environment Variables)

สร้าง `.env` (คัดลอกจาก `.env.example` แล้วใส่ค่าจริง — ดูตารางด้านล่าง):

| ตัวแปร | ใช้ที่ | จำเป็น? |
|---|---|---|
| `VITE_SUPABASE_URL` | Client — ซิงก์ watchlist/รายงาน | ไม่ (local-first) |
| `VITE_SUPABASE_ANON_KEY` | Client | ไม่ |
| `VITE_VAPID_PUBLIC_KEY` | Client — ปุ่มเปิด/ปิดแจ้งเตือน | ไม่ |
| `SUPABASE_URL` | Serverless API | ไม่ |
| `SUPABASE_SERVICE_ROLE_KEY` | Serverless API (ห้ามใส่ฝั่ง client!) | ไม่ |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | `api/push.js` | ไม่ |
| `LINE_CHANNEL_SECRET` | `api/line-webhook.js` | ไม่ |
| `LINE_CHANNEL_ACCESS_TOKEN` | `api/line-webhook.js` | ไม่ |
| `LINE_LOGIN_CLIENT_ID` / `LINE_LOGIN_CLIENT_SECRET` | `api/line-login.js` | ไม่ |
| `TMD_KEY` | `api/weather.js` — สภาพอากาศจริงจากกรมอุตุนิยมวิทยา | ไม่ (ค่า demo ใช้ได้) |
| `SENTRY_DSN` / `VITE_SENTRY_DSN` | Sentry error monitoring (server + client) | ไม่ |

> 🔒 **หลักความปลอดภัย:** `SERVICE_ROLE_KEY` และ `VAPID_PRIVATE_KEY` ต้องอยู่ฝั่ง server เท่านั้น — RLS ของ Supabase คือแนวป้องกันหลัก (policy `authenticated` เท่านั้น, บังคับ FORCE RLS) · LINE webhook signature ตรวจแบบ **timing-safe** (`crypto.timingSafeEqual`) · Vercel WAF rate-limit (ตั้งใน Dashboard) · error ทั้งหมดส่งเข้า **Sentry** เมื่อตั้ง DSN

---

## ☁️ Deploy บน Vercel

```bash
vercel deploy --prod
```

- ตั้ง env vars ผ่าน `vercel env add <NAME> production`
- Cron รายวัน (`/api/push-check`) ตั้งอัตโนมัติผ่าน `vercel.json`
- ตัวอย่างจริง: **https://harvest-ecc.vercel.app**

---

## 🤖 LINE OA Integration

| ความสามารถ | รายละเอียด |
|---|---|
| 💬 **Bot ตอบคำถาม** | "ราคา ระยอง ทุเรียน" → flex reply พร้อมคำแนะนำ |
| 👋 **ข้อความต้อนรับ** | เมื่อมีคน join กลุ่ม |
| 🔑 **LINE Login** | ล็อกอินเพื่อซิงก์ watchlist ข้ามเครื่อง |
| 🎛️ **Rich Menu** | สคริปต์ `scripts/set-rich-menu.mjs` |

คู่มือ: [`docs/LINE-LOGIN-SETUP.md`](docs/LINE-LOGIN-SETUP.md)

---

## 🔔 Web Push Notifications

1. สร้างคู่คีย์ VAPID: `node scripts/gen-vapid.mjs`
2. ตั้ง env: `VITE_VAPID_PUBLIC_KEY` (build-time) + `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY` (runtime)
3. ผู้ใช้ตั้งเกณฑ์ราคาเป้าหมาย → cron รายวัน (`/api/push-check`) ตรวจ → ส่ง push เมื่อถึงเกณฑ์

คู่มือ: [`docs/PUSH-SETUP.md`](docs/PUSH-SETUP.md)

---

## 🗄️ Supabase

- **Watchlist sync** — ผูกกับ LINE Login `sub` (local-first: ทำงานได้แม้ไม่มี Supabase)
- **รายงานราคาเกษตรกร** — สาธารณะ เก็บที่ Singapore ไม่เก็บ GPS
- Migration: `supabase/migrations/` + `supabase/schema.sql`

คู่มือ: [`docs/SUPABASE-SETUP.md`](docs/SUPABASE-SETUP.md)

---

## 📡 API Endpoints

| Endpoint | หน้าที่ |
|---|---|
| `GET /api/prices?province=&crop=` | ราคาหน้าสวนจริงจาก BOT (ธปท.) + ข้อมูลจำลองที่ติดป้ายชัดเจน |
| `GET /api/weather?province=` | สภาพอากาศจริงจาก TMD (81 จังหวัด, cache 30 นาที) |
| `GET /api/nabc?crop=` | ราคาหน้าสวนรายสัปดาห์จาก NABC (สมาคมผู้ค้าสินค้าเกษตร) |
| `POST /api/line-webhook` | LINE OA webhook — ตอบคำถามราคาแบบ flex |
| `GET /api/line-login` | LINE Login OAuth flow |
| `POST /api/push` | ส่ง Web Push notification |
| `GET /api/push-check` | Cron รายวัน — ตรวจเกณฑ์ราคาและส่ง push |
| `POST /api/watch-sync` | ซิงก์ watchlist กับ Supabase |

---

## 🧪 การทดสอบ (Testing)

```bash
npm test
```

> 🤖 **CI (GitHub Actions):** ทุก push/PR รัน `npm ci` → `npm test` → `tsc --noEmit` → `npm run build` อัตโนมัติ (`.github/workflows/ci.yml`)

| ชุดเทส | จำนวน | ครอบคลุม |
|---|---|---|
| `tests/prices.test.js` | 35 checks | API ราคา · schema · ความปลอดภัย |
| `tests/nabc.test.js` | 16 checks | NABC farmgate · cache · fallback |
| `tests/weather.test.js` | 14 checks | TMD proxy · unit normalization · cache |
| `tests/line-bot.test.js` | 36 tests | LINE webhook · flex reply · signature timing-safe |
| `tests/ui-contract.test.js` | 424 checks | 77 จังหวัด · 25 พืช · engine · UI contract · Sentry wiring |
| `tests/rls.test.js` | 12 checks | RLS hardening contract (migrations) |
| `tests/ckan-mirror.test.mjs` | 13 checks | CKAN mirror · probe script |
| `tests/watch-sync.test.js` | 14 checks | watchlist sync contract |
| `tests/push.test.js` | 66 checks | Web Push · VAPID · outbox · background sync |

---

## 📊 แหล่งข้อมูล (Data Sources)

- **ราคาหน้าสวนจริง:** ตาราง ธปท. (BOT) ผ่าน `/api` — อัปเดตอัตโนมัติ
- **ราคาหน้าสวนรายสัปดาห์:** สมาคมผู้ค้าสินค้าเกษตรแห่งประเทศไทย (NABC) ผ่าน `/api/nabc` — ราคากลางรายพืช (9/25 พืชไม่มีในรายงาน NABC — ระบบจะข้ามไปอย่างสุจริต)
- **สภาพอากาศจริง:** สถานีกรมอุตุนิยมวิทยา (TMD) ผ่าน `/api/weather` — 81 จังหวัด 1 request, cache 30 นาที (proxy ฝั่ง server เพื่อหลบ CORS + key ไม่หลุด client)
- **data.go.th (CKAN):** ถูกบล็อกจาก IP datacenter ของ Vercel — มี retry + UA rotation (ดู `api/prices.js`)
- **ข้อมูลจำลอง:** ติดป้าย "ข้อมูลจำลอง" เสมอ — **ความซื่อสัตย์ต่อข้อมูลคือข้อกำหนดของผลิตภัณฑ์**
- **ข่าว/บริบท:** doae.go.th · thairath.co.th · thaipbs.or.th · prachachat

> ⚠️ เครื่องมือนี้ให้ข้อมูลเพื่อการตัดสินใจ **ไม่ใช่คำแนะนำทางการเงิน**

---

## ♿ การเข้าถึง (Accessibility & Inclusion)

- ไทย + อังกฤษ · ปรับขนาดตัวอักษร (A− / A+) · skip-link
- focus-visible rings · `aria-live` เมื่อ verdict เปลี่ยน · `prefers-reduced-motion`
- คอนทราสต์ moss/gold บน cream ≥ 4.5:1 · ปุ่มแตะ ≥ 44px · SVG icon (ไม่ใช้อีโมจิแทน)

---

## 🏆 Hackathon

**EEC-SDG Hackathon & Pitching 2026 · Track 5 Smart Agriculture & Food Security**

สอดคล้องกับ SDGs: **1** (ขจัดความยากจน) · **2** (ขจัดความหิวโหย) · **8** (งานที่มีคุณค่า) · **12** (การบริโภคที่ยั่งยืน)

---

## 📄 License

ยังไม่ได้กำหนดสัญญาอนุญาต (No license yet) — สงวนลิขสิทธิ์ ขออนุญาตใช้เพื่อการศึกษา/สาธิต

---

<div align="center">

**Harvest Trend · รู้ทันราคา** — *"รู้ก่อนขาย"*

🌾 ตรวจราคา → รู้จังหวะ → ขายได้ราคาดี

</div>
# คู่มือระบบหลังบ้าน (Next.js)

เว็บเอกสารการใช้งานระบบหลังบ้าน หน้าตาเดียวกับระบบจริง (สี/ฟอนต์/layout จาก design tokens)

## เริ่มใช้งาน

```bash
npm install
npm run dev     # http://localhost:3000
npm run build   # build สำหรับ deploy
```

## Tutorial (driver.js + ภาพหน้าจอจากระบบจริง)

```bash
npx playwright install chromium   # ครั้งแรกครั้งเดียว
npm run tour:login                 # เปิดเบราว์เซอร์ → ล็อกอินเอง → กด Enter (เก็บ session ใน .auth/)
npm run tour:capture               # ถ่ายทุก tour ธีมมืด
npm run tour:capture:light         # ถ่ายธีมสว่าง
npm run tour:capture -- --only=create-user --headed   # ถ่ายบาง tour และดูขณะรัน
```

- นิยาม tour อยู่ใน `tours/index.ts` (หาปุ่ม/ช่องจาก role, ข้อความ, label — ไม่ผูกกับ class)
- ผลลัพธ์: `public/tours/<id>/<theme>/01.png …` + `manifest.json`
- ในหน้า .mdx ใส่ `<Tour id="create-user" />` (สไลด์) หรือ `<Tour id="create-user" mode="list" />` (เรียงทุกขั้น เหมาะกับพิมพ์/PDF) — สลับธีมตามธีมของเว็บคู่มือ
- **ความปลอดภัย:** tour ไม่กดปุ่มยืนยันสุดท้าย และ capture บล็อก POST/PUT/PATCH/DELETE ไปที่ `/api/*` ทั้งหมด จึงไม่สร้าง/แก้ข้อมูลในระบบ
- ถ้า tour ไหนหา element ไม่เจอ จะได้ภาพ `public/tours/<id>-ERROR.png` ไว้ดูว่าหน้าจอค้างที่ไหน
- ต้องการถ่ายจากระบบอื่น (เช่น staging): `TOUR_BASE_URL=https://... npm run tour:capture`

## โครงสร้าง

```
app/
  globals.css          ← design tokens (light/dark) + สไตล์บทความ
  layout.tsx           ← ฟอนต์ + AppShell (sidebar + topbar)
  page.mdx             ← หน้าแรกคู่มือ
  docs/<เมนู>/page.mdx  ← 1 หน้าต่อ 1 เมนูในระบบ (29 หน้า)
components/
  nav.ts               ← เมนูซ้าย (แก้ที่นี่เมื่อเพิ่ม/ย้ายหน้า)
  app-shell.tsx        ← sidebar ค้นหาได้, ย่อ/ขยาย, drawer มือถือ, สลับธีม
  docs.tsx             ← Callout, Steps/Step, Screenshot, Fields, Badge, Ui, Pager
design-tokens/         ← tokens.json + สรุปค่าสี/ขนาด
tours/                 ← นิยาม tutorial แต่ละเรื่อง
scripts/tour/          ← login.ts, capture.ts (Playwright + driver.js), ธีม popover
components/tour.tsx    ← <Tour id> แสดงภาพทีละขั้นในคู่มือ
reference/             ← วาง cosmic-ui-dump ที่นี่
public/screenshots/    ← วางภาพหน้าจอที่นี่
scripts/gen_pages.py   ← สร้างหน้าร่างใหม่จากข้อมูลหน้าจอ (ไม่ทับไฟล์เดิม เว้นแต่ใส่ --force)
```

## เขียนเนื้อหา (ใช้ได้ทุกไฟล์ .mdx โดยไม่ต้อง import)

```mdx
<Callout type="info|tip|warning|danger" title="หัวข้อ">ข้อความ</Callout>

<Steps>
  <Step title="กด สร้างโปรโมชั่น" />
  <Step title="กรอกข้อมูล">รายละเอียดเพิ่มเติม</Step>
</Steps>

<Screenshot src="/screenshots/promotions.png" alt="หน้าโปรโมชั่น" caption="คำอธิบายภาพ" />

<Fields rows={[["ชื่อโปร", "ชื่อที่ลูกค้าเห็น", true], ["หมายเหตุ", "ไม่บังคับ"]]} />

<Badge tone="emerald">สำเร็จ</Badge>  <Ui>บันทึก</Ui>
```

## สิ่งที่ต้องเติมต่อ

- ภาพหน้าจอ: ใส่ไฟล์ใน `public/screenshots/` แล้วเติม `src` ใน `<Screenshot>`
- คำอธิบายที่ขึ้นว่า `(เติมคำอธิบาย)` และขั้นตอนใช้งานของหน้าที่ยังไม่มี
- ขั้นตอนที่ร่างไว้อ้างอิงจากปุ่มบนหน้าจอเดโม ควรตรวจกับระบบจริงอีกครั้ง
# manual-cm

# Design tokens

ค่าที่ดึงมาจาก CSS ของระบบหลังบ้าน (Tailwind v4 + shadcn/ui) ใช้งานจริงอยู่ใน `app/globals.css`

- `tokens.json` — สี (light / dark), radius, ระยะห่าง, layout, ตัวอักษร, ขนาด component
- สีทั้งหมดเป็น CSS variable: เขียน `bg-card`, `text-muted-foreground`, `border-border`, `bg-shift-emerald/15` ได้ทันที

## สีหลัก

| Token | Light | Dark | ใช้กับ |
| --- | --- | --- | --- |
| primary | #6741ff | #6741ff | ปุ่มหลัก, ไฮไลต์ |
| selected / ring / link | #6741ff | #fcd452 | เมนูที่เลือก, focus, ลิงก์ (ธีมมืดเป็นสีเหลือง) |
| background | #f5f5f5 | #0a0a0a | พื้นหลังหน้า |
| card | #ffffff | #161616 | การ์ด |
| sidebar | #ffffff | #141414 | เมนูซ้าย + topbar |
| muted | #f2f2f2 | #222222 | ช่อง input |
| success | #007130 | #22c55e | ยอดบวก / สำเร็จ |
| destructive | #dc2626 | #f45248 | ยอดลบ / ข้อผิดพลาด |
| warning | #b89400 | #fcd452 | คำเตือน |
| shift-* | violet, amber, sky, emerald, rose, slate | | badge สถานะ / กะ |

## Layout

- Sidebar กว้าง 16rem, topbar สูง 48px, เนื้อหา padding 8px (มือถือ) / 16px (lg)
- Radius ฐาน 0.5rem, ปุ่ม/อินพุต 8px, badge แบบ pill
- ตาราง 13px, หัวตาราง 40px

import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard, MessageCircle, Users, Wallet, BarChart3, Gift, Settings2, BookOpen,
} from "lucide-react";

export type NavItem = { title: string; href: string };
export type NavGroup = { title: string; icon: LucideIcon; items: NavItem[] };

/** Mirrors the back office sidebar. Each item maps to app/docs/<slug>/page.mdx */
export const NAV: NavGroup[] = [
  {
    title: "เริ่มต้นใช้งาน",
    icon: BookOpen,
    items: [
      { title: "เกี่ยวกับคู่มือนี้", href: "/" },
      { title: "เข้าสู่ระบบ & หน้าจอหลัก", href: "/docs/getting-started" },
    ],
  },
  {
    title: "ระบบหลังบ้าน",
    icon: LayoutDashboard,
    items: [{ title: "ภาพรวม (Dashboard)", href: "/docs/dashboard" }],
  },
  {
    title: "แชท",
    icon: MessageCircle,
    items: [{ title: "แชท", href: "/docs/chat" }],
  },
  {
    title: "สมาชิก",
    icon: Users,
    items: [
      { title: "ผู้ใช้งาน", href: "/docs/users" },
      { title: "แอดมิน & สิทธิ์", href: "/docs/admins" },
      { title: "พนักงาน & กะ", href: "/docs/staff" },
      { title: "การตลาด", href: "/docs/marketing" },
      { title: "พันธมิตร", href: "/docs/affiliates" },
      { title: "ความเสี่ยงผู้เล่น", href: "/docs/risk" },
      { title: "ย้ายลูกค้า (นำเข้า)", href: "/docs/users-imports" },
    ],
  },
  {
    title: "การเงิน",
    icon: Wallet,
    items: [
      { title: "ฝากเงิน", href: "/docs/deposits" },
      { title: "ฝากเงิน: รออนุมัติ", href: "/docs/deposits-approvals" },
      { title: "ฝากเงิน: ฝากไม่สำเร็จ", href: "/docs/deposits-unmatched" },
      { title: "ถอนเงิน", href: "/docs/withdrawals" },
      { title: "บัญชีธนาคาร", href: "/docs/banks" },
      { title: "ทรูวอลเล็ท", href: "/docs/banks-truewallet" },
      { title: "ลำดับการฝาก (Pool)", href: "/docs/banks-pools" },
      { title: "ตรวจสลิป", href: "/docs/slip-checks" },
    ],
  },
  {
    title: "รายงาน",
    icon: BarChart3,
    items: [
      { title: "แพ้ชนะผู้เล่น", href: "/docs/reports-players" },
      { title: "แพ้ชนะค่ายเกม", href: "/docs/reports-providers" },
      { title: "ยอดค้างเดิมพันกีฬา", href: "/docs/stock-sports" },
      { title: "สรุปกำไรขาดทุนรายเดือน", href: "/docs/reports-monthly" },
    ],
  },
  {
    title: "โปรโมชันและกิจกรรม",
    icon: Gift,
    items: [
      { title: "โปรโมชั่น", href: "/docs/promotions" },
      { title: "โปรฝากต่อเนื่อง", href: "/docs/promotions-deposit-streak" },
      { title: "คืนยอดคอมมิชชั่น", href: "/docs/cashback" },
      { title: "แนะนำเพื่อน", href: "/docs/referral" },
      { title: "วงล้อเสี่ยงโชค", href: "/docs/lucky-wheel" },
      { title: "ร้านค้าเพชร", href: "/docs/diamond" },
      { title: "คูปอง", href: "/docs/coupon" },
      { title: "เช็คอินรายวัน", href: "/docs/check-in" },
      { title: "VIP", href: "/docs/vip" },
      { title: "VIP: กลุ่มผู้เล่น (ชั้น)", href: "/docs/vip-segments" },
      { title: "หวย (ตั้งค่า)", href: "/docs/lottery" },
      { title: "หวย: รายงานผลรางวัล", href: "/docs/lottery-results" },
      { title: "หวย: ยกเลิกตั๋ว", href: "/docs/lottery-tickets" },
      { title: "ทายผล", href: "/docs/activities" },
      { title: "Journey อัตโนมัติ", href: "/docs/journeys" },
    ],
  },
  {
    title: "ระบบและเนื้อหา",
    icon: Settings2,
    items: [
      { title: "ค่ายเกม", href: "/docs/providers" },
      { title: "ภาพแบนเนอร์", href: "/docs/banners" },
      { title: "ป็อปอัพ", href: "/docs/popups" },
      { title: "ช่องทางสมัคร", href: "/docs/channels" },
      { title: "ตั้งค่าขั้นสูง", href: "/docs/site-settings" },
      { title: "ธีมและรูปแบบหน้าเว็บ", href: "/docs/site-theme" },
      { title: "แจ้งเตือนผู้เล่น (ตั้งค่า)", href: "/docs/site-push" },
      { title: "คลังรูป", href: "/docs/media" },
      { title: "โดเมน", href: "/docs/domains" },
    ],
  },
];

export const FLAT: (NavItem & { group: string })[] = NAV.flatMap((g) =>
  g.items.map((i) => ({ ...i, group: g.title })),
);

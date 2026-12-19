import type { Component } from 'vue'
import { Activity, Bell, ChartNoAxesCombined, Code2, Database, Eye, FileChartColumn, Filter, Flame, FlaskConical, KeyRound, LayoutDashboard, Link2, Megaphone, Route, Settings, Sparkles, Store, Users, Video } from 'lucide-vue-next'

export interface MenuItem {
  id: string
  title: string
  icon: Component
  /** Route of a page. Groups use children instead. */
  to?: string
  /** At most two levels, as Apple's sidebar guidance recommends. */
  children?: MenuItem[]
}

export const MENU: MenuItem[] = [
  { id: 'overview', title: 'نمای کلی', icon: LayoutDashboard, to: '/' },
  { id: 'journey', title: 'مسیر کاربران', icon: Route, to: '/journey' },
  { id: 'explore', title: 'کاوش داده‌ها', icon: Database, to: '/explore' },
  { id: 'bi', title: 'مرکز تحلیل داده', icon: ChartNoAxesCombined, to: '/bi' },
  {
    id: 'reports',
    title: 'گزارش‌ها',
    icon: Users,
    children: [
      { id: 'report-builder', title: 'گزارش‌ساز تیم', icon: FileChartColumn, to: '/reports' },
      { id: 'dashboards', title: 'داشبورد تیم', icon: LayoutDashboard, to: '/dashboards' },
      { id: 'users', title: 'گزارش User', icon: Users, to: '/users' },
      { id: 'vendors', title: 'فهرست Vendor', icon: Store, to: '/vendors' },
    ],
  },
  {
    id: 'marketing', title: 'بازاریابی', icon: Megaphone,
    children: [
      { id: 'marketing-summary', title: 'عملکرد کمپین‌ها', icon: ChartNoAxesCombined, to: '/marketing' },
      { id: 'vendor-traffic', title: 'بازدید و لینک نمایندگی', icon: Store, to: '/analytics/vendor-traffic' },
      { id: 'goals', title: 'هدف‌های تبدیل', icon: Filter, to: '/analytics/goals' },
      { id: 'campaigns', title: 'تارباف · ساخت لینک UTM', icon: Link2, to: '/campaigns' },
      { id: 'push', title: 'اعلان پوش', icon: Bell, to: '/growth/push' },
      { id: 'experiments', title: 'آزمایش A/B', icon: FlaskConical, to: '/growth/experiments' },
      { id: 'in-app', title: 'پیام‌های داخل اپ', icon: Megaphone, to: '/growth/messages' },
      { id: 'growth-config', title: 'تنظیمات از راه دور', icon: Settings, to: '/growth/config' },
      { id: 'copilot', title: 'مشاور رشد', icon: Sparkles, to: '/growth/advisor' },
    ],
  },
  {
    id: 'behavior', title: 'ابزارهای رفتار', icon: Eye,
    children: [
      { id: 'funnels', title: 'قیف رفتار', icon: Filter, to: '/analytics/funnels' },
      { id: 'activity-events', title: 'تحلیل رویدادها', icon: Activity, to: '/analytics/events' },
      { id: 'retention', title: 'گروه ورود و بازگشت', icon: ChartNoAxesCombined, to: '/analytics/retention' },
      { id: 'friction', title: 'ریزش خرید و رزرو', icon: ChartNoAxesCombined, to: '/analytics/friction' },
      { id: 'replay', title: 'بازپخش نشست', icon: Video, to: '/analytics/sessions' },
      { id: 'heatmap', title: 'نقشهٔ کلیک و اسکرول', icon: Flame, to: '/analytics/heatmap' },
    ],
  },
  { id: 'live', title: 'پایش زنده', icon: Activity, to: '/live' },
  { id: 'integration', title: 'نصب SDK', icon: Code2, to: '/integration' },
  {
    id: 'settings', title: 'تنظیمات', icon: Settings,
    children: [{ id: 'keys', title: 'پروژه و کلیدها', icon: KeyRound, to: '/settings/project' }],
  },
]

/** Flat list of leaf items, for search. */
export function leafItems(items: MenuItem[] = MENU): MenuItem[] {
  return items.flatMap((i) => (i.children?.length ? leafItems(i.children) : [i]))
}

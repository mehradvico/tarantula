import type { Component } from 'vue'
import { Activity, Code2, Database, BarChart3, BellRing, CalendarDays, Filter, Flame, LayoutDashboard, Megaphone, Route, Settings, Sparkles, Store, Users, Eye, KeyRound, TrendingUp, Languages, TableProperties, Terminal } from 'lucide-vue-next'

export interface MenuItem {
  id: string
  title: string
  icon: Component
  /** Route of a finished page. Without it the item is a group or a page that is not built yet. */
  to?: string
  /** Not built yet: shown dimmed with a "soon" badge and not navigable. */
  soon?: boolean
  /** At most two levels, as Apple's sidebar guidance recommends. */
  children?: MenuItem[]
}

export const MENU: MenuItem[] = [
  { id: 'overview', title: 'نمای کلی', icon: LayoutDashboard, to: '/' },
  { id: 'product-overview', title: 'داشبورد فروش و محصول', icon: LayoutDashboard, to: '/project-overview' },
  { id: 'live', title: 'پایش زنده', icon: Activity, to: '/live' },
  { id: 'journey', title: 'مسیر کاربران', icon: Route, to: '/journey' },
  { id: 'integration', title: 'نصب SDK', icon: Code2, to: '/integration' },
  { id: 'data-tools', title: 'کاوش پروژه', icon: Database, children: [
    { id: 'project-explore', title: 'کاوش داده‌ها', icon: Database, to: '/explore' },
    { id: 'connections', title: 'اتصال داده‌ها', icon: TableProperties, to: '/connections' },
    { id: 'team-reports', title: 'گزارش‌های تیم', icon: TableProperties, to: '/team-reports' },
    { id: 'team-dashboards', title: 'داشبوردهای تیم', icon: LayoutDashboard, to: '/team-dashboards' },
    { id: 'business-sql', title: 'پرس‌وجوهای آماده', icon: Terminal, to: '/business-sql' },
  ] },
  {
    id: 'behavior',
    title: 'رفتار',
    icon: Eye,
    children: [
      { id: 'events', title: 'تحلیل رویدادها', icon: BarChart3, to: '/analytics/events' },
      { id: 'friction', title: 'خطا و کلیک پیاپی', icon: Flame, to: '/analytics/friction' },
      { id: 'replay', title: 'مرور نشست‌ها', icon: Route, to: '/analytics/sessions' },
      { id: 'heatmap', title: 'نقشهٔ کلیک و اسکرول', icon: Flame, to: '/analytics/heatmap' },
      { id: 'funnels', title: 'قیف رفتار', icon: Filter, to: '/analytics/funnels' },
      { id: 'paths', title: 'نقشهٔ مسیر کاربران', icon: Route, to: '/analytics/paths' },
      { id: 'retention', title: 'گروه ورود و بازگشت', icon: CalendarDays, to: '/analytics/retention' },
    ],
  },
  {
    id: 'people',
    title: 'افراد',
    icon: Users,
    children: [
      { id: 'users', title: 'کاربران', icon: Users, to: '/users' },
      { id: 'history', title: 'تاریخچه کسب‌وکار', icon: TableProperties, to: '/history' },
      { id: 'vendors', title: 'کسب‌وکارها', icon: Store, to: '/vendors' },
      { id: 'behavior-segment', title: 'مشاهده محصول بدون سبد', icon: Users, to: '/analytics/behavior-segment' },
      { id: 'audiences', title: 'گروه‌های رفتاری', icon: Users, to: '/analytics/audiences' },
    ],
  },
  {
    id: 'marketing',
    title: 'بازاریابی',
    icon: Megaphone,
    children: [
      { id: 'utm-builder', title: 'ساخت لینک UTM', icon: Megaphone, to: '/campaigns' },
      { id: 'campaign-links', title: 'کمپین‌ها و لینک‌ها', icon: Megaphone, to: '/marketing/campaigns' },
      { id: 'acquisition', title: 'منابع جذب', icon: TrendingUp, to: '/analytics/acquisition' },
      { id: 'marketing-analytics', title: 'تحلیل و رشد مارکتینگ', icon: BarChart3, to: '/marketing' },
        { id: 'ecommerce', title: 'سنجش نمایندگی', icon: Store, to: '/analytics/ecommerce' },
      { id: 'vendor-traffic', title: 'بازدید و لینک نمایندگی', icon: TrendingUp, to: '/analytics/vendor-traffic' },
      { id: 'goals', title: 'هدف‌های تبدیل', icon: Filter, to: '/analytics/goals' },
      { id: 'remote-config', title: 'تنظیمات از راه دور', icon: Settings, to: '/growth/config' },
      { id: 'in-app-messages', title: 'پیام‌های درون‌برنامه‌ای', icon: Megaphone, to: '/growth/messages' },
      { id: 'push-notifications', title: 'اعلان‌های Push', icon: BellRing, to: '/growth/push' },
      { id: 'experiments', title: 'آزمون A/B', icon: Filter, to: '/growth/experiments' },
      { id: 'metric-alerts', title: 'هشدار شاخص‌ها', icon: BellRing, to: '/growth/alerts' },
      { id: 'weaver', title: 'تارباف', icon: Megaphone, to: '/growth/weaver' },
      { id: 'copilot', title: 'مشاور رشد', icon: Sparkles, to: '/bi?tab=assistant' },
    ],
  },
  { id: 'bi', title: 'گزارش‌ها', icon: TableProperties, children: [{ id: 'bi-workspace', title: 'فضای کار گزارش‌ها', icon: TableProperties, to: '/bi' }, { id: 'report-builder', title: 'گزارش‌ساز', icon: TableProperties, to: '/reports' }, { id: 'report-explorer', title: 'تحلیل سفارشی', icon: TableProperties, to: '/reports/explore' }, { id: 'sql-workspace', title: 'محیط SQL', icon: Terminal, to: '/reports/sql' }, { id: 'dashboards', title: 'داشبوردساز', icon: TableProperties, to: '/dashboards' }] },
  { id: 'platform', title: 'پلتفرم اپ', icon: BarChart3, children: [{ id: 'monitoring', title: 'پایش اپ', icon: BarChart3, to: '/monitoring' }, { id: 'app-auth', title: 'حساب‌های کاربران اپ', icon: KeyRound, to: '/platform/auth' }] },
  {
    id: 'settings',
    title: 'تنظیمات',
    icon: Settings,
    children: [{ id: 'preferences', title: 'زبان و نمایش', icon: Languages, to: '/settings' }, { id: 'keys', title: 'پروژه و اتصال SDK', icon: KeyRound, to: '/settings/project' }],
  },
]

/** Flat list of leaf items, for search. */
export function leafItems(items: MenuItem[] = MENU): MenuItem[] {
  return items.flatMap((i) => (i.children?.length ? leafItems(i.children) : [i]))
}

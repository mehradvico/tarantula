import type { UsersReport, VendorsReport, VendorRow } from '~/composables/useBusiness'

const vendors: VendorRow[] = [
  { facts: { id: 101, kind: 'store', name: 'فروشگاه نمونهٔ تهران', city: 'تهران', active: true, approved: true, showToSite: true,
    rating: 4.7, ratingCount: 34, createdAt: '2026-10-12T00:00:00Z', sales30DaysCount: 38, sales30DaysAmount: 18_400_000 }, signals: [] },
  { facts: { id: 102, kind: 'clinic', name: 'کلینیک نمونهٔ تهران', city: 'تهران', active: true, approved: true, showToSite: true,
    rating: 4.3, ratingCount: 16, createdAt: '2026-10-18T00:00:00Z', sales30DaysCount: 21, sales30DaysAmount: 12_300_000 }, signals: [] },
  { facts: { id: 103, kind: 'store', name: 'فروشگاه نمونهٔ شیراز', city: 'شیراز', active: true, approved: true, showToSite: true,
    rating: 3.2, ratingCount: 11, createdAt: '2026-11-02T00:00:00Z', sales30DaysCount: 0, sales30DaysAmount: 0 }, signals: ['no_sales_30d', 'low_rating'] },
  { facts: { id: 104, kind: 'groomer', name: 'آرایشگاه نمونهٔ اصفهان', city: 'اصفهان', active: true, approved: false, showToSite: false,
    rating: 0, ratingCount: 0, createdAt: '2026-11-13T00:00:00Z', sales30DaysCount: 0, sales30DaysAmount: 0 }, signals: ['not_approved', 'hidden'] },
]

export const vendorExample: VendorsReport = { total: vendors.length, needAttention: 2, vendors }

export const usersExample: UsersReport = {
  total: 128, buyers: 33, repeatBuyers: 11,
  signups30Days: [{ day: '2026-12-10', count: 8 }, { day: '2026-12-11', count: 12 }, { day: '2026-12-12', count: 9 }, { day: '2026-12-13', count: 15 }],
  sources: [{ source: 4, name: 'SocialMedia', users: 61 }, { source: 1, name: 'Clinic', users: 42 }, { source: 0, name: 'Unspecified', users: 25 }],
  topSpenders: [{ userId: 9001, purchases: 7, spent: 4_300_000 }, { userId: 9002, purchases: 4, spent: 3_120_000 }],
}

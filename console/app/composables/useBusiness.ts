import { computed, onBeforeUnmount, onMounted, ref, unref, watch, type Ref } from 'vue'
import { useRoute } from 'vue-router'

export type BusinessState = 'loading' | 'ready' | 'not_connected' | 'offline' | 'unauthorized' | 'unsupported' | 'error'

export function businessFailure(failure: unknown): BusinessState {
  const error = failure as { statusMessage?: string; statusCode?: number; data?: { statusMessage?: string } } | undefined
  const code = error?.data?.statusMessage ?? error?.statusMessage
  if (code === 'business_not_connected') return 'not_connected'
  if (error?.statusCode === 401 || error?.statusCode === 403) return 'unauthorized'
  if (error?.statusCode === 404) return 'unsupported'
  if (code === 'api_unreachable' || error?.statusCode === 502 || error?.statusCode === 504) return 'offline'
  return 'error'
}

export interface VendorKindCount { kind: VendorKindName; total: number; visible: number }
export interface Sales { count: number; amount: number; siteShare: number }
export interface Overview {
  users: number
  newUsers7Days: number
  newUsers30Days: number
  providers: number
  buyers30Days: number
  vendors: VendorKindCount[]
  shop30Days: Sales
  reserves30Days: Sales
  abandonedCarts7Days: { count: number; amount: number }
}

export type VendorKindName = 'store' | 'clinic' | 'groomer' | 'coach' | 'pansion' | 'school'

export interface UsersReport {
  total: number
  buyers: number
  repeatBuyers: number
  signups30Days: { day: string; count: number }[]
  sources: { source: number; name: string; users: number }[]
  topSpenders: { userId: number; name: string; purchases: number; spent: number }[]
}

export interface VendorRow {
  facts: {
    kind: VendorKindName
    id: number
    name: string
    city: string | null
    active: boolean
    approved: boolean | null
    showToSite: boolean
    rating: number
    ratingCount: number
    createdAt: string | null
    sales30DaysCount: number
    sales30DaysAmount: number
  }
  signals: string[]
}
export interface VendorsReport { total: number; needAttention: number; vendors: VendorRow[] }

/** Persian labels for the stable codes the API returns. The words User and Vendor stay in English everywhere. */
export const KIND_LABEL: Record<VendorKindName, string> = {
  store: 'فروشگاه',
  clinic: 'کلینیک',
  groomer: 'آرایشگاه',
  coach: 'مربی',
  pansion: 'پانسیون',
  school: 'مدرسه',
}

export const SIGNAL_LABEL: Record<string, string> = {
  not_approved: 'تأیید‌نشده',
  inactive: 'غیرفعال',
  hidden: 'مخفی از سایت',
  no_sales_30d: 'بدون فروش ۳۰ روز',
  low_rating: 'امتیاز پایین',
}

export const SOURCE_LABEL: Record<string, string> = {
  Unspecified: 'نامشخص',
  Clinic: 'کلینیک',
  PetShop: 'پت‌شاپ',
  Acquaintances: 'دوستان و آشنایان',
  Groomer: 'آرایشگاه',
  Coach: 'مربی',
  SocialMedia: 'شبکه‌های اجتماعی',
  Google: 'گوگل',
  Other: 'سایر',
}

/**
 * Loads one section of the business data through the console's own server route.
 * The data is somebody else's production system, so it is loaded once per visit, not polled.
 */
export function useBusiness<T>(
  section: 'overview' | 'users' | 'vendors' | 'sales' | 'registration-other-responses',
  query?: Ref<Record<string, string>> | Record<string, string>,
  sample?: T,
) {
  const data = ref<T | null>(null) as Ref<T | null>
  const state = ref<BusinessState>('loading')
  const route = useRoute()
  const example = computed(() => sample !== undefined && route.query.example === '1')
  let pending: AbortController | undefined

  async function load() {
    pending?.abort()
    if (example.value && sample !== undefined) {
      data.value = sample
      state.value = 'ready'
      return
    }

    const request = new AbortController()
    pending = request
    data.value = null
    state.value = 'loading'
    try {
      const response = await $fetch<T>(`/api/business/${section}`, { query: unref(query), signal: request.signal })
      if (!request.signal.aborted) {
        data.value = response
        state.value = 'ready'
      }
    } catch (error) {
      if (request.signal.aborted) return
      if ((error as { statusCode?: number }).statusCode === 401) {
        await navigateTo('/login')
        return
      }
      state.value = businessFailure(error)
    }
  }

  onMounted(load)
  watch(example, load)
  onBeforeUnmount(() => pending?.abort())
  return { data, state, reload: load, example }
}

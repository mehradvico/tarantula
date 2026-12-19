import type { VendorRow } from '~/composables/useBusiness'

const prefix = {
  store: '/store/petshop/', clinic: '/clinic/center-', groomer: '/groomer/groomer-',
  coach: '/coach/center-', school: '/school/school-', pansion: '/pansion/pansion-',
}

export function vendorProfile(ref: unknown) {
  if (typeof ref !== 'string') return
  const parsed = /^(store|clinic|groomer|coach|school|pansion):([1-9]\d{0,17})$/.exec(ref)
  if (parsed) return prefix[parsed[1] as keyof typeof prefix] + parsed[2]
}

export interface VendorTrafficReport {
  firstDay: string
  today: string
  pageViews: number
  pageVisitors: number
  linkEntries: number
  linkVisitors: number
  links: { id: string; entries: number; visitors: number }[]
  linksCapped: boolean
}

export interface VendorLink {
  id: string
  updated: string
  value: { name: string; url: string }
}


export function eligibleVendor({ facts }: VendorRow) {
  return facts.active && (facts.approved === true || (facts.approved === null && facts.showToSite))
}

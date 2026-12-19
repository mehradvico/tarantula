import { randomUUID } from 'node:crypto'
import { eligibleVendor, vendorProfile } from '../../../app/utils/vendorTraffic'
import type { VendorsReport } from '../../../app/composables/useBusiness'
import { readAdminBody } from '../../utils/adminSession'
import { requireAnalyticsJson } from '../../utils/requireAnalyticsJson'
import { workspace, workspaceAction } from '../../utils/workspace'

export default defineEventHandler(async event => {
  workspaceAction(event)
  const { vendor, name } = await readAdminBody(event)
  const path = vendorProfile(vendor)
  if (typeof vendor !== 'string' || !path || typeof name !== 'string' || !name.trim() || name.trim().length > 100) {
    throw createError({ statusCode: 400, statusMessage: 'invalid_vendor_link' })
  }
  const { apiBase, readKey } = useRuntimeConfig(event)
  let report: VendorsReport
  try {
    const response = await $fetch.raw<VendorsReport>(`${String(apiBase).replace(/\/+$/, '')}/v1/business/vendors`, {
      headers: { 'X-Tarantula-Read-Key': String(readKey) }, query: { kind: vendor.split(':', 1)[0] },
      redirect: 'error', retry: 0, timeout: 8000,
    })
    report = requireAnalyticsJson(response)
  } catch {
    throw createError({ statusCode: 503, statusMessage: 'vendor_link_source_unavailable' })
  }
  if (!Array.isArray(report.vendors) || !report.vendors.some(row => `${row.facts.kind}:${row.facts.id}` === vendor && eligibleVendor(row))) {
    throw createError({ statusCode: 404, statusMessage: 'vendor_link_target_unavailable' })
  }
  const id = randomUUID()
  const target = new URL(path, 'https://app.pastil.pet')
  target.searchParams.set('tk_vendor', vendor)
  target.searchParams.set('tk_link', id)
  const links = workspace(event, `vendor-links:${vendor}`)
  return links.transaction(() => {
    if (links.list(100).length >= 100) throw createError({ statusCode: 422, statusMessage: 'vendor_link_limit' })
    return links.save(id, 0, { name: name.trim(), url: target.href })
  })
})

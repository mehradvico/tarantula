import { assertSameOrigin } from '../../utils/origin'
import { createVendorLink, vendorSelection } from '../../utils/vendorLinks'

export default defineEventHandler(async event => {
  assertSameOrigin(event)
  const body = await readBody<{ kind?: string; vendorId?: string; name?: string }>(event)
  const { kind, vendorId } = vendorSelection(body?.kind, body?.vendorId)
  const name = typeof body?.name === 'string' ? body.name.trim() : ''
  if (!name || name.length > 60 || /[<>\x00-\x1f\x7f]/.test(name))
    throw createError({ statusCode: 400, statusMessage: 'invalid_link_name' })

  // Validate against the project's read-only catalog; the browser cannot supply arbitrary destinations.
  const { apiBase, readKey } = useRuntimeConfig(event)
  const catalog = await $fetch<{ vendors: { facts: { id: number; kind: string; active: boolean; approved: boolean | null } }[] }>(`${apiBase}/v1/business/vendors`, {
    query: { kind }, headers: { 'X-Tarantula-Read-Key': String(readKey) },
  })
  if (!catalog.vendors.some(row => row.facts.kind === kind && String(row.facts.id) === vendorId && row.facts.active && row.facts.approved === true))
    throw createError({ statusCode: 400, statusMessage: 'vendor_not_found' })
  setHeader(event, 'Cache-Control', 'no-store')
  return await createVendorLink(event, kind, vendorId, name)
})

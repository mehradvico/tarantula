import type { H3Event } from 'h3'
import { vendorSelection } from './vendorLinks'

/** Also protects existing API deployments: a guessed or old URL must not bypass the picker. */
export async function requireEligibleVendor(event: H3Event, kind: unknown, vendorId: unknown) {
  const selected = vendorSelection(kind, vendorId)
  const { apiBase, readKey } = useRuntimeConfig(event)
  const catalog = await $fetch<{ vendors: { facts: { id: number; kind: string; active: boolean; approved: boolean | null } }[] }>(`${apiBase}/v1/business/vendors`, {
    query: { kind: selected.kind }, headers: { 'X-Tarantula-Read-Key': String(readKey) },
  })
  if (!catalog.vendors.some(row => row.facts.kind === selected.kind && String(row.facts.id) === selected.vendorId && row.facts.active && row.facts.approved === true))
    throw createError({ statusCode: 403, statusMessage: 'vendor_not_eligible' })
  return selected
}

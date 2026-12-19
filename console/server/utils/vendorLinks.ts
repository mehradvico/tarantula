import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import type { H3Event } from 'h3'
import { readDefinitions, updateDefinitions } from './projectDefinitions'

export interface VendorLink { id: string; name: string; kind: string; vendorId: string; createdAt: string }
const PREFIX: Record<string, string> = {
  store: '/store/petshop/', clinic: '/clinic/center-', groomer: '/groomer/groomer-',
  coach: '/coach/center-', school: '/school/school-', pansion: '/pansion/pansion-',
}

export function vendorSelection(kind: unknown, vendorId: unknown) {
  if (typeof kind !== 'string' || !Object.hasOwn(PREFIX, kind)
    || typeof vendorId !== 'string' || !/^[1-9]\d{0,17}$/.test(vendorId))
    throw createError({ statusCode: 400, statusMessage: 'invalid_vendor' })
  return { kind, vendorId }
}

function location(event: H3Event) {
  const config = useRuntimeConfig(event)
  return { file: resolve(String(config.vendorLinksFile)), project: String(config.projectId) }
}

export function linkUrl(link: VendorLink) {
  const url = new URL(`${PREFIX[link.kind]}${link.vendorId}`, 'https://app.pastil.pet')
  url.searchParams.set('tk_vendor', `${link.kind}:${link.vendorId}`)
  url.searchParams.set('tk_link', link.id)
  return url.toString()
}

export async function listVendorLinks(event: H3Event, kind: string, vendorId: string) {
  const { file, project } = location(event)
  return (await readDefinitions<VendorLink>(file, project))
    .filter(link => link.kind === kind && link.vendorId === vendorId)
    .map(link => ({ ...link, url: linkUrl(link) }))
}

export function createVendorLink(event: H3Event, kind: string, vendorId: string, name: string) {
  const { file, project } = location(event)
  return updateDefinitions<VendorLink, VendorLink & { url: string }>(file, project, rows => {
    if (rows.length >= 500) throw createError({ statusCode: 409, statusMessage: 'link_limit_reached' })
    if (rows.some(link => link.kind === kind && link.vendorId === vendorId && link.name === name))
      throw createError({ statusCode: 409, statusMessage: 'link_already_exists' })
    const link = { id: randomUUID(), name, kind, vendorId, createdAt: new Date().toISOString() }
    return { rows: [...rows, link], result: { ...link, url: linkUrl(link) } }
  })
}

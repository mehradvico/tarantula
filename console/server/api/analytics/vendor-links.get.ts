import { vendorProfile } from '../../../app/utils/vendorTraffic'
import { workspace } from '../../utils/workspace'

export default defineEventHandler(event => {
  const { vendor } = getQuery(event)
  if (typeof vendor !== 'string' || !vendorProfile(vendor)) throw createError({ statusCode: 400, statusMessage: 'invalid_vendor_reference' })
  return workspace(event, `vendor-links:${vendor}`).list<{ name: string; url: string }>()
})

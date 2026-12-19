import { listVendorLinks, vendorSelection } from '../../utils/vendorLinks'

export default defineEventHandler(async event => {
  const query = getQuery(event)
  const { kind, vendorId } = vendorSelection(query.kind, query.vendorId)
  setHeader(event, 'Cache-Control', 'no-store')
  return await listVendorLinks(event, kind, vendorId)
})

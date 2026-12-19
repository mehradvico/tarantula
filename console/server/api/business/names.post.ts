import { marketingScope, assertMarketingScope } from '../../utils/marketingReport.ts'
import { holdBiWork } from '../../utils/biWork.ts'
import { parseBusinessNameReferences, parseBusinessNamesReport } from '../../../shared/business/names.ts'

export default defineEventHandler(async event => {
  setHeader(event, 'Cache-Control', 'no-store')
  const scope = await marketingScope(event), config = useRuntimeConfig(event)
  if (String(config.projectId) !== 'pastil') throw createError({statusCode: 403, statusMessage: 'names_project_denied'})
  let references
  try { references = parseBusinessNameReferences(await readBody(event)) }
  catch { throw createError({statusCode: 400, statusMessage: 'invalid_name_references'}) }
  const release = await holdBiWork(event), controller = new AbortController(), abort = () => controller.abort()
  const timer = setTimeout(abort, 32000)
  event.node.res.once('close', abort)
  try {
    if ((event.node.req.destroyed && !event.node.req.complete) || event.node.res.destroyed) controller.abort()
    let raw: unknown
    try {
      raw = await $fetch(`${String(config.apiBase).replace(/\/$/, '')}/v1/business/names`, {
        method: 'POST', body: {references}, headers: {'X-Tarantula-Read-Key': String(config.readKey)}, signal: controller.signal, timeout: 32000
      })
    } catch {
      await assertMarketingScope(event, scope)
      throw createError({statusCode: 502, statusMessage: 'names_source_unavailable'})
    }
    await assertMarketingScope(event, scope)
    if (controller.signal.aborted) throw createError({statusCode: 408, statusMessage: 'names_request_cancelled'})
    try { return parseBusinessNamesReport(raw, references) }
    catch { throw createError({statusCode: 502, statusMessage: 'names_source_invalid'}) }
  } finally { clearTimeout(timer); event.node.res.removeListener('close', abort); controller.abort(); release() }
})

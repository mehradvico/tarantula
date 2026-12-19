import { assertSameOrigin } from '../../utils/origin'
import { removeAudience } from '../../utils/audienceDefinitions'

export default defineEventHandler(async event => {
  assertSameOrigin(event)
  setHeader(event, 'Cache-Control', 'no-store')
  await removeAudience(event, String(getRouterParam(event, 'id') ?? ''))
  setResponseStatus(event, 204)
})

import { assertSameOrigin } from '../../utils/origin.ts'
import { readSqlBody } from '../../utils/sqlBody.ts'
import { changeMarketingSaved } from '../../utils/marketingSaved.ts'
export default defineEventHandler(async event => { assertSameOrigin(event); setHeader(event, 'Cache-Control', 'no-store'); return changeMarketingSaved(event, await readSqlBody(event, 16 * 1024)) })

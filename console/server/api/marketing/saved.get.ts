import { readMarketingSaved } from '../../utils/marketingSaved.ts'
export default defineEventHandler(async event => { setHeader(event, 'Cache-Control', 'no-store'); return readMarketingSaved(event) })

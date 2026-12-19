import { assertSameOrigin } from '../../../utils/origin.ts'
import { readSqlBody } from '../../../utils/sqlBody.ts'
import { changeCampaignLinks } from '../../../utils/marketingCampaignLinks.ts'
export default defineEventHandler(async event => { assertSameOrigin(event); setHeader(event,'Cache-Control','no-store'); return changeCampaignLinks(event,await readSqlBody(event,16*1024)) })

import { readCampaignLinkSessions } from '../../../utils/marketingCampaignLinks.ts'
export default defineEventHandler(async event => { setHeader(event,'Cache-Control','no-store'); return readCampaignLinkSessions(event,getQuery(event)) })

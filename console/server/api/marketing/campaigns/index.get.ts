import { readCampaignLinks } from '../../../utils/marketingCampaignLinks.ts'
export default defineEventHandler(async event => { setHeader(event,'Cache-Control','no-store'); return readCampaignLinks(event) })

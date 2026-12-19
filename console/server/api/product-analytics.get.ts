import { eventReport } from '../utils/eventReport'

export default defineEventHandler(event => eventReport(event, 'product-analytics'))

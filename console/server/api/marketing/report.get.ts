import type { ProductAnalytics } from '../../../app/utils/dashboard'
import { eventReport } from '../../utils/eventReport'

export default defineEventHandler(event => eventReport<ProductAnalytics>(event, 'product-analytics'))

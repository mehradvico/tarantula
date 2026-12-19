import { shiftDay, tehranDay } from '../../../shared/marketing/analytics.ts'
import { overviewCommerceReport } from '../../../shared/marketing/overviewCommerce.ts'
import { holdBiWork } from '../../utils/biWork.ts'
import { runMarketingReport } from '../../utils/marketingReport.ts'

export default defineEventHandler(async event => {
  setHeader(event, 'Cache-Control', 'no-store')
  const { days = '30', groupBy = 'week' } = getQuery(event)
  if ((days !== '7' && days !== '30' && days !== '90')
    || (groupBy !== 'day' && groupBy !== 'week' && groupBy !== 'month')) {
    throw createError({ statusCode: 400, statusMessage: 'marketing_invalid_filters' })
  }

  const release = await holdBiWork(event)
  try {
    const to = tehranDay(new Date().toISOString())
    const from = shiftDay(to, 1 - Number(days))
    const { report, financeTruncated, factsTruncated } = await runMarketingReport(event, {
      from, to, groupBy, compare: 'previous_period', attribution: 'last_non_direct',
    }, undefined, { independentCommerceCoverage: true })
    return overviewCommerceReport(report, financeTruncated ?? factsTruncated)
  } finally {
    release()
  }
})

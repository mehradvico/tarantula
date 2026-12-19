import { listGoals } from '../../utils/goalDefinitions'

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  return { goals: await listGoals(event) }
})

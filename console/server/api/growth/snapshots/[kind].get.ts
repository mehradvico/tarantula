import { growthDocuments } from '../../../utils/growthSnapshots'

export default defineEventHandler(event => {
  const { active, draft } = growthDocuments(event)
  const current = draft()
  return { revision: current?.revision ?? 0, draft: current?.value, active: active()?.value }
})

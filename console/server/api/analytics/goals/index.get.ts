import type { Goal } from '../../../../app/utils/activity'
import { workspace } from '../../../utils/workspace'

export default defineEventHandler(event => workspace(event, 'goals').list<Goal>())

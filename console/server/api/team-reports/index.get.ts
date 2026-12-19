import type { TeamReport } from '../../../app/utils/teamReports'
import { workspace } from '../../utils/workspace'

export default defineEventHandler(event => workspace(event, 'reports').list<TeamReport>())

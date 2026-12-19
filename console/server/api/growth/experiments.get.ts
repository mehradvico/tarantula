import {experimentState} from '../../utils/growthExperiments.ts'
export default defineEventHandler(event=>{setHeader(event,'Cache-Control','no-store');return experimentState(event)})

import { projectIdentity } from '../utils/projectIdentity'

export default defineEventHandler(async (event) => {
  return projectIdentity(event)
})

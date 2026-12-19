import type { Analysis } from './analysis'

export interface TeamReport { name: string; analysis: Analysis; pinned: boolean }
export interface SavedReport {
  id: string
  revision: number
  updated: string
  value: TeamReport
}

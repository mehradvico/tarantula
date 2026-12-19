import { isSource, SOURCES, type Analysis } from './analysis'

export interface SavedQuestion { id: string; name: string; analysis: Analysis }
export const questionStorageKey = 'tarantula:analysis-questions:v1'

export function isAnalysis(value: unknown): value is Analysis {
  if (!value || typeof value !== 'object') return false
  const analysis = value as Partial<Analysis>
  if (!isSource(analysis.source) || !Array.isArray(analysis.filters)) return false
  const fields = SOURCES[analysis.source].fields
  return ['table', 'chart', 'line', 'pie'].some(view => view === analysis.view)
    && (analysis.group === '' || fields.some(field => !field.numeric && field.key === analysis.group))
    && (analysis.metric === 'row-count' || fields.some(field => field.numeric && field.key !== 'rating' && field.key === analysis.metric))
    && analysis.filters.every(filter => typeof filter?.value === 'string' && fields.some(field => field.key === filter.field))
}

export function readSavedQuestions(): SavedQuestion[] {
  const stored: unknown = JSON.parse(localStorage.getItem(questionStorageKey) ?? '[]')
  if (!Array.isArray(stored)) return []
  return stored.filter((value): value is SavedQuestion => {
    const question = value as Partial<SavedQuestion> | null
    return typeof question?.id === 'string' && typeof question.name === 'string' && isAnalysis(question.analysis)
  })
}

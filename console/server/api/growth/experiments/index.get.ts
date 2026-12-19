import type { Experiment, ExperimentState, ExperimentVersion } from '../../../../app/utils/experiments'
import { workspace } from '../../../utils/workspace'

export default defineEventHandler((event): ExperimentState => {
  const store = workspace(event, 'experiments')
  const draft = store.get<Experiment[]>('draft')
  return {
    revision: draft?.revision ?? 0,
    draft: draft?.value ?? [],
    active: store.get<ExperimentVersion>('active')?.value,
    versions: workspace(event, 'experiment-versions').list<ExperimentVersion>().map(({ value }) => ({
      version: value.version, publishedAt: value.publishedAt,
      experiments: value.experiments.map(({ key, name }) => ({ key, name })),
    })),
  }
})

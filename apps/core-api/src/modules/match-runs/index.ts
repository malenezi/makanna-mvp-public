// Public surface of M06 match runs. Other modules import only from here.
export { MatchRunsModule } from './match-runs.module';
export { MatchRunService } from './application/match-run.service';
export {
  COMPONENTS,
  FILTERS,
  MATCH_INPUT_FORMAT,
  MIN_REASONS,
  REASON_CODES,
  candidateRef,
  validateReasons,
  validateResults,
  type ReasonEvidence,
  type ScoredResult,
} from './domain/match-run';

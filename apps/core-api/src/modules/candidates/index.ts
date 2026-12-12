// Public surface of candidates (M03). Other modules import only from here.
export { CandidatesModule } from './candidates.module';
export { ProfileService, FIELD_CIPHER } from './application/profile.service';
export type { ProfileGap } from './domain/profile';
export { CvService } from './application/cv.service';
export { CV_MAX_BYTES, CV_STATUSES, type CvStatus } from './domain/cv';
export { CvErasureService, type ErasureOutcome } from './application/cv-erasure.service';
export { CvProcessingService } from './application/cv-processing.service';
export { CandidateEmbeddingService } from './application/candidate-embedding.service';
export {
  CandidatePoolService,
  type PoolCandidate,
  type PoolQuery,
  type PoolRecall,
} from './application/candidate-pool.service';

import type { INestApplicationContext } from '@nestjs/common';
import type { TopicHandler } from './common/outbox/bullmq-publisher';
import { CandidateEmbeddingService, CvProcessingService } from './modules/candidates';
import { MatchRunService } from './modules/match-runs';
import { AiDispatcher, SkillEmbeddingService } from './modules/matching';
import { VacancyEmbeddingService, VacancyExtractionService } from './modules/vacancies';

/**
 * The background worker's topic handlers (T-06-02): a verified CV upload starts processing, a requested AI
 * job is sent to the AI service, and a finished CV job updates the document, a finished vacancy extraction stores its outcome, a replaced or deleted CV cancels its open jobs, and embeddings follow skills, consent and the vacancy lifecycle. Each is idempotent.
 */
export function workerHandlers(app: INestApplicationContext): Record<string, TopicHandler> {
  const cv = app.get(CvProcessingService);
  const dispatcher = app.get(AiDispatcher);
  const vacancies = app.get(VacancyExtractionService);
  const profileEmbeddings = app.get(CandidateEmbeddingService);
  const vacancyEmbeddings = app.get(VacancyEmbeddingService);
  const skillEmbeddings = app.get(SkillEmbeddingService);
  const matchRuns = app.get(MatchRunService);
  return {
    'cv.uploaded': async (m) => {
      await cv.requestProcessing(String(m.payload.documentId), String(m.payload.userId));
    },
    'cv.replaced': async (m) => {
      await cv.invalidate(
        String(m.payload.documentId),
        String(m.payload.userId),
        'DOCUMENT_REPLACED',
      );
    },
    'cv.deleted': async (m) => {
      await cv.invalidate(
        String(m.payload.documentId),
        String(m.payload.userId),
        'DOCUMENT_DELETED',
      );
    },
    'ai_job.requested': async (m) => {
      await dispatcher.dispatch(String(m.payload.jobId));
    },
    'ai_job.completed': async (m) => {
      if (m.payload.type === 'process_cv') await cv.applyResult(String(m.payload.jobId));
      if (m.payload.type === 'extract_vacancy')
        await vacancies.applyResult(String(m.payload.jobId));
      if (m.payload.type === 'embed_profile')
        await profileEmbeddings.applyResult(String(m.payload.jobId));
      if (m.payload.type === 'embed_vacancy')
        await vacancyEmbeddings.applyResult(String(m.payload.jobId));
      if (m.payload.type === 'embed_skills')
        await skillEmbeddings.applyResult(String(m.payload.jobId));
      if (m.payload.type === 'match_vacancy') await matchRuns.applyResult(String(m.payload.jobId));
    },
    // T-05-07: a confirmed skill list or a matching grant (re)embeds the profile; a matching
    // withdrawal purges its vectors (repeats the in-process listener durably).
    'candidate.skills_changed': async (m) => {
      await profileEmbeddings.request(String(m.payload.userId));
    },
    'consent.granted': async (m) => {
      if (m.payload.purpose === 'matching')
        await profileEmbeddings.request(String(m.payload.userId));
    },
    'consent.withdrawn': async (m) => {
      if (m.payload.purpose === 'matching')
        await profileEmbeddings.purge(String(m.payload.userId), 'consent_withdrawn');
    },
    'vacancy.ready_for_matching': async (m) => {
      await vacancyEmbeddings.request(String(m.payload.vacancyId));
    },
    // A newly published taxonomy version gets its skill vectors (labels only, no personal data).
    'taxonomy.version_published': async (m) => {
      await skillEmbeddings.request(String(m.payload.code));
    },
    // T-05-08: a vacancy vector made from its current input starts a match run.
    'vacancy.embedding_stored': async (m) => {
      await matchRuns.request(String(m.payload.vacancyId));
    },
    'vacancy.closed': async (m) => {
      await vacancyEmbeddings.purge(String(m.payload.vacancyId));
    },
  };
}

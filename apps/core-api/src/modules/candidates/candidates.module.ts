import { Inject, Module, type OnModuleInit } from '@nestjs/common';
import { loadConfig } from '../../config';
import { FieldCipher, localKeyProviderFromEnv } from '../../common/crypto/field-cipher';
import { AuditModule } from '../audit';
import { MatchingModule } from '../matching';
import { ConsentService, PrivacyModule } from '../privacy';
import { ReferenceDataModule } from '../reference-data';
import { CandidateEmbeddingController } from './api/candidate-embedding.controller';
import { CvController } from './api/cv.controller';
import { CvProcessingController } from './api/cv-processing.controller';
import { ProfileController } from './api/profile.controller';
import { CandidateEmbeddingService } from './application/candidate-embedding.service';
import { CandidatePoolService } from './application/candidate-pool.service';
import { CvErasureService } from './application/cv-erasure.service';
import { CvProcessingService } from './application/cv-processing.service';
import { CvService } from './application/cv.service';
import { FIELD_CIPHER, PROFILE_SETTINGS, ProfileService } from './application/profile.service';
import { SkillSuggestionsService } from './application/skill-suggestions.service';

/** M03. Seeker profile, encrypted identifiers, CV quarantine, CV processing and skills (T-04-07, T-04-08, T-04-09, T-06-02). */
@Module({
  imports: [AuditModule, PrivacyModule, ReferenceDataModule, MatchingModule],
  controllers: [
    ProfileController,
    CvController,
    CvProcessingController,
    CandidateEmbeddingController,
  ],
  providers: [
    ProfileService,
    CvService,
    CvErasureService,
    CvProcessingService,
    SkillSuggestionsService,
    CandidateEmbeddingService,
    CandidatePoolService,
    {
      provide: PROFILE_SETTINGS,
      useFactory: () => {
        const v = loadConfig().vacancies;
        return {
          contractTypes: v.contractTypes,
          qualificationLevels: v.qualificationLevels,
          languageLevels: v.languageLevels,
        };
      },
    },
    {
      provide: FIELD_CIPHER,
      useFactory: () =>
        new FieldCipher(localKeyProviderFromEnv(process.env, loadConfig().production)),
    },
  ],
  exports: [
    ProfileService,
    FIELD_CIPHER,
    CvErasureService,
    CvProcessingService,
    CandidateEmbeddingService,
    CandidatePoolService,
  ],
})
export class CandidatesModule implements OnModuleInit {
  constructor(
    @Inject(ConsentService) private readonly consents: ConsentService,
    @Inject(CvErasureService) private readonly erasure: CvErasureService,
    @Inject(CandidateEmbeddingService) private readonly embeddings: CandidateEmbeddingService,
  ) {}

  /**
   * Withdrawing `cv_processing` erases the CV (proposed policy pending Gate 1 legal validation);
   * withdrawing `matching` purges the profile's vectors (C7.2).
   */
  onModuleInit(): void {
    this.consents.onWithdrawn(async (userId, purpose) => {
      if (purpose === 'cv_processing') await this.erasure.eraseFor(userId);
      // Vectors are derived from the profile for matching only: withdrawing matching deletes them at
      // once. The worker repeats it from the durable `consent.withdrawn` event if this call fails.
      if (purpose === 'matching') await this.embeddings.purge(userId, 'consent_withdrawn');
    });
  }
}

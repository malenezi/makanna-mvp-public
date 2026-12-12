import { Controller, Get, Inject, Param, Query } from '@nestjs/common';
import { Permission } from '../../../common/auth/permission.decorator';
import { notFound, validationFailed } from '../../../common/errors';
import { SQL, type Sql } from '../../../db/database';
import {
  type OccupationDetail,
  type ReferenceItem,
  type ReferenceKind,
  ReferenceService,
  type SearchQuery,
  type TaxonomyVersionView,
} from '../application/reference.service';

const CODE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

function searchQuery(q?: string, family?: string, limit?: string): SearchQuery {
  if (q !== undefined && (typeof q !== 'string' || q.length > 100))
    throw validationFailed('q must be at most 100 characters');
  if (family !== undefined && (typeof family !== 'string' || !CODE.test(family)))
    throw validationFailed('family is not a valid code');
  let n = 20;
  if (limit !== undefined) {
    n = Number(limit);
    if (!Number.isInteger(n) || n < 1 || n > 50)
      throw validationFailed('limit must be between 1 and 50');
  }
  return { q, family, limit: n };
}

/** M05 read API. Reference data is shared by every tenant and identical for every signed-in role. */
@Controller('reference')
export class ReferenceController {
  constructor(
    @Inject(SQL) private readonly sql: Sql,
    @Inject(ReferenceService) private readonly svc: ReferenceService,
  ) {}

  private list(kind: ReferenceKind, q?: string, family?: string, limit?: string) {
    const query = searchQuery(q, family, limit);
    return this.svc.search(this.sql, kind, query).then((items) => ({ items }));
  }

  @Get('version')
  @Permission('reference.read')
  async version(): Promise<TaxonomyVersionView> {
    const v = await this.svc.currentVersion(this.sql);
    if (!v) throw notFound();
    return v;
  }

  @Get('job-families')
  @Permission('reference.read')
  jobFamilies(
    @Query('q') q?: string,
    @Query('limit') limit?: string,
  ): Promise<{ items: ReferenceItem[] }> {
    return this.list('job_families', q, undefined, limit);
  }

  @Get('occupations')
  @Permission('reference.read')
  occupations(
    @Query('q') q?: string,
    @Query('family') family?: string,
    @Query('limit') limit?: string,
  ): Promise<{ items: ReferenceItem[] }> {
    return this.list('occupations', q, family, limit);
  }

  @Get('occupations/:code')
  @Permission('reference.read')
  async occupation(@Param('code') code: string): Promise<OccupationDetail> {
    if (!CODE.test(code)) throw notFound();
    const o = await this.svc.occupation(this.sql, code);
    if (!o) throw notFound();
    return o;
  }

  @Get('skills')
  @Permission('reference.read')
  skills(
    @Query('q') q?: string,
    @Query('family') family?: string,
    @Query('limit') limit?: string,
  ): Promise<{ items: ReferenceItem[] }> {
    return this.list('skills', q, family, limit);
  }

  @Get('economic-activities')
  @Permission('reference.read')
  economicActivities(
    @Query('q') q?: string,
    @Query('limit') limit?: string,
  ): Promise<{ items: ReferenceItem[] }> {
    return this.list('economic_activities', q, undefined, limit);
  }
}

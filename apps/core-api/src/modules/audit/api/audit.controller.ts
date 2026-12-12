import { Controller, HttpCode, Inject, Post } from '@nestjs/common';
import { SQL, type Sql } from '../../../db/database';
import { withContext } from '../../../db/tenant';
import { Ctx, Permission } from '../../../common/auth/permission.decorator';
import type { RequestContext } from '../../../common/auth/request-context';
import { AuditVerifier } from '../application/audit-verifier';
import { AuditWriter } from '../application/audit-writer';

@Controller('admin/audit')
export class AuditController {
  constructor(
    @Inject(SQL) private readonly sql: Sql,
    @Inject(AuditVerifier) private readonly verifier: AuditVerifier,
    @Inject(AuditWriter) private readonly writer: AuditWriter,
  ) {}

  /** Verifies the chain on demand. The check itself is an admin action, so it is audited (BR-08). */
  @Post('verify')
  @HttpCode(200)
  @Permission('audit.verify')
  async verify(@Ctx() ctx: RequestContext) {
    return withContext(
      this.sql,
      { userId: ctx.userId, role: 'platform_admin', establishmentId: null },
      async (tx) => {
        const result = await this.verifier.verify(tx);
        await this.writer.write(tx, {
          actor: { id: ctx.userId, role: 'platform_admin' },
          action: 'audit.verified',
          entity: { type: 'audit_chain', id: 'main' },
          requestId: ctx.requestId,
          payload: { ok: result.ok, checked: result.checked, firstBadSeq: result.firstBadSeq },
        });
        return result;
      },
    );
  }
}

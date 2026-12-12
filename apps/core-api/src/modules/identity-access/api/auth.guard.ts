import {
  Inject,
  Injectable,
  Logger,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { authRequired, forbidden } from '../../../common/errors';
import { TOKEN_VERIFIER, type TokenVerifier } from '../application/token-verifier';
import { isAllowed, permissionExists } from '../domain/permission-matrix';
import type { RequestContext } from '../../../common/auth/request-context';
import { PERMISSION_KEY, PUBLIC_KEY, SERVICE_KEY } from '../../../common/auth/permission.decorator';
import { SIGNATURE_HEADER, verifyRequest } from '../../../common/security/service-signature';
import { loadConfig } from '../../../config';

interface Req {
  headers: Record<string, string | string[] | undefined>;
  method: string;
  originalUrl: string;
  rawBody?: Buffer;
  makannaCtx?: RequestContext;
}

/**
 * Global guard (T-03-06). Deny by default: an operation without @Permission or @Public is refused.
 * Authorization happens here, in the backend; hiding things in the UI is only a convenience.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  private readonly log = new Logger(AuthGuard.name);

  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(TOKEN_VERIFIER) private readonly verifier: TokenVerifier,
  ) {}

  async canActivate(ec: ExecutionContext): Promise<boolean> {
    const targets = [ec.getHandler(), ec.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(SERVICE_KEY, targets)) {
      // Service-to-service (T-05-01): a signed request from the AI service, never a user token.
      const req = ec.switchToHttp().getRequest<Req>();
      const sig = req.headers[SIGNATURE_HEADER];
      const path = req.originalUrl.split('?')[0]!;
      const secret = loadConfig().ai.serviceSecret ?? '';
      if (
        !verifyRequest(
          secret,
          typeof sig === 'string' ? sig : undefined,
          req.method,
          path,
          req.rawBody ?? Buffer.alloc(0),
        )
      )
        throw authRequired();
      return true;
    }
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC_KEY, targets)) return true;
    const permission = this.reflector.getAllAndOverride<string>(PERMISSION_KEY, targets);
    if (!permission || !permissionExists(permission)) {
      this.log.error({ msg: 'operation without a valid permission', permission });
      throw forbidden();
    }
    const req = ec.switchToHttp().getRequest<Req>();
    const header = req.headers['authorization'];
    const token =
      typeof header === 'string' && header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) throw authRequired();
    let ctx: RequestContext;
    try {
      const rid = req.headers['x-request-id'];
      ctx = await this.verifier.verify(token, typeof rid === 'string' ? rid : null);
    } catch {
      throw authRequired();
    }
    if (!isAllowed(permission, ctx.roles)) throw forbidden();
    req.makannaCtx = ctx;
    return true;
  }
}

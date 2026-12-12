import { SetMetadata, createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { RequestContext } from './request-context';

export const PERMISSION_KEY = 'makanna:permission';
export const PUBLIC_KEY = 'makanna:public';
export const SERVICE_KEY = 'makanna:service';

/** Declares the matrix permission an operation needs; must match the operation's `x-permission`. */
export const Permission = (key: string) => SetMetadata(PERMISSION_KEY, key);
/** Opts an operation out of authentication (health probes only). */
export const Public = () => SetMetadata(PUBLIC_KEY, true);
/**
 * A service-to-service operation (x-permission `service`): no user token; the request must carry a valid
 * service signature, checked by `ServiceSignatureGuard` (T-05-01).
 */
export const ServiceOnly = () => SetMetadata(SERVICE_KEY, true);

/** The verified caller, set by the guard. */
export const Ctx = createParamDecorator((_: unknown, ec: ExecutionContext): RequestContext => {
  const req = ec.switchToHttp().getRequest<{ makannaCtx?: RequestContext }>();
  if (!req.makannaCtx) throw new Error('no request context: route is missing @Permission');
  return req.makannaCtx;
});

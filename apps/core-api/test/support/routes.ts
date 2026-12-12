import 'reflect-metadata';
import { RequestMethod } from '@nestjs/common';
import {
  PERMISSION_KEY,
  PUBLIC_KEY,
  SERVICE_KEY,
} from '../../src/common/auth/permission.decorator';

export interface Route {
  method: string;
  /** OpenAPI-style path, for example /api/v1/establishments/{id}. */
  path: string;
  permission: string | null;
}

const EXCLUDED_FROM_PREFIX = /^health\//;

function collectControllers(mod: unknown, seen = new Set<unknown>()): unknown[] {
  if (!mod || seen.has(mod)) return [];
  seen.add(mod);
  const own = (Reflect.getMetadata('controllers', mod as object) as unknown[] | undefined) ?? [];
  const imports = (Reflect.getMetadata('imports', mod as object) as unknown[] | undefined) ?? [];
  return [
    ...own,
    ...imports.flatMap((m) => collectControllers((m as { module?: unknown }).module ?? m, seen)),
  ];
}

/** Every HTTP route the application exposes, read from Nest metadata (no server needed). */
export function discoverRoutes(appModule: unknown): Route[] {
  const routes: Route[] = [];
  for (const ctrl of collectControllers(appModule) as Array<{ prototype: object }>) {
    const base = String(Reflect.getMetadata('path', ctrl) ?? '').replace(/^\/|\/$/g, '');
    const classPublic = Reflect.getMetadata(PUBLIC_KEY, ctrl) === true;
    const classPerm = Reflect.getMetadata(PERMISSION_KEY, ctrl) as string | undefined;
    for (const name of Object.getOwnPropertyNames(ctrl.prototype)) {
      const handler = (ctrl.prototype as Record<string, unknown>)[name];
      if (typeof handler !== 'function' || name === 'constructor') continue;
      const method = Reflect.getMetadata('method', handler) as RequestMethod | undefined;
      if (method === undefined) continue;
      const sub = String(Reflect.getMetadata('path', handler) ?? '').replace(/^\/|\/$/g, '');
      const raw = [base, sub].filter(Boolean).join('/');
      const full = EXCLUDED_FROM_PREFIX.test(raw) ? `/${raw}` : `/api/v1/${raw}`;
      const isPublic = classPublic || Reflect.getMetadata(PUBLIC_KEY, handler) === true;
      const isService = Reflect.getMetadata(SERVICE_KEY, handler) === true;
      const perm =
        (Reflect.getMetadata(PERMISSION_KEY, handler) as string | undefined) ?? classPerm;
      routes.push({
        method: RequestMethod[method]!.toLowerCase(),
        path: full.replace(/:([A-Za-z0-9_]+)/g, '{$1}'),
        permission: isService ? 'service' : isPublic ? 'public' : (perm ?? null),
      });
    }
  }
  return routes;
}

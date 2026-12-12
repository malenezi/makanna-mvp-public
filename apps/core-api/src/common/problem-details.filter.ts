import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import type { Request, Response } from 'express';
import { AppError } from './errors';

/** RFC 9457 problem details for every error. Never leaks stack traces or PII. */
export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail?: string;
  instance?: string;
  code?: string;
}

@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();
    // Body-parser errors (http-errors) carry a safe 4xx status, e.g. 413 for oversized bodies.
    const parserStatus = clientErrorStatus(exception);
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : (parserStatus ?? HttpStatus.INTERNAL_SERVER_ERROR);
    const title =
      exception instanceof HttpException
        ? exception.message
        : parserStatus
          ? 'Invalid request body'
          : 'Internal server error';
    const body: ProblemDetails = {
      type: `https://makanna.invalid/problems/${status}`,
      title,
      status,
      instance: req.originalUrl,
    };
    if (exception instanceof AppError) body.code = exception.code;
    else if (status === HttpStatus.NOT_FOUND) body.code = 'NOT_FOUND';
    else if (parserStatus) body.code = 'VALIDATION_FAILED';
    else if (status >= 500) body.code = 'INTERNAL';
    res.status(status).type('application/problem+json').json(body);
  }
}

function clientErrorStatus(e: unknown): number | undefined {
  if (typeof e !== 'object' || e === null) return undefined;
  const { status, expose } = e as { status?: unknown; expose?: unknown };
  return typeof status === 'number' && status >= 400 && status < 500 && expose === true
    ? status
    : undefined;
}

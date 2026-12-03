/**
 * The HTTP contract shared with the dashboard (`src/lib/api/envelope.ts`):
 * success is `{ data, meta }`, failure is RFC 7807 problem details.
 */

import { randomUUID } from "node:crypto";

import {
  type ArgumentsHost,
  BadRequestException,
  Catch,
  type CallHandler,
  type ExceptionFilter,
  type ExecutionContext,
  HttpException,
  Injectable,
  Logger,
  type NestInterceptor,
} from "@nestjs/common";
import { ThrottlerException } from "@nestjs/throttler";
import type { Request, Response } from "express";
import { map, type Observable } from "rxjs";
import type { z } from "zod";

const TITLES: Record<number, string> = {
  400: "Requisição inválida",
  401: "Não autenticado",
  403: "Acesso negado",
  404: "Recurso não encontrado",
  409: "Conflito",
  429: "Muitas tentativas",
  500: "Erro interno",
};

@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly logger = new Logger("Problem");

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();

    let status = 500;
    let detail = "Algo deu errado do nosso lado. Tente novamente em instantes.";

    if (exception instanceof ThrottlerException) {
      status = 429;
      detail = "Muitas tentativas seguidas. Aguarde um minuto e tente de novo.";
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      detail =
        typeof body === "string"
          ? body
          : typeof (body as { message?: unknown }).message === "string"
            ? (body as { message: string }).message
            : exception.message;
    } else {
      // Unknown errors may carry internals (SQL, paths): log, never echo.
      this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    }

    response
      .status(status)
      .type("application/problem+json")
      .json({
        type: `https://api.madsencapital.com/problems/${status}`,
        title: TITLES[status] ?? "Erro",
        status,
        detail,
        instance: request.originalUrl.split("?")[0],
      });
  }
}

@Injectable()
export class EnvelopeInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      map((data: unknown) => ({
        data: data ?? null,
        meta: { requestId: randomUUID(), generatedAt: new Date().toISOString() },
      })),
    );
  }
}

/** Validates a request body; the first issue becomes the problem's detail. */
export function parseBody<S extends z.ZodType>(schema: S, body: unknown): z.infer<S> {
  const result = schema.safeParse(body ?? {});
  if (!result.success) {
    throw new BadRequestException(result.error.issues[0]?.message ?? "Dados inválidos.");
  }
  return result.data;
}

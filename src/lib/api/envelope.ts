/**
 * Contrato de resposta da API.
 *
 * O envelope e os erros ja seguem o formato da fase 2, mesmo com os mocks da
 * fase 1 — e o que permite trocar so o transporte depois.
 */

export type Meta = {
  requestId: string;
  generatedAt: string;
  [key: string]: unknown;
};

export type Envelope<T> = {
  data: T;
  meta: Meta;
};

/** Erro no formato RFC 7807. */
export type ProblemDetails = {
  /** URI que identifica o tipo do problema. */
  type: string;
  /** Resumo legível, estável para o mesmo `type`. */
  title: string;
  status: number;
  /** Descrição específica desta ocorrência. */
  detail: string;
  /** URI da ocorrência. */
  instance: string;
};

/**
 * Erro tipado que os hooks propagam.
 *
 * Estende `Error` para nao quebrar nada que espere a interface padrao, e carrega
 * o `problem` inteiro para a UI decidir o que mostrar — um 404 pede estado
 * vazio, um 500 pede estado de erro com nova tentativa.
 */
export class ApiError extends Error {
  readonly problem: ProblemDetails;

  constructor(problem: ProblemDetails) {
    super(problem.detail || problem.title);
    this.name = "ApiError";
    this.problem = problem;
  }

  get status(): number {
    return this.problem.status;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

export function problem(
  status: number,
  title: string,
  detail: string,
  instance: string,
): ProblemDetails {
  return {
    type: `https://api.madsencapital.com/problems/${status}`,
    title,
    status,
    detail,
    instance,
  };
}

import { Logger } from '@nestjs/common';
import { request as httpRequest } from 'http';
import { request as httpsRequest } from 'https';
import { HostPolicy, hostProblem, PrivateAddressError, publicLookup } from '../partner-hosts';

export interface PartnerHttpOptions {
  /** For the log: the partner's slug. */
  partner: string;
  baseUrl: string;
  policy: HostPolicy;
  /** Sent as a bearer token and kept out of every log and error. */
  token?: string;
  timeoutMs?: number;
  /** Tries in all, the first included. */
  attempts?: number;
  /** Replaced in tests so they do not wait. */
  sleep?: (ms: number) => Promise<void>;
}

export interface PartnerRequest {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  body?: unknown;
  /** Makes a repeated write safe, at a partner that supports the header. */
  idempotencyKey?: string;
}

export interface PartnerResponse<T> {
  status: number;
  data: T;
}

const MAX_RESPONSE_BYTES = 5 * 1024 * 1024;
const MAX_WAIT_MS = 60_000;
/** Errors raised before anything reached the partner. */
const NOT_SENT = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'EHOSTUNREACH', 'ENETUNREACH']);

/** A partner said no, or did not answer. `status` is absent when there was no answer. */
export class PartnerHttpError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    /** The partner's answer, for the mapper. May hold details: never log it. */
    readonly body?: unknown,
    readonly retryAfterMs?: number,
    /** True when the partner cannot have acted on the request. */
    readonly notActedOn = false,
  ) {
    super(message);
    this.name = 'PartnerHttpError';
  }

  /** Wrong request or setup: trying again changes nothing. */
  get isPermanent(): boolean {
    return (
      this.status !== undefined &&
      this.status >= 300 &&
      this.status < 500 &&
      ![408, 425, 429].includes(this.status)
    );
  }
}

export class PartnerHostError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PartnerHostError';
  }
}

const retryAfter = (value: string | undefined): number | undefined => {
  if (!value) return undefined;
  const ms = /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - Date.now();
  return Number.isFinite(ms) ? Math.min(Math.max(ms, 0), MAX_WAIT_MS) : undefined;
};

/**
 * JSON over HTTPS to one partner: only to its own, allowed host, with a time
 * limit, and with another try only when a repeat cannot do the work twice.
 * Redirects are not followed.
 */
export class PartnerHttpClient {
  private readonly logger = new Logger(PartnerHttpClient.name);
  private readonly base: URL;

  constructor(private readonly options: PartnerHttpOptions) {
    let base: URL;
    try {
      base = new URL(options.baseUrl);
    } catch {
      throw new PartnerHostError('The partner has no valid address');
    }
    const problem = hostProblem(base.hostname, options.policy);
    if (problem) throw new PartnerHostError(problem);
    if (base.protocol !== 'https:' && !(options.policy.allowPrivate && base.protocol === 'http:')) {
      throw new PartnerHostError('A partner is only reached over HTTPS');
    }
    if (base.username || base.password) {
      throw new PartnerHostError('A partner address cannot hold a credential');
    }
    if (!base.pathname.endsWith('/')) base.pathname += '/';
    this.base = base;
  }

  async request<T = unknown>(input: PartnerRequest): Promise<PartnerResponse<T>> {
    const url = new URL(input.path.replace(/^\/+/, ''), this.base);
    // `path` may hold ids a partner gave us; none may lead anywhere else.
    if (url.origin !== this.base.origin || !url.pathname.startsWith(this.base.pathname)) {
      throw new PartnerHostError('The request leaves the partner address');
    }
    const attempts = this.options.attempts ?? 3;
    for (let attempt = 1; ; attempt += 1) {
      const started = Date.now();
      try {
        const response = await this.send<T>(url, input);
        this.log(input, url, response.status, started, attempt);
        return response;
      } catch (error) {
        if (!(error instanceof PartnerHttpError)) throw error;
        this.log(input, url, error.status ?? error.message, started, attempt);
        if (attempt >= attempts || !this.mayRepeat(input, error)) throw error;
        // 1 s, 2 s, 4 s… with a random part, or what the partner asks for.
        const backoff = 1000 * 2 ** (attempt - 1) * (0.5 + Math.random() / 2);
        const sleep =
          this.options.sleep ?? ((ms: number) => new Promise<void>((done) => setTimeout(done, ms)));
        await sleep(error.retryAfterMs ?? backoff);
      }
    }
  }

  private mayRepeat(input: PartnerRequest, error: PartnerHttpError): boolean {
    if (error.isPermanent) return false;
    if (error.notActedOn) return true;
    // It may have been done: repeat only what is harmless to do twice.
    return ['GET', 'PUT', 'DELETE'].includes(input.method) || Boolean(input.idempotencyKey);
  }

  private send<T>(url: URL, input: PartnerRequest): Promise<PartnerResponse<T>> {
    const { token, policy, timeoutMs = 30_000 } = this.options;
    const body = input.body === undefined ? undefined : Buffer.from(JSON.stringify(input.body));
    const headers: Record<string, string | number> = { accept: 'application/json' };
    if (token) headers.authorization = `Bearer ${token}`;
    if (input.idempotencyKey) headers['idempotency-key'] = input.idempotencyKey;
    if (body) {
      headers['content-type'] = 'application/json';
      headers['content-length'] = body.length;
    }

    return new Promise((resolve, reject) => {
      // The limit is on the whole exchange, so a slow drip of bytes ends too.
      const signal = AbortSignal.timeout(timeoutMs);
      const fail = (error: NodeJS.ErrnoException) => {
        if (error instanceof PrivateAddressError) {
          reject(new PartnerHostError(error.message));
        } else if (signal.aborted) {
          reject(new PartnerHttpError(`The partner did not answer within ${timeoutMs / 1000} s`));
        } else {
          reject(
            new PartnerHttpError(
              `The partner could not be reached (${error.code ?? 'connection lost'})`,
              undefined,
              undefined,
              undefined,
              NOT_SENT.has(error.code ?? ''),
            ),
          );
        }
      };
      const send = url.protocol === 'https:' ? httpsRequest : httpRequest;
      const request = send(
        url,
        { method: input.method, headers, signal, agent: false, lookup: publicLookup(policy) as never },
        (response) => {
          const chunks: Buffer[] = [];
          let size = 0;
          response.on('error', fail);
          response.on('data', (chunk: Buffer) => {
            size += chunk.length;
            if (size > MAX_RESPONSE_BYTES) {
              reject(new PartnerHttpError('The partner sent too large an answer'));
              request.destroy();
              return;
            }
            chunks.push(chunk);
          });
          response.on('end', () => {
            const status = response.statusCode ?? 0;
            const text = Buffer.concat(chunks).toString('utf8');
            let data: unknown = text || null;
            let isJson = true;
            try {
              if (text) data = JSON.parse(text);
            } catch {
              isJson = false;
            }
            if (status >= 200 && status < 300) {
              if (isJson) resolve({ status, data: data as T });
              else reject(new PartnerHttpError('The partner sent an answer that is not JSON', status));
              return;
            }
            reject(
              new PartnerHttpError(
                `The partner answered with HTTP ${status}`,
                status,
                data,
                retryAfter(response.headers['retry-after']),
                // Turned away at the door, before any work.
                status === 429,
              ),
            );
          });
        },
      );
      request.on('error', fail);
      request.end(body);
    });
  }

  /** No headers, no body and no query string: those hold tokens and personal details. */
  private log(
    input: PartnerRequest,
    url: URL,
    outcome: number | string,
    started: number,
    attempt: number,
  ): void {
    const line = `${this.options.partner} ${input.method} ${url.pathname} ${outcome} ${Date.now() - started}ms (try ${attempt})`;
    const { token } = this.options;
    this.logger.log(token ? line.split(token).join('[token]') : line);
  }
}

/**
 * Accès à l'API REST du serveur local. Toutes les erreurs sont converties en messages français.
 */
import type { z } from 'zod';
import { centreHeaders } from '@/lib/centre';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly detail?: string,
  ) {
    super(message);
  }
}

const OFFLINE = 'Le serveur local ne répond pas. Relancez le logiciel avec start.bat.';

async function send(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch {
    throw new ApiError(OFFLINE, 0);
  }
}

async function parse<T>(res: Response, schema: z.ZodType<T>): Promise<T> {
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const err = (data ?? {}) as { error?: string; detail?: string };
    throw new ApiError(err.error ?? `Erreur ${res.status}`, res.status, err.detail);
  }
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new ApiError('Réponse inattendue du serveur.', res.status);
  return parsed.data;
}

async function request<T>(method: string, url: string, schema: z.ZodType<T>, body?: unknown): Promise<T> {
  const res = await send(url, {
    method,
    headers: {
      ...centreHeaders(),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return parse(res, schema);
}

export const api = {
  get: <T>(url: string, schema: z.ZodType<T>) => request('GET', url, schema),
  put: <T>(url: string, schema: z.ZodType<T>, body: unknown) => request('PUT', url, schema, body),
  post: <T>(url: string, schema: z.ZodType<T>, body: unknown) => request('POST', url, schema, body),
  del: <T>(url: string, schema: z.ZodType<T>) => request('DELETE', url, schema),

  /** GET qui renvoie null sur 404 (ex. aucun import en cours). */
  getOrNull: async <T>(url: string, schema: z.ZodType<T>): Promise<T | null> => {
    const res = await send(url, { method: 'GET', headers: centreHeaders() });
    if (res.status === 404) return null;
    return parse(res, schema);
  },

  /** Envoi d'un fichier brut (le nom part dans l'en-tête x-file-name). */
  upload: async <T>(
    url: string,
    file: File,
    schema: z.ZodType<T>,
    extraHeaders: Record<string, string> = {},
  ): Promise<T> => {
    const res = await send(url, {
      method: 'POST',
      headers: {
        ...centreHeaders(),
        ...extraHeaders,
        'Content-Type': 'application/octet-stream',
        'x-file-name': encodeURIComponent(file.name),
      },
      body: file,
    });
    return parse(res, schema);
  },
};

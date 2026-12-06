/**
 * Protections HTTP du serveur local.
 *
 * - Hôte : seules les requêtes adressées à 127.0.0.1:<port> ou localhost:<port> sont servies.
 *   Cela bloque le « DNS rebinding » (un site malveillant qui ferait pointer son nom vers 127.0.0.1).
 * - Origine : une requête portant un en-tête Origin doit venir de l'application elle-même.
 * - En-têtes : CSP stricte, pas de CORS, pas de mise en cache des réponses de l'API.
 */
import type { FastifyInstance } from 'fastify';

export interface SecurityOptions {
  /** Port effectivement écouté (connu après le démarrage). */
  getPort: () => number;
  /** Origines supplémentaires autorisées (serveur de développement Vite uniquement). */
  extraOrigins?: string[];
}

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  // Les composants (Radix, animations) posent des styles en ligne : autorisés, sans risque d'exécution de code.
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
].join('; ');

const FORBIDDEN = {
  error: 'Accès refusé : cette application n’est accessible que depuis ce poste, à l’adresse 127.0.0.1.',
};

export function registerSecurity(app: FastifyInstance, opts: SecurityOptions): void {
  app.addHook('onRequest', async (req, reply) => {
    const port = opts.getPort();
    const allowedHosts = [`127.0.0.1:${port}`, `localhost:${port}`];
    const host = (req.headers.host ?? '').toLowerCase();
    if (!allowedHosts.includes(host)) return reply.code(403).send(FORBIDDEN);

    const origin = req.headers.origin;
    if (origin) {
      const allowedOrigins = [...allowedHosts.map((h) => `http://${h}`), ...(opts.extraOrigins ?? [])];
      if (!allowedOrigins.includes(origin.toLowerCase())) return reply.code(403).send(FORBIDDEN);
    }
  });

  app.addHook('onSend', async (req, reply, payload) => {
    reply.header('Content-Security-Policy', CSP);
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('X-Frame-Options', 'DENY');
    reply.header('Referrer-Policy', 'no-referrer');
    reply.header('Cross-Origin-Opener-Policy', 'same-origin');
    reply.header('Cross-Origin-Resource-Policy', 'same-origin');
    reply.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    if (req.url.startsWith('/api/')) reply.header('Cache-Control', 'no-store');
    return payload;
  });
}

/** Vrai si la connexion TCP vient de la machine locale. */
export function isLoopback(remoteAddress: string | undefined): boolean {
  return remoteAddress === '127.0.0.1' || remoteAddress === '::1' || remoteAddress === '::ffff:127.0.0.1';
}

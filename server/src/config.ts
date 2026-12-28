import 'dotenv/config';

const parseOrigins = (raw: string | undefined): string[] => {
  const source = raw && raw.trim().length > 0 ? raw : 'http://localhost:5173';
  return source
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
};

const customBotThinkMs = process.env.BOT_THINK_MS
  ? Math.max(10, Number.parseInt(process.env.BOT_THINK_MS, 10) || 650)
  : null;

export const config = {
  port: Number.parseInt(process.env.PORT || '3001', 10) || 3001,
  tableCount: Math.max(1, Number.parseInt(process.env.TABLE_COUNT || '2', 10) || 2),
  clientOrigins: parseOrigins(process.env.CLIENT_ORIGIN),
  turnTimeoutMs: Math.max(3000, Number.parseInt(process.env.TURN_TIMEOUT_MS || '15000', 10) || 15000),
  claimTimeoutMs: Math.max(2000, Number.parseInt(process.env.CLAIM_TIMEOUT_MS || '8000', 10) || 8000),
  botThinkMs: customBotThinkMs ?? 650,
  botThinkMinMs: customBotThinkMs ?? 400,
  botThinkMaxMs: customBotThinkMs ?? 900,
  disconnectGraceMs: Math.max(5000, Number.parseInt(process.env.DISCONNECT_GRACE_MS || '15000', 10) || 15000),
};

export function getNaturalBotDelayMs(): number {
  if (config.botThinkMinMs >= config.botThinkMaxMs) {
    return config.botThinkMinMs;
  }
  const span = config.botThinkMaxMs - config.botThinkMinMs;
  return config.botThinkMinMs + Math.floor(Math.random() * (span + 1));
}

export function isOriginAllowed(origin: string | undefined): boolean {
  if (!origin) return true; // Izinkan health check, curl, atau client non-browser
  if (config.clientOrigins.includes('*')) return true;
  const normalized = origin.trim().replace(/\/+$/, '');
  return config.clientOrigins.includes(normalized);
}

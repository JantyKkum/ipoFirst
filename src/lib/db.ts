import { env } from "cloudflare:workers";

export interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ success: boolean; meta?: Record<string, unknown> }>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
  batch<T = Record<string, unknown>>(
    statements: D1PreparedStatementLike[]
  ): Promise<Array<{ results?: T[]; success: boolean }>>;
}

interface WorkerEnvLike {
  DB?: D1DatabaseLike;
  OPENAI_BASE_URL?: string;
  OPENAI_API_KEY?: string;
  OPENAI_MODEL?: string;
}

export function getWorkerEnv(): WorkerEnvLike {
  return (env ?? {}) as unknown as WorkerEnvLike;
}

export function getDb(): D1DatabaseLike {
  const db = getWorkerEnv().DB;
  if (!db) {
    throw new Error(
      "Cloudflare D1 binding `DB` is not configured. Check cloudflare.config.ts / wrangler bindings."
    );
  }
  return db;
}

export function genId(): string {
  return crypto.randomUUID().replace(/-/g, "");
}

export function toIsoString(val: unknown): string {
  if (val == null) return new Date().toISOString();
  if (typeof val === "number") {
    const d = new Date(val);
    return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
  }
  const str = String(val).trim();
  if (/^\d{10,13}$/.test(str)) {
    const d = new Date(Number(str));
    return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
  }
  const d = new Date(str);
  return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

export function toBool(val: unknown): boolean {
  return val === true || val === 1 || val === "1" || val === "true";
}

export function toNullableBool(val: unknown): boolean | null {
  if (val === null || val === undefined) return null;
  return toBool(val);
}

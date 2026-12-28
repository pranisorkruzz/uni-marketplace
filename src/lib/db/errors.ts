type PgError = {
  code?: string;
  constraint?: string;
  detail?: string;
  table?: string;
  message?: string;
};

function pgError(error: unknown): PgError | null {
  if (typeof error !== "object" || error === null) return null;
  return error as PgError;
}

export function isUniqueViolation(error: unknown, constraint?: string): boolean {
  const pg = pgError(error);
  if (!pg || pg.code !== "23505") return false;
  return constraint ? pg.constraint === constraint : true;
}

export function isForeignKeyViolation(error: unknown, constraint?: string): boolean {
  const pg = pgError(error);
  if (!pg || pg.code !== "23503") return false;
  return constraint ? pg.constraint === constraint : true;
}

export function uniqueViolationConstraint(error: unknown): string | undefined {
  const pg = pgError(error);
  return pg?.code === "23505" ? pg.constraint : undefined;
}

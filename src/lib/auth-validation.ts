export const SESSION_VALIDATION_TTL_MS = 60_000;

export function isFreshSessionValidation(validatedAt: unknown) {
  return typeof validatedAt === "number" && Date.now() - validatedAt < SESSION_VALIDATION_TTL_MS;
}

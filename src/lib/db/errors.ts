// Errors the repositories raise for conflicts and bad values that the database would otherwise reject with a raw SQLite error.
export class StaleStateError extends Error {
  constructor() {
    super("stale write: server has a newer state");
    this.name = "StaleStateError";
  }
}

// A value that passed the route's shape check but breaks a store rule (unknown tag, skill, or group). Routes map it to 422.
export class StoreValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StoreValidationError";
  }
}

// Runs a write and turns a SQLite constraint failure (a CHECK, FK or UNIQUE the route did not catch) into StoreValidationError.
export function guardConstraints<T>(fn: () => T): T {
  try {
    return fn();
  } catch (err) {
    if (err instanceof Error && "code" in err && typeof (err as { code: unknown }).code === "string" && (err as { code: string }).code.startsWith("SQLITE_CONSTRAINT")) {
      throw new StoreValidationError(err.message);
    }
    throw err;
  }
}

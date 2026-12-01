import { defineConfig } from "vitest/config";

// The suite is pure unit tests, but module transform on a slow machine can
// eat the 5s default before a test body even runs. 30s keeps `npm test`
// green on modest hardware without hiding real hangs.
export default defineConfig({
  test: { testTimeout: 30_000 },
});

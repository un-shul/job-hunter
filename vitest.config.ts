import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "core",
          include: ["packages/core/src/**/*.test.ts"],
          environment: "node",
        },
      },
      {
        test: {
          name: "server",
          include: ["apps/server/src/**/*.test.ts"],
          environment: "node",
          // Server tests use a real Postgres test database (ADR 0008: repositories aren't mocked).
          globalSetup: ["apps/server/src/test-support/global-setup.ts"],
        },
      },
    ],
  },
});

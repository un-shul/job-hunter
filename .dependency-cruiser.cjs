/**
 * Architectural rules, checked by `npm run deps:check` (part of `npm run check`).
 * See ADR 0001 (package boundaries) and ADR 0008 (layers inside server modules).
 * @type {import('dependency-cruiser').IConfiguration}
 */
module.exports = {
  forbidden: [
    {
      name: "no-circular",
      severity: "error",
      from: {},
      to: { circular: true },
    },

    // ---- Package boundaries (ADR 0001) ----
    {
      name: "core-is-pure",
      comment: "packages/core is the domain layer: no app code, no frameworks, no drivers.",
      severity: "error",
      from: { path: "^packages/core/" },
      to: { path: ["^apps/", "node_modules/(pg|pg-boss|kysely|fastify|pino|react|react-dom|@tanstack)/"] },
    },
    {
      name: "core-no-node-builtins",
      comment: "core also runs in the browser and must stay free of I/O: no Node built-ins.",
      severity: "error",
      from: { path: "^packages/core/" },
      to: { dependencyTypes: ["core"] },
    },
    {
      name: "web-not-server",
      comment: "The web app talks to the server over HTTP only. Shared types come from core.",
      severity: "error",
      from: { path: "^apps/web/" },
      to: { path: "^apps/server/" },
    },
    {
      name: "server-not-web",
      severity: "error",
      from: { path: "^apps/server/" },
      to: { path: "^apps/web/" },
    },

    // ---- Layers inside server modules (ADR 0008) ----
    {
      name: "controllers-use-services",
      comment: "Controllers and job handlers go through a service, never straight to a repository.",
      severity: "error",
      from: { path: "\\.(controller|jobs)\\.ts$" },
      to: { path: "\\.repository\\.ts$" },
    },
    {
      name: "services-do-not-depend-upward",
      severity: "error",
      from: { path: "\\.service\\.ts$" },
      to: { path: "\\.(controller|jobs)\\.ts$" },
    },
    {
      name: "repositories-only-persist",
      comment: "Repositories talk to the database only.",
      severity: "error",
      from: { path: "\\.repository\\.ts$" },
      to: { path: "\\.(controller|jobs|service)\\.ts$" },
    },
    {
      name: "no-foreign-repository",
      comment:
        "A module uses only its own repository. Other modules are reached through their service. " +
        "Test files are exempt: like main.ts, they are composition roots that wire modules together.",
      severity: "error",
      from: { path: "^apps/server/src/modules/([^/]+)/", pathNot: "\\.test\\.ts$" },
      to: { path: "\\.repository\\.ts$", pathNot: "^apps/server/src/modules/$1/" },
    },
    {
      name: "platform-is-not-a-feature",
      comment: "platform/ is infrastructure and must not depend on feature modules.",
      severity: "error",
      from: { path: "^apps/server/src/platform/" },
      to: { path: "^apps/server/src/modules/" },
    },

    // ---- Dependency hygiene (npm hoists packages, so make undeclared imports fail) ----
    {
      name: "no-undeclared-dependencies",
      comment: "Every imported package must be declared in the importing workspace's package.json.",
      severity: "error",
      from: { pathNot: "\\.test\\.tsx?$|/test-support/|(^|/)vite\\.config\\.ts$" },
      to: { dependencyTypes: ["npm-no-pkg", "npm-unknown"] },
    },
    {
      name: "no-dev-dependencies-at-runtime",
      severity: "error",
      from: { path: "^(packages|apps)/[^/]+/src/", pathNot: "\\.test\\.tsx?$|/test-support/" },
      to: { dependencyTypes: ["npm-dev"] },
    },
  ],
  options: {
    // Record imports of npm packages but don't walk into them. Do NOT put node_modules in `exclude`:
    // excluded modules vanish from the graph with their edges, which silently disables the package rules below.
    doNotFollow: { path: "node_modules" },
    exclude: { path: "(^|/)dist/" },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.base.json" },
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "types", "default"],
      extensions: [".ts", ".tsx", ".js", ".mjs"],
    },
  },
};

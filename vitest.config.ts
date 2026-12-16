import { defineConfig } from "vitest/config";
import path from "path";

const templateRoot = path.resolve(import.meta.dirname);

export default defineConfig({
  root: templateRoot,
  resolve: {
    alias: {
      "@": path.resolve(templateRoot, "client", "src"),
      "@shared": path.resolve(templateRoot, "shared"),
      "@assets": path.resolve(templateRoot, "attached_assets"),
    },
  },
  test: {
    environment: "node",
    environmentMatchGlobs: [["client/**/*.test.tsx", "jsdom"]],
    setupFiles: ["./client/src/test/setup.ts"],
    // shared/ ficava de fora: um teste escrito ali nunca rodava e passava a
    // falsa impressão de estar coberto.
    include: ["server/**/*.test.ts", "server/**/*.spec.ts", "shared/**/*.test.ts", "client/**/*.test.{ts,tsx}", "client/**/*.spec.{ts,tsx}"],
  },
});

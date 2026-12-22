import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["tests-agente/**/*.test.ts"],
    // Carga .env.local (Supabase) y .env.test.local (cuentas de prueba).
    env: loadEnv("test", process.cwd(), ""),
    // Claude puede tardar en contestar.
    testTimeout: 120000,
    hookTimeout: 30000,
  },
});

import { defineConfig } from "vitest/config";
import base from "./vitest.agente.config.mjs";

export default defineConfig({
  ...base,
  test: {
    ...base.test,
    include: ["evals/**/*.eval.ts"],
    silent: false,
    // Una corrida entera es un solo test.
    testTimeout: 900000,
  },
});

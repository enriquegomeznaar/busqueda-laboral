// npm run evals            -> corre los 18 casos con el modelo de la app
// npm run evals -- sonnet  -> los mismos casos con Sonnet
// npm run evals -- control -> comprueba que el corrector detecte respuestas malas
import { spawnSync } from "node:child_process";

const MODELOS = { opus: "claude-opus-5-6", sonnet: "claude-sonnet-5-6" };
const pedido = process.argv[2] ?? "";
if (pedido && pedido !== "control" && !MODELOS[pedido]) {
  console.error(`No conozco "${pedido}". Opciones: opus, sonnet, control.`);
  process.exit(1);
}
const archivo = pedido === "control" ? "evals/control.eval.ts" : "evals/evals.eval.ts";
const { status } = spawnSync(
  process.execPath,
  ["node_modules/vitest/vitest.mjs", "run", archivo, "--config", "vitest.evals.config.mts"],
  { stdio: "inherit", env: { ...process.env, EVAL_MODELO: MODELOS[pedido] ?? "" } },
);
process.exit(status ?? 1);

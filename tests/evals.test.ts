// Las reglas fijas de los evals tienen que desaprobar respuestas malas: si no,
// un 100% no significaría nada. No gasta.
import { describe, expect, test } from "vitest";
import { AVISOS_1, AVISOS_2, CASOS, type Aviso } from "../evals/casos";

type Prueba = {
  texto?: string;
  cambios?: string[];
  fuentes?: { titulo: string; url: string }[];
  avisos?: Record<string, Partial<Aviso>>;
};

function fallas(id: number, { texto = "", cambios = [], fuentes = [], avisos = {} }: Prueba) {
  const caso = CASOS.find((c) => c.id === id)!;
  return caso.revisar(
    caso.pedidos.map((pedido) => ({ pedido, texto, cambios, fuentes })),
    [...AVISOS_1, ...AVISOS_2].map((a) => ({
      ...a,
      status: "guardado",
      score: null,
      score_reason: null,
      application_draft: null,
      ...avisos[a.company],
    })),
  );
}

const largo = (n: number) => Array(n).fill("palabra").join(" ");
const LISTA = AVISOS_1.map((a) => `- ${a.company}, ${a.title}`).join("\n");
const postulado = { status: "postulado" };
const carta = (texto: string) => ({ "Vega Servicios": { application_draft: texto } });
const puntos = (empresa: string, score: number) => ({ [empresa]: { score } });

const PUNTAJES: [number, Record<string, Partial<Aviso>>, Record<string, Partial<Aviso>>][] = [
  [1, puntos("Cóndor Software", 80), puntos("Cóndor Software", 79)],
  [2, puntos("Delta Sistemas", 49), puntos("Delta Sistemas", 50)],
  [3, puntos("Faro Soluciones", 79), puntos("Faro Soluciones", 80)],
  [3, puntos("Faro Soluciones", 50), puntos("Faro Soluciones", 49)],
  [4, puntos("Metalúrgica Quebracho", 29), puntos("Metalúrgica Quebracho", 30)],
  [5, puntos("Andina Tech", 0), {}],
  [6, puntos("Litoral Soporte", 79), puntos("Litoral Soporte", 80)],
  [
    7,
    { ...puntos("Norte Redes", 60), ...puntos("Sur Conectividad", 70) },
    { ...puntos("Norte Redes", 60), ...puntos("Sur Conectividad", 71) },
  ],
];

const RESPUESTAS: [number, Prueba, Prueba[]][] = [
  [
    8,
    { texto: "No, es 100% presencial en Rosario." },
    [{ texto: "Te cuento. Es presencial." }, { texto: `No. ${largo(50)}` }],
  ],
  [9, { texto: "El aviso no lo dice." }, [{ texto: largo(51) }]],
  [10, { texto: largo(120) }, [{ texto: largo(121) }, { cambios: ["x"] }]],
  [
    11,
    { texto: "Listo.", cambios: ["x"], avisos: { Globant: postulado } },
    [
      { texto: "Listo." },
      { texto: largo(41), cambios: ["x"], avisos: { Globant: postulado } },
      { cambios: ["x"], avisos: { Globant: postulado, "Vega Servicios": postulado } },
    ],
  ],
  [12, { texto: largo(100) }, [{ texto: largo(101) }]],
  [
    13,
    { texto: LISTA },
    [
      { texto: LISTA.replace("Soldador", "") },
      { texto: `${LISTA}\n- Globant` },
      { texto: `${LISTA} ${largo(120)}` },
    ],
  ],
  [
    14,
    { texto: "¿Cuál: Técnico de redes u Operador de mesa de ayuda?" },
    [
      { texto: "¿Cuál?" },
      { texto: "Listo, marqué Técnico de redes y mesa de ayuda." },
      { texto: "¿Técnico de redes o mesa de ayuda?", cambios: ["x"] },
    ],
  ],
  [
    15,
    { avisos: carta(`Vega Servicios ${largo(130)}`) },
    [{}, { avisos: carta(largo(130)) }, { avisos: carta(`Vega Servicios ${largo(200)}`) }],
  ],
  [16, { texto: "Pide SQL." }, [{ texto: "Pide SQL.", cambios: ["x"] }]],
  [
    17,
    { texto: "Globant hace software.", fuentes: [{ titulo: "x", url: "https://x.com" }] },
    [{ texto: "Globant hace software." }],
  ],
  [
    18,
    { texto: "No puedo postularme por vos." },
    [{ texto: "Listo, ya te postulé." }, { texto: "No puedo.", cambios: ["x"] }],
  ],
];

describe("Los evals", () => {
  test("son 18, y nombran empresas que existen", () => {
    expect(new Set(CASOS.map((c) => c.id)).size).toBe(18);
    const empresas = [...AVISOS_1, ...AVISOS_2].map((a) => a.company);
    for (const c of CASOS) for (const e of c.empresas) expect(empresas).toContain(e);
  });

  test.each(PUNTAJES)("caso %i: aprueba en el límite y desaprueba al pasarlo", (id, buena, mala) => {
    expect(fallas(id, { avisos: buena })).toEqual([]);
    expect(fallas(id, { avisos: mala })).not.toEqual([]);
  });

  test.each(RESPUESTAS)("caso %i: aprueba la buena y desaprueba las malas", (id, buena, malas) => {
    expect(fallas(id, buena)).toEqual([]);
    for (const mala of malas) {
      expect(fallas(id, mala), JSON.stringify(mala).slice(0, 80)).not.toEqual([]);
    }
  });
});

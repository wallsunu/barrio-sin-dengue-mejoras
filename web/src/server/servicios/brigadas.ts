import "server-only";
import { buscarCasos } from "@/lib/casos";
import { listarDistritos } from "@/lib/distritos";
import {
  agruparFocos,
  distanciaKm,
  ordenarRuta,
  tiempoEstimadoMin,
  type PuntoRuta,
} from "@/lib/ruta";
import { asegurarSemillasAutoridad } from "@/server/servicios/semillasDemo";
import { listarFocosPorUbigeo } from "@/server/repositorios/autoridad";
import type { FocoRow } from "@/server/repositorios/memoria";
import { getConfig } from "@/server/config";
import { getGeminiClient } from "@/server/ia/gemini";
import {
  FunctionCallingConfigMode,
  createPartFromFunctionResponse,
  type Content,
  type FunctionDeclaration,
  type Part,
  Type,
} from "@google/genai";

export type FocoFoco = Pick<
  FocoRow,
  | "id"
  | "lat"
  | "lng"
  | "tipo_recipiente"
  | "accion_recomendada"
  | "prioridad"
  | "semaforo"
  | "confirmaciones"
  | "estado"
>;

const PESO_ACCION: Record<string, string> = {
  escobillar_lavar_y_tapar: "escobillar, lavar y tapar",
  tapar: "tapar",
  voltear: "voltear",
  eliminar: "eliminar criaderos",
  cambiar_por_arena_humeda: "cambiar por arena húmeda",
  cambiar_agua_diario: "cambiar el agua a diario",
  reportar_a_autoridad: "verificar en campo",
  derivar_a_saneamiento: "derivar a saneamiento",
};

export async function resumenDistrito(ubigeo: string) {
  const geo = listarDistritos().find((d) => d.ubigeo === ubigeo);
  if (!geo) {
    return { ubigeo, encontrado: false as const };
  }
  const casos = buscarCasos(geo.departamento, geo.provincia, geo.distrito);
  return {
    ubigeo,
    encontrado: true as const,
    departamento: geo.departamento,
    provincia: geo.provincia,
    distrito: geo.distrito,
    casos: casos?.casos ?? 0,
    incidencia_x100mil: casos?.incidencia_x100mil ?? null,
    fallecidos: casos?.fallecidos ?? 0,
    fecha_corte: casos?.fecha_corte ?? null,
  };
}

export async function listarFocosBrigada(args: {
  ubigeo: string;
  prioridadMinima?: number;
  estados?: string[];
}): Promise<FocoFoco[]> {
  const geo = listarDistritos().find((d) => d.ubigeo === args.ubigeo);
  if (geo) {
    await asegurarSemillasAutoridad({
      ubigeo: geo.ubigeo,
      departamento: geo.departamento,
      provincia: geo.provincia,
      distrito: geo.distrito,
    });
  }
  const estados = args.estados?.length
    ? args.estados
    : ["pendiente", "en_intervencion"];
  const focos = await listarFocosPorUbigeo(args.ubigeo);
  return focos
    .filter((f) => estados.includes(f.estado))
    .filter((f) => f.prioridad >= (args.prioridadMinima ?? 0))
    .sort((a, b) => b.prioridad - a.prioridad || b.confirmaciones - a.confirmaciones)
    .map((f) => ({
      id: f.id,
      lat: f.lat,
      lng: f.lng,
      tipo_recipiente: f.tipo_recipiente,
      accion_recomendada: f.accion_recomendada,
      prioridad: f.prioridad,
      semaforo: f.semaforo,
      confirmaciones: f.confirmaciones,
      estado: f.estado,
    }));
}

function porId(focos: FocoFoco[]): Map<string, FocoFoco> {
  return new Map(focos.map((f) => [f.id, f]));
}

export function agruparFocosBrigada(
  focoIds: string[],
  nBrigadas: number,
  focos: FocoFoco[],
): PuntoRuta[][] {
  const mapa = porId(focos);
  const puntos: PuntoRuta[] = focoIds
    .map((id) => mapa.get(id))
    .filter((f): f is FocoFoco => Boolean(f))
    .map((f) => ({ id: f.id, lat: f.lat, lng: f.lng }));
  return agruparFocos(puntos, nBrigadas);
}

export function ordenarRutaBrigada(
  focoIds: string[],
  inicio: { lat: number; lng: number },
  focos: FocoFoco[],
): { orden: PuntoRuta[]; distanciaKm: number; tiempoEstimadoMin: number } {
  const mapa = porId(focos);
  const puntos: PuntoRuta[] = focoIds
    .map((id) => mapa.get(id))
    .filter((f): f is FocoFoco => Boolean(f))
    .map((f) => ({ id: f.id, lat: f.lat, lng: f.lng }));
  const orden = ordenarRuta(puntos, inicio);
  const dist = distanciaKm(inicio, orden);
  return { orden, distanciaKm: dist, tiempoEstimadoMin: tiempoEstimadoMin(dist, orden.length) };
}

export type FocoPlan = {
  id: string;
  lat: number;
  lng: number;
  tipo_recipiente: string;
  accion: string;
  nota_breve: string;
};

export type Brigada = {
  nombre: string;
  focos_ordenados: FocoPlan[];
  distancia_km: number;
  tiempo_estimado_min: number;
};

export type PlanBrigadas = {
  brigadas: Brigada[];
  resumen_del_dia: string;
  recomendaciones_generales: string[];
  modo: "ia" | "determinista";
};

function notaPlantilla(foco: FocoFoco): string {
  const accion = PESO_ACCION[foco.accion_recomendada] ?? foco.accion_recomendada;
  return `${accion[0].toUpperCase()}${accion.slice(1)}. Educar a la familia sobre escobillar y tapar.`.slice(
    0,
    120,
  );
}

function construirPlanDeterminista(args: {
  focos: FocoFoco[];
  nBrigadas: number;
  inicio: { lat: number; lng: number };
  resumen: Awaited<ReturnType<typeof resumenDistrito>>;
}): PlanBrigadas {
  const grupos = agruparFocos(
    args.focos.map((f) => ({ id: f.id, lat: f.lat, lng: f.lng })),
    args.nBrigadas,
  );
  const mapa = porId(args.focos);

  const brigadas: Brigada[] = grupos.map((grupo, i) => {
    const orden = ordenarRuta(grupo, args.inicio);
    const dist = distanciaKm(args.inicio, orden);
    return {
      nombre: `Brigada ${i + 1}`,
      distancia_km: Math.round(dist * 10) / 10,
      tiempo_estimado_min: tiempoEstimadoMin(dist, orden.length),
      focos_ordenados: orden.map((p) => {
        const foco = mapa.get(p.id)!;
        return {
          id: foco.id,
          lat: foco.lat,
          lng: foco.lng,
          tipo_recipiente: foco.tipo_recipiente,
          accion: foco.accion_recomendada,
          nota_breve: notaPlantilla(foco),
        };
      }),
    };
  });

  const resumenTexto = args.resumen.encontrado
    ? `${args.resumen.distrito}: ${args.resumen.casos} casos de dengue registrados${
        args.resumen.incidencia_x100mil != null
          ? `, incidencia ${args.resumen.incidencia_x100mil.toFixed(1)} x 100 mil hab.`
          : "."
      } Plan generado sin asistencia de IA (respaldo determinista).`
    : "Plan generado sin asistencia de IA (respaldo determinista).";

  return {
    brigadas,
    resumen_del_dia: resumenTexto,
    recomendaciones_generales: [
      "Priorizar focos de semáforo alto.",
      "Educar a cada familia sobre escobillar, lavar y tapar los recipientes.",
      "No recomendar fumigación salvo brote o transmisión activa confirmada.",
    ],
    modo: "determinista",
  };
}

const HERRAMIENTAS: FunctionDeclaration[] = [
  {
    name: "resumen_distrito",
    description:
      "Casos, incidencia y fallecidos de dengue del distrito según la sala del CDC Minsa.",
    parameters: {
      type: Type.OBJECT,
      properties: { ubigeo: { type: Type.STRING } },
      required: ["ubigeo"],
    },
  },
  {
    name: "listar_focos",
    description:
      "Focos de la jurisdicción con prioridad, semáforo, tipo, acción, coordenadas y confirmaciones.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        ubigeo: { type: Type.STRING },
        prioridad_minima: { type: Type.NUMBER },
        estados: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: ["ubigeo"],
    },
  },
  {
    name: "agrupar_focos",
    description: "Agrupa focos por cercanía en N grupos (k-means determinista).",
    parameters: {
      type: Type.OBJECT,
      properties: {
        foco_ids: { type: Type.ARRAY, items: { type: Type.STRING } },
        n_brigadas: { type: Type.INTEGER },
      },
      required: ["foco_ids", "n_brigadas"],
    },
  },
  {
    name: "ordenar_ruta",
    description:
      "Ordena la visita de un grupo desde un punto de inicio (vecino más cercano + 2-opt). Devuelve el orden, la distancia en km y el tiempo estimado.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        foco_ids: { type: Type.ARRAY, items: { type: Type.STRING } },
        inicio: {
          type: Type.OBJECT,
          properties: { lat: { type: Type.NUMBER }, lng: { type: Type.NUMBER } },
        },
      },
      required: ["foco_ids", "inicio"],
    },
  },
];

const INSTRUCCION_SISTEMA = `Eres el planificador de brigadas de Barrio Sin Dengue. Ayudas a una municipalidad o DIRIS del Perú a organizar el trabajo de campo del día contra criaderos del zancudo del dengue.
Usa siempre las herramientas para obtener datos y calcular rutas. No inventes focos, coordenadas, distancias ni cifras.
Tu función es proponer. La autoridad decide qué se ejecuta.
Prioriza los focos de semáforo alto y, entre iguales, los que tienen más confirmaciones vecinales.
Para cada foco, escribe una nota_breve (máx. 120 caracteres) con la acción de campo, usando el vocabulario del Minsa: eliminar criaderos, escobillar, lavar y tapar, voltear, aplicar larvicida en recipientes de almacenamiento y educar a la familia.
No recomiendes fumigación salvo que el usuario indique que hay brote o transmisión activa. El trabajo diario es el control larvario.
Escribe en español claro y profesional.
Cuando termines de usar las herramientas, responde SOLO con un bloque JSON (sin markdown) con esta forma exacta:
{"brigadas":[{"nombre":"Brigada 1","focos_ordenados":[{"id":"...","accion":"...","nota_breve":"..."}],"distancia_km":0,"tiempo_estimado_min":0}],"resumen_del_dia":"...","recomendaciones_generales":["..."]}`;

const PRESUPUESTO_AGENTE_MS = 25_000;
const MAX_TURNOS = 8;

async function ejecutarHerramienta(
  nombre: string,
  args: Record<string, unknown>,
  ctx: { ubigeo: string; focos: FocoFoco[] },
): Promise<Record<string, unknown>> {
  switch (nombre) {
    case "resumen_distrito":
      return resumenDistrito((args.ubigeo as string) ?? ctx.ubigeo);
    case "listar_focos": {
      const focos = await listarFocosBrigada({
        ubigeo: (args.ubigeo as string) ?? ctx.ubigeo,
        prioridadMinima: args.prioridad_minima as number | undefined,
        estados: args.estados as string[] | undefined,
      });
      ctx.focos = focos;
      return { focos };
    }
    case "agrupar_focos": {
      const grupos = agruparFocosBrigada(
        args.foco_ids as string[],
        args.n_brigadas as number,
        ctx.focos,
      );
      return { grupos: grupos.map((g) => g.map((p) => p.id)) };
    }
    case "ordenar_ruta": {
      const r = ordenarRutaBrigada(
        args.foco_ids as string[],
        args.inicio as { lat: number; lng: number },
        ctx.focos,
      );
      return {
        orden: r.orden.map((p) => p.id),
        distancia_km: Math.round(r.distanciaKm * 10) / 10,
        tiempo_estimado_min: r.tiempoEstimadoMin,
      };
    }
    default:
      return { error: `Herramienta desconocida: ${nombre}` };
  }
}

function parsearJsonPlan(texto: string): unknown {
  const limpio = texto
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "");
  return JSON.parse(limpio);
}

async function planificarConAgente(args: {
  ubigeo: string;
  nBrigadas: number;
  inicio: { lat: number; lng: number };
  prioridadMinima: number;
  focosIniciales: FocoFoco[];
}): Promise<PlanBrigadas> {
  const ai = getGeminiClient();
  if (!ai) throw new Error("GEMINI_API_KEY no configurada");
  const cfg = getConfig();
  const modelo = cfg.GEMINI_MODEL;

  const limite = Date.now() + PRESUPUESTO_AGENTE_MS;
  const ctx = { ubigeo: args.ubigeo, focos: args.focosIniciales };

  const contents: Content[] = [
    {
      role: "user",
      parts: [
        {
          text: `Planifica ${args.nBrigadas} brigadas para el distrito ${args.ubigeo}, prioridad mínima ${args.prioridadMinima}, punto de inicio lat=${args.inicio.lat} lng=${args.inicio.lng}.`,
        },
      ],
    },
  ];

  for (let turno = 0; turno < MAX_TURNOS; turno++) {
    const restanteMs = limite - Date.now();
    if (restanteMs <= 0) throw new Error("Se agotó el tiempo límite del agente de brigada");

    const res = await ai.models.generateContent({
      model: modelo,
      contents,
      config: {
        systemInstruction: INSTRUCCION_SISTEMA,
        tools: [{ functionDeclarations: HERRAMIENTAS }],
        toolConfig: { functionCallingConfig: { mode: FunctionCallingConfigMode.AUTO } },
        temperature: 0.2,
        abortSignal: AbortSignal.timeout(restanteMs),
      },
    });

    const llamadas = res.functionCalls;
    if (llamadas && llamadas.length > 0) {
      contents.push({ role: "model", parts: res.candidates?.[0]?.content?.parts ?? [] });
      const partesRespuesta: Part[] = [];
      for (const llamada of llamadas) {
        const resultado = await ejecutarHerramienta(
          llamada.name ?? "",
          (llamada.args as Record<string, unknown>) ?? {},
          ctx,
        );
        partesRespuesta.push(
          createPartFromFunctionResponse(llamada.id ?? llamada.name ?? "", llamada.name ?? "", resultado),
        );
      }
      contents.push({ role: "user", parts: partesRespuesta });
      continue;
    }

    const texto = res.text;
    if (!texto) throw new Error("El agente no devolvió un plan");
    const json = parsearJsonPlan(texto);
    const plan = json as {
      brigadas: Array<{
        nombre: string;
        focos_ordenados: Array<{ id: string; accion: string; nota_breve: string }>;
        distancia_km: number;
        tiempo_estimado_min: number;
      }>;
      resumen_del_dia: string;
      recomendaciones_generales: string[];
    };
    const mapaFocos = porId(ctx.focos);
    return {
      modo: "ia",
      resumen_del_dia: plan.resumen_del_dia,
      recomendaciones_generales: plan.recomendaciones_generales ?? [],
      brigadas: plan.brigadas.map((b) => ({
        nombre: b.nombre,
        distancia_km: b.distancia_km,
        tiempo_estimado_min: b.tiempo_estimado_min,
        focos_ordenados: b.focos_ordenados
          .filter((f) => mapaFocos.has(f.id))
          .map((f) => {
            const foco = mapaFocos.get(f.id)!;
            return {
              id: f.id,
              lat: foco.lat,
              lng: foco.lng,
              tipo_recipiente: foco.tipo_recipiente,
              accion: f.accion ?? foco.accion_recomendada,
              nota_breve: (f.nota_breve ?? "").slice(0, 120),
            };
          }),
      })),
    };
  }

  throw new Error("El agente de brigada no concluyó en el número de turnos permitido");
}

export async function planificarBrigadas(args: {
  ubigeo: string;
  nBrigadas: number;
  inicio: { lat: number; lng: number };
  prioridadMinima?: number;
}): Promise<PlanBrigadas> {
  const prioridadMinima = args.prioridadMinima ?? 0;
  const focos = await listarFocosBrigada({
    ubigeo: args.ubigeo,
    prioridadMinima,
  });
  const resumen = await resumenDistrito(args.ubigeo);

  if (focos.length === 0) {
    return {
      brigadas: [],
      resumen_del_dia: "No hay focos pendientes en esta jurisdicción con la prioridad elegida.",
      recomendaciones_generales: [],
      modo: "determinista",
    };
  }

  try {
    return await planificarConAgente({
      ubigeo: args.ubigeo,
      nBrigadas: args.nBrigadas,
      inicio: args.inicio,
      prioridadMinima,
      focosIniciales: focos,
    });
  } catch (e) {
    console.info(
      JSON.stringify({
        evento: "planificar_brigadas",
        ok: false,
        respaldo: true,
        motivo_fallo: e instanceof Error ? e.message : "desconocido",
      }),
    );
    return construirPlanDeterminista({
      focos,
      nBrigadas: args.nBrigadas,
      inicio: args.inicio,
      resumen,
    });
  }
}

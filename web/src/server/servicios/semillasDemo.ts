import "server-only";
import { randomUUID } from "crypto";
import { calcularPrioridad } from "@/lib/prioridad";
import { centroAproxDistrito, listarDistritos } from "@/lib/distritos";
import { insertarFoco } from "@/server/repositorios/focos";
import { listarFocosPorUbigeo } from "@/server/repositorios/autoridad";
import { memoriaFocos, type FocoRow } from "@/server/repositorios/memoria";
import { getSupabase } from "@/lib/supabase";

const TIPOS = [
  "llanta",
  "tanque_cisterna",
  "balde_bidon_cilindro",
  "florero",
  "botella_lata_envase",
] as const;

const ACCIONES = [
  "eliminar",
  "escobillar_lavar_y_tapar",
  "voltear",
  "cambiar_por_arena_humeda",
  "reportar_a_autoridad",
] as const;

/** Si no hay focos en el distrito (modo memoria), crea 8 de demo para el panel. */
export async function asegurarSemillasAutoridad(args: {
  ubigeo: string;
  departamento: string;
  provincia: string;
  distrito: string;
}): Promise<void> {
  // Con Supabase real no sembramos desde la API (usa scripts/seed.ts)
  if (getSupabase()) return;

  const existentes = await listarFocosPorUbigeo(args.ubigeo);
  const porNombre = memoriaFocos.filter(
    (f) =>
      (f.distrito ?? "").toUpperCase() === args.distrito.toUpperCase() &&
      (f.departamento ?? "").toUpperCase() === args.departamento.toUpperCase(),
  );
  // Si ya hay masa crítica de demo, no volver a sembrar
  if (Math.max(existentes.length, porNombre.length) >= 6) return;

  const geo = listarDistritos().find((d) => d.ubigeo === args.ubigeo);
  const centro =
    (geo && centroAproxDistrito(geo)) ??
    centroAproxDistrito({
      ubigeo: args.ubigeo,
      departamento: args.departamento,
      provincia: args.provincia,
      distrito: args.distrito,
      clave: "",
    }) ?? { lat: -12.0464, lng: -77.0428 };

  const ahora = Date.now();
  const plantillas: Array<Partial<FocoRow> & { offset: [number, number] }> = [
    { offset: [0.002, 0.001], semaforo: "alta", estado: "pendiente", espacio: "publico", visible_en_mapa: true },
    { offset: [-0.0015, 0.002], semaforo: "alta", estado: "pendiente", espacio: "publico", visible_en_mapa: true },
    { offset: [0.001, -0.002], semaforo: "media", estado: "en_intervencion", espacio: "publico", visible_en_mapa: true },
    { offset: [-0.002, -0.001], semaforo: "media", estado: "pendiente", espacio: "publico", visible_en_mapa: true },
    { offset: [0.003, 0.002], semaforo: "baja", estado: "pendiente", espacio: "publico", visible_en_mapa: true },
    { offset: [-0.003, 0.0015], semaforo: "baja", estado: "resuelto", espacio: "publico", visible_en_mapa: true },
    { offset: [0.0015, 0.003], semaforo: "alta", estado: "pendiente", espacio: "casa", visible_en_mapa: false },
    { offset: [-0.001, -0.0025], semaforo: "media", estado: "pendiente", espacio: "casa", visible_en_mapa: false },
  ];

  for (let i = 0; i < plantillas.length; i++) {
    const p = plantillas[i];
    const tipo = TIPOS[i % TIPOS.length];
    const accion = ACCIONES[i % ACCIONES.length];
    const nivel_riesgo = p.semaforo === "alta" ? "alto" : p.semaforo === "media" ? "medio" : "bajo";
    const nivel_confianza = p.semaforo === "baja" ? "media" : "alta";
    const confianza = p.semaforo === "alta" ? 0.92 : p.semaforo === "media" ? 0.7 : 0.45;
    const desglose = calcularPrioridad({
      analisis: {
        nivel_riesgo,
        nivel_confianza,
        posible_organismo_visible: i === 0 ? "posibles_larvas_o_pupas" : "no_se_puede_determinar",
      },
      confirmaciones: i % 3,
      incidenciaX100mil: 500,
      diasDesdeUltimoReporte: i,
    });
    const creado = new Date(ahora - i * 3600_000).toISOString();
    await insertarFoco({
      id: randomUUID(),
      lat: centro.lat + p.offset![0],
      lng: centro.lng + p.offset![1],
      ubigeo: args.ubigeo,
      departamento: args.departamento,
      provincia: args.provincia,
      distrito: args.distrito,
      espacio: p.espacio as FocoRow["espacio"],
      visible_en_mapa: Boolean(p.visible_en_mapa),
      tipo_recipiente: tipo,
      accion_recomendada: accion,
      confianza_ia: confianza,
      nivel_riesgo,
      nivel_confianza,
      semaforo_matriz: desglose.semaforo_matriz,
      explicacion_ia: `Semilla de demo: ${tipo.replace(/_/g, " ")}.`,
      confirmaciones: i % 3,
      prioridad: desglose.prioridad,
      semaforo: desglose.semaforo,
      desglose_prioridad: desglose,
      estado: p.estado as FocoRow["estado"],
      foto_despues_path: null,
      unidad_municipal: null,
      prioridad_ajustada: null,
      ajustado_por_autoridad: false,
      motivo_derivacion: null,
      nota_cierre: null,
      foto_cierre_path: null,
      es_demo: true,
      creado_en: creado,
      actualizado_en: creado,
    });
  }
}

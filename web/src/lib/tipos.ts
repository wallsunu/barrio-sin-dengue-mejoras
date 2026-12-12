import { z } from "zod";

export const MotivoRechazo = z.enum([
  "borrosa",
  "oscura",
  "no_relacionada",
  "persona_en_primer_plano",
  "sin_recipiente_visible",
  "captura_o_meme",
  "objeto_irrelevante",
  "angulo_sin_boca_visible",
  "no_se_pudo_analizar",
]);

// TODO(verificar con Minsa): docs/procedimientos_minsa_dengue.md no distingue
// aniegos o desagües fecales abiertos de los criaderos de Aedes aegypti (serían
// más bien de Culex, riesgo distinto). No se agrega un tipo_recipiente ni una
// accion_recomendada nuevos (p. ej. `aniego_desague` / `derivar_a_saneamiento`)
// hasta tener esa fuente oficial; mientras tanto esos casos caen en `otro`.
export const TipoRecipiente = z.enum([
  "tanque_cisterna",
  "balde_bidon_cilindro",
  "llanta",
  "botella_lata_envase",
  "florero",
  "bebedero_animales",
  "planta_acuatica_bambu",
  "maceta_plato",
  "canaleta_techo",
  "piscina_armable",
  "inservibles_acumulados",
  "charco_agua_estancada",
  "otro",
]);

export const AccionRecomendada = z.enum([
  "escobillar_lavar_y_tapar",
  "tapar",
  "voltear",
  "eliminar",
  "cambiar_por_arena_humeda",
  "cambiar_agua_diario",
  "reportar_a_autoridad",
]);

export const TriEstado = z.enum(["si", "no", "no_se_puede_determinar"]);
export const TapaEstado = z.enum([
  "si",
  "no",
  "no_aplica",
  "no_se_puede_determinar",
]);

export const OrigenAnalisis = z.enum(["ia", "manual"]);

/** Estado físico observable del recipiente (categoría de la app, no es contenido sanitario). */
export const EstadoRecipiente = z.enum([
  "con_agua_limpia_o_estancada",
  "vacio_destapado",
  "vacio_tapado",
  "seco_boca_arriba",
  "no_se_puede_determinar",
]);

/** Señales visuales cortas que respaldan la lectura del modelo. Lista corta, nunca un diagnóstico. */
export const SenalVisual = z.enum([
  "paredes_con_restos_organicos",
  "agua_turbia_o_verdosa",
  "vegetacion_o_musgo",
  "acumulacion_de_basura",
  "sin_senales_particulares",
]);

/**
 * Reemplaza a `larvas_visibles` (B2): nunca afirma una certeza absoluta.
 * Solo "posibles" larvas o pupas, nunca "confirmado".
 */
export const PosibleOrganismoVisible = z.enum([
  "ninguno_visible",
  "posibles_larvas_o_pupas",
  "no_se_puede_determinar",
]);

/** Qué tan peligroso es el recipiente desde el punto de vista entomológico (B1). */
export const NivelRiesgo = z.enum(["alto", "medio", "bajo"]);

/** Qué tan segura está la IA de lo que observó en la foto (B1), separado del riesgo. */
export const NivelConfianza = z.enum(["alta", "media", "baja"]);

/**
 * Orden de campos pensado para favorecer el "visual grounding" (B2): primero
 * la validez, luego lo observable en la imagen, después la clasificación y al
 * final la interpretación (riesgo/confianza/recomendación). Si cambias el
 * orden, actualiza también `ESQUEMA_ANALISIS`/`propertyOrdering` en
 * `server/ia/analizar-con-modelo.ts` y `prompts/analisis_foto.md`.
 */
export const AnalisisSchema = z.object({
  es_valida: z.boolean(),
  motivo_rechazo: MotivoRechazo.nullable(),
  estado_recipiente: EstadoRecipiente.nullable(),
  agua_visible: TriEstado,
  senales_visuales: z.array(SenalVisual).max(5).default([]),
  posible_organismo_visible: PosibleOrganismoVisible,
  tiene_tapa: TapaEstado,
  tipo_recipiente: TipoRecipiente.nullable(),
  nivel_confianza: NivelConfianza,
  nivel_riesgo: NivelRiesgo.nullable(),
  recomendacion_inmediata: z.string().max(160),
  accion_recomendada: AccionRecomendada.nullable(),
  explicacion: z.string().max(240),
  // Legado: numérico 0-1, se sigue guardando por compatibilidad con datos
  // semilla y con la columna `confianza_ia` de Supabase. Se deriva de
  // `nivel_confianza`/`nivel_riesgo` en el servidor, nunca lo decide el
  // modelo por separado (ver lib/prioridad.ts).
  confianza_ia: z.number().min(0).max(1).default(0),
  origen_analisis: OrigenAnalisis.default("ia"),
});

export type Analisis = z.infer<typeof AnalisisSchema>;
export type TipoRecipienteId = z.infer<typeof TipoRecipiente>;
export type AccionRecomendadaId = z.infer<typeof AccionRecomendada>;
export type MotivoRechazoId = z.infer<typeof MotivoRechazo>;
export type NivelRiesgoId = z.infer<typeof NivelRiesgo>;
export type NivelConfianzaId = z.infer<typeof NivelConfianza>;
export type PosibleOrganismoVisibleId = z.infer<typeof PosibleOrganismoVisible>;
export type EstadoRecipienteId = z.infer<typeof EstadoRecipiente>;
export type SemaforoNivel = "alta" | "media" | "baja";
/**
 * Flujo lineal del Panel de Autoridad v2 (C0): pendiente → en_revision →
 * en_intervencion → resuelto, con una salida a "derivado" (deriva a otra
 * entidad o no procede) desde cualquier estado no terminal. `descartado` se
 * conserva por compatibilidad con datos y flujos previos (Bloque B/C1), pero
 * el flujo nuevo usa "derivado" con `motivo_derivacion` obligatorio. Ver
 * `TRANSICIONES_VALIDAS_FOCO` para las transiciones permitidas.
 */
export type EstadoFoco =
  | "pendiente"
  | "en_revision"
  | "en_intervencion"
  | "resuelto"
  | "derivado"
  | "descartado";
export type TipoEspacio = "publico" | "casa";

/** Transiciones válidas del flujo lineal (Panel de Autoridad v2). */
export const TRANSICIONES_VALIDAS_FOCO: Record<EstadoFoco, EstadoFoco[]> = {
  pendiente: ["en_revision", "derivado", "descartado"],
  en_revision: ["en_intervencion", "derivado", "descartado"],
  en_intervencion: ["resuelto", "derivado", "descartado"],
  resuelto: [],
  derivado: [],
  descartado: [],
};

export function transicionValida(
  actual: EstadoFoco,
  nuevo: EstadoFoco,
): boolean {
  return TRANSICIONES_VALIDAS_FOCO[actual]?.includes(nuevo) ?? false;
}

/** Unidad municipal a cargo de la intervención (Panel de Autoridad v2). */
export const UnidadMunicipal = z.enum([
  "limpieza_publica",
  "parques_y_jardines",
  "salud_y_sanidad",
  "fiscalizacion",
]);
export type UnidadMunicipalId = z.infer<typeof UnidadMunicipal>;

export const ETIQUETAS_UNIDAD_MUNICIPAL: Record<UnidadMunicipalId, string> = {
  limpieza_publica: "Limpieza Pública",
  parques_y_jardines: "Parques y Jardines",
  salud_y_sanidad: "Salud y Sanidad",
  fiscalizacion: "Fiscalización",
};

/** Sugerencia conservadora de unidad municipal por tipo de recipiente. */
export function unidadMunicipalSugerida(
  tipo: TipoRecipienteId,
): UnidadMunicipalId {
  if (tipo === "canaleta_techo" || tipo === "piscina_armable") {
    return "parques_y_jardines";
  }
  if (tipo === "inservibles_acumulados") return "limpieza_publica";
  return "salud_y_sanidad";
}

/** Motivo obligatorio al derivar un foco o marcarlo "no procede" (Panel de Autoridad v2). */
export const MotivoDerivacion = z.enum([
  "diris",
  "sedapal",
  "mml",
  "no_corresponde",
]);
export type MotivoDerivacionId = z.infer<typeof MotivoDerivacion>;

export const ETIQUETAS_MOTIVO_DERIVACION: Record<MotivoDerivacionId, string> = {
  diris: "Derivado a DIRIS (control larvario/vigilancia)",
  sedapal: "Derivado a SEDAPAL (aniego/red)",
  mml: "Derivado a MML (vía metropolitana)",
  no_corresponde: "Sin evidencia suficiente / No corresponde",
};

export const ETIQUETAS_RECIPIENTE: Record<TipoRecipienteId, string> = {
  tanque_cisterna: "Tanque o cisterna",
  balde_bidon_cilindro: "Balde, bidón o cilindro",
  llanta: "Llanta",
  botella_lata_envase: "Botella, lata o envase",
  florero: "Florero",
  bebedero_animales: "Bebedero de animales",
  planta_acuatica_bambu: "Planta acuática o bambú",
  maceta_plato: "Plato de maceta",
  canaleta_techo: "Canaleta o techo",
  piscina_armable: "Piscina armable",
  inservibles_acumulados: "Inservibles acumulados",
  charco_agua_estancada: "Charco de agua estancada",
  otro: "Otro recipiente",
};

/**
 * Riesgo entomológico base por tipo de recipiente (B1), usado cuando no hay
 * lectura de la IA (reporte manual, A1) o para rellenar datos semilla
 * antiguos. Basado en docs/procedimientos_minsa_dengue.md §4.1: los
 * recipientes rígidos que acumulan y guardan agua son el foco principal;
 * los que el Minsa pide vaciar o cambiar a diario tienen menor riesgo
 * mientras se siga esa recomendación.
 */
/** Etiquetas en español para el diagnóstico de la IA (Panel de Autoridad v2, punto 3). */
export const ETIQUETAS_AGUA_VISIBLE: Record<z.infer<typeof TriEstado>, string> = {
  si: "Agua visible",
  no: "Sin agua visible",
  no_se_puede_determinar: "No se pudo determinar",
};

export const ETIQUETAS_ORGANISMO_VISIBLE: Record<
  PosibleOrganismoVisibleId,
  string
> = {
  ninguno_visible: "Ningún organismo visible",
  posibles_larvas_o_pupas: "Posibles larvas o pupas",
  no_se_puede_determinar: "No se pudo determinar",
};

export const ETIQUETAS_SENAL_VISUAL: Record<z.infer<typeof SenalVisual>, string> = {
  paredes_con_restos_organicos: "Paredes con restos orgánicos",
  agua_turbia_o_verdosa: "Agua turbia o verdosa",
  vegetacion_o_musgo: "Vegetación o musgo",
  acumulacion_de_basura: "Acumulación de basura",
  sin_senales_particulares: "Sin señales particulares",
};

export const RIESGO_BASE_POR_TIPO: Record<TipoRecipienteId, z.infer<typeof NivelRiesgo>> = {
  tanque_cisterna: "alto",
  balde_bidon_cilindro: "alto",
  llanta: "alto",
  piscina_armable: "alto",
  inservibles_acumulados: "alto",
  charco_agua_estancada: "alto",
  canaleta_techo: "medio",
  botella_lata_envase: "medio",
  maceta_plato: "medio",
  otro: "medio",
  florero: "bajo",
  bebedero_animales: "bajo",
  planta_acuatica_bambu: "bajo",
};

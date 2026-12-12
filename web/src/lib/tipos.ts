import { z } from "zod";

export const MotivoRechazo = z.enum([
  "borrosa",
  "oscura",
  "no_relacionada",
  "persona_en_primer_plano",
  "sin_recipiente_visible",
  "no_se_pudo_analizar",
]);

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

export const AnalisisSchema = z.object({
  es_valida: z.boolean(),
  motivo_rechazo: MotivoRechazo.nullable(),
  tipo_recipiente: TipoRecipiente.nullable(),
  agua_visible: TriEstado,
  tiene_tapa: TapaEstado,
  larvas_visibles: TriEstado,
  confianza_ia: z.number().min(0).max(1),
  explicacion: z.string().max(240),
  accion_recomendada: AccionRecomendada.nullable(),
  origen_analisis: OrigenAnalisis.default("ia"),
});

export type Analisis = z.infer<typeof AnalisisSchema>;
export type TipoRecipienteId = z.infer<typeof TipoRecipiente>;
export type AccionRecomendadaId = z.infer<typeof AccionRecomendada>;
export type SemaforoNivel = "alta" | "media" | "baja";
export type EstadoFoco =
  | "pendiente"
  | "en_intervencion"
  | "resuelto"
  | "descartado";
export type TipoEspacio = "publico" | "casa";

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

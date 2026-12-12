import "server-only";
import type {
  Analisis,
  EstadoFoco,
  MotivoDerivacionId,
  SemaforoNivel,
  TipoEspacio,
  UnidadMunicipalId,
} from "@/lib/tipos";
import type { DesglosePrioridad } from "@/lib/prioridad";

export type FocoRow = {
  id: string;
  lat: number;
  lng: number;
  ubigeo: string | null;
  departamento: string | null;
  provincia: string | null;
  distrito: string | null;
  espacio: TipoEspacio;
  visible_en_mapa: boolean;
  tipo_recipiente: string;
  accion_recomendada: string;
  confianza_ia: number;
  explicacion_ia: string | null;
  confirmaciones: number;
  prioridad: number;
  semaforo: SemaforoNivel;
  // B1: riesgo entomológico y certeza visual por separado, y el semáforo que
  // salió solo de esa matriz (antes de que la prioridad numérica lo suba).
  nivel_riesgo: string | null;
  nivel_confianza: string;
  semaforo_matriz: SemaforoNivel;
  desglose_prioridad: DesglosePrioridad | null;
  estado: EstadoFoco;
  foto_despues_path: string | null;
  es_demo: boolean;
  creado_en: string;
  actualizado_en: string;
  // Panel de Autoridad v2 (C0): override y datos de cierre/derivación.
  // Requieren la migración 005 en Supabase; en memoria funcionan desde ya.
  unidad_municipal: UnidadMunicipalId | null;
  prioridad_ajustada: SemaforoNivel | null;
  ajustado_por_autoridad: boolean;
  motivo_derivacion: MotivoDerivacionId | null;
  nota_cierre: string | null;
  foto_cierre_path: string | null;
};

export type ReporteRow = {
  id: string;
  foco_id: string;
  dispositivo_id: string;
  foto_path: string | null;
  foto_hash: string | null;
  analisis: Analisis;
  consentimiento: Record<string, unknown> | null;
  es_demo: boolean;
  creado_en: string;
};

export type ConfirmacionRow = {
  id: string;
  foco_id: string;
  dispositivo_id: string;
  foto_path: string | null;
  creado_en: string;
};

export type HistorialRow = {
  id: string;
  foco_id: string;
  estado_anterior: FocoRow["estado"] | null;
  estado_nuevo: FocoRow["estado"];
  nota: string | null;
  autoridad: string | null;
  creado_en: string;
};

const g = globalThis as unknown as {
  __bsd_focos?: FocoRow[];
  __bsd_reportes?: ReporteRow[];
  __bsd_confirmaciones?: ConfirmacionRow[];
  __bsd_rechazos?: {
    dispositivo_id: string;
    motivo: string;
    foto_hash: string | null;
    creado_en: string;
  }[];
  __bsd_historial?: HistorialRow[];
  __bsd_fotos_memoria?: Map<string, string>;
};

export const memoriaFocos = (g.__bsd_focos ??= []);
export const memoriaReportes = (g.__bsd_reportes ??= []);
export const memoriaConfirmaciones = (g.__bsd_confirmaciones ??= []);
export const memoriaRechazos = (g.__bsd_rechazos ??= []);
export const memoriaHistorial = (g.__bsd_historial ??= []);
/** path → data URL (solo demo sin Supabase Storage) */
export const memoriaFotos = (g.__bsd_fotos_memoria ??= new Map<string, string>());

import distance from "@turf/distance";
import { point } from "@turf/helpers";

export const RADIO_METROS = 30;
export const VENTANA_HORAS = 48;

export type PuntoFoco = {
  id: string;
  lat: number;
  lng: number;
  espacio: "publico" | "casa";
  estado: string;
  creado_en: string | Date;
};

export function metrosEntre(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  return distance(point([a.lng, a.lat]), point([b.lng, b.lat]), {
    units: "meters",
  });
}

export function dentroDeVentana(
  creadoEn: string | Date,
  ahora: Date = new Date(),
): boolean {
  const t = typeof creadoEn === "string" ? new Date(creadoEn) : creadoEn;
  return ahora.getTime() - t.getTime() <= VENTANA_HORAS * 3600 * 1000;
}

export function esDuplicado(
  candidato: { lat: number; lng: number; espacio: "publico" | "casa" },
  foco: PuntoFoco,
  ahora: Date = new Date(),
): boolean {
  if (foco.espacio !== candidato.espacio) return false;
  if (metrosEntre(candidato, foco) >= RADIO_METROS) return false;
  // Panel de Autoridad v2 (C0): en_revision también cuenta como activo para
  // la deduplicación, igual que pendiente y en_intervencion, porque es un
  // paso intermedio del mismo flujo (antes de este cambio no existía).
  const activo =
    foco.estado === "pendiente" ||
    foco.estado === "en_revision" ||
    foco.estado === "en_intervencion";
  if (!activo && !dentroDeVentana(foco.creado_en, ahora)) return false;
  return true;
}

export function encontrarFocoDuplicado(
  candidato: { lat: number; lng: number; espacio: "publico" | "casa" },
  focos: PuntoFoco[],
  ahora: Date = new Date(),
): PuntoFoco | null {
  for (const f of focos) {
    if (esDuplicado(candidato, f, ahora)) return f;
  }
  return null;
}

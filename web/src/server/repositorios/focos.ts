import "server-only";
import { randomUUID } from "crypto";
import { metrosEntre } from "@/lib/agrupacion";
import { getSupabase } from "@/lib/supabase";
import {
  memoriaConfirmaciones,
  memoriaFocos,
  memoriaRechazos,
  memoriaReportes,
  type FocoRow,
  type ReporteRow,
} from "./memoria";

/**
 * Registra una foto rechazada (B1): nunca crea un foco, solo queda en
 * `rechazos` para transparencia y para el antiabuso de 9.4.
 */
export async function insertarRechazo(args: {
  dispositivo_id: string;
  motivo: string;
  foto_hash?: string | null;
}): Promise<void> {
  const creado_en = new Date().toISOString();
  const sb = getSupabase();
  if (sb) {
    await sb.from("rechazos").insert({
      id: randomUUID(),
      dispositivo_id: args.dispositivo_id,
      motivo: args.motivo,
      foto_hash: args.foto_hash ?? null,
      creado_en,
    });
    return;
  }
  memoriaRechazos.push({
    dispositivo_id: args.dispositivo_id,
    motivo: args.motivo,
    foto_hash: args.foto_hash ?? null,
    creado_en,
  });
}

export async function listarFocosVisiblesBbox(args: {
  minLat: number;
  minLng: number;
  maxLat: number;
  maxLng: number;
}): Promise<FocoRow[]> {
  const sb = getSupabase();
  if (sb) {
    const { data, error } = await sb
      .from("focos")
      .select("*")
      .eq("visible_en_mapa", true)
      .neq("estado", "descartado")
      .gte("lat", args.minLat)
      .lte("lat", args.maxLat)
      .gte("lng", args.minLng)
      .lte("lng", args.maxLng);
    if (error) throw error;
    return (data ?? []) as FocoRow[];
  }
  return memoriaFocos.filter(
    (f) =>
      f.visible_en_mapa &&
      f.estado !== "descartado" &&
      f.lat >= args.minLat &&
      f.lat <= args.maxLat &&
      f.lng >= args.minLng &&
      f.lng <= args.maxLng,
  );
}

// Panel de Autoridad v2 (C0): en_revision también es activo, mismo motivo
// que en lib/agrupacion.ts.
const ACTIVOS: ReadonlyArray<FocoRow["estado"]> = [
  "pendiente",
  "en_revision",
  "en_intervencion",
];

/**
 * D1: focos públicos activos cerca de un punto, para ofrecer "Confirmar
 * que sigue aquí (+1)" antes de crear un reporte nuevo. Nunca devuelve
 * focos de vivienda (espacio = "casa"), sin importar el radio.
 */
export async function listarFocosPublicosCercanos(args: {
  lat: number;
  lng: number;
  radioMetros: number;
}): Promise<FocoRow[]> {
  // Caja un poco más ancha que el radio exacto para filtrar antes del
  // cálculo preciso (1 grado de latitud ≈ 111 km).
  const delta = (args.radioMetros * 1.5) / 111_000;
  const sb = getSupabase();
  let candidatos: FocoRow[];
  if (sb) {
    const { data, error } = await sb
      .from("focos")
      .select("*")
      .eq("espacio", "publico")
      .in("estado", ACTIVOS)
      .gte("lat", args.lat - delta)
      .lte("lat", args.lat + delta)
      .gte("lng", args.lng - delta)
      .lte("lng", args.lng + delta);
    if (error) throw error;
    candidatos = (data ?? []) as FocoRow[];
  } else {
    candidatos = memoriaFocos.filter(
      (f) =>
        f.espacio === "publico" &&
        ACTIVOS.includes(f.estado) &&
        Math.abs(f.lat - args.lat) <= delta &&
        Math.abs(f.lng - args.lng) <= delta,
    );
  }
  return candidatos.filter(
    (f) => metrosEntre({ lat: args.lat, lng: args.lng }, f) <= args.radioMetros,
  );
}

export async function obtenerFoco(id: string): Promise<FocoRow | null> {
  const sb = getSupabase();
  if (sb) {
    const { data, error } = await sb.from("focos").select("*").eq("id", id).maybeSingle();
    if (error) throw error;
    return data as FocoRow | null;
  }
  return memoriaFocos.find((f) => f.id === id) ?? null;
}

export async function listarFocosCercanos(args: {
  lat: number;
  lng: number;
  espacio: string;
}): Promise<FocoRow[]> {
  // Caja ~100 m para filtrar antes del cálculo exacto
  const delta = 0.001;
  const sb = getSupabase();
  if (sb) {
    const { data, error } = await sb
      .from("focos")
      .select("*")
      .eq("espacio", args.espacio)
      .gte("lat", args.lat - delta)
      .lte("lat", args.lat + delta)
      .gte("lng", args.lng - delta)
      .lte("lng", args.lng + delta);
    if (error) throw error;
    return (data ?? []) as FocoRow[];
  }
  return memoriaFocos.filter(
    (f) =>
      f.espacio === args.espacio &&
      Math.abs(f.lat - args.lat) <= delta &&
      Math.abs(f.lng - args.lng) <= delta,
  );
}

export async function subirFotoConfirmacion(
  focoId: string,
  confirmacionId: string,
  foto: Buffer,
): Promise<string | null> {
  const sb = getSupabase();
  if (!sb) return `memoria/${focoId}/confirmaciones/${confirmacionId}.jpg`;
  const path = `confirmaciones/${focoId}/${confirmacionId}.jpg`;
  const { error } = await sb.storage.from("fotos").upload(path, foto, {
    contentType: "image/jpeg",
    upsert: true,
  });
  if (error) {
    console.info(
      JSON.stringify({
        evento: "upload_foto_confirmacion",
        ok: false,
        error: error.message,
      }),
    );
    return null;
  }
  return path;
}

export async function insertarFoco(foco: FocoRow): Promise<FocoRow> {
  const sb = getSupabase();
  if (sb) {
    const { data, error } = await sb.from("focos").insert(foco).select("*").single();
    if (error) throw error;
    return data as FocoRow;
  }
  memoriaFocos.push(foco);
  return foco;
}

export async function actualizarFoco(
  id: string,
  patch: Partial<FocoRow>,
): Promise<FocoRow> {
  const sb = getSupabase();
  if (sb) {
    const { data, error } = await sb
      .from("focos")
      .update({ ...patch, actualizado_en: new Date().toISOString() })
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw error;
    return data as FocoRow;
  }
  const i = memoriaFocos.findIndex((f) => f.id === id);
  if (i < 0) throw new Error("Foco no encontrado");
  memoriaFocos[i] = {
    ...memoriaFocos[i],
    ...patch,
    actualizado_en: new Date().toISOString(),
  };
  return memoriaFocos[i];
}

export async function insertarReporte(reporte: ReporteRow): Promise<ReporteRow> {
  const sb = getSupabase();
  if (sb) {
    const { data, error } = await sb
      .from("reportes")
      .insert(reporte)
      .select("*")
      .single();
    if (error) {
      if (error.code === "23505") {
        const { data: existente } = await sb
          .from("reportes")
          .select("*")
          .eq("id", reporte.id)
          .single();
        if (existente) return existente as ReporteRow;
      }
      throw error;
    }
    return data as ReporteRow;
  }
  const existe = memoriaReportes.find((r) => r.id === reporte.id);
  if (existe) return existe;
  memoriaReportes.push(reporte);
  return reporte;
}

export async function contarReportesHoy(dispositivoId: string): Promise<number> {
  const desde = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const sb = getSupabase();
  if (sb) {
    const { count, error } = await sb
      .from("reportes")
      .select("*", { count: "exact", head: true })
      .eq("dispositivo_id", dispositivoId)
      .gte("creado_en", desde);
    if (error) throw error;
    return count ?? 0;
  }
  return memoriaReportes.filter(
    (r) => r.dispositivo_id === dispositivoId && r.creado_en >= desde,
  ).length;
}

export async function obtenerReportePorId(id: string): Promise<ReporteRow | null> {
  const sb = getSupabase();
  if (sb) {
    const { data } = await sb.from("reportes").select("*").eq("id", id).maybeSingle();
    return (data as ReporteRow) ?? null;
  }
  return memoriaReportes.find((r) => r.id === id) ?? null;
}

export async function insertarConfirmacion(args: {
  id: string;
  foco_id: string;
  dispositivo_id: string;
  foto_path?: string | null;
}): Promise<"ok" | "duplicado"> {
  const sb = getSupabase();
  const creado_en = new Date().toISOString();
  const foto_path = args.foto_path ?? null;
  if (sb) {
    const { error } = await sb.from("confirmaciones").insert({
      id: args.id,
      foco_id: args.foco_id,
      dispositivo_id: args.dispositivo_id,
      foto_path,
      creado_en,
    });
    if (error) {
      if (error.code === "23505") return "duplicado";
      throw error;
    }
    return "ok";
  }
  if (
    memoriaConfirmaciones.some(
      (c) =>
        c.foco_id === args.foco_id && c.dispositivo_id === args.dispositivo_id,
    )
  ) {
    return "duplicado";
  }
  memoriaConfirmaciones.push({
    id: args.id,
    foco_id: args.foco_id,
    dispositivo_id: args.dispositivo_id,
    foto_path,
    creado_en,
  });
  return "ok";
}

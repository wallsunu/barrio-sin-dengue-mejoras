import { NextResponse } from "next/server";
import { z } from "zod";
import { fail, ok } from "@/lib/api";
import { analizarFoto } from "@/server/servicios/analizarFoto";
import { firmarAnalisis } from "@/server/ia/analisis-token";

// El análisis tiene un presupuesto interno de ~25 s (ver analizar-con-modelo.ts);
// se deja margen para la subida de la foto y el resto de la petición.
export const maxDuration = 30;

const Espacio = z.enum(["publico", "casa"]);

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const archivo = form.get("foto");
    const espacioRaw = form.get("espacio") ?? "publico";
    const dispositivoRaw = form.get("dispositivo_id");
    const dispositivo_id =
      typeof dispositivoRaw === "string" && dispositivoRaw ? dispositivoRaw : null;

    const espacioParsed = Espacio.safeParse(espacioRaw);
    if (!espacioParsed.success) {
      return NextResponse.json(
        fail("ESPACIO_INVALIDO", "Elige si es espacio público o tu casa."),
        { status: 400 },
      );
    }

    if (!(archivo instanceof File)) {
      return NextResponse.json(
        fail("SIN_FOTO", "Falta la foto. Tómala o elígela de la galería."),
        { status: 400 },
      );
    }

    const mime = archivo.type || "image/jpeg";
    const buffer = Buffer.from(await archivo.arrayBuffer());
    const data = await analizarFoto({
      buffer,
      mime,
      espacio: espacioParsed.data,
      dispositivo_id,
    });

    // Solo se firma un token cuando hay un análisis real y válido de la IA.
    // Un respaldo honesto o una foto rechazada nunca generan un token: el
    // vecino no puede enviar un reporte a partir de eso (ver A1).
    const analisis_token =
      data.analisis_disponible && data.analisis.es_valida
        ? firmarAnalisis(data.foto_hash, data.analisis)
        : null;

    return NextResponse.json(ok({ ...data, analisis_token }));
  } catch (e) {
    const err = e as { codigo?: string; status?: number; message?: string };
    return NextResponse.json(
      fail(
        err.codigo ?? "ERROR_ANALISIS",
        err.message ?? "No pudimos analizar la foto. Inténtalo de nuevo.",
      ),
      { status: err.status ?? 500 },
    );
  }
}

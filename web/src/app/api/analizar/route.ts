import { NextResponse } from "next/server";
import { z } from "zod";
import { fail, ok } from "@/lib/api";
import { analizarFoto } from "@/server/servicios/analizarFoto";

// El análisis tiene un presupuesto interno de ~25 s (ver analizar-con-modelo.ts);
// se deja margen para la subida de la foto y el resto de la petición.
export const maxDuration = 30;

const Espacio = z.enum(["publico", "casa"]);

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const archivo = form.get("foto");
    const espacioRaw = form.get("espacio") ?? "publico";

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
    });

    return NextResponse.json(ok(data));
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

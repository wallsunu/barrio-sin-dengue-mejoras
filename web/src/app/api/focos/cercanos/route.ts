import { NextResponse } from "next/server";
import { z } from "zod";
import { fail, ok } from "@/lib/api";
import { metrosEntre } from "@/lib/agrupacion";
import { listarFocosPublicosCercanos } from "@/server/repositorios/focos";

// D1: radio configurable entre 150 y 200 m (nunca focos de vivienda).
const RADIO_MIN_METROS = 150;
const RADIO_MAX_METROS = 200;
const RADIO_DEFECTO_METROS = 180;

const Query = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  radio: z.coerce
    .number()
    .min(RADIO_MIN_METROS)
    .max(RADIO_MAX_METROS)
    .default(RADIO_DEFECTO_METROS),
});

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const parsed = Query.safeParse({
      lat: searchParams.get("lat"),
      lng: searchParams.get("lng"),
      radio: searchParams.get("radio") ?? undefined,
    });
    if (!parsed.success) {
      return NextResponse.json(
        fail(
          "COORDENADAS_INVALIDAS",
          "Necesitamos una ubicación válida (lat y lng).",
        ),
        { status: 400 },
      );
    }

    const focos = await listarFocosPublicosCercanos({
      lat: parsed.data.lat,
      lng: parsed.data.lng,
      radioMetros: parsed.data.radio,
    });

    // Público: sin rutas de fotos.
    const data = focos.map((f) => ({
      id: f.id,
      lat: f.lat,
      lng: f.lng,
      tipo_recipiente: f.tipo_recipiente,
      semaforo: f.semaforo,
      confirmaciones: f.confirmaciones,
      creado_en: f.creado_en,
      distancia_metros: Math.round(
        metrosEntre({ lat: parsed.data.lat, lng: parsed.data.lng }, f),
      ),
    }));

    return NextResponse.json(ok(data));
  } catch (e) {
    return NextResponse.json(
      fail(
        "ERROR_FOCOS_CERCANOS",
        e instanceof Error ? e.message : "No pudimos buscar focos cercanos.",
      ),
      { status: 500 },
    );
  }
}

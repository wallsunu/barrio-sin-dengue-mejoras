import { NextResponse } from "next/server";
import { z } from "zod";
import { fail, ok } from "@/lib/api";
import { detalleFocoAutoridad } from "@/server/servicios/autoridadFocos";
import { cambiarEstadoFoco } from "@/server/servicios/cambiarEstado";

export async function GET(
  _req: Request,
  ctx: RouteContext<"/api/autoridad/focos/[id]">,
) {
  try {
    const { id } = await ctx.params;
    const data = await detalleFocoAutoridad(id);
    return NextResponse.json(ok(data));
  } catch (e) {
    const err = e as { codigo?: string; status?: number; message?: string };
    return NextResponse.json(
      fail(
        err.codigo ?? "ERROR_FOCO",
        err.message ?? "No pudimos cargar el foco.",
      ),
      { status: err.status ?? 500 },
    );
  }
}

const PatchMeta = z.object({
  estado: z.enum([
    "pendiente",
    "en_revision",
    "en_intervencion",
    "resuelto",
    "derivado",
    "descartado",
  ]),
  nota: z.string().max(500).optional().nullable(),
  autoridad: z.string().max(120).optional().nullable(),
  // Panel de Autoridad v2 (C0): override editable y derivación.
  unidad_municipal: z
    .enum(["limpieza_publica", "parques_y_jardines", "salud_y_sanidad", "fiscalizacion"])
    .optional()
    .nullable(),
  prioridad_ajustada: z.enum(["alta", "media", "baja"]).optional().nullable(),
  motivo_derivacion: z
    .enum(["diris", "sedapal", "mml", "no_corresponde"])
    .optional()
    .nullable(),
});

export async function PATCH(
  req: Request,
  ctx: RouteContext<"/api/autoridad/focos/[id]">,
) {
  try {
    const { id } = await ctx.params;
    const contentType = req.headers.get("content-type") ?? "";
    let meta: z.infer<typeof PatchMeta>;
    let foto: Buffer | null = null;

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      meta = PatchMeta.parse({
        estado: form.get("estado"),
        nota: form.get("nota") || null,
        autoridad: form.get("autoridad") || null,
        unidad_municipal: form.get("unidad_municipal") || null,
        prioridad_ajustada: form.get("prioridad_ajustada") || null,
        motivo_derivacion: form.get("motivo_derivacion") || null,
      });
      const archivo = form.get("foto_despues");
      if (archivo instanceof File && archivo.size > 0) {
        foto = Buffer.from(await archivo.arrayBuffer());
      }
    } else {
      meta = PatchMeta.parse(await req.json());
    }

    const foco = await cambiarEstadoFoco({
      foco_id: id,
      estado_nuevo: meta.estado,
      nota: meta.nota,
      autoridad: meta.autoridad,
      foto_despues: foto,
      unidad_municipal: meta.unidad_municipal,
      prioridad_ajustada: meta.prioridad_ajustada,
      motivo_derivacion: meta.motivo_derivacion,
    });

    const MENSAJES: Record<typeof meta.estado, string> = {
      pendiente: "Estado actualizado",
      en_revision: "Foco marcado en revisión",
      en_intervencion: "Foco marcado en intervención",
      resuelto: "Foco marcado como resuelto",
      derivado: "Foco derivado",
      descartado: "Foco descartado",
    };

    return NextResponse.json(
      ok({
        foco,
        mensaje: MENSAJES[meta.estado],
      }),
    );
  } catch (e) {
    const err = e as { codigo?: string; status?: number; message?: string };
    if (e instanceof z.ZodError) {
      return NextResponse.json(
        fail("DATOS_INVALIDOS", "Revisa el estado o la nota enviados."),
        { status: 400 },
      );
    }
    return NextResponse.json(
      fail(
        err.codigo ?? "ERROR_ESTADO",
        err.message ?? "No pudimos cambiar el estado.",
      ),
      { status: err.status ?? 500 },
    );
  }
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { fail, ok } from "@/lib/api";
import { confirmarSigueAhi } from "@/server/servicios/sigueAhi";

const Body = z.object({
  dispositivo_id: z.string().min(8).max(80),
});

export async function POST(
  req: Request,
  ctx: RouteContext<"/api/focos/[id]/sigue-ahi">,
) {
  try {
    const { id } = await ctx.params;
    const contentType = req.headers.get("content-type") ?? "";
    let body: z.infer<typeof Body>;
    let foto: Buffer | null = null;

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      body = Body.parse({ dispositivo_id: form.get("dispositivo_id") });
      const archivo = form.get("foto");
      if (archivo instanceof File && archivo.size > 0) {
        foto = Buffer.from(await archivo.arrayBuffer());
      }
    } else {
      body = Body.parse(await req.json());
    }

    const data = await confirmarSigueAhi({
      foco_id: id,
      dispositivo_id: body.dispositivo_id,
      foto,
    });
    return NextResponse.json(ok(data));
  } catch (e) {
    const err = e as { codigo?: string; status?: number; message?: string };
    if (e instanceof z.ZodError) {
      return NextResponse.json(
        fail("DATOS_INVALIDOS", "Falta el identificador del dispositivo."),
        { status: 400 },
      );
    }
    return NextResponse.json(
      fail(
        err.codigo ?? "ERROR_CONFIRMACION",
        err.message ?? "No pudimos registrar la confirmación.",
      ),
      { status: err.status ?? 500 },
    );
  }
}

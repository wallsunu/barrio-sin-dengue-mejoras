import { NextResponse } from "next/server";
import { z } from "zod";
import { fail, ok } from "@/lib/api";
import { planificarBrigadas } from "@/server/servicios/brigadas";

export const maxDuration = 30;

const Entrada = z.object({
  ubigeo: z.string().min(1),
  n_brigadas: z.coerce.number().int().min(1).max(5),
  inicio: z.object({ lat: z.number(), lng: z.number() }),
  prioridad_minima: z.coerce.number().min(0).max(1).optional(),
});

export async function POST(req: Request) {
  try {
    const body = Entrada.parse(await req.json());
    const plan = await planificarBrigadas({
      ubigeo: body.ubigeo,
      nBrigadas: body.n_brigadas,
      inicio: body.inicio,
      prioridadMinima: body.prioridad_minima,
    });
    return NextResponse.json(ok(plan));
  } catch (e) {
    if (e instanceof z.ZodError) {
      return NextResponse.json(
        fail("ENTRADA_INVALIDA", "Revisa el número de brigadas y el punto de inicio."),
        { status: 400 },
      );
    }
    const err = e as { codigo?: string; status?: number; message?: string };
    return NextResponse.json(
      fail(err.codigo ?? "ERROR_BRIGADAS", err.message ?? "No pudimos planificar las brigadas."),
      { status: err.status ?? 500 },
    );
  }
}

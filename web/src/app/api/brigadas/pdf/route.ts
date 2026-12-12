import { jsPDF } from "jspdf";
import { z } from "zod";
import { fail } from "@/lib/api";

const Entrada = z.object({
  jurisdiccion: z.object({
    distrito: z.string(),
    departamento: z.string(),
  }),
  fecha_corte: z.string().nullable().optional(),
  plan: z.object({
    brigadas: z.array(
      z.object({
        nombre: z.string(),
        distancia_km: z.number(),
        tiempo_estimado_min: z.number(),
        focos_ordenados: z.array(
          z.object({
            id: z.string(),
            tipo_recipiente: z.string(),
            accion: z.string(),
            nota_breve: z.string(),
          }),
        ),
      }),
    ),
    resumen_del_dia: z.string(),
  }),
});

export async function POST(req: Request) {
  let body: z.infer<typeof Entrada>;
  try {
    body = Entrada.parse(await req.json());
  } catch {
    return Response.json(
      fail("ENTRADA_INVALIDA", "El plan de brigadas no tiene el formato esperado."),
      { status: 400 },
    );
  }

  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const margen = 40;
  let y = margen;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("Barrio Sin Dengue", margen, y);
  doc.setFontSize(11);
  doc.setFont("helvetica", "normal");
  y += 20;
  doc.text("Plan de brigadas del día", margen, y);
  y += 16;
  doc.text(
    `Jurisdicción: Municipalidad Distrital de ${body.jurisdiccion.distrito}, ${body.jurisdiccion.departamento}`,
    margen,
    y,
  );
  y += 14;
  doc.text(`Fecha: ${new Date().toLocaleDateString("es-PE")}`, margen, y);
  y += 14;
  if (body.fecha_corte) {
    doc.text(`Casos con fecha de corte: ${body.fecha_corte}`, margen, y);
    y += 14;
  }
  y += 6;
  doc.setFont("helvetica", "italic");
  const resumenLineas = doc.splitTextToSize(body.plan.resumen_del_dia, 515);
  doc.text(resumenLineas, margen, y);
  y += resumenLineas.length * 12 + 10;
  doc.setFont("helvetica", "normal");

  doc.setDrawColor(200);
  doc.line(margen, y, 555, y);
  y += 16;

  for (const brigada of body.plan.brigadas) {
    if (y > 700) {
      doc.addPage();
      y = margen;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text(brigada.nombre, margen, y);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text(
      `${brigada.distancia_km.toFixed(1)} km · ${brigada.tiempo_estimado_min} min estimados`,
      420,
      y,
    );
    y += 16;

    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    doc.text("#", margen, y);
    doc.text("Tipo", margen + 24, y);
    doc.text("Acción", margen + 150, y);
    doc.text("Nota", margen + 280, y);
    y += 10;
    doc.setDrawColor(230);
    doc.line(margen, y, 555, y);
    y += 10;
    doc.setFont("helvetica", "normal");

    brigada.focos_ordenados.forEach((foco, i) => {
      if (y > 760) {
        doc.addPage();
        y = margen;
      }
      doc.text(String(i + 1), margen, y);
      doc.text(foco.tipo_recipiente.slice(0, 22), margen + 24, y);
      doc.text(foco.accion.slice(0, 20), margen + 150, y);
      const notaLineas = doc.splitTextToSize(foco.nota_breve, 230);
      doc.text(notaLineas, margen + 280, y);
      y += Math.max(12, notaLineas.length * 11);
    });

    y += 18;
    doc.text("Responsable de la brigada: _______________________", margen, y);
    y += 14;
    doc.text("Firma: _______________________", margen, y);
    y += 26;
  }

  const bytes = doc.output("arraybuffer");
  return new Response(bytes, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": "attachment; filename=plan-brigadas.pdf",
    },
  });
}

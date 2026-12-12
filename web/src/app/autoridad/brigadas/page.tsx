"use client";

import { useState } from "react";
import Link from "next/link";
import type { ApiRespuesta } from "@/lib/api";
import { leerJurisdiccion } from "@/lib/jurisdiccion-local";
import { MapaBrigadasLazy } from "@/components/autoridad/MapaBrigadasLazy";

type Brigada = {
  nombre: string;
  distancia_km: number;
  tiempo_estimado_min: number;
  focos_ordenados: {
    id: string;
    lat: number;
    lng: number;
    tipo_recipiente: string;
    accion: string;
    nota_breve: string;
  }[];
};

type Plan = {
  brigadas: Brigada[];
  resumen_del_dia: string;
  recomendaciones_generales: string[];
  modo: "ia" | "determinista";
};

export default function BrigadasPage() {
  const [jurisdiccion] = useState<ReturnType<typeof leerJurisdiccion>>(() => leerJurisdiccion());
  const [nBrigadas, setNBrigadas] = useState(2);
  const [inicio, setInicio] = useState<{ lat: number; lng: number } | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [cargando, setCargando] = useState(false);
  const [generandoPdf, setGenerandoPdf] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function planificar() {
    if (!jurisdiccion) {
      setError("Primero elige tu distrito en el panel de autoridad.");
      return;
    }
    if (!inicio) {
      setError("Marca en el mapa el punto de inicio (centro de salud o municipalidad).");
      return;
    }
    setCargando(true);
    setError(null);
    try {
      const res = await fetch("/api/brigadas/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ubigeo: jurisdiccion.ubigeo,
          n_brigadas: nBrigadas,
          inicio,
        }),
      });
      const payload: ApiRespuesta<Plan> = await res.json();
      if (!payload.ok) {
        setError(payload.error.mensaje);
        return;
      }
      setPlan(payload.data);
      if (payload.data.brigadas.length === 0) {
        setError("No hay focos pendientes para planificar en esta jurisdicción.");
      }
    } catch {
      setError("No pudimos planificar las brigadas. Intenta de nuevo.");
    } finally {
      setCargando(false);
    }
  }

  async function descargarPdf() {
    if (!plan || !jurisdiccion) return;
    setGenerandoPdf(true);
    try {
      const res = await fetch("/api/brigadas/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jurisdiccion: {
            distrito: jurisdiccion.distrito,
            departamento: jurisdiccion.departamento,
          },
          fecha_corte: process.env.NEXT_PUBLIC_FECHA_CORTE_CASOS ?? null,
          plan,
        }),
      });
      if (!res.ok) {
        setError("No pudimos generar el PDF.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "plan-brigadas.pdf";
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setGenerandoPdf(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="font-titulo text-2xl text-navy">Planificar brigadas</h1>
      <p className="mt-2 text-[15px] text-navy/80">
        Agrupa los focos pendientes en brigadas y ordena la ruta de cada una.
      </p>

      {!jurisdiccion && (
        <p className="mt-4 rounded-xl bg-amarillo/20 px-4 py-3 text-sm text-navy">
          Elige tu distrito primero en el{" "}
          <Link href="/autoridad" className="font-bold text-azul">
            panel de autoridad
          </Link>
          .
        </p>
      )}

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-bold text-navy">
          Número de brigadas
          <input
            type="number"
            min={1}
            max={5}
            value={nBrigadas}
            onChange={(e) => setNBrigadas(Number(e.target.value))}
            className="mt-1 block w-full rounded-xl border border-navy/20 px-3 py-2 text-base"
          />
        </label>
        <div className="text-sm font-bold text-navy">
          Punto de inicio
          <p className="mt-1 text-xs font-normal text-navy/70">
            Toca el mapa para marcar el centro de salud o la municipalidad.
          </p>
        </div>
      </div>

      <div className="mt-4 h-80">
        <MapaBrigadasLazy
          inicio={inicio}
          brigadas={plan?.brigadas.map((b) => ({ nombre: b.nombre, focos_ordenados: b.focos_ordenados })) ?? []}
          onElegirInicio={(lat, lng) => setInicio({ lat, lng })}
        />
      </div>

      <button
        type="button"
        onClick={planificar}
        disabled={cargando || !jurisdiccion || !inicio}
        className="mt-4 min-h-11 w-full rounded-xl bg-azul px-4 font-bold text-white disabled:opacity-50"
      >
        {cargando ? "Planificando…" : "Planificar brigadas"}
      </button>

      {error && (
        <p className="mt-3 rounded-xl bg-rojo/10 px-4 py-3 text-sm text-rojo">{error}</p>
      )}

      {plan && plan.brigadas.length > 0 && (
        <div className="mt-6 space-y-6">
          <p className="text-sm text-navy/80">
            {plan.resumen_del_dia}{" "}
            {plan.modo === "determinista" && (
              <span className="font-bold">(plan de respaldo sin IA, por si el modelo no respondió)</span>
            )}
          </p>

          {plan.brigadas.map((brigada) => (
            <div key={brigada.nombre} className="rounded-2xl border border-navy/10 p-4">
              <div className="flex items-center justify-between">
                <h2 className="font-titulo text-lg text-navy">{brigada.nombre}</h2>
                <span className="text-sm text-navy/70">
                  {brigada.distancia_km.toFixed(1)} km · {brigada.tiempo_estimado_min} min
                </span>
              </div>
              <ol className="mt-3 space-y-2">
                {brigada.focos_ordenados.map((f, i) => (
                  <li key={f.id} className="text-sm text-navy/90">
                    <span className="font-bold">{i + 1}.</span> {f.tipo_recipiente} —{" "}
                    {f.nota_breve}
                  </li>
                ))}
              </ol>
            </div>
          ))}

          <button
            type="button"
            onClick={descargarPdf}
            disabled={generandoPdf}
            className="min-h-11 w-full rounded-xl bg-navy px-4 font-bold text-white disabled:opacity-50"
          >
            {generandoPdf ? "Generando PDF…" : "Descargar plan del día (PDF)"}
          </button>
        </div>
      )}

      <Link
        href="/autoridad"
        className="mt-6 inline-flex min-h-11 items-center font-bold text-azul focus-visible:ring-4 focus-visible:ring-azul/40"
      >
        Volver al panel
      </Link>
    </div>
  );
}

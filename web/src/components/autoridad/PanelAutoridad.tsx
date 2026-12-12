"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import type { ApiRespuesta } from "@/lib/api";
import { formatearFechaLarga, formatearNumero } from "@/lib/formato";
import {
  guardarJurisdiccion,
  leerJurisdiccion,
} from "@/lib/jurisdiccion-local";
import type { SemaforoNivel } from "@/lib/tipos";
import { ETIQUETAS_RECIPIENTE, type TipoRecipienteId } from "@/lib/tipos";
import { EtiquetaTransparencia } from "@/components/ui/EtiquetaTransparencia";
import { MapaAutoridadLazy } from "./MapaAutoridadLazy";

type BusquedaItem = {
  ubigeo: string;
  departamento: string;
  provincia: string;
  distrito: string;
  centro: { lat: number; lng: number } | null;
};

type FocoLista = {
  id: string;
  lat: number;
  lng: number;
  tipo_recipiente: string;
  semaforo: SemaforoNivel;
  prioridad: number;
  prioridad_etiqueta: SemaforoNivel;
  score_certeza: number;
  estado: string;
  confirmaciones: number;
  espacio: string;
  es_vivienda?: boolean;
  explicacion_ia: string | null;
};

type Payload = {
  jurisdiccion: {
    ubigeo: string;
    departamento: string;
    provincia: string;
    distrito: string;
    diris: string | null;
  };
  kpi: {
    prioridad_alta_pendientes: number;
    en_intervencion: number;
    resueltos_derivados: number;
    ruido_filtrado_ia: number;
  };
  casos: {
    casos: number;
    incidencia: number | null;
    fallecidos: number;
    fecha_corte: string | null;
  };
  focos: FocoLista[];
};

const ETIQUETA_PRIORIDAD: Record<SemaforoNivel, string> = {
  alta: "Alta",
  media: "Media",
  baja: "Baja",
};

/** Polling casi en tiempo real (punto 6): cada 5-8 s, pausado si la pestaña no está visible. */
const INTERVALO_POLLING_MS = 7000;

export function PanelAutoridad() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [q, setQ] = useState("");
  const [sugerencias, setSugerencias] = useState<BusquedaItem[]>([]);
  const [data, setData] = useState<Payload | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pedirJurisdiccion, setPedirJurisdiccion] = useState(false);
  const [persistenciaMemoria, setPersistenciaMemoria] = useState(false);

  const semaforoFiltro = searchParams.get("semaforo") ?? "";
  const estadoFiltro = searchParams.get("estado") ?? "";
  const tipoFiltro = searchParams.get("tipo") ?? "";
  const focoUrl = searchParams.get("foco");

  const setFiltro = useCallback(
    (clave: string, valor: string) => {
      const sp = new URLSearchParams(searchParams.toString());
      if (!valor) sp.delete(clave);
      else sp.set(clave, valor);
      router.replace(`/autoridad?${sp.toString()}`);
    },
    [router, searchParams],
  );

  const cargar = useCallback(async (ubigeo: string) => {
    setCargando(true);
    setError(null);
    try {
      const res = await fetch(`/api/autoridad/focos?ubigeo=${ubigeo}`);
      const json = (await res.json()) as ApiRespuesta<Payload>;
      if (!json.ok) {
        setError(json.error.mensaje);
        setData(null);
        return;
      }
      setData(json.data);
      guardarJurisdiccion(json.data.jurisdiccion);
      setPedirJurisdiccion(false);
    } catch {
      setError("No pudimos cargar el panel. Revisa tu conexión.");
    } finally {
      setCargando(false);
    }
  }, []);

  const ubigeoParam = searchParams.get("ubigeo");

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    fetch("/api/salud")
      .then((r) => r.json())
      .then((j: ApiRespuesta<{ persistencia: "supabase" | "memoria" }>) => {
        if (j.ok) setPersistenciaMemoria(j.data.persistencia === "memoria");
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const guardada = leerJurisdiccion();
    const ubigeo = ubigeoParam || guardada?.ubigeo;
    if (!ubigeo) {
      setCargando(false);
      setPedirJurisdiccion(true);
      return;
    }
    if (!ubigeoParam && guardada) {
      router.replace(`/autoridad?ubigeo=${encodeURIComponent(guardada.ubigeo)}`);
      return;
    }
    void cargar(ubigeo);
  }, [ubigeoParam, cargar, router]);

  // Punto 6: actualización casi en tiempo real por polling, pausada si la
  // pestaña no está visible.
  useEffect(() => {
    if (!ubigeoParam) return;
    const intervalo = setInterval(() => {
      if (document.visibilityState === "visible") void cargar(ubigeoParam);
    }, INTERVALO_POLLING_MS);
    return () => clearInterval(intervalo);
  }, [ubigeoParam, cargar]);

  useEffect(() => {
    if (q.trim().length < 2) {
      setSugerencias([]);
      return;
    }
    const t = setTimeout(async () => {
      const res = await fetch(`/api/distrito?q=${encodeURIComponent(q)}`);
      const json = (await res.json()) as ApiRespuesta<BusquedaItem[]>;
      if (json.ok) setSugerencias(json.data);
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  function elegirDistrito(item: BusquedaItem) {
    setQ("");
    setSugerencias([]);
    const sp = new URLSearchParams();
    sp.set("ubigeo", item.ubigeo);
    router.replace(`/autoridad?${sp.toString()}`);
  }

  const focosFiltrados = useMemo(() => {
    if (!data) return [];
    return data.focos.filter((f) => {
      if (semaforoFiltro && f.prioridad_etiqueta !== semaforoFiltro) return false;
      if (estadoFiltro && f.estado !== estadoFiltro) return false;
      if (tipoFiltro && f.tipo_recipiente !== tipoFiltro) return false;
      return true;
    });
  }, [data, semaforoFiltro, estadoFiltro, tipoFiltro]);

  const tiposDisponibles = useMemo(() => {
    if (!data) return [];
    return [...new Set(data.focos.map((f) => f.tipo_recipiente))].sort();
  }, [data]);

  return (
    <div className="flex flex-1 flex-col bg-cal">
      {persistenciaMemoria && (
        <p className="bg-amarillo/20 px-4 py-2 text-center text-xs font-bold text-navy">
          Modo demo sin base de datos: los reportes pueden desaparecer.
        </p>
      )}
      <p className="bg-navy px-4 py-2 text-center text-xs font-bold text-blanco">
        Triaje asistido por IA (Ley N.° 31814) — La validación y acción
        operativa corresponden a la autoridad.
      </p>
      <div className="border-b border-navy/10 bg-blanco px-4 py-4">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h1 className="font-titulo text-2xl text-navy">Modo Autoridad</h1>
            <p className="text-sm text-navy/70">
              {data
                ? data.jurisdiccion.ubigeo === "todos"
                  ? "Todos los distritos"
                  : `${data.jurisdiccion.distrito}, ${data.jurisdiccion.departamento}` +
                    (data.jurisdiccion.diris ? ` · ${data.jurisdiccion.diris}` : "")
                : "Elige la jurisdicción para priorizar focos"}
            </p>
            <EtiquetaTransparencia className="mt-1" />
          </div>
          <div className="relative w-full max-w-md">
            <label className="sr-only" htmlFor="jur-buscar">
              Buscar distrito
            </label>
            <div className="flex items-center gap-2 rounded-full border border-navy/15 px-3">
              <Search className="h-4 w-4 text-navy/50" aria-hidden />
              <input
                id="jur-buscar"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Cambiar distrito…"
                className="min-h-11 flex-1 bg-transparent text-sm outline-none"
              />
            </div>
            <button
              type="button"
              className="mt-2 text-xs font-bold text-azul underline-offset-2 hover:underline"
              onClick={() => {
                setQ("");
                setSugerencias([]);
                router.replace("/autoridad?ubigeo=todos");
              }}
            >
              Ver todos los distritos
            </button>
            {sugerencias.length > 0 && (
              <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-2xl border border-navy/10 bg-blanco py-1">
                {sugerencias.map((s) => (
                  <li key={s.ubigeo}>
                    <button
                      type="button"
                      className="flex min-h-11 w-full px-4 py-2 text-left text-sm hover:bg-agua"
                      onClick={() => elegirDistrito(s)}
                    >
                      <span className="font-bold">{s.distrito}</span>
                      <span className="ml-2 text-navy/60">
                        {s.provincia}, {s.departamento}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {pedirJurisdiccion && !data && (
        <div className="mx-auto flex max-w-lg flex-1 flex-col justify-center px-4 py-12">
          <h2 className="font-titulo text-2xl text-navy">
            ¿Cuál es tu jurisdicción?
          </h2>
          <p className="mt-2 text-[15px] text-navy/80">
            En la demo no hay inicio de sesión: elige el distrito que quieres
            gestionar.
          </p>
        </div>
      )}

      {error && (
        <p className="mx-auto max-w-7xl px-4 pt-4 text-sm text-rojo" role="alert">
          {error}
        </p>
      )}

      {cargando && (
        <p className="mx-auto max-w-7xl px-4 py-8 font-titulo text-xl text-navy">
          Cargando focos…
        </p>
      )}

      {data && !cargando && (
        <div className="mx-auto grid w-full max-w-7xl flex-1 gap-4 px-4 py-4 lg:grid-cols-[280px_1fr_1.1fr]">
          {/* Filtros */}
          <aside className="space-y-4 rounded-2xl border border-navy/10 bg-blanco p-4">
            <p className="font-titulo text-lg text-navy">Filtros</p>
            <label className="block text-sm">
              <span className="font-bold text-navy">Prioridad</span>
              <select
                className="mt-1 min-h-11 w-full rounded-lg border border-navy/15 bg-blanco px-2"
                value={semaforoFiltro}
                onChange={(e) => setFiltro("semaforo", e.target.value)}
              >
                <option value="">Todas</option>
                <option value="alta">Alta</option>
                <option value="media">Media</option>
                <option value="baja">Baja</option>
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-bold text-navy">Estado</span>
              <select
                className="mt-1 min-h-11 w-full rounded-lg border border-navy/15 bg-blanco px-2"
                value={estadoFiltro}
                onChange={(e) => setFiltro("estado", e.target.value)}
              >
                <option value="">Todos</option>
                <option value="pendiente">Pendiente</option>
                <option value="en_revision">En revisión</option>
                <option value="en_intervencion">En intervención</option>
                <option value="resuelto">Resuelto</option>
                <option value="derivado">Derivado / No procede</option>
                <option value="descartado">Descartado</option>
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-bold text-navy">Tipo</span>
              <select
                className="mt-1 min-h-11 w-full rounded-lg border border-navy/15 bg-blanco px-2"
                value={tipoFiltro}
                onChange={(e) => setFiltro("tipo", e.target.value)}
              >
                <option value="">Todos</option>
                {tiposDisponibles.map((t) => (
                  <option key={t} value={t}>
                    {ETIQUETAS_RECIPIENTE[t as TipoRecipienteId] ?? t}
                  </option>
                ))}
              </select>
            </label>
            {data.jurisdiccion.ubigeo !== "todos" && (
              <Link
                href={`/autoridad/brigadas?ubigeo=${data.jurisdiccion.ubigeo}`}
                className="flex min-h-14 items-center justify-center rounded-full bg-azul font-titulo text-base text-blanco shadow-sticker focus-visible:ring-4 focus-visible:ring-azul/40"
              >
                Planificar brigadas
              </Link>
            )}
            <p className="text-xs text-navy/60">
              Se muestran todos los niveles de prioridad, incluida la baja.
            </p>
          </aside>

          {/* Lista + KPI */}
          <section className="flex min-h-0 flex-col gap-3">
            <div className="flex flex-wrap gap-3 text-sm">
              <Kpi
                etiqueta="Prioridad Alta pendientes"
                valor={data.kpi.prioridad_alta_pendientes}
              />
              <Kpi
                etiqueta="En intervención"
                valor={data.kpi.en_intervencion}
              />
              <Kpi
                etiqueta="Resueltos / Derivados"
                valor={data.kpi.resueltos_derivados}
              />
              <Kpi
                etiqueta="Ruido filtrado por IA"
                valor={data.kpi.ruido_filtrado_ia}
                extra="Fotos rechazadas, nunca llegaron a ser un foco"
              />
              {data.jurisdiccion.ubigeo !== "todos" && (
                <Kpi
                  etiqueta="Casos del distrito"
                  valor={data.casos.casos}
                  extra={
                    data.casos.fecha_corte
                      ? `CDC Minsa · ${formatearFechaLarga(data.casos.fecha_corte)}`
                      : undefined
                  }
                />
              )}
            </div>

            <div className="min-h-0 flex-1 overflow-auto rounded-2xl border border-navy/10 bg-blanco">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-blanco text-navy/70">
                  <tr className="border-b border-navy/10">
                    <th className="px-3 py-2 font-bold">Foco</th>
                    <th className="px-3 py-2 font-bold">Prioridad</th>
                    <th className="px-3 py-2 font-bold">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {focosFiltrados.length === 0 && (
                    <tr>
                      <td colSpan={3} className="px-3 py-6 text-navy/70">
                        No hay focos con estos filtros en la jurisdicción.
                      </td>
                    </tr>
                  )}
                  {focosFiltrados.map((f) => {
                    const activo = focoUrl === f.id;
                    return (
                      <tr
                        key={f.id}
                        className={`border-b border-navy/5 ${activo ? "bg-agua" : "hover:bg-cal"}`}
                      >
                        <td className="px-3 py-2">
                          <Link
                            href={`/autoridad/foco/${f.id}?ubigeo=${data.jurisdiccion.ubigeo}`}
                            className="font-bold text-navy underline-offset-2 hover:underline focus-visible:ring-4 focus-visible:ring-azul/40"
                            onClick={() => setFiltro("foco", f.id)}
                          >
                            {ETIQUETAS_RECIPIENTE[
                              f.tipo_recipiente as TipoRecipienteId
                            ] ?? f.tipo_recipiente}
                          </Link>
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-3">
                            <span className="font-bold text-navy">
                              {ETIQUETA_PRIORIDAD[f.prioridad_etiqueta]}
                            </span>
                            <span className="tabular-nums text-navy/70">
                              {f.score_certeza}% certeza
                            </span>
                            {f.confirmaciones > 0 && (
                              <span className="tabular-nums text-navy/60">
                                +{f.confirmaciones}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2 capitalize text-navy/80">
                          {f.estado.replace("_", " ")}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Mapa */}
          <section className="min-h-[360px] overflow-hidden rounded-2xl border border-navy/10 bg-blanco p-2">
            <MapaAutoridadLazy
              focos={focosFiltrados.map((f) => ({
                id: f.id,
                lat: f.lat,
                lng: f.lng,
                semaforo: f.semaforo,
                estado: f.estado,
                es_vivienda: f.es_vivienda,
              }))}
              seleccionadoId={focoUrl}
              onSelect={(id) => {
                setFiltro("foco", id);
                router.push(
                  `/autoridad/foco/${id}?ubigeo=${data.jurisdiccion.ubigeo}`,
                );
              }}
            />
            <p className="px-2 pb-1 text-xs text-navy/60">
              Marcadores cuadrados redondeados = vivienda con consentimiento (no
              salen en el mapa público).
            </p>
          </section>
        </div>
      )}
    </div>
  );
}

function Kpi({
  etiqueta,
  valor,
  extra,
}: {
  etiqueta: string;
  valor: number;
  extra?: string;
}) {
  return (
    <div className="min-w-[9rem] flex-1 rounded-2xl border border-navy/10 bg-blanco px-3 py-2">
      <p className="text-xs text-navy/70">{etiqueta}</p>
      <p className="font-titulo text-2xl tabular-nums text-azul">
        {formatearNumero(valor)}
      </p>
      {extra && <p className="text-[11px] text-navy/60">{extra}</p>}
    </div>
  );
}

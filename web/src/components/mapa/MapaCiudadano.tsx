"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  MapContainer,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import Link from "next/link";
import { Search, LocateFixed, ChevronDown, ChevronUp } from "lucide-react";
import type { ApiRespuesta } from "@/lib/api";
import { obtenerDispositivoId } from "@/lib/dispositivo";
import { formatearFechaLarga, formatearNumero, haceCuanto } from "@/lib/formato";
import {
  guardarDistrito,
  leerDistritoGuardado,
  type DistritoGuardado,
} from "@/lib/ubicacion-local";
import { ETIQUETAS_RECIPIENTE, type TipoRecipienteId } from "@/lib/tipos";
import { Semaforo } from "@/components/ui/Semaforo";
import { MarcadorFoco, type FocoMapa } from "./MarcadorFoco";
import "leaflet/dist/leaflet.css";

type DistritoInfo = {
  ubigeo: string;
  departamento: string;
  provincia: string;
  distrito: string;
  casos: number;
  incidencia: number | null;
  fallecidos: number;
  fecha_corte: string;
  fuente: string;
};

type BusquedaItem = {
  ubigeo: string;
  departamento: string;
  provincia: string;
  distrito: string;
  centro: { lat: number; lng: number } | null;
};

const PERU_CENTER: [number, number] = [-9.19, -75.0152];
const PERU_ZOOM = 5;

function FlyTo({ center, zoom }: { center: [number, number]; zoom: number }) {
  const map = useMap();
  useEffect(() => {
    map.flyTo(center, zoom, { duration: 0.8 });
  }, [center, zoom, map]);
  return null;
}

/** Refresca el bbox actual cada ~20 s, pausado si la pestaña no está
 * visible, para que el Modo Ciudadano refleje los cambios de estado que
 * haga la autoridad (Panel de Autoridad v2, punto 7). */
const INTERVALO_REFRESCO_MS = 20000;

function BboxWatcher({ onBbox }: { onBbox: (bbox: string) => void }) {
  const map = useMapEvents({
    moveend: () => {
      const b = map.getBounds();
      onBbox(
        `${b.getWest()},${b.getSouth()},${b.getEast()},${b.getNorth()}`,
      );
    },
  });
  useEffect(() => {
    const b = map.getBounds();
    onBbox(`${b.getWest()},${b.getSouth()},${b.getEast()},${b.getNorth()}`);
  }, [map, onBbox]);
  useEffect(() => {
    const intervalo = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      const b = map.getBounds();
      onBbox(`${b.getWest()},${b.getSouth()},${b.getEast()},${b.getNorth()}`);
    }, INTERVALO_REFRESCO_MS);
    return () => clearInterval(intervalo);
  }, [map, onBbox]);
  return null;
}

export function MapaCiudadano() {
  const [center, setCenter] = useState<[number, number]>(PERU_CENTER);
  const [zoom, setZoom] = useState(PERU_ZOOM);
  const [distrito, setDistrito] = useState<DistritoInfo | null>(null);
  const [pedirUbicacion, setPedirUbicacion] = useState(false);
  const [focos, setFocos] = useState<FocoMapa[]>([]);
  const [seleccionado, setSeleccionado] = useState<FocoMapa | null>(null);
  const [fiebreAbierta, setFiebreAbierta] = useState(true);
  const [q, setQ] = useState("");
  const [sugerencias, setSugerencias] = useState<BusquedaItem[]>([]);
  const [aviso, setAviso] = useState<string | null>(null);
  const [listaAbierta, setListaAbierta] = useState(false);

  const cargarCasosPunto = useCallback(async (lat: number, lng: number) => {
    const res = await fetch(`/api/distrito?lat=${lat}&lng=${lng}`);
    const json = (await res.json()) as ApiRespuesta<DistritoInfo>;
    if (json.ok) {
      setDistrito(json.data);
      guardarDistrito({
        ubigeo: json.data.ubigeo,
        departamento: json.data.departamento,
        provincia: json.data.provincia,
        distrito: json.data.distrito,
        lat,
        lng,
      });
    }
  }, []);

  useEffect(() => {
    const guardado = leerDistritoGuardado();
    if (guardado?.lat != null && guardado?.lng != null) {
      setCenter([guardado.lat, guardado.lng]);
      setZoom(13);
      void cargarCasosPunto(guardado.lat, guardado.lng);
      return;
    }
    if (!navigator.geolocation) {
      setPedirUbicacion(true);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setCenter([latitude, longitude]);
        setZoom(14);
        void cargarCasosPunto(latitude, longitude);
      },
      () => setPedirUbicacion(true),
      { timeout: 8000 },
    );
  }, [cargarCasosPunto]);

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

  const onBbox = useCallback(async (bbox: string) => {
    const res = await fetch(`/api/focos?bbox=${bbox}`);
    const json = (await res.json()) as ApiRespuesta<FocoMapa[]>;
    if (json.ok) setFocos(json.data);
  }, []);

  async function elegirDistrito(item: BusquedaItem) {
    if (!item.centro) {
      setAviso("No tenemos el centro de ese distrito. Usa tu ubicación.");
      return;
    }
    setCenter([item.centro.lat, item.centro.lng]);
    setZoom(13);
    setPedirUbicacion(false);
    setQ("");
    setSugerencias([]);
    await cargarCasosPunto(item.centro.lat, item.centro.lng);
  }

  function usarMiUbicacion() {
    if (!navigator.geolocation) {
      setAviso("Este navegador no permite ubicación. Busca tu distrito.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setCenter([latitude, longitude]);
        setZoom(14);
        setPedirUbicacion(false);
        void cargarCasosPunto(latitude, longitude);
      },
      () =>
        setAviso(
          "No pudimos obtener tu ubicación. Busca tu distrito en el buscador.",
        ),
      { timeout: 10000 },
    );
  }

  async function sigueAhi(foco: FocoMapa) {
    setAviso(null);
    const res = await fetch(`/api/focos/${foco.id}/sigue-ahi`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dispositivo_id: obtenerDispositivoId() }),
    });
    const json = (await res.json()) as ApiRespuesta<{ foco: FocoMapa }>;
    if (!json.ok) {
      setAviso(json.error.mensaje);
      return;
    }
    setAviso("Confirmación registrada: sigue ahí.");
    setSeleccionado({
      ...foco,
      confirmaciones: json.data.foco.confirmaciones,
      semaforo: json.data.foco.semaforo,
    });
    setFocos((prev) =>
      prev.map((f) =>
        f.id === foco.id
          ? {
              ...f,
              confirmaciones: json.data.foco.confirmaciones,
              semaforo: json.data.foco.semaforo,
            }
          : f,
      ),
    );
  }

  const etiquetaTipo = useMemo(() => {
    if (!seleccionado) return "";
    return (
      ETIQUETAS_RECIPIENTE[
        seleccionado.tipo_recipiente as TipoRecipienteId
      ] ?? seleccionado.tipo_recipiente
    );
  }, [seleccionado]);

  return (
    <div className="relative flex min-h-[calc(100dvh-3.5rem)] flex-1 flex-col">
      <div className="absolute left-0 right-0 top-0 z-[500] space-y-2 p-3">
        <div className="relative mx-auto max-w-lg">
          <label className="sr-only" htmlFor="buscar-distrito">
            Buscar distrito
          </label>
          <div className="flex items-center gap-2 rounded-full border border-navy/15 bg-blanco px-3 shadow-sm">
            <Search className="h-4 w-4 text-navy/50" aria-hidden />
            <input
              id="buscar-distrito"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar distrito…"
              className="min-h-11 flex-1 bg-transparent text-sm text-navy outline-none"
              autoComplete="off"
            />
            <button
              type="button"
              onClick={usarMiUbicacion}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-azul focus-visible:ring-4 focus-visible:ring-azul/40"
              aria-label="Usar mi ubicación"
            >
              <LocateFixed className="h-5 w-5" />
            </button>
          </div>
          {sugerencias.length > 0 && (
            <ul className="absolute mt-1 max-h-60 w-full overflow-auto rounded-2xl border border-navy/10 bg-blanco py-1">
              {sugerencias.map((s) => (
                <li key={s.ubigeo + s.distrito}>
                  <button
                    type="button"
                    className="flex min-h-11 w-full px-4 py-2 text-left text-sm hover:bg-agua focus-visible:ring-4 focus-visible:ring-azul/40"
                    onClick={() => void elegirDistrito(s)}
                  >
                    <span className="font-bold text-navy">{s.distrito}</span>
                    <span className="ml-2 text-navy/60">
                      {s.provincia}, {s.departamento}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {distrito && (
          <div className="mx-auto max-w-lg rounded-2xl border border-navy/10 bg-blanco/95 px-4 py-3 backdrop-blur">
            <p className="font-titulo text-xl text-navy">{distrito.distrito}</p>
            <p className="text-sm text-navy">
              {formatearNumero(distrito.casos)} casos de dengue
              {distrito.incidencia != null && (
                <>
                  {" "}
                  ({formatearNumero(distrito.incidencia)} por 100 mil)
                </>
              )}
              {distrito.fallecidos > 0 && (
                <> · {formatearNumero(distrito.fallecidos)} fallecidos</>
              )}
            </p>
            <p className="mt-1 text-xs text-navy/70">
              Datos del {distrito.fuente} al{" "}
              {formatearFechaLarga(distrito.fecha_corte)}
            </p>
          </div>
        )}
      </div>

      <MapContainer
        center={center}
        zoom={zoom}
        className="z-0 h-[calc(100dvh-3.5rem)] w-full"
        zoomControl={false}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FlyTo center={center} zoom={zoom} />
        <BboxWatcher onBbox={onBbox} />
        {focos.map((f) => (
          <MarcadorFoco key={f.id} foco={f} onSelect={setSeleccionado} />
        ))}
      </MapContainer>

      {/* Lista accesible alternativa al mapa */}
      <div className="sr-only" aria-live="polite">
        {focos.length} focos visibles en el mapa.
      </div>
      <button
        type="button"
        className="absolute bottom-36 left-3 z-[500] rounded-full border border-navy/15 bg-blanco px-3 py-2 text-sm font-bold text-azul focus-visible:ring-4 focus-visible:ring-azul/40"
        onClick={() => setListaAbierta((v) => !v)}
      >
        Lista de focos ({focos.length})
      </button>
      {listaAbierta && (
        <ul className="absolute bottom-48 left-3 z-[500] max-h-48 w-64 overflow-auto rounded-2xl border border-navy/10 bg-blanco p-2 text-sm">
          {focos.length === 0 && (
            <li className="p-2 text-navy/70">
              Aún no hay reportes en tu zona. Si ves un recipiente con agua,
              repórtalo.
            </li>
          )}
          {focos.map((f) => (
            <li key={f.id}>
              <button
                type="button"
                className="flex min-h-11 w-full items-center justify-between px-2 text-left hover:bg-agua"
                onClick={() => {
                  setSeleccionado(f);
                  setCenter([f.lat, f.lng]);
                  setZoom(16);
                }}
              >
                <span>
                  {ETIQUETAS_RECIPIENTE[f.tipo_recipiente as TipoRecipienteId] ??
                    f.tipo_recipiente}
                </span>
                <Semaforo nivel={f.semaforo} className="scale-75" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="pointer-events-none absolute bottom-0 left-0 right-0 z-[500] px-3 pb-[max(5.5rem,env(safe-area-inset-bottom))]">
        <div className="pointer-events-auto mx-auto max-w-lg overflow-hidden rounded-2xl border border-navy/10 bg-agua">
          <button
            type="button"
            className="flex min-h-11 w-full items-center justify-between px-4 py-3 text-left font-bold text-navy focus-visible:ring-4 focus-visible:ring-azul/40"
            onClick={() => setFiebreAbierta((v) => !v)}
            aria-expanded={fiebreAbierta}
          >
            ¿Fiebre? Signos de alarma
            {fiebreAbierta ? (
              <ChevronDown className="h-5 w-5" aria-hidden />
            ) : (
              <ChevronUp className="h-5 w-5" aria-hidden />
            )}
          </button>
          {fiebreAbierta && (
            <div className="border-t border-navy/10 px-4 pb-3 text-sm text-navy">
              <Link
                href="/info"
                className="font-bold text-azul underline focus-visible:ring-4 focus-visible:ring-azul/40"
              >
                Conoce los signos de alarma
              </Link>
            </div>
          )}
        </div>
      </div>

      <Link
        href="/reportar"
        className="fixed bottom-0 left-0 right-0 z-[600] mx-auto flex min-h-14 max-w-lg items-center justify-center rounded-t-2xl bg-rojo px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 font-titulo text-lg text-blanco shadow-sticker focus-visible:ring-4 focus-visible:ring-azul/40"
      >
        Reportar criadero
      </Link>

      {pedirUbicacion && (
        <div
          className="absolute inset-x-0 bottom-0 z-[700] rounded-t-2xl border border-navy/10 bg-blanco p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-sticker"
          style={{ overscrollBehavior: "contain" }}
          role="dialog"
          aria-labelledby="donde-estas"
        >
          <h2 id="donde-estas" className="font-titulo text-2xl text-navy">
            ¿Dónde estás?
          </h2>
          <p className="mt-2 text-[15px] text-navy/80">
            Elige tu distrito o usa la ubicación del celular. No imponemos
            ningún distrito por defecto.
          </p>
          <button
            type="button"
            onClick={usarMiUbicacion}
            className="mt-4 flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-azul font-titulo text-lg text-blanco shadow-sticker focus-visible:ring-4 focus-visible:ring-azul/40"
          >
            <LocateFixed className="h-5 w-5" aria-hidden />
            Usar mi ubicación
          </button>
          <p className="mt-3 text-center text-sm text-navy/70">
            O escribe el nombre arriba en el buscador.
          </p>
        </div>
      )}

      {seleccionado && (
        <div
          className="absolute inset-x-0 bottom-0 z-[700] max-h-[70vh] overflow-auto rounded-t-2xl border border-navy/10 bg-blanco p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
          style={{ overscrollBehavior: "contain" }}
          role="dialog"
          aria-labelledby="ficha-foco"
        >
          <div className="mb-3 flex items-start justify-between gap-3">
            <div>
              <h2 id="ficha-foco" className="font-titulo text-2xl text-navy">
                {etiquetaTipo}
              </h2>
              <p className="text-sm text-navy/70">
                {haceCuanto(seleccionado.creado_en)} ·{" "}
                {seleccionado.confirmaciones} confirmaciones
              </p>
            </div>
            <button
              type="button"
              className="min-h-11 min-w-11 rounded-full text-navy/60 focus-visible:ring-4 focus-visible:ring-azul/40"
              aria-label="Cerrar ficha"
              onClick={() => setSeleccionado(null)}
            >
              ×
            </button>
          </div>
          <Semaforo nivel={seleccionado.semaforo} />
          <p className="mt-3 text-sm capitalize text-navy">
            Estado: {seleccionado.estado.replace("_", " ")}
          </p>
          {seleccionado.explicacion_ia && (
            <p className="mt-2 text-[15px] text-navy">
              {seleccionado.explicacion_ia}
            </p>
          )}
          <button
            type="button"
            onClick={() => void sigueAhi(seleccionado)}
            className="mt-4 flex min-h-14 w-full items-center justify-center rounded-full bg-azul font-titulo text-lg text-blanco shadow-sticker focus-visible:ring-4 focus-visible:ring-azul/40"
          >
            Sigue ahí
          </button>
        </div>
      )}

      {aviso && (
        <p
          className="absolute left-3 right-3 top-28 z-[800] rounded-2xl border border-navy/10 bg-blanco px-4 py-3 text-sm text-navy"
          role="status"
          aria-live="polite"
        >
          {aviso}
        </p>
      )}
    </div>
  );
}

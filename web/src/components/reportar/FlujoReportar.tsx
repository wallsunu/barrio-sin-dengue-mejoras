"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, ImageIcon, LocateFixed } from "lucide-react";
import { ResultadoAnalisis } from "@/components/reportar/ResultadoAnalisis";
import { PinAjustableLazy } from "@/components/mapa/PinAjustableLazy";
import { CONSENTIMIENTO_CASA } from "@/content/minsa";
import type { ApiRespuesta } from "@/lib/api";
import { comprimirImagen } from "@/lib/comprimir-imagen";
import { obtenerDispositivoId } from "@/lib/dispositivo";
import {
  guardarDistrito,
  leerDistritoGuardado,
} from "@/lib/ubicacion-local";
import type { Analisis, TipoEspacio, TipoRecipienteId } from "@/lib/tipos";
import { ETIQUETAS_RECIPIENTE, RIESGO_BASE_POR_TIPO } from "@/lib/tipos";

type Paso =
  | "foto"
  | "ubicacion"
  | "cercanos"
  | "espacio"
  | "analizando"
  | "resultado"
  | "manual";

type FocoCercano = {
  id: string;
  lat: number;
  lng: number;
  tipo_recipiente: string;
  semaforo: string;
  confirmaciones: number;
  creado_en: string;
  distancia_metros: number;
};

type DataAnalizar = {
  analisis: Analisis;
  foto_hash: string;
  cache: boolean;
  modelo: string | null;
  respaldo: boolean;
  analisis_disponible: boolean;
  analisis_token: string | null;
};

type BusquedaItem = {
  ubigeo: string;
  departamento: string;
  provincia: string;
  distrito: string;
  centro: { lat: number; lng: number } | null;
};

function antiguedadTexto(creadoEn: string): string {
  const horas = Math.max(
    0,
    (Date.now() - new Date(creadoEn).getTime()) / 3_600_000,
  );
  if (horas < 1) return "hace menos de una hora";
  if (horas < 24) return `hace ${Math.round(horas)} h`;
  return `hace ${Math.round(horas / 24)} días`;
}

export function FlujoReportar() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [paso, setPaso] = useState<Paso>("foto");
  const [fotoBlob, setFotoBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [analisis, setAnalisis] = useState<Analisis | null>(null);
  const [fotoHash, setFotoHash] = useState<string | null>(null);
  const [analisisToken, setAnalisisToken] = useState<string | null>(null);
  const [respaldo, setRespaldo] = useState(false);
  const [analisisDisponible, setAnalisisDisponible] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [capture, setCapture] = useState<"environment" | undefined>(
    "environment",
  );
  const [lat, setLat] = useState(-12.0464);
  const [lng, setLng] = useState(-77.0428);
  const [espacio, setEspacio] = useState<TipoEspacio | null>(null);
  const [opcionCasa, setOpcionCasa] = useState<"A" | "B" | null>(null);
  const [q, setQ] = useState("");
  const [sugerencias, setSugerencias] = useState<BusquedaItem[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [mensajeFinal, setMensajeFinal] = useState<string | null>(null);
  const [cercanos, setCercanos] = useState<FocoCercano[]>([]);
  const [buscandoCercanos, setBuscandoCercanos] = useState(false);
  const [confirmandoId, setConfirmandoId] = useState<string | null>(null);
  const [fotoExtraPorFoco, setFotoExtraPorFoco] = useState<
    Record<string, Blob | null>
  >({});

  useEffect(() => {
    const g = leerDistritoGuardado();
    if (g?.lat != null && g?.lng != null) {
      setLat(g.lat);
      setLng(g.lng);
    } else if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setLat(pos.coords.latitude);
          setLng(pos.coords.longitude);
        },
        () => undefined,
        { timeout: 6000 },
      );
    }
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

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

  async function alElegirFoto(archivo: File) {
    setError(null);
    try {
      const blob = await comprimirImagen(archivo);
      const url = URL.createObjectURL(blob);
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
      setFotoBlob(blob);
      setPaso("ubicacion");
    } catch {
      setError("No pudimos leer la foto. Prueba con otra.");
    }
  }

  async function continuarDesdeUbicacion() {
    setBuscandoCercanos(true);
    setError(null);
    try {
      const res = await fetch(`/api/focos/cercanos?lat=${lat}&lng=${lng}`);
      const json = (await res.json()) as ApiRespuesta<FocoCercano[]>;
      if (json.ok && json.data.length > 0) {
        setCercanos(json.data);
        setPaso("cercanos");
        return;
      }
    } catch {
      // Si falla la búsqueda de cercanos, seguimos con el flujo normal.
    } finally {
      setBuscandoCercanos(false);
    }
    setPaso("espacio");
  }

  async function confirmarSigueAhi(focoId: string) {
    setConfirmandoId(focoId);
    setError(null);
    try {
      const form = new FormData();
      form.append("dispositivo_id", obtenerDispositivoId());
      const foto = fotoExtraPorFoco[focoId];
      if (foto) form.append("foto", foto, "confirmacion.jpg");
      const res = await fetch(`/api/focos/${focoId}/sigue-ahi`, {
        method: "POST",
        body: form,
      });
      const json = (await res.json()) as ApiRespuesta<unknown>;
      if (!json.ok) {
        setError(json.error.mensaje);
        return;
      }
      setMensajeFinal("Gracias por confirmar. Sumamos tu +1 a ese foco.");
      setCercanos([]);
    } catch {
      setError("No pudimos registrar tu confirmación. Inténtalo de nuevo.");
    } finally {
      setConfirmandoId(null);
    }
  }

  async function analizarYContinuar() {
    if (!fotoBlob || !espacio) return;
    if (espacio === "casa" && !opcionCasa) {
      setError("Elige qué quieres hacer con la foto de tu vivienda.");
      return;
    }
    setError(null);
    setPaso("analizando");
    try {
      const form = new FormData();
      form.append("foto", fotoBlob, "criadero.jpg");
      form.append("espacio", espacio);
      form.append("dispositivo_id", obtenerDispositivoId());
      const res = await fetch("/api/analizar", { method: "POST", body: form });
      const json = (await res.json()) as ApiRespuesta<DataAnalizar>;
      if (!json.ok) {
        setError(json.error.mensaje);
        setPaso("espacio");
        return;
      }
      setAnalisis(json.data.analisis);
      setFotoHash(json.data.foto_hash);
      setAnalisisToken(json.data.analisis_token);
      setRespaldo(json.data.respaldo);
      setAnalisisDisponible(json.data.analisis_disponible);
      setPaso("resultado");

      if (!json.data.analisis_disponible || !json.data.analisis.es_valida) return;

      if (espacio === "casa" && opcionCasa === "A") {
        setMensajeFinal(
          "Tu foto no se guardó. Solo tú viste este análisis.",
        );
        return;
      }

      // Público o casa B: se puede enviar
      setMensajeFinal(null);
    } catch {
      setError("No pudimos analizar la foto. Inténtalo de nuevo.");
      setPaso("espacio");
    }
  }

  async function enviarReporte() {
    if (!analisis || !fotoBlob || !espacio) return;
    setEnviando(true);
    setError(null);
    try {
      const reporte_id = crypto.randomUUID();
      const form = new FormData();
      form.append("reporte_id", reporte_id);
      form.append("dispositivo_id", obtenerDispositivoId());
      form.append("lat", String(lat));
      form.append("lng", String(lng));
      form.append("espacio", espacio);
      form.append("analisis", JSON.stringify(analisis));
      if (fotoHash) form.append("foto_hash", fotoHash);
      if (analisisToken) form.append("analisis_token", analisisToken);
      if (espacio === "casa" && opcionCasa) {
        form.append(
          "consentimiento",
          JSON.stringify({
            opcion: opcionCasa,
            acepto: true,
            fecha: new Date().toISOString(),
            texto_version: CONSENTIMIENTO_CASA.version,
          }),
        );
      }
      if (!(espacio === "casa" && opcionCasa === "A")) {
        form.append("foto", fotoBlob, "criadero.jpg");
      }

      const res = await fetch("/api/reportes", { method: "POST", body: form });
      const json = (await res.json()) as ApiRespuesta<{
        mensaje?: string;
        no_guardado?: boolean;
        autoridad?: { municipalidad: string };
      }>;
      if (!json.ok) {
        setError(json.error.mensaje);
        setEnviando(false);
        return;
      }
      if ("no_guardado" in json.data && json.data.no_guardado) {
        setMensajeFinal(
          json.data.mensaje ??
            "Tu foto no se guardó. Solo tú viste este análisis.",
        );
      } else {
        setMensajeFinal(
          json.data.mensaje ??
            `Tu reporte llegó a la ${json.data.autoridad?.municipalidad ?? "autoridad"}.`,
        );
        // Actualizar distrito guardado
        void fetch(`/api/distrito?lat=${lat}&lng=${lng}`)
          .then((r) => r.json())
          .then((j: ApiRespuesta<{
            ubigeo: string;
            departamento: string;
            provincia: string;
            distrito: string;
          }>) => {
            if (j.ok) {
              guardarDistrito({
                ...j.data,
                lat,
                lng,
              });
            }
          });
      }
    } catch {
      setError("No pudimos enviar el reporte. Revisa tu conexión.");
    } finally {
      setEnviando(false);
    }
  }

  function confirmarTipoManual(tipo: TipoRecipienteId) {
    setAnalisis({
      es_valida: true,
      motivo_rechazo: null,
      estado_recipiente: "no_se_puede_determinar",
      agua_visible: "no_se_puede_determinar",
      senales_visuales: [],
      posible_organismo_visible: "no_se_puede_determinar",
      tiene_tapa: "no_se_puede_determinar",
      tipo_recipiente: tipo,
      // Sin verificación de IA: confianza siempre baja, nunca se muestra como verificado.
      nivel_confianza: "baja",
      nivel_riesgo: RIESGO_BASE_POR_TIPO[tipo],
      recomendacion_inmediata: "Revisa la acción del Minsa para este tipo de recipiente.",
      accion_recomendada: "reportar_a_autoridad",
      explicacion:
        "Elegiste el tipo de recipiente a mano, sin verificación de la IA. Revisa la acción del Minsa para este tipo.",
      confianza_ia: 0,
      origen_analisis: "manual",
    });
    setAnalisisDisponible(true);
    setRespaldo(false);
    setAnalisisToken(null);
    setPaso("resultado");
  }

  function reiniciar() {
    setPaso("foto");
    setAnalisis(null);
    setFotoBlob(null);
    setFotoHash(null);
    setAnalisisToken(null);
    setRespaldo(false);
    setAnalisisDisponible(true);
    setError(null);
    setEspacio(null);
    setOpcionCasa(null);
    setMensajeFinal(null);
    setCercanos([]);
    setFotoExtraPorFoco({});
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  const etiquetaPaso: Record<Paso, string> = {
    foto: "Paso 1 de 4 · Foto",
    ubicacion: "Paso 2 de 4 · Ubicación",
    cercanos: "Paso 2 de 4 · ¿Ya existe este foco?",
    espacio: "Paso 3 de 4 · ¿Dónde está?",
    analizando: "Paso 4 de 4 · Resultado",
    resultado: "Paso 4 de 4 · Resultado",
    manual: "Paso 4 de 4 · Elegir a mano",
  };

  return (
    <div className="mx-auto flex w-full max-w-lg flex-1 flex-col px-4 py-6">
      <p className="text-sm text-navy/70">{etiquetaPaso[paso]}</p>
      <h1 className="mt-1 font-titulo text-2xl text-navy">Reportar criadero</h1>

      {error && (
        <p className="mt-3 text-sm text-rojo" role="alert" aria-live="polite">
          {error}
        </p>
      )}

      {paso === "foto" && (
        <>
          <p className="mt-2 text-[15px] text-navy/80">
            Toma una foto clara del recipiente, de preferencia con luz de día.
          </p>
          <div className="mt-6 flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-navy/20 bg-blanco p-8 text-center">
            <Camera className="h-12 w-12 text-azul" strokeWidth={2} aria-hidden />
            <p className="mt-3 text-navy/70">Visor / galería</p>
          </div>
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            capture={capture}
            className="sr-only"
            aria-label="Seleccionar o tomar foto"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void alElegirFoto(f);
            }}
          />
          <div className="mt-6 flex flex-col gap-3">
            <button
              type="button"
              onClick={() => {
                setCapture("environment");
                requestAnimationFrame(() => inputRef.current?.click());
              }}
              className="flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-rojo font-titulo text-lg text-blanco shadow-sticker focus-visible:ring-4 focus-visible:ring-azul/40"
            >
              <Camera className="h-5 w-5" aria-hidden />
              Tomar foto
            </button>
            <button
              type="button"
              onClick={() => {
                setCapture(undefined);
                requestAnimationFrame(() => inputRef.current?.click());
              }}
              className="flex min-h-14 w-full items-center justify-center gap-2 rounded-full border border-navy/15 bg-blanco font-bold text-azul focus-visible:ring-4 focus-visible:ring-azul/40"
            >
              <ImageIcon className="h-5 w-5" aria-hidden />
              Elegir de la galería
            </button>
          </div>
        </>
      )}

      {paso === "ubicacion" && (
        <>
          <p className="mt-2 text-[15px] text-navy/80">
            Ajusta el pin donde viste el posible criadero.
          </p>
          <div className="mt-4">
            <label className="sr-only" htmlFor="buscar-dist-rep">
              Buscar distrito
            </label>
            <input
              id="buscar-dist-rep"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar distrito si no tienes ubicación…"
              className="min-h-11 w-full rounded-full border border-navy/15 bg-blanco px-4 text-sm outline-none focus-visible:ring-4 focus-visible:ring-azul/40"
            />
            {sugerencias.length > 0 && (
              <ul className="mt-1 max-h-40 overflow-auto rounded-2xl border border-navy/10 bg-blanco">
                {sugerencias.map((s) => (
                  <li key={s.ubigeo + s.distrito}>
                    <button
                      type="button"
                      className="flex min-h-11 w-full px-4 py-2 text-left text-sm hover:bg-agua"
                      onClick={() => {
                        if (s.centro) {
                          setLat(s.centro.lat);
                          setLng(s.centro.lng);
                        }
                        setQ("");
                        setSugerencias([]);
                      }}
                    >
                      <span className="font-bold">{s.distrito}</span>
                      <span className="ml-2 text-navy/60">{s.departamento}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <button
            type="button"
            className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-bold text-azul focus-visible:ring-4 focus-visible:ring-azul/40"
            onClick={() => {
              navigator.geolocation?.getCurrentPosition((pos) => {
                setLat(pos.coords.latitude);
                setLng(pos.coords.longitude);
              });
            }}
          >
            <LocateFixed className="h-4 w-4" aria-hidden />
            Usar mi ubicación
          </button>
          <div className="mt-4">
            <PinAjustableLazy lat={lat} lng={lng} onChange={(a, b) => {
              setLat(a);
              setLng(b);
            }} />
          </div>
          <button
            type="button"
            disabled={buscandoCercanos}
            onClick={() => void continuarDesdeUbicacion()}
            className="mt-6 flex min-h-14 w-full items-center justify-center rounded-full bg-rojo font-titulo text-lg text-blanco shadow-sticker focus-visible:ring-4 focus-visible:ring-azul/40 disabled:opacity-60"
          >
            {buscandoCercanos ? "Buscando focos cercanos…" : "Continuar"}
          </button>
        </>
      )}

      {paso === "cercanos" && (
        <>
          {mensajeFinal ? (
            <div className="mt-10 flex flex-1 flex-col items-center justify-center text-center">
              <p className="font-titulo text-xl text-navy">{mensajeFinal}</p>
              <button
                type="button"
                onClick={reiniciar}
                className="mt-6 flex min-h-14 w-full items-center justify-center rounded-full border border-navy/15 bg-blanco font-bold text-azul focus-visible:ring-4 focus-visible:ring-azul/40"
              >
                Listo
              </button>
            </div>
          ) : (
            <>
              <p className="mt-2 text-[15px] text-navy/80">
                Ya hay reportes de posibles criaderos cerca de ese punto. ¿Es
                el mismo?
              </p>
              <ul className="mt-4 flex flex-col gap-3">
                {cercanos.map((f) => (
                  <li
                    key={f.id}
                    className="rounded-2xl border border-navy/15 bg-blanco p-4"
                  >
                    <p className="font-bold text-navy">
                      {ETIQUETAS_RECIPIENTE[f.tipo_recipiente as TipoRecipienteId] ??
                        f.tipo_recipiente}
                    </p>
                    <p className="mt-1 text-sm text-navy/70">
                      A {f.distancia_metros} m · reportado{" "}
                      {antiguedadTexto(f.creado_en)} · {f.confirmaciones}{" "}
                      {f.confirmaciones === 1 ? "confirmación" : "confirmaciones"}
                    </p>
                    <label className="mt-3 flex min-h-10 cursor-pointer items-center gap-2 text-sm font-bold text-azul">
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) => {
                          const archivo = e.target.files?.[0];
                          if (archivo) {
                            void comprimirImagen(archivo).then((blob) =>
                              setFotoExtraPorFoco((prev) => ({
                                ...prev,
                                [f.id]: blob,
                              })),
                            );
                          }
                        }}
                      />
                      {fotoExtraPorFoco[f.id]
                        ? "Foto adicional lista"
                        : "Agregar foto adicional (opcional)"}
                    </label>
                    <button
                      type="button"
                      disabled={confirmandoId === f.id}
                      onClick={() => void confirmarSigueAhi(f.id)}
                      className="mt-3 flex min-h-12 w-full items-center justify-center rounded-full bg-rojo font-titulo text-blanco shadow-sticker disabled:opacity-60"
                    >
                      Confirmar que sigue aquí (+1)
                    </button>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => setPaso("espacio")}
                className="mt-6 flex min-h-14 w-full items-center justify-center rounded-full border border-navy/15 bg-blanco font-bold text-azul focus-visible:ring-4 focus-visible:ring-azul/40"
              >
                Es otro foco, continuar
              </button>
            </>
          )}
        </>
      )}

      {paso === "espacio" && (
        <>
          <p className="mt-2 text-[15px] text-navy/80">
            ¿Dónde está el recipiente?
          </p>
          <div className="mt-4 flex flex-col gap-3">
            <button
              type="button"
              onClick={() => {
                setEspacio("publico");
                setOpcionCasa(null);
              }}
              className={`min-h-16 rounded-2xl border-2 px-4 py-3 text-left font-bold focus-visible:ring-4 focus-visible:ring-azul/40 ${
                espacio === "publico"
                  ? "border-navy bg-agua text-navy"
                  : "border-navy/15 bg-blanco text-navy"
              }`}
            >
              En la calle o un espacio público
            </button>
            <button
              type="button"
              onClick={() => setEspacio("casa")}
              className={`min-h-16 rounded-2xl border-2 px-4 py-3 text-left font-bold focus-visible:ring-4 focus-visible:ring-azul/40 ${
                espacio === "casa"
                  ? "border-navy bg-agua text-navy"
                  : "border-navy/15 bg-blanco text-navy"
              }`}
            >
              En mi casa
            </button>
          </div>

          {espacio === "casa" && (
            <fieldset className="mt-6 rounded-2xl border border-navy/10 bg-blanco p-4">
              <legend className="font-titulo text-lg text-navy">
                {CONSENTIMIENTO_CASA.titulo}
              </legend>
              <label className="mt-3 flex min-h-14 cursor-pointer gap-3">
                <input
                  type="radio"
                  name="consentimiento"
                  className="mt-1 accent-azul"
                  checked={opcionCasa === "A"}
                  onChange={() => setOpcionCasa("A")}
                />
                <span>
                  <span className="font-bold">
                    {CONSENTIMIENTO_CASA.opcion_a.titulo}
                  </span>{" "}
                  {CONSENTIMIENTO_CASA.opcion_a.texto}
                </span>
              </label>
              <label className="mt-3 flex min-h-14 cursor-pointer gap-3">
                <input
                  type="radio"
                  name="consentimiento"
                  className="mt-1 accent-azul"
                  checked={opcionCasa === "B"}
                  onChange={() => setOpcionCasa("B")}
                />
                <span>
                  <span className="font-bold">
                    {CONSENTIMIENTO_CASA.opcion_b.titulo}
                  </span>{" "}
                  {CONSENTIMIENTO_CASA.opcion_b.texto}
                </span>
              </label>
              <p className="mt-3 text-xs text-navy/70">{CONSENTIMIENTO_CASA.pie}</p>
            </fieldset>
          )}

          <button
            type="button"
            disabled={!espacio || (espacio === "casa" && !opcionCasa)}
            onClick={() => void analizarYContinuar()}
            className="mt-6 flex min-h-14 w-full items-center justify-center rounded-full bg-rojo font-titulo text-lg text-blanco shadow-sticker focus-visible:ring-4 focus-visible:ring-azul/40 disabled:opacity-50"
          >
            Analizar foto
          </button>
        </>
      )}

      {paso === "analizando" && (
        <div className="mt-10 flex flex-1 flex-col items-center justify-center" aria-live="polite">
          {previewUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt="Foto del posible criadero reportado"
              width={320}
              height={240}
              className="mb-6 max-h-48 w-full rounded-2xl object-cover"
            />
          )}
          <p className="font-titulo text-xl text-navy">Analizando tu foto…</p>
        </div>
      )}

      {paso === "resultado" && analisis && previewUrl && (
        <div className="mt-4">
          <ResultadoAnalisis
            analisis={analisis}
            previewUrl={previewUrl}
            respaldo={respaldo}
            analisisDisponible={analisisDisponible}
            mensajeFinal={mensajeFinal}
            soloRecomendacion={espacio === "casa" && opcionCasa === "A"}
            enviando={enviando}
            onEnviar={
              espacio === "casa" && opcionCasa === "A"
                ? undefined
                : () => void enviarReporte()
            }
            onOtraFoto={reiniciar}
            onReintentar={() => void analizarYContinuar()}
            onElegirManual={() => setPaso("manual")}
          />
        </div>
      )}

      {paso === "manual" && previewUrl && (
        <div className="mt-4 flex flex-col gap-4">
          <p className="text-[15px] text-navy/80">
            Elige el tipo de recipiente que ves en la foto. No tendrá verificación
            de la IA.
          </p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={previewUrl}
            alt="Foto del posible criadero reportado"
            width={640}
            height={480}
            className="max-h-64 w-full rounded-2xl object-cover"
          />
          <div className="flex flex-col gap-2">
            {Object.entries(ETIQUETAS_RECIPIENTE).map(([valor, etiqueta]) => (
              <button
                key={valor}
                type="button"
                onClick={() => confirmarTipoManual(valor as TipoRecipienteId)}
                className="flex min-h-12 w-full items-center rounded-2xl border border-navy/15 bg-blanco px-4 text-left font-bold text-navy focus-visible:ring-4 focus-visible:ring-azul/40"
              >
                {etiqueta}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

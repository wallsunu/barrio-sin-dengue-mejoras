"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ApiRespuesta } from "@/lib/api";
import { ACCIONES_TEXTO } from "@/content/minsa";
import type { Analisis, AccionRecomendadaId, SemaforoNivel } from "@/lib/tipos";
import {
  ETIQUETAS_RECIPIENTE,
  ETIQUETAS_AGUA_VISIBLE,
  ETIQUETAS_ORGANISMO_VISIBLE,
  ETIQUETAS_SENAL_VISUAL,
  ETIQUETAS_UNIDAD_MUNICIPAL,
  ETIQUETAS_MOTIVO_DERIVACION,
  unidadMunicipalSugerida,
  transicionValida,
  type TipoRecipienteId,
  type UnidadMunicipalId,
  type MotivoDerivacionId,
  type EstadoFoco,
} from "@/lib/tipos";
import type { DesglosePrioridad as Desglose } from "@/lib/prioridad";
import { Semaforo } from "@/components/ui/Semaforo";
import { EtiquetaTransparencia } from "@/components/ui/EtiquetaTransparencia";
import { DesglosePrioridad } from "./DesglosePrioridad";
import { PictogramaRecipiente } from "@/components/pictogramas";

type Detalle = {
  foco: {
    id: string;
    lat: number;
    lng: number;
    distrito: string | null;
    tipo_recipiente: string;
    accion_recomendada: string;
    semaforo: SemaforoNivel;
    prioridad: number;
    prioridad_etiqueta: SemaforoNivel;
    score_certeza: number;
    estado: EstadoFoco;
    confirmaciones: number;
    explicacion_ia: string | null;
    desglose_prioridad: Desglose | null;
    es_vivienda?: boolean;
    espacio: string;
    fotos_firmadas: string[];
    foto_despues_firmada: string | null;
    creado_en: string;
    diris: string | null;
    unidad_municipal: UnidadMunicipalId | null;
    prioridad_ajustada: SemaforoNivel | null;
    ajustado_por_autoridad: boolean;
    motivo_derivacion: MotivoDerivacionId | null;
    nota_cierre: string | null;
  };
  reportes: {
    id: string;
    creado_en: string;
    analisis: Analisis;
  }[];
  historial: {
    id: string;
    estado_anterior: string | null;
    estado_nuevo: string;
    nota: string | null;
    autoridad: string | null;
    creado_en: string;
  }[];
};

type Props = { focoId: string; ubigeo?: string };

const ETIQUETA_PRIORIDAD: Record<SemaforoNivel, string> = {
  alta: "Alta",
  media: "Media",
  baja: "Baja",
};

export function FichaFoco({ focoId, ubigeo }: Props) {
  const router = useRouter();
  const [data, setData] = useState<Detalle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [nota, setNota] = useState("");
  const [fotoDespues, setFotoDespues] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [confirmarDescarte, setConfirmarDescarte] = useState(false);
  const [confirmarDerivar, setConfirmarDerivar] = useState(false);
  const [motivoDerivacion, setMotivoDerivacion] = useState<MotivoDerivacionId | "">("");
  const [prioridadOverride, setPrioridadOverride] = useState<SemaforoNivel | "">("");
  const [unidadOverride, setUnidadOverride] = useState<UnidadMunicipalId | "">("");

  async function cargar() {
    setError(null);
    const res = await fetch(`/api/autoridad/focos/${focoId}`);
    const json = (await res.json()) as ApiRespuesta<Detalle>;
    if (!json.ok) {
      setError(json.error.mensaje);
      return;
    }
    setData(json.data);
    // Precarga el override con la sugerencia (punto 3), solo la primera vez
    // que se carga el foco (si la autoridad ya empezó a editar, no se pisa).
    setPrioridadOverride((actual) =>
      actual === ""
        ? json.data.foco.prioridad_ajustada ?? json.data.foco.semaforo
        : actual,
    );
    setUnidadOverride((actual) =>
      actual === ""
        ? json.data.foco.unidad_municipal ??
          unidadMunicipalSugerida(json.data.foco.tipo_recipiente as TipoRecipienteId)
        : actual,
    );
  }

  useEffect(() => {
    void cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focoId]);

  async function cambiarEstado(
    estado: "en_revision" | "en_intervencion" | "resuelto" | "derivado" | "descartado",
  ) {
    setEnviando(true);
    setAviso(null);
    setError(null);
    try {
      const form = new FormData();
      form.append("estado", estado);
      form.append("autoridad", "Municipalidad (demo)");
      if (nota.trim()) form.append("nota", nota.trim());
      if (estado === "resuelto" && fotoDespues) {
        form.append("foto_despues", fotoDespues);
      }
      if (estado === "descartado" && !nota.trim()) {
        setError("Para descartar escribe una nota con el motivo.");
        setEnviando(false);
        return;
      }
      if (estado === "derivado") {
        if (!motivoDerivacion) {
          setError("Para derivar elige el motivo.");
          setEnviando(false);
          return;
        }
        form.append("motivo_derivacion", motivoDerivacion);
      }
      if (prioridadOverride) form.append("prioridad_ajustada", prioridadOverride);
      if (unidadOverride) form.append("unidad_municipal", unidadOverride);

      const res = await fetch(`/api/autoridad/focos/${focoId}`, {
        method: "PATCH",
        body: form,
      });
      const json = (await res.json()) as ApiRespuesta<{
        mensaje: string;
      }>;
      if (!json.ok) {
        setError(json.error.mensaje);
        setEnviando(false);
        return;
      }
      setAviso(json.data.mensaje);
      setConfirmarDescarte(false);
      setConfirmarDerivar(false);
      setNota("");
      setFotoDespues(null);
      await cargar();
    } catch {
      setError("No pudimos actualizar el estado.");
    } finally {
      setEnviando(false);
    }
  }

  if (error && !data) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8">
        <p className="text-rojo" role="alert">
          {error}
        </p>
        <Link href="/autoridad" className="mt-4 inline-block font-bold text-azul">
          Volver al panel
        </Link>
      </div>
    );
  }

  if (!data) {
    return (
      <p className="p-8 font-titulo text-xl text-navy">Cargando ficha…</p>
    );
  }

  const { foco } = data;
  const titulo =
    ETIQUETAS_RECIPIENTE[foco.tipo_recipiente as TipoRecipienteId] ??
    foco.tipo_recipiente;
  const accion =
    ACCIONES_TEXTO[foco.accion_recomendada as AccionRecomendadaId] ??
    foco.accion_recomendada;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6">
      <button
        type="button"
        className="min-h-11 text-sm font-bold text-azul focus-visible:ring-4 focus-visible:ring-azul/40"
        onClick={() =>
          router.push(
            ubigeo ? `/autoridad?ubigeo=${ubigeo}&foco=${focoId}` : "/autoridad",
          )
        }
      >
        Volver al panel
      </button>

      <div className="mt-4 flex items-start gap-4">
        <PictogramaRecipiente
          tipo={foco.tipo_recipiente as TipoRecipienteId}
          size={72}
          aria-label={titulo}
        />
        <div>
          <h1 className="font-titulo text-2xl text-navy">{titulo}</h1>
          <p className="text-sm text-navy/70">
            {foco.distrito} · espacio público
            {foco.diris ? ` · ${foco.diris}` : ""}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <Semaforo nivel={foco.semaforo} />
            <span className="text-sm font-bold text-navy">
              Prioridad: {ETIQUETA_PRIORIDAD[foco.prioridad_etiqueta]}
            </span>
            <span className="text-sm text-navy/70">
              Score de certeza: {foco.score_certeza}%
            </span>
            {foco.ajustado_por_autoridad && (
              <span className="rounded-full bg-amarillo/30 px-2 py-0.5 text-xs font-bold text-navy">
                Ajustado por autoridad
              </span>
            )}
          </div>
          <EtiquetaTransparencia className="mt-2" />
        </div>
      </div>

      {(aviso || error) && (
        <p
          className={`mt-4 rounded-2xl border px-4 py-3 text-sm ${error ? "border-rojo/30 text-rojo" : "border-navy/10 text-navy"}`}
          role="status"
          aria-live="polite"
        >
          {error ?? aviso}
        </p>
      )}

      <section className="mt-6 rounded-2xl border border-navy/10 bg-blanco p-4">
        <h2 className="font-titulo text-xl text-navy">Análisis de la IA</h2>
        <p className="mt-2 text-[15px] text-navy">{foco.explicacion_ia}</p>
        <p className="mt-3 text-sm text-navy">
          <span className="font-bold">Qué hacer:</span> {accion}
        </p>
        <p className="mt-1 text-sm text-navy/70">
          Confirmaciones vecinales: {foco.confirmaciones}
        </p>
      </section>

      {(() => {
        const ultimoReporte = data.reportes[0];
        const a = ultimoReporte?.analisis;
        if (!a) return null;
        return (
          <section className="mt-4 rounded-2xl border border-navy/10 bg-blanco p-4">
            <h2 className="font-titulo text-xl text-navy">Diagnóstico de la IA</h2>
            <dl className="mt-3 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
              <div>
                <dt className="font-bold text-navy">Tipo de recipiente</dt>
                <dd className="text-navy/80">
                  {ETIQUETAS_RECIPIENTE[a.tipo_recipiente as TipoRecipienteId] ??
                    "No se pudo determinar"}
                </dd>
              </div>
              <div>
                <dt className="font-bold text-navy">Agua visible</dt>
                <dd className="text-navy/80">
                  {ETIQUETAS_AGUA_VISIBLE[a.agua_visible]}
                </dd>
              </div>
              <div>
                <dt className="font-bold text-navy">Posible organismo</dt>
                <dd className="text-navy/80">
                  {ETIQUETAS_ORGANISMO_VISIBLE[a.posible_organismo_visible]}
                </dd>
              </div>
              <div>
                <dt className="font-bold text-navy">Señales visuales</dt>
                <dd className="text-navy/80">
                  {a.senales_visuales.length > 0
                    ? a.senales_visuales
                        .map((s) => ETIQUETAS_SENAL_VISUAL[s])
                        .join(", ")
                    : "Ninguna registrada"}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="font-bold text-navy">Explicación de la IA</dt>
                <dd className="text-navy/80">{a.explicacion}</dd>
              </div>
            </dl>
          </section>
        );
      })()}

      {foco.fotos_firmadas.length > 0 && (
        <section className="mt-4 rounded-2xl border border-navy/10 bg-blanco p-4">
          <h2 className="font-titulo text-xl text-navy">Fotos</h2>
          <div className="mt-3 flex flex-wrap gap-3">
            {foco.fotos_firmadas.map((url) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={url.slice(0, 40)}
                src={url}
                alt="Foto del posible criadero reportado"
                width={200}
                height={150}
                className="h-36 w-48 rounded-lg object-cover"
              />
            ))}
          </div>
        </section>
      )}

      {foco.foto_despues_firmada && (
        <section className="mt-4 rounded-2xl border border-navy/10 bg-blanco p-4">
          <h2 className="font-titulo text-xl text-navy">Foto del después</h2>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={foco.foto_despues_firmada}
            alt="Foto del foco después de la intervención"
            width={320}
            height={240}
            className="mt-3 max-h-56 rounded-lg object-cover"
          />
        </section>
      )}

      <section className="mt-4 rounded-2xl border border-navy/10 bg-blanco p-4">
        <h2 className="font-titulo text-xl text-navy">Desglose de prioridad</h2>
        <div className="mt-3">
          <DesglosePrioridad desglose={foco.desglose_prioridad} />
        </div>
      </section>

      <section className="mt-4 rounded-2xl border border-navy/10 bg-blanco p-4">
        <h2 className="font-titulo text-xl text-navy">Historial</h2>
        {data.historial.length === 0 ? (
          <p className="mt-2 text-sm text-navy/70">Aún no hay cambios de estado.</p>
        ) : (
          <ol className="relative mt-4 space-y-4 border-l-2 border-azul/30 pl-4">
            {data.historial.map((h) => (
              <li key={h.id} className="text-sm text-navy">
                <span className="absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full bg-azul" />
                <p className="font-bold capitalize">
                  {(h.estado_anterior ?? "nuevo").replace("_", " ")} →{" "}
                  {h.estado_nuevo.replace("_", " ")}
                </p>
                <p className="text-navy/70">
                  {new Date(h.creado_en).toLocaleString("es-PE")}
                  {h.autoridad ? ` · ${h.autoridad}` : ""}
                </p>
                {h.nota && <p className="mt-1">{h.nota}</p>}
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="mt-4 space-y-3 rounded-2xl border border-navy/10 bg-blanco p-4">
        <h2 className="font-titulo text-xl text-navy">Cambiar estado</h2>
        <p className="text-sm capitalize text-navy/70">
          Estado actual: {foco.estado.replace("_", " ")}
        </p>

        <label className="block text-sm">
          <span className="font-bold text-navy">Prioridad (override)</span>
          <select
            value={prioridadOverride}
            onChange={(e) => setPrioridadOverride(e.target.value as SemaforoNivel)}
            className="mt-1 min-h-11 w-full rounded-lg border border-navy/15 bg-blanco px-2"
          >
            <option value="alta">Alta</option>
            <option value="media">Media</option>
            <option value="baja">Baja</option>
          </select>
        </label>

        <label className="block text-sm">
          <span className="font-bold text-navy">Unidad municipal (override)</span>
          <select
            value={unidadOverride}
            onChange={(e) => setUnidadOverride(e.target.value as UnidadMunicipalId)}
            className="mt-1 min-h-11 w-full rounded-lg border border-navy/15 bg-blanco px-2"
          >
            {Object.entries(ETIQUETAS_UNIDAD_MUNICIPAL).map(([valor, etiqueta]) => (
              <option key={valor} value={valor}>
                {etiqueta}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-sm">
          <span className="font-bold">Nota (obligatoria para descartar o derivar)</span>
          <textarea
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            rows={3}
            className="mt-1 w-full rounded-lg border border-navy/15 p-3 text-sm outline-none focus-visible:ring-4 focus-visible:ring-azul/40"
          />
        </label>

        <label className="block text-sm">
          <span className="font-bold">Foto del cierre (opcional)</span>
          <input
            type="file"
            accept="image/*"
            className="mt-2 block w-full text-sm"
            onChange={(e) => setFotoDespues(e.target.files?.[0] ?? null)}
          />
        </label>

        <div className="flex flex-col gap-2 pt-2">
          {transicionValida(foco.estado, "en_revision") && (
            <button
              type="button"
              disabled={enviando}
              onClick={() => void cambiarEstado("en_revision")}
              className="flex min-h-14 items-center justify-center rounded-full bg-azul font-titulo text-blanco shadow-sticker focus-visible:ring-4 focus-visible:ring-azul/40 disabled:opacity-50"
            >
              Marcar en revisión
            </button>
          )}
          {transicionValida(foco.estado, "en_intervencion") && (
            <button
              type="button"
              disabled={enviando}
              onClick={() => void cambiarEstado("en_intervencion")}
              className="flex min-h-14 items-center justify-center rounded-full bg-azul font-titulo text-blanco shadow-sticker focus-visible:ring-4 focus-visible:ring-azul/40 disabled:opacity-50"
            >
              Marcar en intervención
            </button>
          )}
          {transicionValida(foco.estado, "resuelto") && (
            <button
              type="button"
              disabled={enviando}
              onClick={() => void cambiarEstado("resuelto")}
              className="flex min-h-14 items-center justify-center rounded-full bg-verde font-titulo text-blanco shadow-sticker focus-visible:ring-4 focus-visible:ring-azul/40 disabled:opacity-50"
            >
              Marcar resuelto
            </button>
          )}

          {transicionValida(foco.estado, "derivado") &&
            (!confirmarDerivar ? (
              <button
                type="button"
                disabled={enviando}
                onClick={() => setConfirmarDerivar(true)}
                className="flex min-h-14 items-center justify-center rounded-full border border-navy/20 bg-blanco font-bold text-navy focus-visible:ring-4 focus-visible:ring-azul/40 disabled:opacity-50"
              >
                Derivar / No procede
              </button>
            ) : (
              <div className="rounded-2xl border border-navy/15 bg-blanco p-3">
                <label className="block text-sm">
                  <span className="font-bold text-navy">Motivo (obligatorio)</span>
                  <select
                    value={motivoDerivacion}
                    onChange={(e) =>
                      setMotivoDerivacion(e.target.value as MotivoDerivacionId)
                    }
                    className="mt-1 min-h-11 w-full rounded-lg border border-navy/15 bg-blanco px-2"
                  >
                    <option value="">Elige un motivo…</option>
                    {Object.entries(ETIQUETAS_MOTIVO_DERIVACION).map(
                      ([valor, etiqueta]) => (
                        <option key={valor} value={valor}>
                          {etiqueta}
                        </option>
                      ),
                    )}
                  </select>
                </label>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    disabled={enviando}
                    onClick={() => void cambiarEstado("derivado")}
                    className="flex min-h-11 flex-1 items-center justify-center rounded-full bg-azul font-titulo text-blanco focus-visible:ring-4 focus-visible:ring-azul/40"
                  >
                    Confirmar derivación
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmarDerivar(false)}
                    className="flex min-h-11 flex-1 items-center justify-center rounded-full border border-navy/15 font-bold"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            ))}

          {transicionValida(foco.estado, "descartado") &&
            (!confirmarDescarte ? (
              <button
                type="button"
                disabled={enviando}
                onClick={() => setConfirmarDescarte(true)}
                className="flex min-h-14 items-center justify-center rounded-full border border-navy/20 bg-blanco font-bold text-navy focus-visible:ring-4 focus-visible:ring-azul/40 disabled:opacity-50"
              >
                Descartar
              </button>
            ) : (
              <div className="rounded-2xl border border-rojo/30 bg-blanco p-3">
                <p className="text-sm text-navy">
                  ¿Confirmas descartar este foco? La nota es obligatoria.
                </p>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    disabled={enviando}
                    onClick={() => void cambiarEstado("descartado")}
                    className="flex min-h-11 flex-1 items-center justify-center rounded-full bg-rojo font-titulo text-blanco focus-visible:ring-4 focus-visible:ring-azul/40"
                  >
                    Confirmar descarte
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmarDescarte(false)}
                    className="flex min-h-11 flex-1 items-center justify-center rounded-full border border-navy/15 font-bold"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            ))}

          {!transicionValida(foco.estado, "en_revision") &&
            !transicionValida(foco.estado, "en_intervencion") &&
            !transicionValida(foco.estado, "resuelto") &&
            !transicionValida(foco.estado, "derivado") &&
            !transicionValida(foco.estado, "descartado") && (
              <p className="text-sm text-navy/70">
                Este foco ya está en un estado final. No se puede reabrir.
              </p>
            )}
        </div>
      </section>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ApiRespuesta } from "@/lib/api";
import { ACCIONES_TEXTO } from "@/content/minsa";
import type { Analisis, AccionRecomendadaId, SemaforoNivel } from "@/lib/tipos";
import { ETIQUETAS_RECIPIENTE, type TipoRecipienteId } from "@/lib/tipos";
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
    estado: string;
    confirmaciones: number;
    explicacion_ia: string | null;
    desglose_prioridad: Desglose | null;
    es_vivienda?: boolean;
    espacio: string;
    fotos_firmadas: string[];
    foto_despues_firmada: string | null;
    creado_en: string;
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

export function FichaFoco({ focoId, ubigeo }: Props) {
  const router = useRouter();
  const [data, setData] = useState<Detalle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [nota, setNota] = useState("");
  const [fotoDespues, setFotoDespues] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [confirmarDescarte, setConfirmarDescarte] = useState(false);

  async function cargar() {
    setError(null);
    const res = await fetch(`/api/autoridad/focos/${focoId}`);
    const json = (await res.json()) as ApiRespuesta<Detalle>;
    if (!json.ok) {
      setError(json.error.mensaje);
      return;
    }
    setData(json.data);
  }

  useEffect(() => {
    void cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focoId]);

  async function cambiarEstado(
    estado: "en_intervencion" | "resuelto" | "descartado",
  ) {
    setEnviando(true);
    setAviso(null);
    setError(null);
    try {
      const form = new FormData();
      form.append("estado", estado);
      form.append("autoridad", "Municipalidad (demo)");
      if (nota.trim()) form.append("nota", nota.trim());
      if (estado === "resuelto") {
        if (!fotoDespues) {
          setError("Para marcar resuelto debes subir la foto del después.");
          setEnviando(false);
          return;
        }
        form.append("foto_despues", fotoDespues);
      }
      if (estado === "descartado" && !nota.trim()) {
        setError("Para descartar escribe una nota con el motivo.");
        setEnviando(false);
        return;
      }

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
            {foco.distrito}
            {foco.es_vivienda ? " · vivienda, con consentimiento" : " · espacio público"}
          </p>
          <div className="mt-2">
            <Semaforo nivel={foco.semaforo} />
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
          <span className="font-bold">Nota (obligatoria para descartar)</span>
          <textarea
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            rows={3}
            className="mt-1 w-full rounded-lg border border-navy/15 p-3 text-sm outline-none focus-visible:ring-4 focus-visible:ring-azul/40"
          />
        </label>

        <label className="block text-sm">
          <span className="font-bold">
            Foto del después (obligatoria para resuelto)
          </span>
          <input
            type="file"
            accept="image/*"
            className="mt-2 block w-full text-sm"
            onChange={(e) => setFotoDespues(e.target.files?.[0] ?? null)}
          />
        </label>

        <div className="flex flex-col gap-2 pt-2">
          <button
            type="button"
            disabled={enviando || foco.estado === "en_intervencion"}
            onClick={() => void cambiarEstado("en_intervencion")}
            className="flex min-h-14 items-center justify-center rounded-full bg-azul font-titulo text-blanco shadow-sticker focus-visible:ring-4 focus-visible:ring-azul/40 disabled:opacity-50"
          >
            Marcar en intervención
          </button>
          <button
            type="button"
            disabled={enviando || foco.estado === "resuelto"}
            onClick={() => void cambiarEstado("resuelto")}
            className="flex min-h-14 items-center justify-center rounded-full bg-verde font-titulo text-blanco shadow-sticker focus-visible:ring-4 focus-visible:ring-azul/40 disabled:opacity-50"
          >
            Marcar resuelto (subir foto del después)
          </button>
          {!confirmarDescarte ? (
            <button
              type="button"
              disabled={enviando || foco.estado === "descartado"}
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
          )}
        </div>
      </section>
    </div>
  );
}

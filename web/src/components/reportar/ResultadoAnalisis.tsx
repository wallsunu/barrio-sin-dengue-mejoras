"use client";

import Link from "next/link";
import { PictogramaRecipiente } from "@/components/pictogramas";
import { Semaforo } from "@/components/ui/Semaforo";
import { EtiquetaTransparencia } from "@/components/ui/EtiquetaTransparencia";
import {
  ACCIONES_TEXTO,
  MENSAJE_VACIAR_NO_BASTA,
} from "@/content/minsa";
import type { Analisis, SemaforoNivel } from "@/lib/tipos";
import { ETIQUETAS_RECIPIENTE } from "@/lib/tipos";
import { calcularPrioridad } from "@/lib/prioridad";

const MOTIVOS: Record<string, string> = {
  borrosa:
    "La foto salió muy borrosa. Acércate y mantén el celular firme.",
  oscura:
    "La foto salió muy oscura. Toma la foto con más luz, de preferencia de día.",
  no_relacionada:
    "Esta foto no muestra un recipiente. Apunta la cámara al recipiente, no a otra cosa.",
  captura_o_meme:
    "Esto parece una captura de pantalla o un meme. Toma una foto nueva del recipiente real.",
  objeto_irrelevante:
    "Este objeto no puede acumular agua en este contexto. Fotografía el recipiente u objeto que sí puede.",
  persona_en_primer_plano:
    "Se ve una persona en primer plano. Enfoca el recipiente, no a las personas.",
  sin_recipiente_visible:
    "No se ve un recipiente que acumule agua. Acércate más al objeto que quieres reportar.",
  angulo_sin_boca_visible:
    "El ángulo no deja ver la boca del recipiente. Acércate y toma la foto desde arriba.",
  no_se_pudo_analizar:
    "No pudimos analizar tu foto en este momento. Puedes intentarlo de nuevo o elegir el tipo de recipiente a mano.",
};

type Props = {
  analisis: Analisis;
  previewUrl: string;
  respaldo?: boolean;
  analisisDisponible?: boolean;
  mensajeFinal?: string | null;
  soloRecomendacion?: boolean;
  enviando?: boolean;
  onEnviar?: () => void;
  onOtraFoto: () => void;
  onReintentar?: () => void;
  onElegirManual?: () => void;
};

export function ResultadoAnalisis({
  analisis,
  previewUrl,
  respaldo,
  analisisDisponible = true,
  mensajeFinal,
  soloRecomendacion,
  enviando,
  onEnviar,
  onOtraFoto,
  onReintentar,
  onElegirManual,
}: Props) {
  if (!analisisDisponible) {
    return (
      <div className="flex flex-col gap-4">
        <div className="relative overflow-hidden rounded-2xl border border-navy/10">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={previewUrl}
            alt="Foto del posible criadero reportado"
            width={640}
            height={480}
            className="max-h-64 w-full object-cover"
          />
        </div>
        <h2 className="font-titulo text-2xl text-navy">
          No se pudo analizar la foto
        </h2>
        <p className="text-[15px] text-navy" aria-live="polite">
          {MOTIVOS.no_se_pudo_analizar}
        </p>
        <button
          type="button"
          onClick={onReintentar}
          className="flex min-h-14 w-full items-center justify-center rounded-full bg-rojo font-titulo text-lg text-blanco shadow-sticker focus-visible:ring-4 focus-visible:ring-azul/40"
        >
          Reintentar
        </button>
        <button
          type="button"
          onClick={onElegirManual}
          className="flex min-h-14 w-full items-center justify-center rounded-full border border-navy/15 bg-blanco font-bold text-azul focus-visible:ring-4 focus-visible:ring-azul/40"
        >
          Elegir el tipo a mano
        </button>
        <button
          type="button"
          onClick={onOtraFoto}
          className="flex min-h-14 w-full items-center justify-center rounded-full border border-navy/15 bg-blanco font-bold text-navy focus-visible:ring-4 focus-visible:ring-azul/40"
        >
          Tomar otra foto
        </button>
      </div>
    );
  }

  if (!analisis.es_valida) {
    const motivo = analisis.motivo_rechazo
      ? MOTIVOS[analisis.motivo_rechazo]
      : analisis.explicacion;
    return (
      <div className="flex flex-col gap-4">
        <div className="relative overflow-hidden rounded-2xl border border-navy/10">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={previewUrl}
            alt="Foto del posible criadero reportado"
            width={640}
            height={480}
            className="max-h-64 w-full object-cover"
          />
          <div className="absolute bottom-3 right-3">
            <PictogramaRecipiente tipo={null} size={64} aria-label="Foto rechazada" />
          </div>
        </div>
        <span className="inline-flex w-fit items-center rounded-full border border-navy/20 bg-navy/10 px-3 py-1 text-xs font-bold text-navy/70">
          Descartada
        </span>
        <h2 className="font-titulo text-2xl text-navy">Hay que tomar otra foto</h2>
        <p className="text-[15px] text-navy" aria-live="polite">
          {motivo}
        </p>
        <button
          type="button"
          onClick={onOtraFoto}
          className="flex min-h-14 w-full items-center justify-center rounded-full bg-rojo font-titulo text-lg text-blanco shadow-sticker focus-visible:ring-4 focus-visible:ring-azul/40"
        >
          Tomar otra foto
        </button>
      </div>
    );
  }

  const desglose = calcularPrioridad({
    analisis,
    confirmaciones: 0,
    incidenciaX100mil: null,
    diasDesdeUltimoReporte: 0,
  });
  const nivel: SemaforoNivel = desglose.semaforo;
  const titulo = analisis.tipo_recipiente
    ? ETIQUETAS_RECIPIENTE[analisis.tipo_recipiente]
    : "Posible criadero";
  const accion = analisis.accion_recomendada
    ? ACCIONES_TEXTO[analisis.accion_recomendada]
    : null;

  return (
    <div className="flex flex-col gap-4">
      <div className="relative overflow-hidden rounded-2xl border border-navy/10">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={previewUrl}
          alt="Foto del posible criadero reportado"
          width={640}
          height={480}
          className="max-h-72 w-full object-cover"
        />
        <div className="absolute bottom-3 right-3 origin-bottom-right animate-[pegar_0.45s_ease-out]">
          <PictogramaRecipiente
            tipo={analisis.tipo_recipiente}
            size={72}
            aria-label={titulo}
          />
        </div>
      </div>

      <h2 className="font-titulo text-2xl text-navy">{titulo}</h2>
      <Semaforo nivel={nivel} />
      {analisis.origen_analisis === "manual" && (
        <span className="inline-flex w-fit items-center rounded-full border border-navy/20 bg-blanco px-3 py-1 text-xs font-bold text-navy/70">
          Sin verificación de IA
        </span>
      )}
      <EtiquetaTransparencia />
      <p className="text-[15px] text-navy">{analisis.explicacion}</p>
      {analisis.recomendacion_inmediata && (
        <p className="text-sm font-bold text-navy">{analisis.recomendacion_inmediata}</p>
      )}
      {respaldo && (
        <p className="text-sm text-navy/70">
          Usamos un análisis de respaldo porque el modelo no respondió a tiempo.
        </p>
      )}

      {accion && (
        <div className="rounded-2xl border border-navy/10 bg-agua p-4">
          <p className="font-titulo text-lg text-navy">Qué hacer</p>
          <p className="mt-2 text-[15px] text-navy">{accion}</p>
          <p className="mt-3 text-sm font-bold text-navy">{MENSAJE_VACIAR_NO_BASTA}</p>
        </div>
      )}

      {mensajeFinal && (
        <p className="rounded-2xl border border-navy/10 bg-blanco p-4 text-[15px] font-bold text-navy" aria-live="polite">
          {mensajeFinal}
        </p>
      )}

      {!mensajeFinal && analisis.es_valida && onEnviar && !soloRecomendacion && (
        <button
          type="button"
          disabled={enviando}
          onClick={onEnviar}
          className="flex min-h-14 w-full items-center justify-center rounded-full bg-rojo font-titulo text-lg text-blanco shadow-sticker focus-visible:ring-4 focus-visible:ring-azul/40 disabled:opacity-60"
        >
          {enviando ? "Enviando reporte…" : "Enviar reporte"}
        </button>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <Link
          href="/"
          className="flex min-h-14 flex-1 items-center justify-center rounded-full border border-navy/15 bg-blanco font-bold text-azul focus-visible:ring-4 focus-visible:ring-azul/40"
        >
          Volver al mapa
        </Link>
        <button
          type="button"
          onClick={onOtraFoto}
          className="flex min-h-14 flex-1 items-center justify-center rounded-full border border-navy/15 bg-blanco font-bold text-navy focus-visible:ring-4 focus-visible:ring-azul/40"
        >
          Reportar otro
        </button>
      </div>
    </div>
  );
}

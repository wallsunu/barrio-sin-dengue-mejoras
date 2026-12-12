"use client";

import { divIcon } from "leaflet";
import { Marker } from "react-leaflet";
import type { SemaforoNivel } from "@/lib/tipos";

const COLORES: Record<SemaforoNivel, string> = {
  alta: "#EB1710",
  media: "#F6CB2F",
  baja: "#56A303",
};

const ESTADO_ICONO: Record<string, string> = {
  pendiente: "●",
  en_revision: "◔",
  en_intervencion: "◐",
  resuelto: "✓",
  derivado: "↪",
  descartado: "×",
};

export type FocoMapa = {
  id: string;
  lat: number;
  lng: number;
  tipo_recipiente: string;
  semaforo: SemaforoNivel;
  estado: string;
  confirmaciones: number;
  explicacion_ia: string | null;
  creado_en: string;
  distrito: string | null;
};

function iconoFoco(f: FocoMapa) {
  const resuelto = f.estado === "resuelto";
  const color = resuelto ? "#56A303" : COLORES[f.semaforo] ?? COLORES.baja;
  const marca = ESTADO_ICONO[f.estado] ?? "●";
  const texto =
    resuelto || f.semaforo !== "media" ? "#fff" : "#031C3E";
  return divIcon({
    className: "bsd-marcador",
    iconSize: [36, 36],
    iconAnchor: [18, 18],
    html: `<div style="width:36px;height:36px;border-radius:12px;background:${color};border:3px solid #fff;outline:2px solid #031C3E;box-shadow:2px 3px 0 #031C3E;display:flex;align-items:center;justify-content:center;color:${texto};font-weight:700;font-size:14px" aria-hidden="true">${marca}</div>`,
  });
}

type Props = {
  foco: FocoMapa;
  onSelect: (f: FocoMapa) => void;
};

export function MarcadorFoco({ foco, onSelect }: Props) {
  return (
    <Marker
      position={[foco.lat, foco.lng]}
      icon={iconoFoco(foco)}
      eventHandlers={{ click: () => onSelect(foco) }}
    />
  );
}

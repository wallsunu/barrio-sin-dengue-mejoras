"use client";

import { Fragment, useEffect } from "react";
import { MapContainer, Marker, Polyline, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { divIcon } from "leaflet";
import "leaflet/dist/leaflet.css";

export type BrigadaMapa = {
  nombre: string;
  focos_ordenados: { id: string; lat: number; lng: number }[];
};

// Colores distintos a los del semáforo (rojo/amarillo/verde) para no
// confundir la ruta de una brigada con el semáforo de riesgo de un foco.
const COLORES_BRIGADA = ["#024D89", "#6B3FA0", "#C2410C", "#0E7490", "#4D7C0F"];

function iconoInicio() {
  return divIcon({
    className: "bsd-brigada-inicio",
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: `<div style="width:28px;height:28px;border-radius:50%;background:#031C3E;border:3px solid #fff;display:flex;align-items:center;justify-content:center;color:#fff;font-size:11px;font-weight:bold">P</div>`,
  });
}

function iconoFoco(color: string, orden: number) {
  return divIcon({
    className: "bsd-brigada-foco",
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    html: `<div style="width:24px;height:24px;border-radius:6px;background:${color};border:2px solid #fff;outline:1px solid #031C3E;display:flex;align-items:center;justify-content:center;color:#fff;font-size:11px;font-weight:bold">${orden}</div>`,
  });
}

function Fit({ puntos }: { puntos: { lat: number; lng: number }[] }) {
  const map = useMap();
  useEffect(() => {
    if (puntos.length === 0) return;
    const lats = puntos.map((p) => p.lat);
    const lngs = puntos.map((p) => p.lng);
    map.fitBounds(
      [
        [Math.min(...lats) - 0.005, Math.min(...lngs) - 0.005],
        [Math.max(...lats) + 0.005, Math.max(...lngs) + 0.005],
      ],
      { padding: [24, 24] },
    );
  }, [puntos, map]);
  return null;
}

function ClicMapa({ onClick }: { onClick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click: (e) => onClick(e.latlng.lat, e.latlng.lng),
  });
  return null;
}

type Props = {
  inicio: { lat: number; lng: number } | null;
  brigadas: BrigadaMapa[];
  onElegirInicio?: (lat: number, lng: number) => void;
};

export function MapaBrigadas({ inicio, brigadas, onElegirInicio }: Props) {
  const todosLosPuntos = [
    ...(inicio ? [inicio] : []),
    ...brigadas.flatMap((b) => b.focos_ordenados),
  ];
  const center: [number, number] = inicio
    ? [inicio.lat, inicio.lng]
    : todosLosPuntos.length > 0
      ? [todosLosPuntos[0].lat, todosLosPuntos[0].lng]
      : [-12.0464, -77.0428];

  return (
    <MapContainer
      center={center}
      zoom={13}
      className="h-full min-h-[320px] w-full rounded-2xl"
      zoomControl={false}
    >
      <TileLayer
        attribution="&copy; OpenStreetMap"
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {onElegirInicio && <ClicMapa onClick={onElegirInicio} />}
      <Fit puntos={todosLosPuntos} />
      {inicio && <Marker position={[inicio.lat, inicio.lng]} icon={iconoInicio()} />}
      {brigadas.map((brigada, i) => {
        const color = COLORES_BRIGADA[i % COLORES_BRIGADA.length];
        const linea: [number, number][] = [
          ...(inicio ? [[inicio.lat, inicio.lng] as [number, number]] : []),
          ...brigada.focos_ordenados.map((f) => [f.lat, f.lng] as [number, number]),
        ];
        return (
          <Fragment key={brigada.nombre}>
            <Polyline positions={linea} pathOptions={{ color, weight: 4, opacity: 0.8 }} />
            {brigada.focos_ordenados.map((f, idx) => (
              <Marker
                key={f.id}
                position={[f.lat, f.lng]}
                icon={iconoFoco(color, idx + 1)}
              />
            ))}
          </Fragment>
        );
      })}
    </MapContainer>
  );
}

/**
 * Agrupación k-means determinista y orden de visita (vecino más cercano +
 * 2-opt) para planificar brigadas. Usado por la herramienta `agrupar_focos`
 * y `ordenar_ruta` del agente de brigada (prompts/agente_brigada.md).
 */
import { metrosEntre } from "./agrupacion";

export type PuntoRuta = { id: string; lat: number; lng: number };

const ITERACIONES_KMEANS = 20;

/**
 * k-means sobre lat/lng con semilla fija: los centroides iniciales son los
 * `k` puntos más distantes entre sí (muestreo determinista, no aleatorio),
 * para que la misma entrada siempre produzca la misma agrupación.
 */
export function agruparFocos(
  focos: PuntoRuta[],
  nBrigadas: number,
): PuntoRuta[][] {
  if (focos.length === 0 || nBrigadas < 1) return [];
  const k = Math.min(nBrigadas, focos.length);
  if (k === 1) return [[...focos]];

  const ordenados = [...focos].sort((a, b) => a.id.localeCompare(b.id));
  let centroides = centroidesIniciales(ordenados, k);

  let asignacion = ordenados.map(() => 0);
  for (let iter = 0; iter < ITERACIONES_KMEANS; iter++) {
    const nuevaAsignacion = ordenados.map((f) => {
      let mejor = 0;
      let mejorDist = Infinity;
      centroides.forEach((c, idx) => {
        const d = metrosEntre(f, c);
        if (d < mejorDist) {
          mejorDist = d;
          mejor = idx;
        }
      });
      return mejor;
    });

    const sinCambios = nuevaAsignacion.every((v, i) => v === asignacion[i]);
    asignacion = nuevaAsignacion;
    if (sinCambios && iter > 0) break;

    centroides = centroides.map((c, idx) => {
      const miembros = ordenados.filter((_, i) => asignacion[i] === idx);
      if (miembros.length === 0) return c;
      return {
        lat: miembros.reduce((s, f) => s + f.lat, 0) / miembros.length,
        lng: miembros.reduce((s, f) => s + f.lng, 0) / miembros.length,
      };
    });
  }

  const grupos: PuntoRuta[][] = Array.from({ length: k }, () => []);
  ordenados.forEach((f, i) => grupos[asignacion[i]].push(f));
  return grupos.filter((g) => g.length > 0);
}

function centroidesIniciales(
  focos: PuntoRuta[],
  k: number,
): { lat: number; lng: number }[] {
  // Determinista: empieza por el primer punto (ordenado por id) y agrega,
  // en cada paso, el punto restante más lejano de los centroides ya
  // elegidos (k-means++ sin aleatoriedad).
  const elegidos: PuntoRuta[] = [focos[0]];
  while (elegidos.length < k) {
    let candidato = focos[0];
    let mejorDistMin = -1;
    for (const f of focos) {
      if (elegidos.includes(f)) continue;
      const distMin = Math.min(...elegidos.map((e) => metrosEntre(f, e)));
      if (distMin > mejorDistMin) {
        mejorDistMin = distMin;
        candidato = f;
      }
    }
    elegidos.push(candidato);
  }
  return elegidos.map((f) => ({ lat: f.lat, lng: f.lng }));
}

/** Distancia total en metros de una ruta que empieza en `inicio`. */
function distanciaRuta(
  inicio: { lat: number; lng: number },
  orden: PuntoRuta[],
): number {
  let total = 0;
  let prev = inicio;
  for (const p of orden) {
    total += metrosEntre(prev, p);
    prev = p;
  }
  return total;
}

/** Vecino más cercano desde `inicio`, seguido de una pasada de 2-opt. */
export function ordenarRuta(
  grupo: PuntoRuta[],
  inicio: { lat: number; lng: number },
): PuntoRuta[] {
  if (grupo.length <= 1) return [...grupo];

  // Vecino más cercano
  const restantes = [...grupo];
  const orden: PuntoRuta[] = [];
  let actual = inicio;
  while (restantes.length > 0) {
    let mejorIdx = 0;
    let mejorDist = Infinity;
    restantes.forEach((f, i) => {
      const d = metrosEntre(actual, f);
      if (d < mejorDist) {
        mejorDist = d;
        mejorIdx = i;
      }
    });
    const [siguiente] = restantes.splice(mejorIdx, 1);
    orden.push(siguiente);
    actual = siguiente;
  }

  // 2-opt: mejora mientras haya intercambios que reduzcan la distancia total
  let mejorado = true;
  while (mejorado) {
    mejorado = false;
    for (let i = 0; i < orden.length - 1; i++) {
      for (let j = i + 1; j < orden.length; j++) {
        const candidato = [
          ...orden.slice(0, i),
          ...orden.slice(i, j + 1).reverse(),
          ...orden.slice(j + 1),
        ];
        if (distanciaRuta(inicio, candidato) < distanciaRuta(inicio, orden)) {
          orden.splice(0, orden.length, ...candidato);
          mejorado = true;
        }
      }
    }
  }

  return orden;
}

/** Distancia total en km de la ruta ya ordenada (incluye el tramo desde el inicio). */
export function distanciaKm(
  inicio: { lat: number; lng: number },
  orden: PuntoRuta[],
): number {
  return distanciaRuta(inicio, orden) / 1000;
}

/** A 4 km/h a pie + 12 minutos de trabajo por foco (CURSOR_BUILD.md §10). */
export function tiempoEstimadoMin(distanciaKmValor: number, nFocos: number): number {
  const minutosCaminando = (distanciaKmValor / 4) * 60;
  return Math.round(minutosCaminando + nFocos * 12);
}

import type { SemaforoNivel } from "@/lib/tipos";

const CONFIG: Record<
  SemaforoNivel,
  { palabra: string; color: string; texto: string; forma: "rombo" | "triangulo" | "circulo" }
> = {
  alta: {
    palabra: "Roja · prioridad alta",
    color: "#EB1710",
    texto: "#FFFFFF",
    forma: "rombo",
  },
  media: {
    palabra: "Ámbar · prioridad media",
    color: "#F6CB2F",
    texto: "#031C3E",
    forma: "triangulo",
  },
  baja: {
    palabra: "Verde · prioridad baja",
    color: "#56A303",
    texto: "#FFFFFF",
    forma: "circulo",
  },
};

function Forma({ tipo, fill }: { tipo: "rombo" | "triangulo" | "circulo"; fill: string }) {
  if (tipo === "rombo") {
    return (
      <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
        <path d="M7 1 L13 7 L7 13 L1 7 Z" fill={fill} stroke="#031C3E" strokeWidth="1" />
      </svg>
    );
  }
  if (tipo === "triangulo") {
    return (
      <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
        <path d="M7 2 L12 12 L2 12 Z" fill={fill} stroke="#031C3E" strokeWidth="1" />
      </svg>
    );
  }
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
      <circle cx="7" cy="7" r="5.5" fill={fill} stroke="#031C3E" strokeWidth="1" />
    </svg>
  );
}

type Props = {
  nivel: SemaforoNivel;
  className?: string;
};

/** Semáforo: color + palabra + forma (nunca solo color). */
export function Semaforo({ nivel, className = "" }: Props) {
  const c = CONFIG[nivel];
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border-2 border-navy bg-white px-3 py-1.5 text-sm font-bold text-navy shadow-sticker ${className}`}
      style={{ backgroundColor: c.color, color: c.texto }}
      role="status"
    >
      <Forma tipo={c.forma} fill={c.texto === "#FFFFFF" ? "#FFFFFF" : "#031C3E"} />
      <span>{c.palabra}</span>
    </span>
  );
}

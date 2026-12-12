/** Etiqueta de transparencia algorítmica (C3): siempre visible donde se muestra una clasificación de IA. */
export function EtiquetaTransparencia({ className = "" }: { className?: string }) {
  return (
    <p className={`text-[11px] leading-snug text-navy/60 ${className}`}>
      Clasificación preliminar asistida por IA; validación y acción a cargo de la
      municipalidad.
    </p>
  );
}

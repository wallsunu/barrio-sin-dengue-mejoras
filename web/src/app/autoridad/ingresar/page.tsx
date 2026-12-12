import { Suspense } from "react";
import { FormularioIngreso } from "./FormularioIngreso";

export default function IngresarAutoridadPage() {
  return (
    <Suspense fallback={null}>
      <FormularioIngreso />
    </Suspense>
  );
}

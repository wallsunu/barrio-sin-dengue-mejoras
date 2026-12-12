"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { ApiRespuesta } from "@/lib/api";

export default function IngresarAutoridadPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [codigo, setCodigo] = useState("");
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setCargando(true);
    setError(null);
    try {
      const res = await fetch("/api/autoridad/ingresar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ codigo }),
      });
      const payload: ApiRespuesta<{ ingreso: true }> = await res.json();
      if (!payload.ok) {
        setError(payload.error.mensaje);
        return;
      }
      const destino = searchParams.get("destino") ?? "/autoridad";
      router.replace(destino);
    } catch {
      setError("No pudimos verificar el código. Intenta de nuevo.");
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="mx-auto max-w-sm px-4 py-16">
      <h1 className="font-titulo text-2xl text-navy">Acceso de autoridad</h1>
      <p className="mt-2 text-[15px] text-navy/80">
        Ingresa el código que te dio la municipalidad o la DIRIS para ver los reportes.
      </p>
      <form onSubmit={enviar} className="mt-6 space-y-3">
        <input
          type="password"
          value={codigo}
          onChange={(e) => setCodigo(e.target.value)}
          placeholder="Código de acceso"
          className="block w-full rounded-xl border border-navy/20 px-3 py-2 text-base"
          autoFocus
        />
        {error && <p className="text-sm text-rojo">{error}</p>}
        <button
          type="submit"
          disabled={cargando || codigo.length === 0}
          className="min-h-11 w-full rounded-xl bg-azul px-4 font-bold text-white disabled:opacity-50"
        >
          {cargando ? "Verificando…" : "Ingresar"}
        </button>
      </form>
    </div>
  );
}

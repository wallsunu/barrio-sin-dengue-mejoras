import "server-only";
import { randomBytes } from "crypto";
import { z } from "zod";

const EnvSchema = z.object({
  GEMINI_API_KEY: z.string().optional(),
  // Verificado con ai.models.list() + generateContent() usando una clave
  // real (12/12/2026): "gemma-4-26b-a4b-it" existe y responde.
  GEMMA_MODEL: z.string().default("gemma-4-26b-a4b-it"),
  // Verificado con ai.models.list() + generateContent() usando una clave
  // real (12/12/2026): "gemini-3.5-flash-lite" existe y responde.
  GEMINI_MODEL: z.string().default("gemini-3.5-flash-lite"),
  SUPABASE_URL: z
    .string()
    .optional()
    .transform((v) => v?.trim() || undefined)
    .pipe(z.string().url().optional()),
  SUPABASE_SERVICE_ROLE_KEY: z
    .string()
    .optional()
    .transform((v) => v?.trim() || undefined),
  ANALISIS_SECRET: z.string().optional(),
  // Código compartido para entrar al panel de autoridad (C2). Si no está
  // definido, el panel sigue abierto como en la demo.
  AUTORIDAD_CODIGO: z.string().optional(),
  DISTRITO_SEMILLAS: z.string().default("SAN JUAN DE LURIGANCHO"),
  NEXT_PUBLIC_FECHA_CORTE_CASOS: z.string().default("2026-12-10"),
  LIMITE_REPORTES_DIA: z.coerce.number().int().positive().default(10),
});

export type AppConfig = z.infer<typeof EnvSchema> & {
  supabaseListo: boolean;
  geminiListo: boolean;
  /** Secreto HMAC para firmar el análisis entre /api/analizar y /api/reportes. */
  analisisSecret: string;
  /** Si hay código de acceso configurado para el panel de autoridad (C2). */
  autoridadProtegida: boolean;
};

let cache: AppConfig | null = null;

export function getConfig(): AppConfig {
  if (cache) return cache;

  const parsed = EnvSchema.safeParse({
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GEMMA_MODEL: process.env.GEMMA_MODEL,
    GEMINI_MODEL: process.env.GEMINI_MODEL,
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    ANALISIS_SECRET: process.env.ANALISIS_SECRET,
    AUTORIDAD_CODIGO: process.env.AUTORIDAD_CODIGO,
    DISTRITO_SEMILLAS: process.env.DISTRITO_SEMILLAS,
    NEXT_PUBLIC_FECHA_CORTE_CASOS: process.env.NEXT_PUBLIC_FECHA_CORTE_CASOS,
    LIMITE_REPORTES_DIA: process.env.LIMITE_REPORTES_DIA,
  });

  if (!parsed.success) {
    throw new Error(
      `Variables de entorno inválidas: ${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}`,
    );
  }

  const data = parsed.data;
  let analisisSecret = data.ANALISIS_SECRET;
  if (!analisisSecret) {
    // La demo no puede caerse por faltar el secreto, pero sin ANALISIS_SECRET
    // en el entorno, los tokens solo son válidos dentro de este proceso (no
    // sobreviven un redeploy ni se comparten entre instancias de Vercel).
    analisisSecret = randomBytes(32).toString("hex");
    console.warn(
      "ANALISIS_SECRET no está configurado: se generó uno temporal solo para este proceso. Defínelo en el entorno antes de desplegar.",
    );
  }

  cache = {
    ...data,
    supabaseListo: Boolean(data.SUPABASE_URL && data.SUPABASE_SERVICE_ROLE_KEY),
    geminiListo: Boolean(data.GEMINI_API_KEY),
    analisisSecret,
    autoridadProtegida: Boolean(data.AUTORIDAD_CODIGO),
  };
  return cache;
}

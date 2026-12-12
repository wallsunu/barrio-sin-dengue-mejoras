This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

### Lista de comprobación antes de desplegar

Si el Root Directory del proyecto en Vercel es `web/`, revisa esto antes de dar por buena la demo en producción:

1. **Variables de entorno** (ver `.env.example`):
   - `GEMINI_API_KEY`
   - `GEMMA_MODEL` (modelo primario; si falta, se usa `GEMINI_MODEL` como primario)
   - `GEMINI_MODEL` (modelo de respaldo; verificar vigencia con `ai.models.list()` antes de fijarlo)
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `ANALISIS_SECRET` (si falta, el servidor genera uno temporal por proceso y la demo sigue funcionando, pero los tokens de análisis no sobreviven un redeploy ni se comparten entre instancias)
2. **Supabase**: aplicar las migraciones en `web/supabase/migrations/*` y crear el bucket de Storage `fotos`.
3. **Sin Supabase**: la app funciona en memoria (cada instancia la suya). `/api/salud` lo refleja en `persistencia: "memoria"` y el panel de autoridad muestra un aviso de "Modo demo sin base de datos" en producción.
4. Ley N.º 31814 (Ley que regula la Inteligencia Artificial en el Perú): la clasificación del foco es preliminar y asistida por IA; la validación y la acción quedan a cargo de la municipalidad o la autoridad de salud.

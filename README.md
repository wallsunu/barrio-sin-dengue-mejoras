# Barrio Sin Dengue

Plataforma web para que los vecinos reporten posibles criaderos del zancudo del dengue (*Aedes aegypti*) y para que la municipalidad y la DIRIS sepan a dónde ir primero. Una IA multimodal analiza cada foto y ordena los reportes, pero la decisión siempre es de una persona.

Proyecto presentado en el Hackathon DevFest Lima 2026 (GDG Lima, UNMSM, 12 de diciembre de 2026).

**Demo:** https://barrio-sin-dengue-mejoras.vercel.app

---

## El problema

El dengue se transmite por un zancudo que se cría en recipientes con agua dentro y alrededor de las casas: llantas, tanques sin tapa, baldes, floreros, canaletas. Eliminar esos criaderos es la medida de prevención más efectiva.

Los vecinos ven esos criaderos todos los días, pero no tienen un canal simple para avisar. Las autoridades no pueden recorrer todas las calles y no siempre saben por dónde empezar.

Según el CDC Minsa, con corte al 10 de diciembre de 2026, San Juan de Lurigancho acumula 2 077 casos y es el segundo distrito de Lima con más casos.

## Qué hace la aplicación

**Para el vecino**

- Toma una foto del posible criadero y marca su ubicación en el mapa. No necesita crear una cuenta.
- Recibe en segundos el tipo de recipiente, si hay agua visible y qué hacer, con el vocabulario de las guías del Minsa: escobillar y lavar, tapar, voltear, eliminar.
- Si la foto no sirve (borrosa, sin recipiente, una captura de pantalla), la aplicación se lo dice y no genera un reporte.
- Antes de enviar, ve si ya existe un foco reportado a pocos metros y puede confirmarlo con un "sigue aquí" en lugar de duplicarlo.
- Puede indicar que el foco está en su casa. En ese caso elige si solo quiere recomendaciones (la foto no se guarda) o si autoriza compartirla con la autoridad.

**Para la municipalidad o la DIRIS**

- Panel con los focos de su distrito, ordenados por prioridad, con la foto, la ubicación, el análisis de la IA y el desglose de cómo se calculó la prioridad.
- Seguimiento del estado de cada foco: pendiente, en intervención, resuelto o descartado.
- Planificador de brigadas: agrupa los focos pendientes por cercanía, ordena la ruta de cada brigada y exporta un PDF para el trabajo de campo.
- Acceso al panel con un código compartido, configurable por variable de entorno.

## Cómo se calcula la prioridad

El análisis de la IA separa dos cosas que suelen confundirse:

- **Riesgo entomológico** (alto, medio o bajo): qué tan favorable es lo que se ve para el zancudo.
- **Confianza visual** (alta, media o baja): qué tan clara es la evidencia en la foto.

Ambos se combinan en una tabla fija. Una foto poco clara nunca llega a prioridad baja por sí sola: en el peor caso queda en media.

| Riesgo \ Confianza | Alta | Media | Baja |
|---|---|---|---|
| Alto | Alta | Alta | Media |
| Medio | Media | Media | Media |
| Bajo | Baja | Baja | Media |

Sobre ese resultado se calcula una prioridad numérica que solo puede subir el nivel, nunca bajarlo:

| Factor | Peso |
|---|---|
| Análisis de la IA (riesgo y confianza) | 50 % |
| Confirmaciones de vecinos | 20 % |
| Incidencia de dengue en el distrito | 20 % |
| Antigüedad del reporte | 10 % |

El panel muestra siempre todos los reportes válidos, también los de prioridad baja. La IA ordena la lista, no oculta nada. El semáforo se presenta con color, palabra y forma, y con su desglose, para que no dependa solo del color.

## Uso responsable de la IA

- **Decisión humana.** La clasificación es preliminar y asistida por IA. La validación y la acción corresponden a la municipalidad o a la autoridad de salud (Ley N.º 31814).
- **El servidor no confía en el navegador.** El análisis de la IA sale firmado con un token HMAC y el reporte solo se acepta si esa firma es válida. Un usuario no puede enviar un análisis inventado.
- **Filtros sobre el texto del modelo.** Antes de mostrar una explicación al vecino, el servidor descarta afirmaciones de certeza que la IA no puede sostener, como "dengue confirmado".
- **Sin diagnóstico médico.** La aplicación no evalúa síntomas ni receta. Solo muestra los signos de alarma oficiales del Minsa y enlaces a fuentes oficiales.
- **Respaldo honesto.** Si el modelo no responde, la aplicación lo dice y permite elegir el tipo de recipiente a mano. Ese reporte queda marcado como manual y con confianza baja.
- **Contenido sanitario con fuente.** Las acciones recomendadas salen de los procedimientos del Minsa recogidos en [`docs/procedimientos_minsa_dengue.md`](docs/procedimientos_minsa_dengue.md).

## Privacidad

- El mapa público muestra íconos, no fotos.
- Los focos en viviendas no aparecen en el mapa público.
- En la opción "solo recomendaciones" la foto de una vivienda no se guarda.
- Las fotos que ve la autoridad se sirven con URL firmadas de corta duración, desde un bucket privado.
- Las claves de la API de IA y de Supabase viven solo en el servidor.
- Hay un límite de reportes por dispositivo y por día para evitar abuso.

## Stack

| Capa | Tecnología |
|---|---|
| Aplicación | Next.js 16 (App Router), React 19, TypeScript |
| Estilos | Tailwind CSS 4 |
| Mapas | Leaflet y react-leaflet |
| IA | Gemma 4 mediante la API de Gemini (`@google/genai`), con Gemini Flash-Lite como modelo de respaldo |
| Datos | Supabase (Postgres y Storage) |
| Validación | zod |
| PDF | jsPDF |
| Pruebas | Vitest |
| Despliegue | Vercel |

## Arquitectura

El código del servidor sigue tres capas: la ruta recibe y valida la petición, el servicio aplica las reglas de negocio y el repositorio es el único que habla con la base de datos. Las respuestas de la API tienen siempre la misma forma: `{ ok: true, data }` o `{ ok: false, error: { codigo, mensaje } }`.

```
Foto + ubicación
      │
      ▼
/api/analizar ──► modelo (Gemma 4, respaldo Gemini) ──► guardrails ──► análisis firmado (HMAC)
      │
      ▼
/api/reportes ──► verifica la firma ──► agrupa duplicados ──► calcula prioridad ──► foco
      │
      ▼
Panel de autoridad ──► estados ──► planificador de brigadas ──► PDF
```

Si no hay Supabase configurado, la aplicación guarda los datos en memoria para poder probarla en local. `/api/salud` indica en qué modo está.

## Estructura del repositorio

| Carpeta | Contenido |
|---|---|
| `web/` | Aplicación Next.js (interfaz, rutas de API, servicios, migraciones) |
| `web/src/app` | Páginas y rutas de API |
| `web/src/server` | Servicios, repositorios, integración con el modelo y autenticación del panel |
| `web/src/lib` | Reglas de prioridad, agrupación de focos, rutas y utilidades |
| `web/supabase/migrations` | Migraciones SQL numeradas |
| `prompts/` | Instrucciones del modelo para el análisis de fotos y para el agente de brigada |
| `data/` | Casos de dengue por distrito (CDC Minsa), límites distritales y datos de demostración |
| `docs/` | Propuesta, procedimientos del Minsa y bases del evento |
| `brand/` | Logo, íconos y colores |

## Recorrido de prueba (3 minutos)

1. Abre la aplicación. El mapa se centra en tu ubicación si lo permites; si no, eliges tu distrito.
2. Entra a **Reportar**, toma o elige la foto de un recipiente con agua y marca el lugar. Mira el análisis: tipo de recipiente, agua visible, nivel de riesgo y qué hacer.
3. Prueba con una foto que no sirva (una selfie o una captura de pantalla). La aplicación la rechaza y explica por qué.
4. Envía el reporte y vuelve al mapa: el foco aparece con su ícono, sin la foto.
5. Entra a **Autoridad** y elige el distrito. El foco aparece en la lista con su prioridad y el desglose de cómo se calculó.
6. Abre **Brigadas**, elige cuántas brigadas hay y genera el plan. Descarga el PDF con la ruta de cada una.

## Cómo ejecutarla en local

Requisitos: Node.js 20 o superior y una clave de la API de Gemini (se obtiene en Google AI Studio). Supabase es opcional para probar.

```bash
cd web
npm install
cp .env.example .env.local   # completa los valores
npm run dev
```

Abre http://localhost:3000.

Otros comandos, siempre dentro de `web/`:

```bash
npm test            # pruebas unitarias (Vitest): prioridad, agrupación, rutas, guardrails, acceso
npm run lint
npm run build
```

### Variables de entorno

| Variable | Para qué sirve |
|---|---|
| `GEMINI_API_KEY` | Clave de la API de Gemini. Obligatoria para el análisis con IA. |
| `GEMMA_MODEL` | Modelo principal de análisis. |
| `GEMINI_MODEL` | Modelo de respaldo. |
| `SUPABASE_URL` | URL del proyecto de Supabase. |
| `SUPABASE_SERVICE_ROLE_KEY` | Clave de servicio de Supabase (solo en el servidor). |
| `ANALISIS_SECRET` | Secreto para firmar el análisis entre `/api/analizar` y `/api/reportes`. Se genera con `openssl rand -hex 32`. |
| `AUTORIDAD_CODIGO` | Código compartido para entrar al panel de autoridad. Si se deja vacío, el panel queda abierto (modo demo). |
| `DISTRITO_SEMILLAS` | Distrito donde se cargan los datos de demostración. |
| `NEXT_PUBLIC_FECHA_CORTE_CASOS` | Fecha de corte de los datos de casos que se muestra en pantalla. |
| `LIMITE_REPORTES_DIA` | Máximo de reportes por dispositivo y por día. |

Los valores por defecto y los comentarios de cada variable están en [`web/.env.example`](web/.env.example). No subas nunca un archivo `.env` al repositorio.

### Base de datos

1. Crea un proyecto en Supabase.
2. En el editor SQL, ejecuta en orden las migraciones de `web/supabase/migrations` (`001` a `004`). La `003` crea el bucket privado `fotos`.
3. Agrega `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` a `.env.local`.
4. Comprueba `GET /api/salud`: debe responder con `persistencia: "supabase"`.

## Despliegue

El proyecto se despliega en Vercel con `web` como Root Directory. Hay que cargar las mismas variables de entorno de la tabla anterior y aplicar las migraciones antes de la primera prueba.

## Principales rutas

| Ruta | Descripción |
|---|---|
| `/` | Mapa ciudadano con los focos reportados |
| `/reportar` | Flujo para reportar un foco con foto |
| `/info` | Información oficial del Minsa: signos de alarma y fumigación |
| `/revision-semanal` | Lista para revisar semanalmente los criaderos frecuentes de la casa |
| `/autoridad` | Panel de autoridad |
| `/autoridad/brigadas` | Planificador de brigadas y PDF |
| `/api/salud` | Estado de la aplicación, de Supabase y del modelo |

## Datos y fuentes

- **Casos de dengue por distrito.** `data/processed/casos_distrito.csv` reúne casos, incidencia por 100 000 habitantes y fallecidos de los 82 distritos del departamento de Lima, con corte al 10 de diciembre de 2026. Fuente: [Sala Situacional Diaria de Dengue, CDC Minsa](https://app7.dge.gob.pe/maps2/sala_diaria_dengue.html). La clave de cada fila es `DEPARTAMENTO|PROVINCIA|DISTRITO`, en mayúsculas y sin tildes. La aplicación muestra siempre la fecha de corte.
- **Límites distritales.** `data/geo/distritos_peru.geojson` contiene 1 834 distritos y sirve para asignar cada reporte a su distrito y a su autoridad. Fuente: [juaneladio/peru-geojson](https://github.com/juaneladio/peru-geojson), con límites derivados de INEI y MINAM. Son de uso estadístico, no oficiales para deslindes. Una copia vive en `web/src/data`.
- **Datos de demostración.** `data/seed/lugares.json` define puntos de ejemplo (parques, mercados, canales) para poblar el panel de autoridad en modo demo. Los registros de demostración se marcan con `es_demo`.
- **Contenido sanitario.** Las acciones recomendadas, los signos de alarma y las indicaciones sobre fumigación vienen de documentos del Minsa, resumidos en [`docs/procedimientos_minsa_dengue.md`](docs/procedimientos_minsa_dengue.md).

## Alcance y limitaciones

- El acceso al panel de autoridad usa un código compartido. No hay cuentas ni roles por usuario.
- La detección de aniegos y desagües abiertos no está incluida porque las guías del Minsa que usamos no los distinguen de los criaderos del *Aedes aegypti*. Esos casos se registran como "otro".
- No hay notificaciones push, bot de mensajería ni seguimiento de tendencias.
- La evaluación de la precisión de la IA con un conjunto etiquetado de fotos está pendiente.

## Documentación

- [Propuesta del proyecto](docs/propuesta_barrio_sin_dengue_v2.md)
- [Procedimientos del Minsa](docs/procedimientos_minsa_dengue.md)
- [Bases del hackathon](docs/bases_hackathon_devfest_lima_2026.pdf)

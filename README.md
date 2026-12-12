# Barrio Sin Dengue

Plataforma ciudadana con IA (Gemma 4 · API de Gemini) para encontrar y eliminar criaderos del zancudo del dengue, conectando a los vecinos con su municipalidad y su DIRIS.

**Hackathon DevFest Lima 2026 · GDG Lima · 12 de diciembre · UNMSM**

## Estructura
| Carpeta | Contenido |
|---|---|
| `docs/` | Propuesta, procedimientos del Minsa y bases del evento |
| `brand/` | Logo, íconos y colores |
| `prompts/` | Prompts de Gemma 4 (análisis de foto) y del agente de brigada |
| `data/` | Casos por distrito, límites distritales, semillas de demo y evaluación |
| `scripts/` | Conversión de datos, semillas y evaluación |
| `web/` | App Next.js |

## Cómo empezar
1. Entra a `web/`, instala dependencias (`npm install`) y completa `web/.env.local` según `web/.env.example`.
2. `npm run dev` para levantar la app en local.

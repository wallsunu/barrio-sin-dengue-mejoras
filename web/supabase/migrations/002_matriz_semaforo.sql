-- B1: separa el riesgo entomológico de la certeza visual de la IA, y guarda
-- el semáforo que salió solo de esa matriz (antes de que la prioridad
-- numérica lo pueda subir, nunca bajar). No se toca 001_init.sql.

alter table focos
  add column if not exists nivel_riesgo text,
  add column if not exists nivel_confianza text not null default 'media',
  add column if not exists semaforo_matriz semaforo not null default 'media'::semaforo;

alter table focos
  add constraint focos_nivel_riesgo_check
    check (nivel_riesgo is null or nivel_riesgo in ('alto', 'medio', 'bajo'));
alter table focos
  add constraint focos_nivel_confianza_check
    check (nivel_confianza in ('alta', 'media', 'baja'));

-- Backfill de focos ya existentes (antes del Bloque B) a partir de su
-- semáforo numérico previo, como aproximación conservadora.
update focos set
  nivel_riesgo = case semaforo when 'alta' then 'alto' when 'media' then 'medio' else 'bajo' end,
  nivel_confianza = 'media',
  semaforo_matriz = semaforo
where nivel_riesgo is null;

-- B1: las fotos rechazadas (es_valida = false) se registran aquí para
-- transparencia y para el antiabuso de 9.4, con el hash para poder cruzarlas
-- con cache_analisis si hace falta investigar un caso.
alter table rechazos
  add column if not exists foto_hash text;

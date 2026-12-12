-- Panel de Autoridad v2 (C0): estados lineales (en_revision, derivado) y
-- campos de override/cierre/derivación. SQL simple, idempotente.
--
-- IMPORTANTE: pega y ejecuta cada BLOQUE por separado, en orden. Los BLOQUES
-- 1 y 2 agregan valores a un enum (`alter type ... add value if not
-- exists`): Postgres no permite usar un valor de enum recién agregado en la
-- misma transacción en la que se agregó, así que cada uno va solo, sin
-- mezclarse con ninguna otra sentencia.

-- ============================================================
-- BLOQUE 1: nuevo valor de enum "en_revision"
-- ============================================================
alter type estado_foco add value if not exists 'en_revision';

-- ============================================================
-- BLOQUE 2: nuevo valor de enum "derivado"
-- ============================================================
alter type estado_foco add value if not exists 'derivado';

-- ============================================================
-- BLOQUE 3: columnas nuevas en focos (idempotente, con default seguro)
-- ============================================================
alter table focos
  add column if not exists unidad_municipal text,
  add column if not exists prioridad_ajustada text,
  add column if not exists ajustado_por_autoridad boolean not null default false,
  add column if not exists motivo_derivacion text,
  add column if not exists nota_cierre text,
  add column if not exists foto_cierre_path text;

-- ============================================================
-- BLOQUE 4: constraints de los valores permitidos (idempotente: primero se
-- quita si ya existía, para poder reejecutar este bloque sin error)
-- ============================================================
alter table focos drop constraint if exists focos_unidad_municipal_check;
alter table focos add constraint focos_unidad_municipal_check
  check (unidad_municipal is null or unidad_municipal in (
    'limpieza_publica', 'parques_y_jardines', 'salud_y_sanidad', 'fiscalizacion'
  ));

alter table focos drop constraint if exists focos_prioridad_ajustada_check;
alter table focos add constraint focos_prioridad_ajustada_check
  check (prioridad_ajustada is null or prioridad_ajustada in ('alta', 'media', 'baja'));

alter table focos drop constraint if exists focos_motivo_derivacion_check;
alter table focos add constraint focos_motivo_derivacion_check
  check (motivo_derivacion is null or motivo_derivacion in (
    'diris', 'sedapal', 'mml', 'no_corresponde'
  ));

-- ============================================================
-- BLOQUE 5: un foco derivado siempre debe tener su motivo (se agrega al
-- final, después de que el enum y la columna ya existen y están pobladas)
-- ============================================================
alter table focos drop constraint if exists focos_derivado_requiere_motivo_check;
alter table focos add constraint focos_derivado_requiere_motivo_check
  check (estado <> 'derivado' or motivo_derivacion is not null);

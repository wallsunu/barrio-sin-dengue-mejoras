-- D1: foto adicional opcional al confirmar "sigue ahí" (+1).
alter table confirmaciones
  add column if not exists foto_path text;

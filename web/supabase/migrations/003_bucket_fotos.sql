-- Crea el bucket privado "fotos" si todavía no existe.
insert into storage.buckets (id, name, public)
values ('fotos', 'fotos', false)
on conflict (id) do nothing;

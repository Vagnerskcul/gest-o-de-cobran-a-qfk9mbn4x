-- Tabela de controle de lotes de disparo de campanha.
-- Uma linha por campanha: guarda tamanho do lote, intervalo e progresso.
-- O process-campanha lê/atualiza esta tabela e HONRA o cancelamento
-- (status 'Cancelada' interrompe o envio imediatamente).

create table if not exists public.campanha_lotes (
  campanha_id uuid primary key references public.campanhas (id) on delete cascade,
  status text not null default 'Na_fila'
    check (status in ('Na_fila', 'Processando', 'Aguardando', 'Concluída', 'Cancelada', 'Erro')),
  total_lotes integer not null default 0,
  lotes_concluidos integer not null default 0,
  lote_atual integer not null default 0,
  total_disparos integer not null default 0,
  disparos_enviados integer not null default 0,
  disparos_falha integer not null default 0,
  disparos_outros integer not null default 0,
  disparos_por_lote integer not null default 100,
  intervalo_minutos integer not null default 5,
  proximo_lote_em timestamptz,
  cancelado_em timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.campanha_lotes enable row level security;

drop policy if exists "Usuarios autenticados veem lotes" on public.campanha_lotes;
create policy "Usuarios autenticados veem lotes"
  on public.campanha_lotes for select
  to authenticated
  using (true);

drop policy if exists "Usuarios autenticados criam lotes" on public.campanha_lotes;
create policy "Usuarios autenticados criam lotes"
  on public.campanha_lotes for insert
  to authenticated
  with check (true);

drop policy if exists "Usuarios autenticados atualizam lotes" on public.campanha_lotes;
create policy "Usuarios autenticados atualizam lotes"
  on public.campanha_lotes for update
  to authenticated
  using (true)
  with check (true);

-- A edge function usa a service role key, que ignora RLS:
-- nenhuma policy para anon é criada de propósito.

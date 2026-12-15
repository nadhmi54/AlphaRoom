-- Module M3 — performance & risque : valeur de portefeuille échantillonnée pendant la séance.
-- Une ligne par mesure intraday (plusieurs par jour, contrairement à
-- performance_snapshots). Alimente les indicateurs instantanés du jour et les
-- bougies japonaises. Écrite par le recorder (backend/src/portefeuille/performance/
-- performance-intraday.recorder.ts) : un point dès qu'un trade est exécuté, puis
-- régulièrement tant que des positions sont ouvertes.
create table if not exists public.performance_intraday_values (
  id uuid primary key default gen_random_uuid(),
  portfolio_id uuid not null references public.trading_portfolios(id) on delete cascade,
  captured_at timestamptz not null default now(),
  total_value numeric(18,2) not null,
  source varchar(16) not null default 'tick',
  created_at timestamptz not null default now(),
  constraint performance_intraday_values_total_value_check check (total_value >= 0)
);

-- Lecture de la séance d'un portefeuille, dans l'ordre chronologique.
create index if not exists idx_performance_intraday_values_portfolio_time
  on public.performance_intraday_values (portfolio_id, captured_at);

alter table public.performance_intraday_values enable row level security;
revoke all on public.performance_intraday_values from anon, authenticated;

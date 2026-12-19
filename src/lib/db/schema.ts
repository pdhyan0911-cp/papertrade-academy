/**
 * One schema for Supabase Postgres (production) and PGlite (local dev + tests).
 * Statements are idempotent. Bump SCHEMA_VERSION when adding a migration.
 *
 * Security: every table has row level security enabled with NO policies.
 * Supabase exposes the public schema through its REST API, so this blocks
 * direct access with the public anon key. The server connects with the
 * database owner role (DATABASE_URL), which bypasses RLS, and does all
 * balance and order logic itself.
 */
export const SCHEMA_VERSION = 2;

export const TABLES = [
  "profiles",
  "wallets",
  "orders",
  "positions",
  "trades",
  "ledger",
  "watchlist_items",
  "alerts",
  "notifications",
  "equity_snapshots",
  "follows",
  "contest_entries",
] as const;

export const SCHEMA_SQL = `
create table if not exists schema_meta (
  id int primary key default 1,
  version int not null
);

create table if not exists profiles (
  id uuid primary key,
  email text not null,
  display_name text not null,
  currency text not null check (currency in ('USD','INR')),
  age_confirmed_at timestamptz not null,
  terms_accepted_at timestamptz not null,
  locale text not null default 'en',
  created_at timestamptz not null default now()
);

create table if not exists wallets (
  user_id uuid primary key references profiles(id) on delete cascade,
  currency text not null check (currency in ('USD','INR')),
  starting_balance numeric(20,4) not null,
  cash numeric(20,4) not null,
  equity numeric(20,4) not null,
  equity_at timestamptz not null default now(),
  reset_count int not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  symbol text not null,
  side text not null check (side in ('buy','sell')),
  type text not null check (type in ('market','limit','stop','stop_limit')),
  product text not null check (product in ('delivery','margin')),
  quantity numeric(24,8) not null check (quantity > 0),
  limit_price numeric(24,8),
  trigger_price numeric(24,8),
  status text not null check (status in ('open','complete','cancelled','rejected')),
  filled_quantity numeric(24,8) not null default 0,
  avg_fill_price numeric(24,8),
  fees numeric(20,4) not null default 0,
  reserved_cash numeric(20,4) not null default 0,
  reject_reason text,
  parent_order_id uuid references orders(id) on delete cascade,
  bracket_role text check (bracket_role in ('entry','target','stoploss')),
  bracket_target numeric(24,8),
  bracket_stoploss numeric(24,8),
  note text,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  filled_at timestamptz
);
create index if not exists orders_user_created_idx on orders (user_id, created_at desc);
create index if not exists orders_open_idx on orders (status) where status = 'open';

create table if not exists positions (
  user_id uuid not null references profiles(id) on delete cascade,
  symbol text not null,
  product text not null check (product in ('delivery','margin')),
  quantity numeric(24,8) not null,
  avg_price numeric(24,8) not null,
  avg_fx numeric(24,10) not null default 1,
  margin_blocked numeric(20,4) not null default 0,
  opened_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, symbol, product)
);

create table if not exists trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  order_id uuid references orders(id) on delete set null,
  symbol text not null,
  side text not null check (side in ('buy','sell')),
  product text not null check (product in ('delivery','margin')),
  quantity numeric(24,8) not null,
  price numeric(24,8) not null,
  fees numeric(20,4) not null default 0,
  realized_pnl numeric(20,4) not null default 0,
  note text,
  executed_at timestamptz not null default now()
);
create index if not exists trades_user_time_idx on trades (user_id, executed_at desc);

create table if not exists ledger (
  id bigserial primary key,
  user_id uuid not null references profiles(id) on delete cascade,
  kind text not null check (kind in ('initial','trade','fees','realized_pnl','reset')),
  amount numeric(20,4) not null,
  balance_after numeric(20,4) not null,
  ref text,
  created_at timestamptz not null default now()
);
create index if not exists ledger_user_idx on ledger (user_id, id desc);

create table if not exists watchlist_items (
  user_id uuid not null references profiles(id) on delete cascade,
  list_no smallint not null default 1 check (list_no between 1 and 5),
  symbol text not null,
  position int not null default 0,
  primary key (user_id, list_no, symbol)
);

create table if not exists alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  symbol text not null,
  condition text not null check (condition in ('above','below')),
  price numeric(24,8) not null,
  status text not null default 'active' check (status in ('active','triggered','cancelled')),
  created_at timestamptz not null default now(),
  triggered_at timestamptz
);
create index if not exists alerts_active_idx on alerts (status) where status = 'active';

create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null default '',
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on notifications (user_id, created_at desc);

create table if not exists equity_snapshots (
  user_id uuid not null references profiles(id) on delete cascade,
  taken_at timestamptz not null default now(),
  equity numeric(20,4) not null,
  primary key (user_id, taken_at)
);

-- Version 2: opt-in leaderboard, follows and contest entries.
alter table profiles add column if not exists leaderboard_opt_in boolean not null default false;

create table if not exists follows (
  follower_id uuid not null references profiles(id) on delete cascade,
  followee_id uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index if not exists follows_followee_idx on follows (followee_id);

create table if not exists contest_entries (
  contest_key text not null,
  user_id uuid not null references profiles(id) on delete cascade,
  start_equity numeric(20,4) not null,
  reset_count int not null,
  joined_at timestamptz not null default now(),
  final_equity numeric(20,4),
  disqualified boolean not null default false,
  finalized_at timestamptz,
  primary key (contest_key, user_id)
);
create index if not exists contest_entries_open_idx on contest_entries (contest_key) where finalized_at is null;

${["profiles", "wallets", "orders", "positions", "trades", "ledger", "watchlist_items", "alerts", "notifications", "equity_snapshots", "follows", "contest_entries", "schema_meta"]
  .map((t) => `alter table ${t} enable row level security;`)
  .join("\n")}
`;

/** Only created in local dev mode, never in production with Supabase. */
export const DEV_AUTH_SQL = `
create table if not exists dev_users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  password_hash text not null,
  created_at timestamptz not null default now()
);
`;

-- Public stats for /leaderboard and /wall-of-shame.
-- Why: the API routes pulled raw rows through PostgREST, which caps every request at
-- 1,000 rows, so both pages showed ~0.1% of case_intakes and empty tabs. Aggregation now
-- runs in Postgres over every row and is cached in site_stats_cache, refreshed by pg_cron.

create table if not exists public.site_stats_cache (
  stat text not null,             -- 'public_stats'
  days int not null,              -- 30, 90, 180, 365, 0 = all time
  payload jsonb not null,
  computed_at timestamptz not null default now(),
  duration_ms int,
  primary key (stat, days)
);
alter table public.site_stats_cache enable row level security;
revoke all on public.site_stats_cache from anon, authenticated;

-- Sources that are not people reporting scams (checker lookups, tests) never count.
create or replace function public.site_stats_is_report_source(src text)
returns boolean language sql immutable as $$
  select coalesce(src, '') <> 'website-checker' and coalesce(src, '') !~* 'test'
$$;

create or replace function public.site_stats_norm_scam_type(raw text)
returns text language sql immutable as $$
  select case
    when raw is null or btrim(raw) = '' or lower(btrim(raw)) in ('none','null','other','unknown','n/a') then null
    when raw ~* 'romance|catfish' then 'Romance Scam'
    when raw ~* '^(phishing|banking / phishing scam)$' then 'Phishing'
    when raw ~* '^(crypto_scam|cryptocurrency|crypto / investment scam)$' then 'Crypto Scam'
    when raw ~* '^(investment|investment_scam)$' then 'Investment Scam'
    when raw ~* '^(impersonation|impersonation scam)$' then 'Impersonation Scam'
    when raw ~* '^(tech support|tech_support|tech support scam)$' then 'Tech Support Scam'
    when raw ~* '^(employment|employment_scam|job_scam|employment scam)$' then 'Employment Scam'
    when raw = 'rug_pull' then 'Crypto Rug Pull'
    when raw = 'pig_butchering' then 'Pig Butchering'
    when raw = 'fake_project' then 'Fake Crypto Project'
    when raw = 'fake_returns' then 'Fake Investment Returns'
    when raw = 'airdrop_scam' then 'Fake Airdrop'
    when raw = 'recovery_scam' then 'Fund Recovery Scam'
    when raw = 'contract_exploit' then 'Smart Contract Exploit'
    when raw = 'donation_scam' then 'Charity'
    when raw ~ '_' or raw = lower(raw) then initcap(replace(btrim(raw), '_', ' '))
    else btrim(raw)
  end
$$;

-- Blockchain names in the platforms column (ChainAbuse imports) are not contact platforms.
create or replace function public.site_stats_norm_platform(raw text)
returns text language sql immutable as $$
  select case
    when raw is null or btrim(raw) = '' or lower(btrim(raw)) in ('other','unknown','none') then null
    when upper(btrim(raw)) in ('BINANCE','BTC','ETH','TRON','SOL','LITECOIN','POLYGON','DOGECOIN','BCH','XRP',
      'BASE','ARBITRUM','NEAR','APTOS','CARDANO','TON','AVALANCHE','SEI','DASH','HBAR','OPTIMISM','XLM','ALGORAND',
      'COSMOS','FANTOM','MULTIVERSX','SUI','ZKSYNC','BSC','ETC','MONERO','CELO','LINEA','BLAST','HEDERA','STELLAR') then null
    when lower(btrim(raw)) = 'facebook' then 'Facebook'
    when lower(btrim(raw)) = 'whatsapp' then 'WhatsApp'
    when lower(btrim(raw)) = 'instagram' then 'Instagram'
    when lower(btrim(raw)) = 'telegram' then 'Telegram'
    when lower(btrim(raw)) = 'tiktok' then 'TikTok'
    when lower(btrim(raw)) = 'linkedin' then 'LinkedIn'
    when lower(btrim(raw)) in ('twitter','twitter/x','twitter / x','x') then 'Twitter / X'
    when lower(btrim(raw)) in ('social_media','social media') then 'Social Media (unspecified)'
    when lower(btrim(raw)) in ('text_sms','text / sms','sms','text') then 'Text / SMS'
    when lower(btrim(raw)) in ('phone_call','phone call','phone') then 'Phone Call'
    when lower(btrim(raw)) in ('dating_app','dating app') then 'Dating App'
    when lower(btrim(raw)) = 'email' then 'Email'
    when raw ~ '_' or raw = lower(raw) then initcap(replace(btrim(raw), '_', ' '))
    else btrim(raw)
  end
$$;

create or replace function public.site_stats_norm_payment(raw text)
returns text language sql immutable as $$
  select case
    when raw is null or btrim(raw) = '' then null
    when raw ~* 'no money|^other$|^none$' then null
    when raw ~* 'gift' then 'Gift Card'
    when raw ~* 'crypto|bitcoin|btc' then 'Cryptocurrency'
    when raw ~* 'wire|bank|ach' then 'Bank / Wire Transfer'
    when raw ~* 'cash ?_?app' then 'Cash App'
    when raw ~* 'paypal' then 'PayPal'
    when raw ~* 'zelle' then 'Zelle'
    when raw ~* 'venmo' then 'Venmo'
    when raw ~* 'western' then 'Western Union'
    when raw ~* 'moneygram' then 'MoneyGram'
    when raw ~* 'apple (pay|cash)' then 'Apple Pay / Apple Cash'
    when raw ~* '^check' then 'Check'
    when raw ~* '^cash$' then 'Cash'
    else btrim(raw)
  end
$$;


-- Step 1: one pass over case_intakes; all regex work happens here, once per refresh.
create or replace function public.site_stats_build_base()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  drop table if exists _site_stats_base;
  create temp table _site_stats_base as
  select ci.id, ci.source, ci.created_at,
         site_stats_norm_scam_type(ci.scam_type) as stype,
         array(select distinct k from (select site_stats_norm_platform(p) k from unnest(coalesce(ci.platforms, '{}')) p) z where k is not null) as plats,
         upper(btrim(ci.state)) as st_raw, lower(btrim(ci.state)) as st_lower,
         case when ci.amount > 0 and ci.amount <= 10000000 then ci.amount else 0 end as amt,
         array(select distinct k from (
           select site_stats_norm_payment(m) k from unnest(coalesce(ci.payment_methods, '{}')) m
           union select 'Gift Card' where t.txt ~* 'gift ?cards?\M'
           union select 'Zelle' where t.txt ~* '\mzelle\M'
           union select 'Cash App' where t.txt ~* '\mcash ?app\M'
           union select 'Venmo' where t.txt ~* '\mvenmo\M'
           union select 'PayPal' where t.txt ~* '\mpay ?pal\M'
           union select 'Cryptocurrency' where t.txt ~* '\m(bitcoin|crypto(currency)?|btc|ethereum|usdt|tether)\M'
           union select 'Bank / Wire Transfer' where t.txt ~* '\m(wire transfer|wired (the )?money|bank transfer)\M'
           union select 'Western Union' where t.txt ~* 'western union'
           union select 'MoneyGram' where t.txt ~* 'money ?gram'
         ) z where k is not null) as pay_keys,
         case when t.txt ~* 'gift ?cards?\M|itunes card|google play card|steam card|razer gold' then array(select k from (
           select 'Apple / iTunes' k where t.txt ~* '\m(apple|itunes)\M'
           union select 'Google Play' where t.txt ~* 'google ?play'
           union select 'Amazon' where t.txt ~* '\mamazon\M'
           union select 'Steam' where t.txt ~* '\msteam\M'
           union select 'Target' where t.txt ~* '\mtarget\M'
           union select 'Walmart' where t.txt ~* '\mwal-?mart\M'
           union select 'eBay' where t.txt ~* '\mebay\M'
           union select 'Best Buy' where t.txt ~* 'best ?buy'
           union select 'Vanilla' where t.txt ~* '\mvanilla\M'
           union select 'Visa' where t.txt ~* '\mvisa\M'
           union select 'Razer Gold' where t.txt ~* '\mrazer\M'
           union select 'Sephora' where t.txt ~* '\msephora\M'
           union select 'Home Depot' where t.txt ~* 'home depot'
           union select 'Xbox' where t.txt ~* '\mxbox\M'
           union select 'PlayStation' where t.txt ~* 'playstation|\mpsn\M'
           union select 'Nordstrom' where t.txt ~* 'nordstrom'
         ) z) else '{}' end as gc_keys,
         case when t.txt ~* '(bought|buy|buying|purchased?|purchasing|go to|went to)\M.{0,80}gift ?cards?|gift ?cards?.{0,60}\m(from|at)\M' then array(select k from (
           select 'Walmart' k where t.txt ~* '\mwal-?mart\M'
           union select 'Target' where t.txt ~* '\mtarget\M'
           union select 'CVS' where t.txt ~* '\mcvs\M'
           union select 'Walgreens' where t.txt ~* 'walgreens'
           union select 'Best Buy' where t.txt ~* 'best ?buy'
           union select 'Dollar General' where t.txt ~* 'dollar general'
           union select 'Kroger' where t.txt ~* '\mkroger\M'
           union select 'Home Depot' where t.txt ~* 'home depot'
           union select '7-Eleven' where t.txt ~* '7-?eleven'
           union select 'Rite Aid' where t.txt ~* 'rite ?aid'
         ) z) else '{}' end as seller_keys,
         coalesce(ci.suspect_name,'') <> '' as f_name,
         coalesce(ci.suspect_email,'') <> '' as f_email,
         coalesce(ci.suspect_phone,'') <> '' as f_phone,
         coalesce(ci.suspect_wallet,'') <> '' as f_wallet,
         coalesce(ci.suspect_username,'') <> '' as f_username,
         coalesce(ci.suspect_website,'') <> '' as f_website
  from case_intakes ci
  left join bbb_scamtracker_reports b
    on ci.source = '3p_bbb_scamtracker'
   and b.scam_id = nullif(ci.full_payload->>'external_id', '')::bigint
  -- BBB rows in case_intakes carry a 200-char excerpt; the full narrative lives in staging.
  cross join lateral (select coalesce(b.description, ci.story, '') as txt) t
  where site_stats_is_report_source(ci.source);
end;
$$;

-- Step 2: cheap aggregation of one time window from the base table.
create or replace function public.site_stats_from_base(p_days int)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cutoff timestamptz := case when p_days > 0 then now() - make_interval(days => p_days) else '-infinity'::timestamptz end;
  v jsonb;
begin
  with
  r as (select * from _site_stats_base where created_at >= v_cutoff),
  totals as (select count(*) n, coalesce(sum(amt),0) amt from r),
  st as (
    select s.abbr, s.name, count(*) n, sum(r.amt) amt
    from r
    join (values ('AL','Alabama'),('AK','Alaska'),('AZ','Arizona'),('AR','Arkansas'),('CA','California'),('CO','Colorado'),
      ('CT','Connecticut'),('DE','Delaware'),('FL','Florida'),('GA','Georgia'),('HI','Hawaii'),('ID','Idaho'),('IL','Illinois'),
      ('IN','Indiana'),('IA','Iowa'),('KS','Kansas'),('KY','Kentucky'),('LA','Louisiana'),('ME','Maine'),('MD','Maryland'),
      ('MA','Massachusetts'),('MI','Michigan'),('MN','Minnesota'),('MS','Mississippi'),('MO','Missouri'),('MT','Montana'),
      ('NE','Nebraska'),('NV','Nevada'),('NH','New Hampshire'),('NJ','New Jersey'),('NM','New Mexico'),('NY','New York'),
      ('NC','North Carolina'),('ND','North Dakota'),('OH','Ohio'),('OK','Oklahoma'),('OR','Oregon'),('PA','Pennsylvania'),
      ('RI','Rhode Island'),('SC','South Carolina'),('SD','South Dakota'),('TN','Tennessee'),('TX','Texas'),('UT','Utah'),
      ('VT','Vermont'),('VA','Virginia'),('WA','Washington'),('WV','West Virginia'),('WI','Wisconsin'),('WY','Wyoming'),
      ('DC','Washington D.C.'),('PR','Puerto Rico'),('VI','U.S. Virgin Islands'),('GU','Guam')) s(abbr, name)
      on r.st_raw = s.abbr or r.st_lower = lower(s.name)
    group by 1,2
  ),
  stypes as (select stype k, count(*) n, sum(amt) amt from r where stype is not null group by 1),
  plats as (select k, count(*) n from r, unnest(plats) k group by 1),
  pay as (select k, count(*) n, sum(amt) amt from r, unnest(pay_keys) k group by 1),
  gc as (select k, count(*) n, sum(amt) amt from r, unnest(gc_keys) k group by 1),
  gcs as (select k, count(*) n from r, unnest(seller_keys) k group by 1),
  fields as (
    select source, count(*) reports,
      count(*) filter (where f_name) suspect_name, count(*) filter (where f_email) suspect_email,
      count(*) filter (where f_phone) suspect_phone, count(*) filter (where f_wallet) suspect_wallet,
      count(*) filter (where f_username) suspect_username, count(*) filter (where f_website) suspect_website
    from r group by 1
  )
  select jsonb_build_object(
    'days', p_days,
    'totalReports', (select n from totals),
    'totalAmountLost', (select round(amt) from totals),
    'states', coalesce((select jsonb_agg(jsonb_build_object('name', abbr, 'fullName', name, 'count', n, 'amount', round(amt)) order by n desc) from st), '[]'),
    'scamTypes', coalesce((select jsonb_agg(jsonb_build_object('name', k, 'count', n, 'amount', round(amt)) order by n desc) from (select * from stypes order by n desc limit 25) a), '[]'),
    'platforms', coalesce((select jsonb_agg(jsonb_build_object('name', k, 'count', n) order by n desc) from (select * from plats order by n desc limit 25) a), '[]'),
    'paymentMethods', coalesce((select jsonb_agg(jsonb_build_object('name', k, 'count', n, 'amount', round(amt)) order by n desc) from (select * from pay order by n desc limit 25) a), '[]'),
    'giftCardBrands', coalesce((select jsonb_agg(jsonb_build_object('name', k, 'count', n, 'amount', round(amt)) order by n desc) from (select * from gc order by n desc limit 25) a), '[]'),
    'giftCardSellers', coalesce((select jsonb_agg(jsonb_build_object('name', k, 'count', n) order by n desc) from (select * from gcs order by n desc limit 25) a), '[]'),
    'sources', coalesce((select jsonb_agg(to_jsonb(f) order by f.reports desc) from fields f), '[]')
  ) into v;
  return v;
end;
$$;

create or replace function public.refresh_site_stats()
returns void
language plpgsql
security definer
set search_path = public
set statement_timeout = '15min'
as $$
declare
  d int;
  t0 timestamptz := clock_timestamp();
  v jsonb;
begin
  perform site_stats_build_base();
  foreach d in array array[0, 365, 180, 90, 30] loop
    v := site_stats_from_base(d);
    -- Never overwrite good numbers with an empty result (guards against a broken source table).
    if d = 0 and coalesce((v->>'totalReports')::bigint, 0) < 1000 then
      raise exception 'refresh_site_stats: all-time total % looks broken, keeping previous cache', v->>'totalReports';
    end if;
    insert into site_stats_cache(stat, days, payload, computed_at, duration_ms)
    values ('public_stats', d, v, now(), (extract(epoch from clock_timestamp() - t0) * 1000)::int)
    on conflict (stat, days) do update
      set payload = excluded.payload, computed_at = excluded.computed_at, duration_ms = excluded.duration_ms;
  end loop;
  drop table if exists _site_stats_base;
end;
$$;

drop function if exists public.compute_site_stats(int);
revoke all on function public.site_stats_build_base() from public, anon, authenticated;
revoke all on function public.site_stats_from_base(int) from public, anon, authenticated;
revoke all on function public.refresh_site_stats() from public, anon, authenticated;

-- Refresh every 3 hours. The outer statement_timeout must be set in the command itself:
-- the role default (2 min) is too short for the one-pass build over ~1.1M rows.
select cron.schedule('site-stats-refresh', '7 */3 * * *',
  $$set statement_timeout = '20min'; select public.refresh_site_stats();$$);

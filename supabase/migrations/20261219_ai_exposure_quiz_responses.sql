-- Anonymous results of the "How exposed are you to AI?" quiz (/ai-exposure-quiz).
-- Answers + score + band + link source only: never names, emails or IPs.
-- Written by /api/ai-exposure-quiz with the service role; no public access.
create table if not exists public.ai_exposure_quiz_responses (
  id bigint generated always as identity primary key,
  answers text[] not null check (
    array_length(answers, 1) = 10
    and answers <@ array['yes','no','unsure']::text[]
  ),
  score smallint not null check (score between 0 and 100),
  band text not null check (band in ('hard_to_find','findable','easy_target')),
  src text not null default 'direct' check (src in ('ig','tt','yt','fb','other','direct')),
  created_at timestamptz not null default now()
);
create index if not exists ai_exposure_quiz_responses_created_at_idx
  on public.ai_exposure_quiz_responses (created_at);
alter table public.ai_exposure_quiz_responses enable row level security;
revoke all on public.ai_exposure_quiz_responses from anon, authenticated;

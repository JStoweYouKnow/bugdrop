-- ============================================
-- BugDrop Schema — run in Supabase SQL Editor
-- ============================================

-- Projects table
create table if not exists projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null,
  version text default '1.0.0',
  description text,
  owner_email text not null,
  created_at timestamptz default now()
);

-- Testers table (magic-link auth via Supabase Auth)
create table if not exists testers (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  name text,
  avatar_url text,
  created_at timestamptz default now()
);

-- Project membership
create table if not exists project_testers (
  project_id uuid references projects(id) on delete cascade,
  tester_id uuid references testers(id) on delete cascade,
  role text default 'tester',
  joined_at timestamptz default now(),
  primary key (project_id, tester_id)
);

-- Bug reports
create table if not exists reports (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references projects(id) on delete cascade,
  tester_id uuid references testers(id) on delete set null,
  type text not null check (type in ('bug','ux','perf','crash','note','security')),
  severity text not null check (severity in ('critical','high','medium','low')),
  component text,
  title text,
  description text not null,
  steps text,
  environment text,
  device_info jsonb,
  screenshot_url text,
  voice_transcript text,
  submission_mode text default 'text' check (submission_mode in ('text','voice')),
  status text default 'open' check (status in ('open','in_progress','resolved','wont_fix')),
  agent_response text,
  github_issue_url text,
  linear_issue_url text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Agent conversation threads
create table if not exists agent_messages (
  id uuid primary key default gen_random_uuid(),
  report_id uuid references reports(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null,
  created_at timestamptz default now()
);

-- Storage bucket for screenshots
insert into storage.buckets (id, name, public)
values ('screenshots', 'screenshots', true)
on conflict (id) do nothing;

-- RLS policies
alter table projects enable row level security;
alter table testers enable row level security;
alter table project_testers enable row level security;
alter table reports enable row level security;
alter table agent_messages enable row level security;

-- Testers can read their own profile
create policy "testers_read_own" on testers for select using (auth.uid() = id);
create policy "testers_insert_own" on testers for insert with check (auth.uid() = id);
create policy "testers_update_own" on testers for update using (auth.uid() = id);

-- Testers can see projects they belong to
create policy "projects_member_read" on projects for select
  using (id in (select project_id from project_testers where tester_id = auth.uid()));

-- Testers can submit and read reports for their projects
create policy "reports_insert" on reports for insert
  with check (project_id in (select project_id from project_testers where tester_id = auth.uid()));

create policy "reports_read" on reports for select
  using (tester_id = auth.uid() or project_id in (
    select project_id from project_testers where tester_id = auth.uid() and role = 'admin'
  ));

-- Agent messages follow report access
create policy "agent_messages_read" on agent_messages for select
  using (report_id in (select id from reports where tester_id = auth.uid()));

create policy "agent_messages_insert" on agent_messages for insert
  with check (report_id in (select id from reports where tester_id = auth.uid()));

-- Screenshot storage policy
create policy "screenshots_upload" on storage.objects for insert
  with check (bucket_id = 'screenshots' and auth.role() = 'authenticated');

create policy "screenshots_read" on storage.objects for select
  using (bucket_id = 'screenshots');

-- Updated_at trigger
create or replace function update_updated_at()
returns trigger as $$
begin new.updated_at = now(); return new; end;
$$ language plpgsql;

create trigger reports_updated_at before update on reports
  for each row execute function update_updated_at();

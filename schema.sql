-- HK PROJECT データベース設定（何度実行しても、既存データは消えません）

create extension if not exists pgcrypto;

create table if not exists site_settings (
  id int primary key default 1,
  site_name text default 'HK PROJECT',
  office_name text default '株式会社HKプロデュース',
  tagline text,
  hero_image text,
  profile_text text,
  founded_date date, founded_date_prec text,
  hkp_date date, hkp_date_prec text,
  hks_date date, hks_date_prec text,
  constraint single_row check (id = 1)
);
insert into site_settings (id) values (1) on conflict (id) do nothing;

create table if not exists generations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  group_name text not null default 'HK STARS',
  debut_date date, debut_date_prec text,
  intro text,
  photo text,
  sort_order int default 0,
  published boolean default true,
  created_at timestamptz default now()
);

create table if not exists personality_tags (
  id uuid primary key default gen_random_uuid(),
  name text not null unique
);

create table if not exists members (
  id uuid primary key default gen_random_uuid(),
  stage_name text not null,
  reading text,
  birth_date date,
  nicknames text[] default '{}',
  height numeric,
  hometown text,
  mbti text,
  likes text, dislikes text, fav_food text, dislike_food text, hobby text,
  photo text,
  bio text,
  group_name text not null default 'HK PROJECT',
  generation_id uuid references generations(id) on delete restrict,
  sort_order int default 0,
  published boolean default true,
  created_at timestamptz default now()
);

create table if not exists member_personality_tags (
  member_id uuid not null references members(id) on delete cascade,
  tag_id uuid not null references personality_tags(id) on delete cascade,
  primary key (member_id, tag_id)
);

create table if not exists units (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  reading text,
  formed_date date, formed_date_prec text,
  concept text,
  profile text,
  signature_song text,
  photo text,
  sort_order int default 0,
  published boolean default true,
  created_at timestamptz default now()
);

create table if not exists unit_memberships (
  unit_id uuid not null references units(id) on delete cascade,
  member_id uuid not null references members(id) on delete cascade,
  primary key (unit_id, member_id)
);

create table if not exists projects (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  kind text default '楽曲',
  event_date date, event_date_prec text,
  description text,
  show_in_history boolean default false,
  published boolean default true,
  created_at timestamptz default now()
);

create table if not exists project_categories (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  name text not null,
  sort_order int default 0
);

create table if not exists project_participations (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  category_id uuid not null references project_categories(id) on delete cascade,
  member_id uuid not null references members(id) on delete cascade,
  unique (category_id, member_id)
);

create table if not exists news (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text,
  thumbnail text,
  posted_at date default current_date,
  sort_order int default 0,
  published boolean default true,
  created_at timestamptz default now()
);

create table if not exists schedules (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  starts_at timestamptz,
  place text,
  body text,
  url text,
  published boolean default true,
  created_at timestamptz default now()
);

create table if not exists blogs (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  author text,
  body text,
  photo text,
  posted_at date default current_date,
  published boolean default true,
  created_at timestamptz default now()
);

create table if not exists discography (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  kind text default 'シングル',
  release_date date, release_date_prec text,
  cover text,
  tracks text,
  description text,
  published boolean default true,
  created_at timestamptz default now()
);

create table if not exists history_events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  event_date date, event_date_prec text,
  description text,
  photo text,
  category text,
  published boolean default true,
  created_at timestamptz default now()
);

-- 期生の初期データ（期生がまだ1件もない場合だけ登録します）
insert into generations (name, group_name, sort_order)
select v.name, 'HK STARS', v.ord
from (values ('1期生',1),('1.5期生',2),('2期生',3),('3期生',4),('4期生',5),('5.5期生',6),('6期生',7)) as v(name, ord)
where not exists (select 1 from generations);

-- 個人用のため、ログインなしで読み書きできる設定
do $$
declare t text;
begin
  foreach t in array array[
    'site_settings','generations','personality_tags','members','member_personality_tags',
    'units','unit_memberships','projects','project_categories','project_participations',
    'news','schedules','blogs','discography','history_events'
  ] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "open_all" on %I', t);
    execute format('create policy "open_all" on %I for all to anon using (true) with check (true)', t);
  end loop;
end $$;

-- 画像の保存場所
insert into storage.buckets (id, name, public) values ('images', 'images', true)
on conflict (id) do update set public = true;
drop policy if exists "images_open" on storage.objects;
create policy "images_open" on storage.objects for all to anon
  using (bucket_id = 'images') with check (bucket_id = 'images');

-- まとめて安全に保存するための処理（途中で失敗したら全部元に戻ります）
create or replace function save_unit_members(p_unit uuid, p_members jsonb) returns void
language plpgsql as $$
begin
  delete from unit_memberships
   where unit_id = p_unit and member_id::text not in (select jsonb_array_elements_text(p_members));
  insert into unit_memberships (unit_id, member_id)
   select p_unit, x::uuid from jsonb_array_elements_text(p_members) x
   on conflict do nothing;
end $$;

create or replace function save_member_tags(p_member uuid, p_tags jsonb) returns void
language plpgsql as $$
begin
  delete from member_personality_tags
   where member_id = p_member and tag_id::text not in (select jsonb_array_elements_text(p_tags));
  insert into member_personality_tags (member_id, tag_id)
   select p_member, x::uuid from jsonb_array_elements_text(p_tags) x
   on conflict do nothing;
end $$;

create or replace function save_project_cats(p_project uuid, p_cats jsonb) returns void
language plpgsql as $$
declare c jsonb; cid uuid; i int := 0; m text;
begin
  delete from project_categories where project_id = p_project;
  for c in select * from jsonb_array_elements(p_cats) loop
    i := i + 1;
    insert into project_categories (project_id, name, sort_order)
      values (p_project, c->>'name', i * 10) returning id into cid;
    for m in select jsonb_array_elements_text(c->'members') loop
      insert into project_participations (project_id, category_id, member_id)
        values (p_project, cid, m::uuid) on conflict do nothing;
    end loop;
  end loop;
end $$;

grant execute on function save_unit_members(uuid, jsonb) to anon;
grant execute on function save_member_tags(uuid, jsonb) to anon;
grant execute on function save_project_cats(uuid, jsonb) to anon;

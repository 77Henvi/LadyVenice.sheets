-- ตาราง Event พิเศษ (ป้อปอัพบนหน้า Catalog)
-- วิธีใช้: Supabase Dashboard > SQL Editor > วางทั้งไฟล์ > Run
-- รันซ้ำได้ ไม่ลบข้อมูลเดิม และไม่แตะตารางอื่น

create table if not exists public.events (
  id             uuid primary key default gen_random_uuid(),
  created_at     timestamptz not null default now(),
  name           text not null,
  cover_title    text not null,
  cover_subtitle text not null default '',
  cover_color    text not null default '#631016' check (cover_color ~ '^#[0-9a-fA-F]{6}$'),
  enabled        boolean not null default false,
  starts_on      date,
  ends_on        date,
  items          jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array'),
  check (starts_on is null or ends_on is null or starts_on <= ends_on)
);

alter table public.events enable row level security;

grant select on public.events to anon;
grant select, insert, update, delete on public.events to authenticated;

-- ลูกค้า: อ่านได้เฉพาะ Event ที่เปิดอยู่และอยู่ในช่วงวันที่ (เวลาไทย)
-- Event ที่ยังร่างอยู่หรือยังไม่ถึงวันจึงไม่หลุดออกไปก่อน
drop policy if exists "Public can read live events" on public.events;
create policy "Public can read live events"
on public.events for select to anon
using (
  enabled
  and (starts_on is null or starts_on <= (now() at time zone 'Asia/Bangkok')::date)
  and (ends_on   is null or ends_on   >= (now() at time zone 'Asia/Bangkok')::date)
);

-- แม่ค้า: ผู้ที่ล็อกอินแล้วจัดการได้ทั้งหมด (แบบเดียวกับตารางอื่นในระบบ)
drop policy if exists "Authenticated can manage events" on public.events;
create policy "Authenticated can manage events"
on public.events for all to authenticated
using (true)
with check (true);

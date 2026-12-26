-- ตารางค่าตั้งของหน้าเว็บ (ตอนนี้ใช้เก็บภาพหน้าแรกของ Catalog)
-- วิธีใช้: Supabase Dashboard > SQL Editor > วางทั้งไฟล์ > Run
-- รันซ้ำได้ ไม่ลบข้อมูลเดิม และไม่แตะตารางอื่น

create table if not exists public.site_settings (
  key   text primary key,
  value jsonb not null,
  -- hero_images = รายการ URL ของภาพหน้าแรก ใส่ได้ 1-4 ภาพ
  constraint hero_images_limit check (
    key <> 'hero_images'
    or case when jsonb_typeof(value) = 'array'
            then jsonb_array_length(value) between 1 and 4
            else false end
  )
);

alter table public.site_settings enable row level security;

-- ลูกค้าอ่านได้เฉพาะภาพหน้าแรก ค่าตั้งอื่นที่อาจเพิ่มภายหลังจะไม่หลุดออกไป
revoke all on public.site_settings from anon;
grant select on public.site_settings to anon;
grant select, insert, update, delete on public.site_settings to authenticated;

drop policy if exists "Public can read hero images" on public.site_settings;
create policy "Public can read hero images"
on public.site_settings for select to anon
using (key = 'hero_images');

-- แม่ค้า: ผู้ที่ล็อกอินแล้วจัดการได้ (แบบเดียวกับตารางอื่นในระบบ)
drop policy if exists "Authenticated can manage site settings" on public.site_settings;
create policy "Authenticated can manage site settings"
on public.site_settings for all to authenticated
using (true)
with check (true);

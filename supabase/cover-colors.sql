-- สีปกของ Catalog หลัก และสีตัวหนังสือบนปก Event
-- วิธีใช้: Supabase Dashboard > SQL Editor > วางทั้งไฟล์ > Run
-- ต้องรัน events.sql และ site-settings.sql มาก่อนแล้ว
-- รันซ้ำได้ ไม่ลบข้อมูลเดิม

-- สีตัวหนังสือบนปก Event (ว่าง = เลือกให้อัตโนมัติตามสีปก)
alter table public.events add column if not exists cover_text_color text;
alter table public.events drop constraint if exists events_cover_text_color_check;
alter table public.events add constraint events_cover_text_color_check
  check (cover_text_color ~ '^#[0-9a-fA-F]{6}$');

-- ลูกค้าอ่านสีปกของ Catalog หลักได้
drop policy if exists "Public can read catalog cover" on public.site_settings;
create policy "Public can read catalog cover"
on public.site_settings for select to anon
using (key = 'catalog_cover');

notify pgrst, 'reload schema';

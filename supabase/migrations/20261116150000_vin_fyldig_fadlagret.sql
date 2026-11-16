-- Ny vinkategori: fyldig, fadlagret hvidvin (fx californisk Chardonnay, Meursault,
-- hvid Rioja Crianza). Allerede kørt i Supabase 16.11.2026.

insert into public.wine_styles (id, wine_label, style, bar_type, neighbors, sort_order) values
  ('hvid-fyldig-fad', 'Hvidvin', 'Fyldig og fadlagret', 'hvid', '{hvid-mellem-rund}', 75)
on conflict (id) do nothing;

update public.wine_styles
   set neighbors = '{hvid-let-frisk,hvid-fyldig-fad,hvid-aromatisk-tor}'
 where id = 'hvid-mellem-rund';

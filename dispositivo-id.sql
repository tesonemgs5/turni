-- ═══════════════════════════════════════════════════════════════
-- DISPOSITIVO-ID.SQL — da eseguire UNA volta nel SQL Editor di Supabase (incolla → Run).
--
-- Cosa fa: su ogni riga che un dispositivo scrive registra l'ID di quel dispositivo (colonna "modificato_da").
-- L'app manda il proprio ID nell'intestazione X-Client-Info ("turni-app dev=D-XXXXXX") a ogni richiesta;
-- il trigger qui sotto lo legge e lo scrive sulla riga. Vale per tutte le scritture (anche ripristini e
-- raffiche). Le righe scritte dal database stesso (copie settimanali) non hanno l'intestazione e non cambiano.
--
-- A cosa serve: la sincronizzazione AUTOMATICA di un dispositivo ignora le righe con il PROPRIO ID
-- (le ha scritte lui) e prende solo quelle degli altri dispositivi. «Sincronizza ora» prende tutto.
--
-- Senza questo script l'app funziona lo stesso: l'origine delle righe resta ignota e la sincronizzazione
-- si comporta come prima, con le protezioni sulle impostazioni dei report.
-- ═══════════════════════════════════════════════════════════════

-- 1) colonna "modificato_da" su ogni tabella sincronizzata
alter table public.events          add column if not exists modificato_da text;
alter table public.modelli         add column if not exists modificato_da text;
alter table public.calendars       add column if not exists modificato_da text;
alter table public.rotazioni       add column if not exists modificato_da text;
alter table public.colori          add column if not exists modificato_da text;
alter table public.gruppi_modelli  add column if not exists modificato_da text;
alter table public.user_settings   add column if not exists modificato_da text;

-- 2) funzione del trigger: legge l'ID dall'intestazione della richiesta
create or replace function public.imposta_modificato_da()
returns trigger
language plpgsql
as $$
declare
  intestazioni jsonb;
  info text;
  id_disp text;
begin
  begin
    intestazioni := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then
    intestazioni := null;
  end;
  info := coalesce(intestazioni ->> 'x-client-info', current_setting('request.header.x-client-info', true), '');
  id_disp := substring(info from 'dev=(D-[A-Z0-9]{6})');
  if id_disp is not null then
    new.modificato_da := id_disp;
  end if;
  return new;
end;
$$;

-- 3) trigger su ogni tabella (prima di ogni inserimento o modifica)
do $$
declare t text;
begin
  foreach t in array array['events','modelli','calendars','rotazioni','colori','gruppi_modelli','user_settings']
  loop
    execute format('drop trigger if exists trg_modificato_da on public.%I', t);
    execute format('create trigger trg_modificato_da before insert or update on public.%I for each row execute function public.imposta_modificato_da()', t);
  end loop;
end $$;

-- 4) CONTROLLO (facoltativo): la funzione get_changes deve restituire anche "modificato_da".
--    Se restituisce le righe intere (to_jsonb / row_to_json) lo fa da sola. Per leggerne il testo:
--    select pg_get_functiondef(p.oid) from pg_proc p where p.proname = 'get_changes';
--    Se elenca le colonne a mano, aggiungi modificato_da a ogni tabella.

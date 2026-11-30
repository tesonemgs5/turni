-- ═══════════════════════════════════════════════════════════════
-- DISPOSITIVO-ID.SQL — da eseguire UNA volta nel SQL Editor di Supabase (incolla → Run).
--
-- Cosa fa: su ogni riga che un dispositivo scrive registra l'ID di quel dispositivo (colonna "modificato_da").
-- L'app manda il proprio ID nell'intestazione X-Client-Info ("turni-app dev=D-XXXXXX") a ogni richiesta;
-- il trigger qui sotto lo legge e lo scrive sulla riga. Vale per tutte le scritture (anche ripristini e
-- raffiche). Le righe scritte dal database stesso (copie settimanali) non hanno l'intestazione e non cambiano.
--
-- A cosa serve: il trigger aggiorna il dispositivo attivo, la revisione e l'ora server per ogni
-- inserimento, modifica o cancellazione. Il dispositivo attivo invia solo backup; gli altri ricevono.
-- Se due dispositivi modificano offline, l'app confronta le revisioni e chiede quale versione tenere.
-- Il tasto in Impostazioni rilascia esplicitamente il ruolo e autorizza la ricezione su questo dispositivo.
--
-- Questo script è necessario per la sincronizzazione protetta. Se non è stato eseguito, l'app blocca
-- la ricezione automatica invece di applicare dati senza poter verificare quale dispositivo sia attivo.
-- ═══════════════════════════════════════════════════════════════

-- 1) colonna "modificato_da" su ogni tabella sincronizzata
alter table public.events          add column if not exists modificato_da text;
alter table public.events          add column if not exists modificato_il timestamptz;
alter table public.modelli         add column if not exists modificato_da text;
alter table public.modelli         add column if not exists modificato_il timestamptz;
alter table public.calendars       add column if not exists modificato_da text;
alter table public.calendars       add column if not exists modificato_il timestamptz;
alter table public.rotazioni       add column if not exists modificato_da text;
alter table public.rotazioni       add column if not exists modificato_il timestamptz;
alter table public.colori          add column if not exists modificato_da text;
alter table public.colori          add column if not exists modificato_il timestamptz;
alter table public.gruppi_modelli  add column if not exists modificato_da text;
alter table public.gruppi_modelli  add column if not exists modificato_il timestamptz;
alter table public.user_settings   add column if not exists modificato_da text;
alter table public.user_settings   add column if not exists modificato_il timestamptz;
alter table public.autocomplete_valori add column if not exists modificato_da text;
alter table public.autocomplete_valori add column if not exists modificato_il timestamptz;

-- 2) registro condiviso del dispositivo che ha scritto per ultimo.
create table if not exists public.dispositivi_stato (
  user_id uuid primary key references auth.users(id) on delete cascade,
  device_id text,
  revisione bigint not null default 1,
  modificato_il timestamptz not null default clock_timestamp(),
  ultima_tabella text,
  ultima_riga text,
  ultima_operazione text
);
alter table public.dispositivi_stato enable row level security;
drop policy if exists "L'utente legge il proprio stato dispositivo" on public.dispositivi_stato;
create policy "L'utente legge il proprio stato dispositivo"
  on public.dispositivi_stato for select to authenticated
  using (auth.uid() = user_id);
grant select on public.dispositivi_stato to authenticated;

-- 3) il trigger legge l'ID dall'intestazione e aggiorna in modo atomico il ruolo globale.
create or replace function public.imposta_modificato_da()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  intestazioni jsonb;
  info text;
  id_disp text;
  utente uuid;
  riga text;
begin
  begin
    intestazioni := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then
    intestazioni := null;
  end;
  info := coalesce(intestazioni ->> 'x-client-info', current_setting('request.header.x-client-info', true), '');
  id_disp := substring(info from 'dev=(D-[A-Z0-9]{6})');
  if id_disp is not null then
    if TG_OP = 'DELETE' then
      utente := old.user_id;
      riga := coalesce(to_jsonb(old) ->> 'id', to_jsonb(old) ->> 'user_id', to_jsonb(old) ->> 'hex');
    else
      new.modificato_da := id_disp;
      new.modificato_il := clock_timestamp();
      utente := new.user_id;
      riga := coalesce(to_jsonb(new) ->> 'id', to_jsonb(new) ->> 'user_id', to_jsonb(new) ->> 'hex');
    end if;

    insert into public.dispositivi_stato
      (user_id, device_id, revisione, modificato_il, ultima_tabella, ultima_riga, ultima_operazione)
    values
      (utente, id_disp, 1, clock_timestamp(), TG_TABLE_NAME, riga, TG_OP)
    on conflict (user_id) do update set
      device_id = excluded.device_id,
      revisione = dispositivi_stato.revisione + 1,
      modificato_il = excluded.modificato_il,
      ultima_tabella = excluded.ultima_tabella,
      ultima_riga = excluded.ultima_riga,
      ultima_operazione = excluded.ultima_operazione;
  end if;
  if TG_OP = 'DELETE' then return old; end if;
  return new;
end;
$$;

create or replace function public.rilascia_dispositivo_modifica()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Autenticazione richiesta';
  end if;
  update public.dispositivi_stato
     set device_id = null,
         revisione = revisione + 1,
         modificato_il = clock_timestamp(),
         ultima_tabella = null,
         ultima_riga = null,
         ultima_operazione = 'RELEASE'
   where user_id = auth.uid();
end;
$$;
revoke all on function public.rilascia_dispositivo_modifica() from public;
grant execute on function public.rilascia_dispositivo_modifica() to authenticated;

-- 4) trigger su ogni tabella sincronizzata (anche le eliminazioni aggiornano il ruolo).
do $$
declare t text;
begin
  foreach t in array array['events','modelli','calendars','rotazioni','colori','gruppi_modelli','user_settings','autocomplete_valori']
  loop
    execute format('drop trigger if exists trg_modificato_da on public.%I', t);
    execute format('create trigger trg_modificato_da before insert or update or delete on public.%I for each row execute function public.imposta_modificato_da()', t);
  end loop;
end $$;

-- 5) Realtime sul ruolo: ogni dispositivo rileva immediatamente il passaggio a un altro editor.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'dispositivi_stato'
  ) then
    alter publication supabase_realtime add table public.dispositivi_stato;
  end if;
end $$;

-- 6) CONTROLLO (facoltativo): la funzione get_changes deve restituire anche "modificato_da"
--    e "modificato_il". Se restituisce le righe intere (to_jsonb / row_to_json) lo fa da sola.
--    Per leggerne il testo:
--    select pg_get_functiondef(p.oid) from pg_proc p where p.proname = 'get_changes';
--    Se elenca le colonne a mano, aggiungi entrambe le colonne a ogni tabella.

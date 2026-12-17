-- Seed sample candidates for the demo company (company.slug = 'demo').
--
-- Run in the Supabase Dashboard SQL Editor of the production project
-- (lfbrflzphhgterzgxzjg). Re-runnable: it first removes the candidates it
-- created on a previous run (emails ending in @demo-seed.example that are linked
-- to a demo position) and then inserts a fresh set.
--
-- What it does:
--   * finds the demo company, its open positions (falls back to all of its
--     positions if none are open) and its recruitment pipeline steps;
--   * creates 15 fictional candidates (no CV file - the "CV" button is just
--     hidden for them) and links each one to one of those existing positions
--     (position_to_candidat), round-robin;
--   * gives each an AI score (1-10), an AI analysis, a source and a pipeline
--     stage: score < 5 -> rejected (step '1', as the CV analysis does),
--     otherwise unassigned ('0') or one of the company's own steps.
--
-- Retention: every seeded candidate's email ends in @demo-seed.example, and
-- the daily data-retention sweep (lib/dataRetention.ts,
-- DEMO_SEED_EMAIL_DOMAIN) skips that domain, so these candidates are kept.
-- Candidates that demo users upload through the app are still deleted
-- after 30 days like everyone else's. Do not change the domain here without
-- changing it there.

DO $$
DECLARE
  v_company_id  bigint;
  v_positions   bigint[];
  v_pos_names   text[];
  v_steps       text[];
  v_pos_count   int;
  v_step_count  int;
  v_candidat_id bigint;
  v_pos_idx     int;
  v_next_step   text;
  v_created     timestamptz;
  v_old_ids     bigint[];
  v_deleted     int;
  v_inserted    int := 0;
  r             record;
BEGIN
  SELECT id INTO v_company_id FROM public.company WHERE slug = 'demo';
  IF v_company_id IS NULL THEN
    RAISE EXCEPTION 'No company with slug ''demo'' found';
  END IF;

  SELECT array_agg(id ORDER BY created_at), array_agg(position_name ORDER BY created_at)
    INTO v_positions, v_pos_names
    FROM public.openedpositions
   WHERE company_id = v_company_id
     AND (position_end_date IS NULL OR position_end_date >= current_date);

  IF v_positions IS NULL THEN
    SELECT array_agg(id ORDER BY created_at), array_agg(position_name ORDER BY created_at)
      INTO v_positions, v_pos_names
      FROM public.openedpositions
     WHERE company_id = v_company_id;
  END IF;

  IF v_positions IS NULL THEN
    RAISE EXCEPTION 'Demo company (id %) has no positions - create at least one job posting first', v_company_id;
  END IF;
  v_pos_count := array_length(v_positions, 1);

  -- The company's pipeline steps, in board order, without "rejected" (1).
  SELECT array_agg(step_id::text ORDER BY step_order)
    INTO v_steps
    FROM public.company_steps
   WHERE company_id = v_company_id
     AND step_id IS NOT NULL
     AND step_id <> 1;
  v_step_count := coalesce(array_length(v_steps, 1), 0);

  -- Remove candidates from a previous run of this script.
  SELECT coalesce(array_agg(DISTINCT c.id), '{}')
    INTO v_old_ids
    FROM public.candidats c
    JOIN public.position_to_candidat ptc ON ptc.candidat_id = c.id
    JOIN public.openedpositions op ON op.id = ptc.position_id
   WHERE op.company_id = v_company_id
     AND c.candidat_email LIKE '%@demo-seed.example';

  DELETE FROM public.position_to_candidat WHERE candidat_id = ANY (v_old_ids);
  DELETE FROM public.candidats WHERE id = ANY (v_old_ids);
  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  FOR r IN
    SELECT * FROM (VALUES
      -- n, first, last, score, stage (0 = unassigned, k = k-th company step), source, days_ago, background, strengths, risks
      (1,  'Anna',     'Kovács',   9, 2, 'LinkedIn',        3,
       '8 év tapasztalat, ebből 3 év csapatvezetőként egy 120 fős kereskedelmi cégnél. Közgazdász diploma (BCE). Angol C1, német B2.',
       'Releváns, egyenletesen fejlődő szakmai út; csapatvezetési tapasztalat; mérhető eredmények (pl. 18%-os folyamatidő-csökkenés).',
       'Fizetési elvárása valószínűleg a sáv felső részén van.'),
      (2,  'Bence',    'Nagy',     8, 1, 'Profession.hu',   5,
       '5 év tapasztalat hasonló munkakörben, KKV környezetben. BSc gazdálkodás és menedzsment. Angol B2.',
       'Gyakorlati tapasztalat KKV-nál; jól ismeri a használt eszközöket; stabil, 3+ éves munkahelyek.',
       'Vezetői tapasztalata még nincs.'),
      (3,  'Eszter',   'Tóth',     8, 0, 'Jelentkező feltöltés', 1,
       '6 év tapasztalat multinacionális vállalatnál, projektkoordinátorként. MSc nemzetközi gazdaság. Angol C1, francia B1.',
       'Strukturált, nemzetközi környezetben szerzett tapasztalat; erős nyelvtudás; projektmenedzsment-képzettség.',
       'Multis háttér után a KKV-s tempó és szerepkör-szélesség új lehet számára.'),
      (4,  'Gábor',    'Szabó',    7, 1, 'Ajánlás',         8,
       '4 év tapasztalat, korábban ügyfélszolgálati csoportvezető-helyettes. Főiskolai diploma. Angol B2.',
       'Kiváló kommunikáció és ügyfélorientáció; belső ajánlás alapján megbízható.',
       'A szakmai háttér csak részben fedi le a pozíció technikai elvárásait; betanítás szükséges.'),
      (5,  'Réka',     'Horváth',  7, 0, 'LinkedIn',        2,
       '3 év tapasztalat startup környezetben, többféle szerepkörben. BSc kommunikáció. Angol C1.',
       'Gyors tanulás, önállóság, digitális eszközök magabiztos használata.',
       'Viszonylag rövid tapasztalat; gyakori munkahelyváltás (3 cég 3 év alatt).'),
      (6,  'Dávid',    'Varga',    6, 0, 'Profession.hu',   6,
       '7 év tapasztalat, de jellemzően szomszédos területen (logisztika). Szakközépiskola + OKJ képesítés. Angol B1.',
       'Hosszú, stabil munkatapasztalat; gyakorlatias, folyamatokban gondolkodik.',
       'A pozíció kulcskompetenciáiból kevés közvetlen tapasztalat; nyelvtudás határeset.'),
      (7,  'Zsófia',   'Kiss',     9, 3, 'LinkedIn',        12,
       '10 év tapasztalat, ebből 4 év osztályvezetőként. MSc menedzsment, HR-tanúsítványok. Angol C1.',
       'Kiemelkedően releváns tapasztalat; vezetői és változásmenedzsment-eredmények; erős referenciák.',
       'Túlképzett lehet a pozícióra, megtartási kockázat.'),
      (8,  'Márton',   'Molnár',   5, 0, 'Jelentkező feltöltés', 4,
       'Friss diplomás (BSc), 6 hónap gyakornoki tapasztalat. Angol B2.',
       'Motivált, jó tanulmányi eredmények; gyakornoki projektje kapcsolódik a területhez.',
       'Szakmai tapasztalat hiányzik; a pozíció önálló munkát vár el.'),
      (9,  'Lilla',    'Farkas',   4, 0, 'Profession.hu',   9,
       '2 év tapasztalat vendéglátásban, jelenleg pályaváltó, online kurzusokat végzett. Angol B1.',
       'Ügyfélkezelési rutin, terhelhetőség.',
       'A pozíció szakmai elvárásainak jelenleg nem felel meg; nincs releváns végzettség.'),
      (10, 'Péter',    'Balogh',   3, 0, 'Jelentkező feltöltés', 14,
       '12 év tapasztalat gyártásban, műszakvezetőként. Szakmunkás bizonyítvány. Nyelvtudás nincs megjelölve.',
       'Nagy rutin, vezetési tapasztalat fizikai csapatokkal.',
       'A szakterület és a kért kompetenciák lényegesen eltérnek; nyelvi követelmény nem teljesül.'),
      (11, 'Noémi',    'Papp',     8, 2, 'Ajánlás',         10,
       '5 év tapasztalat tanácsadó cégnél, ügyfélprojekteken. MSc pénzügy. Angol C1.',
       'Elemző gondolkodás, prezentációs készség, ügyfélkapcsolati tapasztalat.',
       'Tanácsadói háttér miatt operatív, napi szintű feladatokban kevesebb a rutinja.'),
      (12, 'Ádám',     'Takács',   6, 1, 'LinkedIn',        7,
       '4 év tapasztalat, jelenleg is hasonló munkakörben, de kisebb felelősségi körrel. BSc. Angol B2.',
       'A munkakör jól ismert számára; azonnali kezdés lehetséges.',
       'Kevés kimutatható eredmény az önéletrajzban; motiváció tisztázandó.'),
      (13, 'Katalin',  'Juhász',   2, 0, 'Profession.hu',   16,
       'Hiányos önéletrajz: utolsó munkahely 2019, előtte adminisztratív munkák. Végzettség nincs megadva.',
       'Adminisztratív alapismeretek.',
       'Hosszú, megmagyarázatlan kihagyás; a kötelező elvárások többsége nem teljesül.'),
      (14, 'Tamás',    'Mészáros', 7, 0, 'Jelentkező feltöltés', 1,
       '6 év tapasztalat két KKV-nál, folyamatfejlesztési projektekkel. BSc mérnök. Angol B2, német B1.',
       'Folyamatszemlélet, mérnöki precizitás, digitalizációs projektek.',
       'A soft skillekről az önéletrajz keveset mond; interjún érdemes vizsgálni.'),
      (15, 'Viktória', 'Simon',    9, 1, 'LinkedIn',        3,
       '7 év releváns tapasztalat, jelenleg senior pozícióban. MSc. Angol C1, olasz B2.',
       'Erős szakmai profil, mérhető eredmények, mentorálási tapasztalat.',
       'Jelenlegi pozíciójában magas fizetés; ajánlat versenyképessége kérdéses.')
    ) AS t(n, first_name, last_name, score, stage, source, days_ago, background, strengths, risks)
    ORDER BY n
  LOOP
    v_pos_idx := ((r.n - 1) % v_pos_count) + 1;
    v_created := now() - make_interval(days => r.days_ago, hours => (r.n * 7) % 24);

    IF r.score < 5 THEN
      v_next_step := '1';                                  -- rejected
    ELSIF r.stage = 0 OR v_step_count = 0 THEN
      v_next_step := '0';                                  -- unassigned
    ELSE
      v_next_step := v_steps[least(r.stage, v_step_count)];
    END IF;

    INSERT INTO public.candidats (
      created_at, candidat_firstname, candidat_lastname, cv_text, cv_file,
      candidat_email, candidat_phone,
      candidat_gdpr_consent_date, candidat_ai_consent_date
    ) VALUES (
      v_created, r.first_name, r.last_name,
      format(E'%s %s\n\nSzakmai összefoglaló:\n%s\n\nErősségek: %s',
             r.last_name, r.first_name, r.background, r.strengths),
      NULL,
      lower(translate(r.first_name || '.' || r.last_name,
                      'áéíóöőúüűÁÉÍÓÖŐÚÜŰ', 'aeiooouuuAEIOOOUUU')) || '@demo-seed.example',
      format('+36 30 %s %s', 100 + r.n * 37, 1000 + r.n * 211),
      v_created, v_created
    )
    RETURNING id INTO v_candidat_id;

    INSERT INTO public.position_to_candidat (
      position_id, candidat_id, created_at, candidat_score,
      candidat_next_step, candidat_ai_analyse, source
    ) VALUES (
      v_positions[v_pos_idx], v_candidat_id, v_created, r.score,
      v_next_step,
      format(E'Pontszám: %s/10 – %s pozíció\n\nHáttér: %s\n\nErősségek: %s\n\nKockázatok: %s\n\nJavaslat: %s',
             r.score, coalesce(v_pos_names[v_pos_idx], 'a meghirdetett'),
             r.background, r.strengths, r.risks,
             CASE WHEN r.score >= 8 THEN 'Erősen ajánlott, interjúra hívandó.'
                  WHEN r.score >= 5 THEN 'Megfontolandó, telefonos előszűrés javasolt.'
                  ELSE 'Nem ajánlott a pozícióra.' END),
      r.source
    );

    v_inserted := v_inserted + 1;
  END LOOP;

  RAISE NOTICE 'Demo company id %: removed % old seeded candidates, inserted % across % position(s), % pipeline step(s) used',
    v_company_id, v_deleted, v_inserted, v_pos_count, v_step_count;
END $$;

-- Check the result:
SELECT op.position_name, c.candidat_firstname, c.candidat_lastname,
       ptc.candidat_score, ptc.candidat_next_step, ptc.source, c.created_at::date
  FROM public.candidats c
  JOIN public.position_to_candidat ptc ON ptc.candidat_id = c.id
  JOIN public.openedpositions op ON op.id = ptc.position_id
  JOIN public.company co ON co.id = op.company_id
 WHERE co.slug = 'demo'
 ORDER BY op.position_name, ptc.candidat_score DESC;

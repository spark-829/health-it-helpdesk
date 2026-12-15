-- Health IT Helpdesk demo data. FICTIONAL: facilities, people, phone numbers and figures are made up.
-- No patient data. Runs once: does nothing if hd_tickets already has rows. Dates are relative to the day it runs.

-- ------------------------------------------------------------ demo accounts (password Helpdesk@2026)
do $$
declare
  u record;
  v_id uuid;
begin
  for u in select * from (values
    ('ict.support@helpdesk-demo.test',  'Rafael Dumalo',    'Computer Programmer I', 'agent',      null),
    ('ict.support2@helpdesk-demo.test', 'Joanna Bayangan',  'Computer Programmer I', 'agent',      null),
    ('ictmu.head@helpdesk-demo.test',   'Marites Lagman',   'ICT unit head',         'supervisor', null),
    ('rhu.latrinidad@helpdesk-demo.test','Nurse Grace Palaroan', 'Nurse, iClinicSys focal', 'facility', 'BEN-LTR-RHU'),
    ('hospital.bauko@helpdesk-demo.test','Engr. Noel Fagyan',    'IT focal person',  'facility', 'MP-BAU-HOSP')
  ) as t(email, full_name, title, role, fac)
  loop
    select id into v_id from auth.users where email = u.email;
    if v_id is null then
      v_id := gen_random_uuid();
      insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                              raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                              confirmation_token, recovery_token, email_change_token_new, email_change)
      values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', u.email,
              extensions.crypt('Helpdesk@2026', extensions.gen_salt('bf')), now(),
              '{"provider":"email","providers":["email"],"app":"hd"}',
              jsonb_build_object('full_name', u.full_name, 'app', 'hd'), now(), now(), '', '', '', '');
      insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
      values (gen_random_uuid(), v_id, v_id::text,
              jsonb_build_object('sub', v_id::text, 'email', u.email, 'email_verified', true), 'email', now(), now(), now());
    end if;
  end loop;
end $$;

-- ------------------------------------------------------------ facilities
insert into public.hd_facilities (code, name, type, province, municipality, systems, contact_person, phone)
select code, name, type, province, muni,
       case type when 'Hospital' then '{iHOMIS,eFHSIS}'::text[] when 'BHS' then '{iClinicSys}'::text[] else '{iClinicSys,eFHSIS}'::text[] end,
       contact, '0900-555-' || lpad((row_number() over (order by code) * 37 % 10000)::text, 4, '0')
from (values
  ('BEN-LTR-RHU','RHU La Trinidad','RHU','Benguet','La Trinidad','Grace Palaroan'),
  ('BEN-ITO-RHU','RHU Itogon','RHU','Benguet','Itogon','Jerome Bacbac'),
  ('BEN-TUB-RHU','RHU Tuba','RHU','Benguet','Tuba','Lorna Pacio'),
  ('BEN-TBL-RHU','RHU Tublay','RHU','Benguet','Tublay','Arnel Dulay'),
  ('BEN-BUG-RHU','RHU Buguias','RHU','Benguet','Buguias','Cecilia Ganaden'),
  ('BEN-MAN-RHU','RHU Mankayan','RHU','Benguet','Mankayan','Rowena Kimayong'),
  ('BEN-KAB-RHU','RHU Kabayan','RHU','Benguet','Kabayan','Dennis Sagayo'),
  ('BEN-ATO-RHU','RHU Atok','RHU','Benguet','Atok','Mylene Bangit'),
  ('BEN-TUB-BHS','BHS Poblacion, Tuba','BHS','Benguet','Tuba','Edna Calpito'),
  ('BEN-LTR-BHS','BHS Ambiong, La Trinidad','BHS','Benguet','La Trinidad','Rosa Lumbaya'),
  ('BEN-ATO-HOSP','District Hospital, Atok','Hospital','Benguet','Atok','Victor Alangdeo'),
  ('ABR-BAN-RHU','RHU Bangued','RHU','Abra','Bangued','Teresita Valera'),
  ('ABR-TAY-RHU','RHU Tayum','RHU','Abra','Tayum','Rommel Bersamin'),
  ('ABR-BUC-RHU','RHU Bucay','RHU','Abra','Bucay','Jocelyn Barbero'),
  ('ABR-LAG-RHU','RHU Lagangilang','RHU','Abra','Lagangilang','Melvin Turqueza'),
  ('ABR-BAN-BHS','BHS Calaba, Bangued','BHS','Abra','Bangued','Nora Bringas'),
  ('ABR-DOL-HOSP','District Hospital, Dolores','Hospital','Abra','Dolores','Alfredo Pe Benito'),
  ('APA-KAB-RHU','RHU Kabugao','RHU','Apayao','Kabugao','Lourdes Agpad'),
  ('APA-LUN-RHU','RHU Luna','RHU','Apayao','Luna','Ferdinand Sabado'),
  ('APA-CON-RHU','RHU Conner','RHU','Apayao','Conner','Mariel Dumaguing'),
  ('APA-PUD-RHU','RHU Pudtol','RHU','Apayao','Pudtol','Gilbert Ugaddan'),
  ('APA-CON-HOSP','District Hospital, Conner','Hospital','Apayao','Conner','Sheila Baggay'),
  ('IFU-LAG-RHU','RHU Lagawe','RHU','Ifugao','Lagawe','Judith Dulnuan'),
  ('IFU-BAN-RHU','RHU Banaue','RHU','Ifugao','Banaue','Raymond Gano'),
  ('IFU-KIA-RHU','RHU Kiangan','RHU','Ifugao','Kiangan','Analyn Puguon'),
  ('IFU-LAM-RHU','RHU Lamut','RHU','Ifugao','Lamut','Benjie Lunag'),
  ('IFU-BAN-BHS','BHS Poblacion, Banaue','BHS','Ifugao','Banaue','Mercy Indopia'),
  ('IFU-LAG-HOSP','District Hospital, Lagawe','Hospital','Ifugao','Lagawe','Clarence Bimmayag'),
  ('KAL-TAB-RHU','RHU Tabuk City','RHU','Kalinga','Tabuk City','Hazel Gayudan'),
  ('KAL-RIZ-RHU','RHU Rizal','RHU','Kalinga','Rizal','Oscar Wacnang'),
  ('KAL-PIN-RHU','RHU Pinukpuk','RHU','Kalinga','Pinukpuk','Janet Sagudang'),
  ('KAL-TIN-RHU','RHU Tinglayan','RHU','Kalinga','Tinglayan','Ruben Dao-ay'),
  ('KAL-LUB-RHU','RHU Lubuagan','RHU','Kalinga','Lubuagan','Wilma Gamonnac'),
  ('KAL-TAB-HOSP','District Hospital, Tabuk City','Hospital','Kalinga','Tabuk City','Leo Banawa'),
  ('MP-BON-RHU','RHU Bontoc','RHU','Mountain Province','Bontoc','Imelda Fang-asan'),
  ('MP-SAG-RHU','RHU Sagada','RHU','Mountain Province','Sagada','Jonathan Daoas'),
  ('MP-BES-RHU','RHU Besao','RHU','Mountain Province','Besao','Carmela Lacwasan'),
  ('MP-SAB-RHU','RHU Sabangan','RHU','Mountain Province','Sabangan','Danilo Ngaya-an'),
  ('MP-BAU-RHU','RHU Bauko','RHU','Mountain Province','Bauko','Pinky Lammawin'),
  ('MP-SAG-BHS','BHS Poblacion, Sagada','BHS','Mountain Province','Sagada','Agnes Bagni'),
  ('MP-BAU-HOSP','District Hospital, Bauko','Hospital','Mountain Province','Bauko','Noel Fagyan'),
  ('BAG-IRI-HC','Irisan Health Center','Health Center','Baguio City','Baguio City','Kristine Ramos'),
  ('BAG-AUR-HC','Aurora Hill Health Center','Health Center','Baguio City','Baguio City','Patrick Abad'),
  ('BAG-PIN-HC','Pinsao Health Center','Health Center','Baguio City','Baguio City','Lea Domingo'),
  ('BAG-LOA-HC','Loakan Health Center','Health Center','Baguio City','Baguio City','Ronald Castro')
) as f(code, name, type, province, muni, contact)
on conflict (code) do nothing;

-- facility accounts' profiles need the facilities first
insert into public.hd_profiles (id, full_name, title, role, facility_id)
select u.id, t.full_name, t.title, t.role, (select id from public.hd_facilities where code = t.fac)
from (values
  ('ict.support@helpdesk-demo.test',  'Rafael Dumalo',    'Computer Programmer I', 'agent',      null),
  ('ict.support2@helpdesk-demo.test', 'Joanna Bayangan',  'Computer Programmer I', 'agent',      null),
  ('ictmu.head@helpdesk-demo.test',   'Marites Lagman',   'ICT unit head',         'supervisor', null),
  ('rhu.latrinidad@helpdesk-demo.test','Nurse Grace Palaroan', 'Nurse, iClinicSys focal', 'facility', 'BEN-LTR-RHU'),
  ('hospital.bauko@helpdesk-demo.test','Engr. Noel Fagyan',    'IT focal person',  'facility', 'MP-BAU-HOSP')
) as t(email, full_name, title, role, fac)
join auth.users u on u.email = t.email
on conflict (id) do nothing;

-- ------------------------------------------------------------ FAQ
insert into public.hd_faqs (question, answer, system, views, created_by)
select q, a, s, v, (select id from auth.users where email = 'ict.support@helpdesk-demo.test')
from (values
 ('Cannot log in to iClinicSys: "Invalid username or password" but the password is correct',
  'Check that Caps Lock is off and the username has no extra space. Accounts lock after repeated wrong tries, so wait 15 minutes before trying again. If it still fails, file an account request of type "Password reset" in this helpdesk with the user''s name and position. Never share or send passwords by text or chat.',
  'iClinicSys', 87),
 ('iClinicSys will not sync or upload records to the server',
  '1. Confirm the PC has internet (open any website). 2. Check that the PC date and time are correct; a wrong clock stops the sync. 3. Close iClinicSys, open it again and run the sync once more. 4. If it fails again, note the exact error message, take a photo of the screen and log a ticket under "Sync and upload".',
  'iClinicSys', 132),
 ('How do I add a new encoder account to iClinicSys?',
  'Submit an account request (Account requests > New request) with the applicant''s name, position and email. Attach the signed request of the facility head. The ICT unit validates it and endorses it to KMITS, which sends the credentials directly to the applicant.',
  'iClinicSys', 64),
 ('The iClinicSys page is blank or loads forever',
  'Clear the browser cache (browser settings, Clear browsing data, "Cached images and files"), then reload. Use an up-to-date Chrome or Edge. If the facility has slow internet, try again outside peak hours. Log a ticket if other PCs in the facility have the same problem.',
  'iClinicSys', 58),
 ('I encoded a consultation under the wrong date. Can it be edited?',
  'Do not remove and re-encode. Log a ticket under "Data entry" with the record''s reference number (never send patient names or details in the ticket). The ICT unit will guide the correction step by step.',
  'iClinicSys', 41),
 ('When is the eFHSIS monthly report due?',
  'In this demo, monthly eFHSIS reports (M1 and M2) are due on the 15th of the following month. Example: the October report is due November 15. Reports received after the 15th count as late in the compliance tracker.',
  'eFHSIS', 120),
 ('eFHSIS upload fails with "file format not accepted"',
  'Export the report again from the system instead of editing it by hand. Do not rename the file or open and save it in another program before uploading. If it still fails, log a ticket under "Sync and upload" with a screenshot of the error.',
  'eFHSIS', 73),
 ('Who can request an eFHSIS account for our facility?',
  'The facility head or the FHSIS coordinator. eFHSIS accounts are issued by the regional ICT unit after validation, so they do not need to go through KMITS in this demo.',
  'eFHSIS', 37),
 ('iHOMIS is slow on all PCs in the hospital',
  'When every PC is slow at the same time, the cause is usually the server or the network. Restart the iHOMIS server during a quiet hour, check that the server disk is not full, and check the network switch lights. Log an urgent ticket if admissions or billing are blocked.',
  'iHOMIS', 55),
 ('What does a hospital need before iHOMIS can be installed?',
  'A server or host PC, enough workstations for the wards and billing, stable internet, UPS or backup power, LAN cabling, trained encoders, a data migration plan and a named IT focal person. The ICT unit checks these on a readiness assessment visit and records a readiness score.',
  'iHOMIS', 48),
 ('iHOMIS billing module shows the wrong PhilHealth case rate',
  'Check that the module''s reference tables were updated after the last release. Do not override the amount by hand. Log a ticket under "Report generation" or "Data entry" with the account number only (no patient details).',
  'iHOMIS', 29),
 ('How do we request training for new staff?',
  'Log a ticket with category "Training request" and give the number of staff, the systems and two possible dates. The ICT unit schedules an orientation visit and records the persons trained.',
  'Other', 46),
 ('The facility has no internet. What should we do?',
  'Restart the modem and router (unplug for 30 seconds). Check if the provider has an outage in your area. Continue encoding offline where the system allows it and sync when the connection is back. Log a ticket if the outage lasts more than a day.',
  'Network', 66),
 ('The PC will not turn on or keeps restarting',
  'Check the power cable and the UPS. Try another outlet. If the PC restarts by itself, it may be overheating: clean the air vents and keep it off the floor. Log a "Hardware and network" ticket with the PC''s property number.',
  'Hardware', 34),
 ('Can I send a patient record through this helpdesk?',
  'No. This helpdesk is for IT support only. Never put patient names, conditions or other health information in a ticket, comment or attachment. Use reference numbers instead.',
  'Other', 91),
 ('How do I reset my helpdesk portal password?',
  'Ask the ICT unit by phone. In this demo the accounts are shared demo accounts, so passwords cannot be changed.',
  'Other', 12)
) as f(q, a, s, v)
where not exists (select 1 from public.hd_faqs);

-- ------------------------------------------------------------ activity: tickets, comments, visits, accounts, eFHSIS
do $$
declare
  a1 uuid := (select id from auth.users where email = 'ict.support@helpdesk-demo.test');
  a2 uuid := (select id from auth.users where email = 'ict.support2@helpdesk-demo.test');
  sup uuid := (select id from auth.users where email = 'ictmu.head@helpdesk-demo.test');
  fu1 uuid := (select id from auth.users where email = 'rhu.latrinidad@helpdesk-demo.test');
  fu2 uuid := (select id from auth.users where email = 'hospital.bauko@helpdesk-demo.test');
  fac1 uuid := (select id from public.hd_facilities where code = 'BEN-LTR-RHU');
  fac2 uuid := (select id from public.hd_facilities where code = 'MP-BAU-HOSP');
  tz text := 'Asia/Manila';
  first_names text[] := array['Ana','Mark','Joy','Ben','Liza','Paul','Rina','Jun','Faith','Ramil','Cora','Eric','Marvin','Ivy','Ruth','Noel','Shiela','Glen','Kaye','Ariel'];
  last_names text[] := array['Bacbac','Pacio','Dulay','Ganaden','Kimayong','Sagayo','Bangit','Calpito','Lumbaya','Agpad','Dulnuan','Gano','Wacnang','Daoas','Ngaya-an','Bagni','Valera','Turqueza','Puguon','Lacwasan'];
  positions text[] := array['Nurse II','Midwife II','Rural Health Physician','Encoder','Medical Technologist','Records Officer','Nurse I','Midwife I'];
  t record;
  f record;
  v_day date;
  v_created timestamptz;
  v_id bigint;
  v_status text;
  v_prio text;
  v_assignee uuid;
  v_frt timestamptz;
  v_solved timestamptz;
  v_resp_h int;
  v_res_h int;
  v_age float;
  v_channel text;
  v_requester uuid;
  v_name text;
  m int;
  v_period date;
  v_due date;
  v_sub date;
  r float;
  i int;
begin
  if exists (select 1 from public.hd_tickets) then
    raise notice 'hd_tickets already has data: activity seed skipped';
    return;
  end if;
  perform setseed(0.4213);

  -- tickets: about 2 per working day for the last 6 months, oldest first so numbers go up with time
  for t in
    with tpl (system, category, subject, descr, reply, solve, w) as (values
  ('iClinicSys','Login and account','Encoder cannot log in to iClinicSys','The midwife gets "Invalid username or password" since this morning. She has not changed her password.','Checked the account with you by phone. The account was locked after several wrong tries; it unlocks after 15 minutes. Please try again and call us if it fails.','Encoder confirmed she can log in again. Solved.',12),
  ('iClinicSys','Sync and upload','iClinicSys sync fails at the end of the day','Sync stops at 80% with a connection error. Records from yesterday are not uploaded yet.','The PC clock was 2 days behind, which stops the sync. Please correct the date and time and run the sync again.','Clock fixed and sync completed. All pending records uploaded.',14),
  ('iClinicSys','Data entry','Consultation encoded under the wrong date','A consultation was saved with last month''s date. Reference number is on our logbook.','Please do not remove the record. I will guide you through the correction by phone this afternoon.','Correction done together with the encoder over the phone.',7),
  ('iClinicSys','Report generation','Cannot generate the monthly summary in iClinicSys','The report page shows an empty table for last month.','The report needs all records of the month to be synced first. Two PCs still had unsynced records; please sync them and generate again.','Report generated after the two PCs synced.',6),
  ('iClinicSys','Installation','New PC needs iClinicSys set up','The RHU received a new desktop from the LGU and needs iClinicSys and the printer set up.','Scheduled a remote session tomorrow 9 AM. Please keep the PC connected to the internet.','Set up done remotely; test record saved and synced.',4),
  ('iClinicSys','Training request','Orientation for two new midwives','Two newly hired midwives need iClinicSys orientation before they can be given accounts.','We can do the orientation during our monitoring visit next week. I will confirm the date by phone.','Orientation done during the site visit; 2 persons trained.',4),
  ('iHOMIS','Sync and upload','iHOMIS is very slow on all PCs','Admission and billing take several minutes per patient. All PCs are affected.','The server disk was almost full because of old backup files. Moved the backups to the external drive with your IT focal person.','Server disk cleared; iHOMIS response back to normal.',5),
  ('iHOMIS','Report generation','iHOMIS census report totals do not match','The daily census report shows a different total from the ward logbook.','Two discharges were not tagged in iHOMIS. Please tag them and generate the report again.','Census matches after tagging the discharges.',4),
  ('iHOMIS','Login and account','Billing clerk locked out of iHOMIS','The billing clerk cannot sign in after a password change.','Reset the account lock from the admin module with your IT focal person on the phone.','Clerk can sign in again.',4),
  ('iHOMIS','Data entry','Wrong ward assigned to an admitted account','An admission was saved under the wrong ward in iHOMIS. Account number is with the admitting section.','Please use the transfer function instead of editing the admission. Sent the steps by email.','Transfer done; ward is correct now.',3),
  ('eFHSIS','Sync and upload','eFHSIS upload rejected: file format not accepted','The M1 report upload fails with "file format not accepted".','The file was opened and saved again in a spreadsheet program, which changes the format. Please export it again from the system and upload it without opening it.','Re-exported file uploaded successfully.',9),
  ('eFHSIS','Login and account','FHSIS coordinator needs an eFHSIS account','The new FHSIS coordinator needs her own eFHSIS account.','Please submit an account request in the helpdesk with the signed request of your facility head.','Account request validated and issued.',5),
  ('eFHSIS','Report generation','Clarification on M2 report deadline','The RHU asks if the M2 report has the same deadline as M1.','Yes, both M1 and M2 are due on the 15th of the following month.','Answered by phone.',5),
  ('Network','Hardware and network','No internet in the RHU since yesterday','The RHU has no internet so iClinicSys cannot sync.','Please restart the modem and router. If still down, call your provider; we will check again tomorrow morning.','Provider fixed the line; internet back and sync done.',10),
  ('Network','Hardware and network','Slow internet affects iClinicSys','Pages take very long to load during clinic hours.','Several PCs were downloading updates during clinic hours. Set the updates to run after 5 PM.','Speed normal after rescheduling updates.',5),
  ('Hardware','Hardware and network','Encoding PC keeps restarting','The main encoding PC restarts by itself several times a day.','Likely overheating. Please clean the vents and move the PC off the floor; we will check it on our next visit.','Fan cleaned during site visit; no more restarts.',6),
  ('Hardware','Hardware and network','Printer not printing iClinicSys forms','The printer shows as offline when printing from iClinicSys.','Reinstalled the printer driver remotely and set it as the default printer.','Forms printing again.',5),
  ('Other','Other','Request for list of system users in the facility','The chief of hospital asks for the list of active system accounts for their facility.','We will prepare the list from our records and send it to the official email of the facility.','List sent to the facility''s official email.',3)
    ),
    days as (
      select d::date as day from generate_series((now() at time zone tz)::date - 182, (now() at time zone tz)::date, interval '1 day') d
      where extract(isodow from d) not in (6, 7)),
    gen as (
      select ((days.day + make_interval(hours => 8 + floor(random() * 8)::int, mins => floor(random() * 60)::int))::timestamp at time zone tz) as created
      from days cross join lateral generate_series(1, (1 + floor(random() * 3.2) + 0 * extract(day from days.day))::int) k)
    select g.created, p.* from gen g
    cross join lateral (select * from tpl where g.created is not null order by random() * (1.0 / w) limit 1) p
    where g.created < now() - interval '20 minutes'
    order by g.created
  loop
    -- a facility that runs this system
    select * into f from public.hd_facilities
     where (t.system not in ('iClinicSys','iHOMIS','eFHSIS') or t.system = any(systems))
       and (t.system <> 'iHOMIS' or type = 'Hospital')
     order by random() limit 1;
    r := random();
    v_prio := case when r < 0.05 then 'Urgent' when r < 0.25 then 'High' when r < 0.85 then 'Normal' else 'Low' end;
    if t.subject like 'iHOMIS is very slow%' or t.subject like 'No internet%' then v_prio := 'High'; end if;
    select resp, res into v_resp_h, v_res_h from (values ('Urgent',1,8),('High',4,24),('Normal',8,72),('Low',24,120)) x(p,resp,res) where p = v_prio;
    r := random();
    v_channel := case when r < 0.45 then 'Phone' when r < 0.70 then 'Portal' when r < 0.85 then 'Email' when r < 0.92 then 'Walk-in' else 'Site visit' end;
    v_requester := null;
    if f.id = fac1 and v_channel = 'Portal' then v_requester := fu1; v_name := 'Nurse Grace Palaroan';
    elsif f.id = fac2 and v_channel = 'Portal' then v_requester := fu2; v_name := 'Engr. Noel Fagyan';
    elsif random() < 0.5 then v_name := f.contact_person;
    else v_name := first_names[1 + floor(random() * 20)::int] || ' ' || last_names[1 + floor(random() * 20)::int];
    end if;
    v_age := extract(epoch from now() - t.created) / 3600.0;  -- hours
    v_assignee := case when random() < 0.48 then a1 when random() < 0.93 then a2 else sup end;
    -- first response: 88% within target
    v_frt := t.created + make_interval(mins => (case when random() < 0.88 then random() * v_resp_h * 60 * 0.9
                                                       else v_resp_h * 60 * (1.1 + random()) end)::int + 3);
    v_solved := v_frt + make_interval(mins => (case when random() < 0.85 then random() * (v_res_h * 60 - extract(epoch from v_frt - t.created) / 60) * 0.9
                                                   else v_res_h * 60 * (0.2 + random() * 1.2) end)::int + 10);
    if v_age < 1.5 and random() < 0.6 then
      v_status := 'New'; v_assignee := null; v_frt := null; v_solved := null;
    elsif v_solved > now() or (v_age < 72 and random() < 0.5) then
      v_status := case when random() < 0.7 then 'Open' else 'Pending' end; v_solved := null;
      if v_frt > now() then v_frt := null; end if;
    elsif v_age > 24 * 25 then v_status := 'Closed';
    else v_status := 'Solved';
    end if;

    insert into public.hd_tickets (facility_id, requester_id, requester_name, channel, system, category, subject, description,
                                   priority, status, assignee_id, created_at, updated_at, first_response_at, solved_at)
    values (f.id, v_requester, v_name, v_channel, t.system, t.category, t.subject, t.descr,
            v_prio, v_status, v_assignee, t.created, coalesce(v_solved, v_frt, t.created), v_frt, v_solved)
    returning id into v_id;

    if v_frt is not null then
      insert into public.hd_ticket_comments (ticket_id, author_id, body, is_internal, created_at)
      values (v_id, v_assignee, t.reply, false, v_frt);
      if random() < 0.3 then
        insert into public.hd_ticket_comments (ticket_id, author_id, body, is_internal, created_at)
        values (v_id, v_assignee, (array['Called the facility, waiting for the encoder to be available.',
                                         'Same issue seen last month at this facility. Check during the next visit.',
                                         'Asked KMITS if there is a known issue. None reported.'])[1 + floor(random() * 3)::int],
                true, v_frt + interval '20 minutes');
      end if;
    end if;
    if v_solved is not null then
      insert into public.hd_ticket_comments (ticket_id, author_id, body, is_internal, created_at)
      values (v_id, v_assignee, t.solve, false, v_solved);
    end if;
  end loop;

  -- visits: about 5 a week
  for i in 0..182 loop
    v_day := (now() at time zone tz)::date - i;
    continue when extract(isodow from v_day) in (6, 7) or random() > 0.45;
    select * into f from public.hd_facilities order by random() limit 1;
    r := random();
    insert into public.hd_visits (facility_id, visit_date, visit_type, systems, purpose, findings, actions_taken, persons_trained, staff_id, created_at)
    select f.id, v_day, vt, f.systems, pur, fin, act,
           case when vt = 'Training' then 3 + floor(random() * 18)::int else 0 end,
           case when random() < 0.5 then a1 else a2 end, (v_day + time '17:00')::timestamp at time zone tz
    from (select * from (values
      ('Monitoring', 'Regular monitoring of system use', 'Encoding is up to date. Sync runs daily.', 'Checked backups and reminded staff of the eFHSIS deadline.'),
      ('Troubleshooting', 'On-site check of a reported problem', 'Network cable to the encoding PC was loose; PC clock wrong.', 'Replaced the cable, fixed the clock and ran a full sync.'),
      ('Training', 'Orientation for new staff', 'New staff have no system accounts yet.', 'Oriented staff on daily encoding and sync; account requests to follow.'),
      ('Installation', 'Install system on new workstations', 'Two new PCs delivered by the LGU.', 'Installed the system, printer and antivirus; test record synced.'),
      ('Readiness assessment', 'iHOMIS readiness assessment', 'Server room and UPS present; LAN cabling incomplete in two wards.', 'Discussed the checklist with the chief of hospital; follow-up after cabling.')
    ) x(vt, pur, fin, act)
    where x.vt = case when f.type = 'Hospital' and r < 0.25 then 'Readiness assessment'
                      when r < 0.40 then 'Monitoring' when r < 0.65 then 'Troubleshooting'
                      when r < 0.88 then 'Training' else 'Installation' end) s;
  end loop;

  -- account requests: about 3 a week
  for i in 0..182 loop
    v_day := (now() at time zone tz)::date - i;
    continue when extract(isodow from v_day) in (6, 7) or random() > 0.6;
    select * into f from public.hd_facilities where type <> 'BHS' order by random() limit 1;
    v_created := (v_day + make_interval(hours => 9 + floor(random() * 7)::int))::timestamp at time zone tz;
    continue when v_created > now();
    v_name := first_names[1 + floor(random() * 20)::int] || ' ' || last_names[1 + floor(random() * 20)::int];
    r := random();
    insert into public.hd_account_requests (facility_id, system, request_type, applicant_name, position, email,
      check_employment, check_head_approval, check_training, status, remarks, requested_by, validated_by, validated_at, endorsed_at, issued_at, created_at, updated_at)
    select f.id, sys, rtype, v_name, positions[1 + floor(random() * 8)::int],
           lower(replace(v_name, ' ', '.')) || '@example.test',
           st <> 'Submitted' or random() < 0.5, st <> 'Submitted' or random() < 0.4, st <> 'Submitted' or random() < 0.6,
           st, case when st = 'Returned' then 'No signed request from the facility head attached.' end,
           case when f.id = fac1 then fu1 when f.id = fac2 then fu2 else a1 end,
           case when st in ('Validated','Endorsed to KMITS','Issued') then a2 end,
           case when st in ('Validated','Endorsed to KMITS','Issued') then v_created + interval '1 day' end,
           case when st in ('Endorsed to KMITS','Issued') and sys <> 'eFHSIS' then v_created + interval '2 days' end,
           case when st = 'Issued' then v_created + interval '5 days' end,
           v_created, v_created + interval '1 day'
    from (select case when random() < 0.5 then 'iClinicSys' when random() < 0.6 then 'eFHSIS' else 'iHOMIS' end as sys,
                 case when random() < 0.7 then 'Add account' when random() < 0.8 then 'Password reset' else 'Delete/disable account' end as rtype) s0
    cross join lateral (select case
        when s0.sys = 'iHOMIS' and f.type <> 'Hospital' then null
        when i <= 2 then 'Submitted'
        when i <= 6 then (array['Submitted','Validated','Endorsed to KMITS'])[1 + floor(random() * 3)::int]
        when i <= 12 and r < 0.4 then case when s0.sys = 'eFHSIS' then 'Validated' else 'Endorsed to KMITS' end
        when r < 0.08 then 'Returned'
        else 'Issued' end as st) s1
    where s1.st is not null;
  end loop;

  -- eFHSIS: M1 and M2 per facility (not BHS) for the last 6 months
  for f in select * from public.hd_facilities where 'eFHSIS' = any(systems) loop
    r := random();  -- facility habit: most are punctual, a few are often late
    for m in 1..6 loop
      v_period := (date_trunc('month', (now() at time zone tz)::date) - make_interval(months => m))::date;
      v_due := (v_period + interval '1 month' + interval '14 days')::date;
      for i in 1..2 loop
        if v_due >= (now() at time zone tz)::date then
          continue when random() > 0.55;
          v_sub := (v_period + interval '1 month')::date + floor(random() * greatest(1, (now() at time zone tz)::date - (v_period + interval '1 month')::date))::int;
        else
          continue when random() < (case when r < 0.15 then 0.30 else 0.06 end);
          v_sub := case when random() < (case when r < 0.15 then 0.45 else 0.86 end)
                        then v_due - floor(random() * 12)::int
                        else v_due + 1 + floor(random() * 25)::int end;
          if v_sub > (now() at time zone tz)::date then v_sub := (now() at time zone tz)::date; end if;
        end if;
        insert into public.hd_efhsis_submissions (facility_id, period, form, submitted_on, recorded_by, created_at)
        values (f.id, v_period, case i when 1 then 'M1' else 'M2' end, v_sub, a1, v_sub::timestamp at time zone tz)
        on conflict do nothing;
      end loop;
    end loop;
  end loop;

  -- EMR rollout status and hospital readiness
  update public.hd_facilities set emr_status = case when random() < 0.58 then 'Live' when random() < 0.5 then 'Trained'
                                                    when random() < 0.6 then 'Installed' else 'Not started' end
   where emr_status = 'Not started';
  update public.hd_facilities set
    readiness = jsonb_build_object('server', true, 'workstations', random() < 0.8, 'internet', random() < 0.7,
                                   'ups', random() < 0.8, 'lan', random() < 0.5, 'encoders', random() < 0.6,
                                   'migration', random() < 0.4, 'it_focal', true),
    readiness_updated_at = now() - make_interval(days => floor(random() * 60)::int)
  where type = 'Hospital';

  -- approved monthly reports for the older months (figures are read live)
  for m in 2..5 loop
    v_period := (date_trunc('month', (now() at time zone tz)::date) - make_interval(months => m))::date;
    insert into public.hd_monthly_reports (period, status, prepared_by, prepared_at, approved_by, approved_at)
    values (v_period, 'Approved', a1, (v_period + interval '1 month' + interval '4 days')::timestamp at time zone tz,
            sup, (v_period + interval '1 month' + interval '6 days')::timestamp at time zone tz)
    on conflict (period) do nothing;
  end loop;
end $$;

-- ------------------------------------------------------------ live queue: a few recent open tickets and pending account requests
do $$
declare
  a1 uuid := (select id from auth.users where email = 'ict.support@helpdesk-demo.test');
  a2 uuid := (select id from auth.users where email = 'ict.support2@helpdesk-demo.test');
  src record;
  k int := 0;
  v_created timestamptz;
  v_status text;
  v_asg uuid;
  v_id bigint;
  v_reply text;
begin
  if (select count(*) from public.hd_tickets where status in ('New','Open','Pending')) > 8 then return; end if;
  perform setseed(0.77);
  for src in select distinct on (subject) * from public.hd_tickets order by subject, random() loop
    k := k + 1;
    exit when k > 14;
    v_created := now() - make_interval(mins => (40 + random() * 60 * 70)::int);
    v_status := case when k <= 4 then 'New' when k <= 10 then 'Open' else 'Pending' end;
    v_asg := case when v_status = 'New' then null when k % 2 = 0 then a1 else a2 end;
    if v_status = 'New' then v_created := now() - make_interval(mins => (10 + random() * 90)::int); end if;
    insert into public.hd_tickets (facility_id, requester_id, requester_name, channel, system, category, subject, description,
                                   priority, status, assignee_id, created_at, updated_at, first_response_at)
    values (src.facility_id, src.requester_id, src.requester_name, src.channel, src.system, src.category, src.subject, src.description,
            case when k in (2, 7) then 'Urgent' when k in (3, 8, 12) then 'High' else 'Normal' end,
            v_status, v_asg, v_created, v_created,
            case when v_status <> 'New' and k <> 9 then v_created + interval '25 minutes' end)
    returning id into v_id;
    if v_status <> 'New' and k <> 9 then
      select body into v_reply from public.hd_ticket_comments where ticket_id = src.id and not is_internal order by created_at limit 1;
      insert into public.hd_ticket_comments (ticket_id, author_id, body, is_internal, created_at)
      values (v_id, v_asg, coalesce(v_reply, 'Received. We are checking this now.'), false, v_created + interval '25 minutes');
    end if;
  end loop;

  k := 0;
  for src in select * from public.hd_account_requests order by random() limit 9 loop
    k := k + 1;
    v_created := now() - make_interval(hours => (2 + random() * 90)::int);
    insert into public.hd_account_requests (facility_id, system, request_type, applicant_name, position, email,
      check_employment, check_head_approval, check_training, status, requested_by, validated_by, validated_at, endorsed_at, created_at, updated_at)
    values (src.facility_id, src.system, src.request_type, split_part(src.applicant_name, ' ', 1) || ' ' ||
              (array['Tomas','Ayangdan','Pilando','Sabiano','Gayao','Tumapang','Liclic','Ayochok','Bimuyag'])[k],
            src.position, null,
            k > 5 or random() < 0.5, k > 5 or random() < 0.4, k > 5,
            case when k <= 5 then 'Submitted' when k <= 7 or src.system = 'eFHSIS' then 'Validated' else 'Endorsed to KMITS' end,
            src.requested_by,
            case when k > 5 then a2 end, case when k > 5 then v_created + interval '3 hours' end,
            case when k > 7 and src.system <> 'eFHSIS' then v_created + interval '5 hours' end,
            v_created, v_created);
  end loop;
end $$;

-- DOH process alignment: NHFR codes, ARTA classes, ICTARF fields, CSM answers (fictional)
select public.hd_demo_backfill_doh();

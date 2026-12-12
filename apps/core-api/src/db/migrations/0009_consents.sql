-- T-04-06 (C7.1, C2.7, BR-05): consent purposes with versioned bilingual texts, and an append-only record
-- of every grant, decline and withdrawal per user with the text version shown. Purposes follow doc 05
-- (recommended set); the texts are provisional until the DPIA approves them (OD-08, OD-21, OD-22).

CREATE TABLE core.consent_purposes (
  code text PRIMARY KEY CHECK (code ~ '^[a-z][a-z_]{1,40}$'),
  sort int NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE core.consent_purpose_versions (
  purpose_code text NOT NULL REFERENCES core.consent_purposes (code),
  version int NOT NULL CHECK (version > 0),
  title_ar text NOT NULL,
  title_en text NOT NULL,
  -- What the purpose allows, and what happens without it (SK-01 card).
  allows_ar text NOT NULL,
  allows_en text NOT NULL,
  without_ar text NOT NULL,
  without_en text NOT NULL,
  -- Full text behind «اقرأ النص كاملًا».
  body_ar text NOT NULL,
  body_en text NOT NULL,
  -- True until the DPIA approves the wording; never shown as approved legal text.
  provisional boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'retired')),
  reason text NOT NULL,
  published_by uuid,
  published_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (purpose_code, version)
);
-- One current version per purpose; earlier grants keep the version they saw (AD-08).
CREATE UNIQUE INDEX consent_purpose_versions_current ON core.consent_purpose_versions (purpose_code)
  WHERE status = 'published';

-- Append-only: the application can insert and read its own rows, never change or delete them.
CREATE TABLE core.consent_records (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL,
  purpose_code text NOT NULL,
  version int NOT NULL,
  action text NOT NULL CHECK (action IN ('granted', 'declined', 'withdrawn')),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  -- C7.2: use must stop within 24 h of a withdrawal (propagation and monitoring: T-06-12).
  effective_by timestamptz,
  FOREIGN KEY (purpose_code, version) REFERENCES core.consent_purpose_versions (purpose_code, version)
);
CREATE INDEX consent_records_user ON core.consent_records (user_id, purpose_code, id DESC);
ALTER TABLE core.consent_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE core.consent_records FORCE ROW LEVEL SECURITY;
-- A user sees and writes only their own records; platform jobs (guard checks, propagation) see all.
CREATE POLICY own_consents ON core.consent_records
  USING (user_id = core.ctx_user_id() OR core.ctx_is_platform())
  WITH CHECK (user_id = core.ctx_user_id());
GRANT SELECT ON core.consent_purposes, core.consent_purpose_versions TO app_rw;
GRANT INSERT ON core.consent_purposes, core.consent_purpose_versions TO app_rw;
GRANT UPDATE (status) ON core.consent_purpose_versions TO app_rw;
GRANT UPDATE (active) ON core.consent_purposes TO app_rw;
GRANT SELECT, INSERT ON core.consent_records TO app_rw;
GRANT USAGE ON SEQUENCE core.consent_records_id_seq TO app_rw;
GRANT SELECT ON core.consent_records TO app_reporting;

-- Current state per user and purpose: the latest record decides.
CREATE VIEW core.consent_state WITH (security_invoker = true) AS
  SELECT DISTINCT ON (user_id, purpose_code) user_id, purpose_code, version, action, occurred_at, effective_by
  FROM core.consent_records ORDER BY user_id, purpose_code, id DESC;
GRANT SELECT ON core.consent_state TO app_rw;

-- Initial purposes and provisional texts (doc 05 recommended set; DPIA approves the final wording).
INSERT INTO core.consent_purposes (code, sort) VALUES
  ('cv_processing', 1), ('matching', 2), ('share_with_employer', 3),
  ('notifications_sms', 4), ('notifications_email', 5);

INSERT INTO core.consent_purpose_versions
  (purpose_code, version, title_ar, title_en, allows_ar, allows_en, without_ar, without_en, body_ar, body_en, reason)
VALUES
  ('cv_processing', 1,
   'قراءة سيرتك الذاتية واستخلاص مهاراتك', 'Read your CV and extract your skills',
   'نقرأ السيرة التي ترفعها ونستخلص مهاراتك منها بعد إخفاء بياناتك الشخصية، ثم تراجع النتيجة وتعدّلها قبل اعتمادها.',
   'We read the CV you upload and extract your skills after masking your personal details. You review and edit the result before it is used.',
   'لن نقرأ أي ملف ترفعه، ويبقى إدخال مهاراتك يدويًا متاحًا.',
   'We will not read any file you upload. You can still enter your skills yourself.',
   'نقرأ ملف السيرة الذاتية الذي ترفعه (PDF أو DOCX) بعد فحصه أمنيًا، ونخفي اسمك وأرقامك وعناوينك قبل أي معالجة آلية، ونستخلص المهارات مع الموضع الذي وردت فيه. تجري المعالجة داخل المملكة. تراجع المهارات المستخلصة وتعدّلها وتحذف ما لا يناسبك. يمكنك سحب الموافقة متى شئت من صفحة الخصوصية، ويتوقف الاستخدام خلال 24 ساعة.',
   'We read the CV file you upload (PDF or DOCX) after a security scan, mask your name, numbers and addresses before any automated processing, and extract skills with the passage they came from. Processing stays in the Kingdom. You review, edit and remove the extracted skills. You can withdraw this consent at any time from the privacy page; use stops within 24 hours.',
   'Initial provisional text (T-04-06); DPIA approval pending'),
  ('matching', 1,
   'مطابقتك مع الوظائف', 'Match you with vacancies',
   'ندرج ملفك في مجموعة المرشحين ونطابق مهاراتك مع الوظائف المنشورة. يراجع مختص المنصة كل ترشيح قبل وصوله إلى أي منشأة، ولا يرفض النظام أحدًا آليًا.',
   'We add your profile to the candidate pool and match your skills with published vacancies. A platform specialist reviews every nomination before any establishment sees it, and the system never rejects anyone automatically.',
   'لن يدخل ملفك في المطابقة ولن تصلك ترشيحات.',
   'Your profile will not be matched and you will not receive nominations.',
   'نطابق مهاراتك المؤكدة وخبراتك ومؤهلاتك ولغاتك مع الوظائف المنشورة، ونرتّب النتائج ترتيبًا آليًا مساندًا يراجعه مختص المنصة، ولا يُتخذ قرار توظيف آلي. لا نستخدم الجنس ولا العمر ولا الجنسية ولا الحالة الاجتماعية في المطابقة. يمكنك سحب الموافقة متى شئت، ويُستبعد ملفك من المطابقة خلال 24 ساعة.',
   'We match your confirmed skills, experience, qualifications and languages with published vacancies. The ranking is an automated aid that a platform specialist reviews; no hiring decision is automated. Gender, age, nationality and marital status are never used. You can withdraw at any time; your profile leaves matching within 24 hours.',
   'Initial provisional text (T-04-06); DPIA approval pending'),
  ('share_with_employer', 1,
   'مشاركة ملفك مع المنشأة بعد اعتماد المختص', 'Share your profile with an establishment after specialist approval',
   'إذا اعتمد المختص ترشيحك لوظيفة، نشارك مع منشأتها الحد الأدنى من بياناتك: اسمك ومدينتك وخبراتك ومؤهلاتك ولغاتك ومهاراتك المتصلة بالوظيفة.',
   'If a specialist approves you for a vacancy, we share the minimum with its establishment: your name, city, experience, qualifications, languages and the skills relevant to the vacancy.',
   'لن تصل بياناتك إلى أي منشأة، حتى لو اعتمد المختص ترشيحك.',
   'No establishment will receive your details, even if a specialist approves you.',
   'لا تصل بياناتك إلى أي منشأة قبل أن يعتمد مختص المنصة ترشيحك لوظيفتها. عند الاعتماد نشارك الحد الأدنى اللازم لتلك الوظيفة فقط، ولا نشارك رقم هويتك ولا سيرتك الأصلية. ترى في صفحة الخصوصية من اطّلع على ملفك ومتى.',
   'No establishment receives your details before a platform specialist approves you for its vacancy. On approval we share only the minimum needed for that vacancy, never your ID number or your original CV. The privacy page shows who saw your profile and when.',
   'Initial provisional text (T-04-06); DPIA approval pending; may merge into matching per legal advice'),
  ('notifications_sms', 1,
   'الإشعارات بالرسائل النصية', 'Text message notifications',
   'نرسل إليك رسائل نصية عن ترشيحاتك ومواعيد مقابلاتك.',
   'We send you text messages about your nominations and interview times.',
   'لن تصلك رسائل نصية سوى رموز الدخول.',
   'You will receive no text messages except sign-in codes.',
   'نرسل رسائل نصية عند تغيّر حالة ترشيحك أو اقتراب موعد مقابلة. رموز الدخول تصلك دائمًا لأنها جزء من حماية حسابك.',
   'We send text messages when a nomination changes or an interview is near. Sign-in codes always reach you because they protect your account.',
   'Initial provisional text (T-04-06); DPIA approval pending'),
  ('notifications_email', 1,
   'الإشعارات بالبريد الإلكتروني', 'Email notifications',
   'نرسل إليك رسائل بريد عن ترشيحاتك ومواعيد مقابلاتك.',
   'We send you emails about your nominations and interview times.',
   'لن تصلك رسائل بريد سوى ما يتعلق بأمان حسابك.',
   'You will receive no emails except about your account security.',
   'نرسل رسائل بريد عند تغيّر حالة ترشيحك أو اقتراب موعد مقابلة. رسائل أمان الحساب تصلك دائمًا.',
   'We send emails when a nomination changes or an interview is near. Account security messages always reach you.',
   'Initial provisional text (T-04-06); DPIA approval pending');

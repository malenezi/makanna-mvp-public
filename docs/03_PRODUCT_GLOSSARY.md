# 03 · Product Glossary (مسرد المصطلحات)

Status: Draft v0.1. Arabic terms follow TR usage where TR has fixed a term (TR §23, §25, §27–28, §79) and the `arabic-ui` skill for UI forms (buttons use the verbal noun, hints use the imperative, statuses use participles). Code identifiers are English `snake_case`/`camelCase` and never appear in UI.

## 1. Product and brand

| English | Arabic | Code identifier | Notes |
|---|---|---|---|
| MAKANNA | مَكَنّا (headings, first mention) · مكنا (body) | `makanna` | Never «مكّنا» or «موفور» (TR §161) |
| Client | الشريك المنفّذ المحتمل | — | Prospective implementation partner (name withheld in the public copy) |
| Private platform with national reach | منصة سعودية خاصة ذات نطاق وطني | — | Only approved positioning phrase |
| Participating group (of establishments) | مجموعة المنشآت المشاركة | — | Never «القطاع التجريبي» / "pilot sector" |
| Pilot | التجربة | — | |
| Prototype (working, synthetic data, Gate 2) | النموذج الأولي | — | Distinct from the clickable design prototype |
| Clickable prototype (design) | نموذج واجهات تفاعلي | — | Not called "MVP" (TR §158.9) |
| MVP | المنتج الأولي | — | |

## 2. Roles

| English | Arabic | Code | Definition |
|---|---|---|---|
| Job seeker | الباحث عن عمل | `seeker` | Individual looking for work. «الكفاءة الوطنية» stays in strategy language, not UI |
| Employer (establishment user) | ممثل المنشأة | `employer` | User acting for an activated establishment |
| Establishment administrator | مسؤول حساب المنشأة | `employer` + `is_establishment_admin` | Manages establishment users (OD-15) |
| Reviewer (specialist) | المختص (المراجِع) | `reviewer` | Permission scoped to assigned vacancies; not an account type (CF-03) |
| Platform administrator | المشرف | `admin` | Client operations; MFA mandatory |
| Hiring decision-maker | صاحب قرار التوظيف | — | Named employer user who decides; hiring decision belongs to establishment alone |

## 3. Core domain

| English | Arabic | Code | Definition |
|---|---|---|---|
| Establishment (tenant) | المنشأة | `establishment` | Organization that publishes vacancies; the unit of tenant isolation |
| Activation | التفعيل | `activate` | Admin action enabling an establishment to publish |
| Vacancy | الشاغر · الوظيفة (UI) | `vacancy` | Open position. UI uses «الوظيفة» for employers |
| Vacancy lifecycle: draft / published / paused / closed | مسودة / منشورة / موقوفة / مغلقة | `draft/published/paused/closed` | |
| Classification card | بطاقة تصنيف الشاغر | `classification` | Four axes: occupation, skills, level, establishment context |
| Occupation | المهنة | `occupation` | Code from the Saudi Unified Classification of Occupations |
| Job family | الأسرة المهنية | `job_family` | Grouping derived from occupation code; unit of reporting and quality measurement |
| Economic activity | النشاط الاقتصادي | `economic_activity` | Attribute of the establishment; reporting only |
| Localization tag | وسم قرار التوطين | `localization_tag` | Derived flag: occupation covered by a localization decision. Guidance, not legal advice |
| Localization decision (reference) | قرار التوطين المهني | `localization_decision` | Reference row: occupation, ratio, establishment threshold, effective date, source, update date |
| Skill | المهارة | `skill` | Taxonomy concept |
| Required skill / preferred skill | مهارة أساسية / مهارة مفضّلة | `required/preferred` | "must-have" in C8 = required |
| Skill profile | الملف المهاري | `skill_profile` | Seeker's confirmed skills with evidence |
| Evidence span | شاهد من السيرة | `source_span` | Text span from CV supporting an extracted skill |
| Confidence | درجة الثقة | `confidence` | Extraction confidence 0–1 |
| Taxonomy (reference data) | المرجع المعتمد للمهن والمهارات | `taxonomy` | Versioned reference data selected in A2 |
| CV | السيرة الذاتية | `cv_document` | |
| Consent (per purpose) | الموافقة (لكل غرض) | `consent` | |
| Consent withdrawal | سحب الموافقة | `consent.withdrawn` | Stops use within 24 h |
| Data-subject request | طلب صاحب البيانات | `data_request` | Types: access (اطلاع), correction (تصحيح), deletion (حذف), copy (نسخة) |

## 4. Matching and review

| English | Arabic | Code | Definition |
|---|---|---|---|
| Match run | تشغيل المطابقة | `match_run` | One execution for a vacancy with fixed inputs and versions |
| Hard (eligibility) filter | شرط أهلية صريح | `filter` | Visible, logged rule (BR-07) |
| Semantic recall | الاسترجاع الدلالي | `recall` | Vector search over the candidate pool |
| Composite score | الدرجة المركبة | `composite_score` | Weighted sum of five components (RFP §5.2) |
| Score component | مكوّن الدرجة | `component` | required_coverage, preferred_coverage, semantic_similarity, experience_relevance, qualification_language_fit |
| Reason (explanation) | سبب الترشيح | `reason` | Readable, evidence-grounded; ≥ 3 per candidate |
| Scoring configuration | إعداد الترجيح | `scoring_config` | Versioned weights |
| Model version | إصدار النموذج | `model_version` | |
| Ranked list | القائمة المرتبة | `ranked_list` | Output of a match run, reviewer-only |
| Review queue | طابور المراجعة | `review_queue` | |
| Approve / remove / reorder / add | اعتماد / استبعاد من القائمة / إعادة ترتيب / إضافة | `approve/remove/reorder/add` | "remove" never means rejection of the person |
| Override | تجاوز توصية النظام | `override` | Any reviewer change that departs from system ranking; preserved (BR-04) |
| Override log | سجل التجاوزات | `override_log` | |
| Shortlist (approved) | القائمة المعتمدة | `shortlist` | Approved and shared with employer |
| Offer-readiness indicator | مؤشر جاهزية العرض | `readiness` | Per vacancy: «عرض جاهز» ready · «عرض قريب» near · «فجوة عرض» gap |
| Skills gap | فجوة المهارات | `skill_gap` | Missing required skills for a pair |
| Development pathway | مسار تطوير | `pathway` | From the Client-approved catalogue |
| Fit category | فئة الملاءمة | `fit_band` | Optional display: مرتفعة / جيدة / متوسطة (OD-16) |

**Mandatory recommendation disclaimer:** «هذه توصية آلية مساندة، ولا تمثل قبولًا أو قرار توظيف. يخضع الترشيح للإجراءات البشرية المعتمدة.»

## 5. Pipeline (RFP §3.4; CF-01)

| # | English | Arabic (UI) | Code | Who sets it |
|---|---|---|---|---|
| 1 | Matched (pending review) | مرشَّح، قيد المراجعة | `matched` | System |
| 2 | Approved & shared | معتمد ومُرسَل إلى المنشأة | `approved_shared` | Reviewer |
| 3 | Interview scheduled | مقابلة مجدولة | `interview_scheduled` | Candidate confirms employer slot |
| 4 | Interviewed | أُجريت المقابلة | `interviewed` | Employer |
| 5 | Offer issued | عرض صادر | `offer_issued` | Employer |
| 6 | Offer accepted | عرض مقبول | `offer_accepted` | Candidate |
| 7 | Joined (confirmed) | باشر العمل (بتأكيد المنشأة) | `joined` | Employer (OD-14) |
| 8 | Closed (reason) | مغلق | `closed` | Any authorized actor with reason |

Closed reason codes: `not_approved` لم يُعتمد · `withdrawn` انسحب المرشح · `not_selected` لم يُختر · `offer_declined` رُفض العرض · `no_show` لم يباشر. Additional codes confirmed in A1 (OD-03).

## 6. Indicators (RFP §3.5)

| # | English | Arabic |
|---|---|---|
| 1 | Published vacancies | الوظائف المنشورة |
| 2 | Approved shortlists delivered | القوائم المعتمدة المسلَّمة |
| 3 | Time to approved shortlist (median hours) | زمن الوصول إلى قائمة معتمدة (الوسيط بالساعات) |
| 4 | Interview conversion | نسبة التحويل إلى مقابلة |
| 5 | Offer acceptance rate | نسبة قبول العروض |
| 6 | Confirmed joinings | المباشرات المؤكدة |

## 7. Governance and technical

| English | Arabic | Notes |
|---|---|---|
| Audit log (append-only, hash-chained) | سجل التدقيق (للإضافة فقط، متسلسل التجزئة) | |
| PII masking | حجب المعرّفات الشخصية | |
| Model gateway | بوابة النماذج | |
| Cost cap | سقف التكلفة | |
| Data residency | موطن البيانات داخل المملكة | |
| DPIA | تقييم أثر حماية البيانات | |
| Decision gate | بوابة القرار | Gate 1 (wk 5), Gate 2 (wk 13), Gate 3 (wk 37) |
| Reference dataset (frozen) | المجموعة المرجعية المجمَّدة | |
| Exposure gap | فرق الانكشاف | |
| Change request | طلب تغيير | |

## 8. Terms that must not appear in product or copy (TR §79)

| Avoid | Use instead |
|---|---|
| منصة وطنية / national platform | منصة سعودية خاصة ذات نطاق وطني |
| وكلاء ذكيون / AI agents | (describe the function: استخلاص، مطابقة مفسَّرة) |
| أتمتة التوظيف | مطابقة مساندة باعتماد بشري |
| الإحلال / replacement | — (never) |
| رموز المهارات / skill tokens; مكافآت الولاء | — (out of all horizons) |
| القطاع التجريبي | مجموعة المنشآت المشاركة |
| رفض آلي / auto-reject | — (does not exist) |
| «تم الحفظ بنجاح» and any «تم + مصدر» | حُفظت التغييرات (AUI §3.1) |
| «الخاص بك» | attached pronoun: ملفك، سيرتك |
| «بشكل تلقائي» | تلقائيًا |
| «فشل في …» | تعذّر … |
| «قم بـ / يرجى» in hints | imperative: أدخل، اختر |

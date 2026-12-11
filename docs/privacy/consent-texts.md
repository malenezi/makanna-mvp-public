# Consent texts (draft) · نصوص الموافقة (مسودة)

Status: Draft v0.1 (T-00-08). Used by SK-01 (first run), SK-12 (privacy) and SH-08. Texts are versioned in M09 (`ConsentPurpose`, text version stored with each grant, C7.1). Final wording needs the DPO and the DPIA; `{retention}` / `{مدة}` is filled from configuration (OD-08). Arabic follows the arabic-ui standard: buttons use the masdar, hints the imperative.

Rules for the screen:

- One switch per purpose, all **off** by default. No pre-ticked boxes.
- Processing starts only for purposes the seeker turned on. `cv_processing` and `matching` are needed for nominations; the screen says so plainly without blocking the rest of the account.
- Each purpose links to SH-08 «كيف تعمل المطابقة والخصوصية».
- Withdrawal is available at any time from SK-12 and takes effect within 24 hours.
- Whether `share_with_employer` stays separate or merges into `matching` depends on the legal opinion; both texts are drafted.

## Screen header

| | Arabic | English |
|---|---|---|
| Title | موافقتك على استخدام بياناتك | Your consent to use your data |
| Lead | اختر ما تسمح لنا به. يمكنك تغيير اختيارك متى شئت من صفحة «الخصوصية». | Choose what you allow. You can change your choice at any time from the Privacy page. |
| Button | حفظ الاختيارات | Save choices |
| Note when matching is off | لن تصلك ترشيحات ما دامت موافقة المطابقة متوقفة. | You will not receive nominations while matching consent is off. |

## Purposes

### `cv_processing` · معالجة السيرة الذاتية

- **ar**: نقرأ سيرتك الذاتية آليًا لنستخرج منها مهاراتك وخبراتك، ونعرضها عليك لتراجعها وتعدّلها. نحجب اسمك وأرقامك وعنوانك قبل أي معالجة بالذكاء الاصطناعي، وتبقى بياناتك داخل المملكة. نحتفظ بملف السيرة {مدة}.
- **en**: We read your CV automatically to extract your skills and experience, then show them to you to review and edit. We hide your name, numbers and address before any AI processing, and your data stays in the Kingdom. We keep the CV file for {retention}.

### `matching` · المطابقة مع الوظائف

- **ar**: نقارن مهاراتك بالوظائف المتاحة ونرتّب المرشحين مع ذكر الأسباب. يراجع مختصٌّ كل قائمة قبل أن تصل إلى أي منشأة، والقرار الأخير لك في المقابلات والعروض.
- **en**: We compare your skills with open vacancies and rank candidates with reasons. A specialist reviews every list before it reaches any establishment, and the final decision on interviews and offers is yours.

### `share_with_employer` · المشاركة مع المنشأة بعد الاعتماد

- **ar**: إذا اعتمد المختص ترشيحك لوظيفة، نشارك المنشأة صاحبة الوظيفة ما تحتاج إليه فقط: اسمك ومهاراتك المطابقة وأسباب الترشيح ووسيلة التواصل. لا نشارك بياناتك مع غيرها.
- **en**: If a specialist approves your nomination for a vacancy, we share with that establishment only what it needs: your name, matching skills, the reasons for the nomination and a contact method. We share your data with no one else.
- **Merged variant** (if the legal opinion merges it into `matching`): append to `matching` — «وإذا اعتُمد ترشيحك شاركنا المنشأة ما تحتاج إليه فقط.» / "If your nomination is approved, we share only what that establishment needs."

### `notifications_sms` · الرسائل النصية

- **ar**: نرسل إليك رسائل نصية عند خطوات ترشيحك، مثل موعد مقابلة أو عرض وظيفي. لا تتضمن الرسائل تفاصيل سيرتك.
- **en**: We send you text messages about steps in your nomination, such as an interview time or a job offer. Messages contain no details from your CV.

### `notifications_email` · البريد الإلكتروني

- **ar**: نرسل إليك رسائل بريدية عند خطوات ترشيحك. لا تتضمن الرسائل تفاصيل سيرتك.
- **en**: We send you emails about steps in your nomination. Emails contain no details from your CV.

## Withdrawal (SK-12)

| | Arabic | English |
|---|---|---|
| Button | إيقاف الموافقة | Withdraw consent |
| Confirmation title | إيقاف موافقة «{purpose}»؟ | Withdraw "{purpose}" consent? |
| Confirmation body | نتوقف عن هذا الاستخدام خلال 24 ساعة، ونحذف ما بُني عليه من بيانات. الترشيحات المفتوحة تُعالج وفق سياسة الخصوصية. | We stop this use within 24 hours and delete the data built on it. Open nominations are handled according to the privacy policy. |
| Success | أُوقفت الموافقة. | Consent withdrawn. |
| Error | تعذّر حفظ التغيير. أعِد المحاولة. | We couldn't save the change. Try again. |

How open nominations are handled after withdrawal is not yet decided: requirement C7.2 leaves it to a Client decision, and no OD number covers it yet. The text points to the privacy policy, and no behaviour is built until the Client decides. The question is raised in the decision-resolution pack (`docs/decisions/pack.md`).

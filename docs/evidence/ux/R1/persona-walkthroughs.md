# R1 persona walkthroughs (simulated)

One AI reviewer took each persona card from doc 22 §6, read only the rendered screens, and pursued the goal without step-by-step instructions. Logs are condensed think-aloud notes. Each journey was walked in Arabic, then checked in English for parity. These are simulated personas, not real users (CF-12).

## J-EM-1 · Delegate registers and activates the establishment (persona: Delegate, Arabic, laptop)

- Goal: «أريد تسجيل منشأتي وبدء العمل».
- Home lists the journeys; «بدء الرحلة» on the first row opens registration. Fields are familiar (name, commercial registration number, activity, size). The hint under the CR field tells me what to enter.
- After «إرسال التسجيل», the pending screen says an administrator reviews the details, and what I can do meanwhile (draft vacancies). Clear.
- Simulated activation leads to the dashboard with four counters and «آخر تحديث قبل 7 دقائق».
- Outcome: success, no hesitation. English: same path, same outcome.

## J-EM-2 · HR officer creates, classifies and publishes a vacancy (persona: HR officer)

- Goal: «أريد نشر وظيفة محاسب».
- New vacancy form: title, city, description. «استخلاص المهارات والتصنيف» explains itself.
- Classification card: four axes with suggested/confirmed tags, and a localization note with source and date. Required and preferred skills are listed.
- Hesitation: «I want to mark VAT as required, but I can't change anything here». → **F-03**.
- «تأكيد التصنيف والمهارات», then «نشر الوظيفة» from the vacancy file.
- Outcome: success, with friction on editing. English: same.

## J-RV-1 · Specialist reviews and publishes the shortlist (persona: Platform specialist, keyboard user)

- Goal: «أراجع قائمة المحاسب اليوم».
- The queue shows due «اليوم» and a «جديد» badge. Opening it shows filters applied, the version stamp and the disclaimer.
- Candidate cards show initials and city only; reasons are typed, with a quoted evidence sentence. «I don't need the name to decide» (H-05).
- «عرض الأدلة» opens the evidence dialog; Escape closes it.
- Approve: choose a reason, then «تأكيد». Three approvals, one exclusion. Adding a pool candidate works.
- Cards are long, so finding the next undecided candidate takes scrolling. → **F-04**.
- Before the fix, publishing with two undecided candidates gave no warning. → **F-05** (fixed: the dialog now says «بقي مرشحان بلا قرار، ولن يصلا إلى المنشأة»).
- Keyboard-only run: completed (see automated-checks.md).
- Outcome: success. English: same.

## J-SK-1 · Seeker accepts the invitation and builds a profile (personas: Seeker A, Arabic only, mobile; Seeker B, bilingual)

- Goal: «وصلتني رسالة دعوة، ماذا أفعل؟».
- The invitation explains who MAKANNA is and the next steps. Before the fix there was no brand header and no way to switch language. → **F-01** (fixed). Seeker B: «the heading says send code, but I came to sign in» → **F-09**.
- OTP: six boxes, then «تحقق», an imperative on a button → **F-11** (fixed to «التحقق»). Consents: four switches, each with one line of purpose. The warning about matching shows before I touch anything. → **F-06**.
- Home: «أكمل ملفك لتدخل المطابقة» and a three-step tracker. Upload CV, then the skills review: each skill shows the sentence it came from. «I trust this because I can see where it came from» (H-08). Delete and add work.
- Seeker B looks for an «تقديم» button: there is none, and the nominations empty state explains that nominations appear after the reviewer approves (H-06).
- Mobile (Seeker A): bottom tabs are reachable by thumb. The prototype banner takes a third of the screen and the tracker wraps. → **F-07**.
- Outcome: success. English: same.

## J-EM-3 · HR officer moves an approved candidate to joining (persona: HR officer)

- Goal: «أريد مقابلة سارة».
- The candidate file shows the band, «اعتمدها المراجع», reasons with evidence and the disclaimer.
- «اقتراح مواعيد المقابلة», then after the seeker chooses, «تسجيل إجراء المقابلة», «إصدار عرض», and the joining date with «تأكيد المباشرة» or «لم يباشر».
- The stage track updates at each step.
- Outcome: success. English: same.

## J-SK-2 · Seeker follows the nomination to joining (persona: Seeker B)

- Goal: «ما حال ترشيحي؟».
- The nominations list shows the vacancy and status. The detail shows the stage track and the reasons.
- «اختيار موعد المقابلة»: three slots in Riyadh time; «تأكيد الموعد» stays disabled until I choose (error prevention).
- The offer: «قبول العرض» / «الاعتذار عن العرض», and a note that financial details are agreed directly.
- Joining: «تأكيد المباشرة», then «شكرًا لتأكيدك».
- «الانسحاب من الترشيح» is the most prominent button on the detail page. → **F-08**.
- Outcome: success. English: same.

## Not walked

- Admin (P4) and screen-reader persona: there are no admin screens in the prototype, and screen-reader announcements need the working build. Both are planned for R2.

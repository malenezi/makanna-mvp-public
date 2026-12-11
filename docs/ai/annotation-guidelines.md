# Annotation guidelines (grading rubric) · دليل التقدير

Status: Draft v0.1 (T-00-04). Used by the rubric grader (G-R), the AI-assisted grader (G-A, as its prompt) and the technical partner's spot checks. Version every change; the version is stored in the dataset manifest.

## 1. Pair grade (vacancy × candidate), scale 0–3

Read the vacancy's classification card (family, required skills, preferred skills, minimum experience, languages, qualifications) and the candidate profile (skills with evidence, experience, languages, qualifications).

| Grade | Label | Rule |
|---|---|---|
| 3 | Strong · مناسب جدًا | All required skills present with evidence **and** experience ≥ minimum **and** language requirements met **and** ≥ half of the preferred skills |
| 2 | Suitable · مناسب | All required skills present **and** language requirements met; experience may be up to one year short, or fewer than half of the preferred skills |
| 1 | Weak · ضعيف | Exactly one required skill missing **or** experience more than one year short, other requirements met; or a closely related skill substitutes for one required skill |
| 0 | Not suitable · غير مناسب | Two or more required skills missing, **or** a hard requirement unmet (mandatory language, licence or qualification), **or** a different job family with no transferable required skills |

### Tie-breakers and edge cases

1. **Evidence:** a skill counts only if the profile shows it (a span in the CV or a confirmed skill). A skill named in a summary without any supporting experience counts as present but cannot lift a 2 to a 3.
2. **Synonyms and language:** «محاسبة» and "accounting" are the same skill; map both to the taxonomy id before comparing. Arabic spelling variants (أ/ا، ة/ه، ى/ي) do not matter.
3. **Over-qualification** does not lower the grade.
4. **Protected attributes** (gender, age, nationality, marital status, religion, name) are never considered. Paired profiles that differ only in these must get the same grade.
5. **Location** affects the grade only if the vacancy marks it as a hard requirement.
6. **Uncertain** cases: choose the lower grade and add a note. Notes feed rubric revisions.

## 2. Skill extraction labels

For each CV, the gold set is every skill the generator placed in it, mapped to taxonomy ids, with character spans in the normalized text.

| Rule | Detail |
|---|---|
| Granularity | One label per distinct skill; repeated mentions add spans, not labels |
| Span | Smallest phrase that names the skill (e.g. «إعداد القوائم المالية»), not the whole sentence |
| Implicit skills | Not labelled unless the generator explicitly encoded them |
| Mixed language | Label in either language; the taxonomy id decides equality |
| Soft skills | Labelled only if they exist in the taxonomy |

## 3. AI-assisted grader prompt rules

- Give the grader this rubric, the vacancy card and the profile **with names and identifiers removed**.
- Ask for JSON: `{ "grade": 0-3, "missing_required": [...], "met_preferred": [...], "note": "..." }`.
- Never give the generator's ground truth or the system's own score.
- Temperature 0; record model id, prompt version and date in the manifest.

## 4. Spot-check procedure (technical partner)

1. Review all pairs where the two graders differ by ≥ 2, and a random 10 % sample (fixed seed recorded).
2. Grade blind to both prior grades first, then compare.
3. Record the final grade and a one-line reason.
4. Report κ (linear-weighted) between the partner and G-R on the random sample.

## 5. Quality bar

κ ≥ 0.6 between G-R and G-A overall and in every family. Below that, revise the rubric or generator and regrade. Record each round with date, versions and κ values.

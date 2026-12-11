# Privacy compliance technical pack · الحزمة التقنية للامتثال للخصوصية

Status: Draft v0.1 (T-00-08, MS-1), 10 Dec 2026. Requirement SEC-01 (PDPL: DPIA, RoPA, breach procedure) and C7.1 (per-purpose consent).

This pack is **technical input** prepared by the technical partner. It is not legal advice. Legal bases and retention periods are placeholders until the Client's DPO, the DPIA (قر-17) and the non-blocking legal opinion fix them (OD-08). The platform stores every placeholder as configuration, so final values need no code change.

| Document | Content |
|---|---|
| [ropa.md](ropa.md) | Record of processing activities: each activity with purpose, legal basis placeholder, retention placeholder, store |
| [dpia-technical-input.md](dpia-technical-input.md) | Technical description, risks and mitigations for the DPIA |
| [breach-response.md](breach-response.md) | Personal-data breach response procedure |
| [consent-texts.md](consent-texts.md) | Draft consent texts per purpose, Arabic and English (SK-01, SH-08) |

Related: [threat model](../security/threat-model.md), [data-flow and residency map](../security/data-flow-residency.md).

Regulatory reference points (verify against the texts in force at the time of the DPIA):

- PDPL and its Implementing Regulations (SDAIA), enforceable since 14 Sep 2024.
- Transfer regulations and SDAIA risk-assessment guidelines (2024–2025). MAKANNA makes no out-of-Kingdom transfer of personal data.
- SDAIA draft amendments to the Implementing Regulations (consultation 6 Oct to 5 Nov 2026; not in force at the time of writing): breach notice to SDAIA within 72 hours without a harm threshold, broader DPO and DPIA triggers (including automated decisions affecting individuals), explicit in-Kingdom storage, privacy policies in the audience's language. The pack is written to meet the stricter draft where that costs nothing.

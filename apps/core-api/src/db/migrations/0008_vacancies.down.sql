-- Reverts 0008 (drops vacancy data).
DROP TRIGGER vacancy_transition_guard ON core.vacancies;
DROP FUNCTION core.vacancy_transition_guard();
DROP TABLE core.vacancy_status_history;
DROP TABLE core.vacancy_skills;
DROP TABLE core.vacancy_classifications;
DROP TABLE core.vacancies;

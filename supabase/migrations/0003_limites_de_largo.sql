-- Límites de largo en la base de datos, no solo en la app.
-- Así nadie puede guardar textos gigantes llamando directo a Supabase
-- (eso después costaría tokens cuando el agente los lea).
-- Los límites del perfil coinciden con LIMITS en src/app/perfil/profile-fields.ts.

alter table public.profiles
  add constraint profiles_cv_text_largo check (char_length(cv_text) <= 30000),
  add constraint profiles_preferences_largo check (char_length(preferences) <= 5000),
  add constraint profiles_desired_role_largo check (char_length(desired_role) <= 200),
  add constraint profiles_salary_expectation_largo check (char_length(salary_expectation) <= 200),
  add constraint profiles_location_largo check (char_length(location) <= 200);

alter table public.job_posts
  add constraint job_posts_company_largo check (char_length(company) <= 200),
  add constraint job_posts_title_largo check (char_length(title) <= 300),
  add constraint job_posts_url_largo check (char_length(url) <= 2000),
  add constraint job_posts_description_largo check (char_length(description) <= 30000),
  add constraint job_posts_score_reason_largo check (char_length(score_reason) <= 2000),
  add constraint job_posts_application_draft_largo check (char_length(application_draft) <= 20000);

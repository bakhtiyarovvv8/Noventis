// Общие утилиты: язык, API, навигация

// Скрытые разделы (с 2026-10-23: фокус только на вузах). Код и файлы остаются.
// Чтобы вернуть раздел — убери его из списка. Ключи: тесты 'work', 'prep'; страницы 'plan', 'deadlines', 'careers', 'resources'.
// 'roadmap' (платная дорожная карта) открыта с 2026-12-18; чтобы снова скрыть — добавь в список.
const HIDDEN_SECTIONS = ['work', 'prep', 'plan', 'deadlines', 'careers', 'resources'];
const isHidden = id => HIDDEN_SECTIONS.includes(id);
// Ссылки меню на скрытые страницы прячем сразу (CSS), без мигания; сами <a> в HTML остаются
if (isHidden('roadmap')) {
  const st = document.createElement('style');
  st.textContent = 'a[href^="/roadmap"]{display:none!important}';
  document.head.appendChild(st);
}
// Тест теперь один — называем его «Тест направления» (и для старых результатов тоже)
const catTitle = k => k === 'university'
  ? tx({ ru: 'Тест направления', en: 'Field test', uz: 'Yönaliş testi' })
  : (CATEGORIES[k] ? tx(CATEGORIES[k].title) : '');
// Прямой заход на скрытую страницу — на главную
if (isHidden(location.pathname.replace(/^\/+|\.html$|\/+$/g, ''))) location.replace('/');
const UI = {
  nav_how: L('Как это работает', 'How it works'), nav_tracks: L('Треки', 'Tracks'), nav_world: L('Мир', 'World'),
  nav_login: L('Войти', 'Log in'), nav_profile: L('Кабинет', 'Dashboard'), nav_logout: L('Выйти', 'Log out'),
  start: L('Пройти тест', 'Take the test'), start_track: L('Начать', 'Start'), minutes: L('≈ 5 минут', '≈ 5 minutes'),

  hero_kicker: L('Профориентация для молодёжи Узбекистана', 'Career guidance for the youth of Uzbekistan'),
  hero_title: L('Твоё будущее<br>начинается <em>здесь</em>', 'Your future<br>starts <em>here</em>'),
  hero_sub: L('Пройди тест о своих способностях — и узнай, на какое направление поступать и в каких вузах мира его лучше учить.',
              'Take a test about your abilities — and find out which field to study and where in the world its best universities are.'),
  scroll: L('Листай вниз', 'Scroll down'),

  fly_1t: L('Мир огромен', 'The world is vast'), fly_1s: L('Тысячи вузов, сотни профессий. С чего начать?', 'Thousands of universities, hundreds of careers. Where to start?'),
  fly_2t: L('Поднимись над шумом', 'Rise above the noise'), fly_2s: L('Советы родственников, мнения друзей. Посмотри на себя сверху.', 'Advice from relatives, opinions of friends. Look at yourself from above.'),
  fly_3t: L('Лондон. Финансы. Право.', 'London. Finance. Law.'), fly_3s: L('В каждом городе мира развита своя сфера.', 'Every city in the world has its own strength.'),
  fly_4t: L('Гонконг. Бизнес. Технологии.', 'Hong Kong. Business. Tech.'), fly_4s: L('Мы покажем, где твоя сфера сильнее всего.', 'We’ll show you where your field is strongest.'),
  fly_5t: L('Твой кампус', 'Your campus'), fly_5s: L('Подберём вузы в Узбекистане и по всему миру.', 'We’ll match universities in Uzbekistan and worldwide.'),
  fly_6t: L('Твой выпускной', 'Your graduation'), fly_6s: L('Осталось сделать первый шаг.', 'All that’s left is the first step.'),

  tracks_kicker: L('Три трека', 'Three tracks'), tracks_title: L('Выбери, с чего начать', 'Choose where to begin'),
  how_kicker: L('Как это работает', 'How it works'), how_title: L('Три шага до ясности', 'Three steps to clarity'),
  how_1t: L('Расскажи о себе', 'Tell us about you'), how_1s: L('Возраст, языки, любимые предметы, навыки и мечты.', 'Age, languages, favourite subjects, skills and dreams.'),
  how_2t: L('Ответь на вопросы', 'Answer questions'), how_2s: L('Короткие вопросы о способностях — без правильных и неправильных ответов.', 'Short questions about your abilities — no right or wrong answers.'),
  how_3t: L('Выбери вуз', 'Pick a university'), how_3s: L('Направления, вузы и страны, шансы поступления и стоимость учёбы.', 'Fields, universities and countries, admission chances and cost of study.'),
  stat_fields: L('направлений', 'fields'), stat_unis: L('вузов мира', 'universities'), stat_countries: L('стран и регионов', 'countries & regions'), stat_grants: L('программ грантов', 'grant programs'),
  world_kicker: L('Где развиты сферы', 'Where fields thrive'), world_title: L('Мир как карта возможностей', 'The world as a map of opportunity'),
  city_tokyo: L('Япония', 'Japan'),
  city_london: L('Великобритания', 'United Kingdom'),
  city_chicago: L('США', 'USA'),
  city_hk: L('Гонконг', 'Hong Kong'),
  city_seoul: L('Южная Корея', 'South Korea'),
  cta_title: L('Готов узнать, кем станешь?', 'Ready to find out who you’ll become?'),
  cta_sub: L('Регистрация бесплатная. Результаты сохраняются в твоём кабинете.', 'Sign-up is free. Your results are saved in your dashboard.'),
  footer: L('Noventis (Новентис) — бесплатная профориентация и подбор вузов для школьников Узбекистана.', 'Noventis — free career guidance and university matching for school students in Uzbekistan.'),
  auth_or: L('или', 'or'), btn_apple: L('Войти через Apple', 'Sign in with Apple'), btn_google: L('Войти через Google', 'Sign in with Google'),
  err_email_taken_oauth: L('Этот email уже вошёл через {p} — нажми «Войти через {p}».', 'This email already signed in with {p} — press “Sign in with {p}”.'),
  err_no_password: L('У этого аккаунта нет пароля — войди через {p}.', 'This account has no password — sign in with {p}.'),
  err_bad_token: L('Не удалось подтвердить вход. Попробуй ещё раз.', 'Could not verify the sign-in. Try again.'),
  err_email_unverified: L('Почта в этом аккаунте не подтверждена. Войди по паролю или подтверди почту.', 'The email of this account is not verified. Sign in with a password or verify the email.'),
  err_email_required: L('Сервис не передал почту. Войди по паролю.', 'The service did not share an email. Sign in with a password.'),
  err_provider_unreachable: L('Не удалось связаться с сервисом входа. Попробуй позже или войди по паролю.', 'Could not reach the sign-in service. Try later or use a password.'),
  err_google_disabled: L('Вход через Google сейчас недоступен.', 'Google sign-in is unavailable right now.'),
  err_apple_disabled: L('Вход через Apple сейчас недоступен.', 'Apple sign-in is unavailable right now.'),
  legal_privacy: L('Политика конфиденциальности', 'Privacy Policy'), legal_delete: L('Удаление данных', 'Data deletion'), legal_terms: L('Условия использования', 'Terms of Use'),
  // Вопросы и ответы на главной (видны людям, поисковикам и ИИ-ассистентам; тот же текст — в JSON-LD FAQPage через scripts/seo.js)
  faq_kicker: L('Вопросы и ответы', 'Questions & answers'),
  faq_title: L('Коротко о Noventis', 'Noventis in short'),
  faq_q1: L('Что такое Noventis?', 'What is Noventis?'),
  faq_a1: L('Noventis — бесплатный сайт профориентации для школьников и выпускников Узбекистана. Адаптивный тест подбирает направление учёбы из 73, затем сайт показывает подходящие вузы в выбранных странах, их требования и курсы учебных центров Ташкента для подготовки.', 'Noventis is a free career guidance website for school students and graduates in Uzbekistan. An adaptive test matches you with a field of study out of 73, then the site shows suitable universities in the countries you choose, their requirements and courses at Tashkent learning centres to prepare.'),
  faq_q2: L('Сколько стоит и сколько длится тест?', 'How much does the test cost and how long does it take?'),
  faq_a2: L('Тест бесплатный и занимает около 5 минут: 13–15 вопросов, каждый следующий зависит от предыдущего ответа. Чтобы результат сохранился в кабинете, нужна регистрация.', 'The test is free and takes about 5 minutes: 13–15 questions, each depending on your previous answer. Sign up to keep the result in your dashboard.'),
  faq_q3: L('Какие вузы есть на сайте?', 'Which universities are on the site?'),
  faq_a3: L('Более 340 вузов в 30+ странах, включая Узбекистан. Для каждого — ориентиры по IELTS (и SAT, где он нужен), среднему баллу, документам, срокам и стоимости. Требования меняются, поэтому перед подачей их стоит сверить на официальном сайте вуза.', 'More than 340 universities in 30+ countries, including Uzbekistan. For each one there are guidelines on IELTS (and SAT where needed), GPA, documents, deadlines and costs. Requirements change, so check them on the university’s official website before applying.'),
  faq_q4: L('Есть ли что-то для родителей?', 'Is there anything for parents?'),
  faq_a4: L('Да. Тест для родителей «Что вы видите в ребёнке» помогает понять интересы и готовность ребёнка к учёбе вдали от дома и подсказывает страны по бюджету семьи. Результаты родителя и ребёнка можно сравнить.', 'Yes. The parents’ test “What do you see in your child” helps understand the child’s interests and readiness to study away from home, and suggests countries within the family budget. Parent and child results can be compared.'),
  faq_q5: L('Как Noventis помогает подготовиться к поступлению?', 'How does Noventis help you prepare to apply?'),
  faq_a5: L('Кнопка «С чего начать» собирает требования рекомендованных вузов в один план, а «Конвейер поступления» разбивает его на маленькие задачи. В разделе «Учебные центры» — курсы IELTS, SAT и языков в Ташкенте.', 'The “Where to start” button gathers the requirements of recommended universities into one plan, and the “Admission pipeline” breaks it into small tasks. The “Learning centres” section lists IELTS, SAT and language courses in Tashkent.'),
  faq_q6: L('На каких языках работает сайт?', 'Which languages is the site in?'),
  faq_a6: L('На русском, узбекском и английском.', 'Russian, Uzbek and English.'),

  // auth
  auth_quote: L('«Кто знает, куда идёт, — тому и ветер попутный»', '“If you know where you’re going, every wind is fair”'),
  auth_welcome: L('С возвращением', 'Welcome back'), auth_join: L('Создай аккаунт', 'Create your account'),
  auth_login_sub: L('Войди, чтобы продолжить тест и увидеть результаты.', 'Log in to continue and see your results.'),
  auth_reg_sub: L('Сохраняй результаты тестов и возвращайся к ним в любой момент.', 'Save your test results and come back anytime.'),
  tab_login: L('Вход', 'Log in'), tab_register: L('Регистрация', 'Sign up'),
  f_name: L('Имя', 'Name'), f_email: L('Email', 'Email'), f_password: L('Пароль', 'Password'),
  f_password_hint: L('Минимум 8 символов', 'At least 8 characters'),
  btn_login: L('Войти', 'Log in'), btn_register: L('Создать аккаунт', 'Create account'),
  pw_weak: L('Слабый', 'Weak'), pw_ok: L('Нормальный', 'Fair'), pw_strong: L('Надёжный', 'Strong'),
  err_name_short: L('Имя слишком короткое', 'Name is too short'), err_email_invalid: L('Неверный email', 'Invalid email'),
  err_password_short: L('Пароль — минимум 8 символов', 'Password must be at least 8 characters'),
  err_email_taken: L('Этот email уже зарегистрирован', 'This email is already registered'),
  err_bad_credentials: L('Неверный email или пароль', 'Wrong email or password'),
  err_too_many: L('Слишком много попыток. Подожди 15 минут.', 'Too many attempts. Wait 15 minutes.'),
  err_server: L('Ошибка сервера. Попробуй ещё раз.', 'Server error. Try again.'),
  wait_wake: L('Подключаемся, это займёт до минуты…', 'Connecting, this may take up to a minute…'),

  // test
  q_of: L('Вопрос', 'Question'), back: L('Назад', 'Back'), next: L('Далее', 'Next'), finish: L('Показать результат', 'Show result'),
  section_profile: L('О тебе', 'About you'), section_main: L('Способности и интересы', 'Abilities & interests'),
  section_work: L('Навыки и цели', 'Skills & goals'), section_prep: L('Твоя подготовка', 'Your preparation'),
  analyzing: L('Анализируем ответы…', 'Analysing your answers…'),
  res_kicker: L('Твой результат', 'Your result'),
  res_uni_title: L('Тебе подходят эти направления', 'These fields suit you'),
  res_work_title: L('Профессии, которые тебе подходят', 'Careers that suit you'),
  res_prep_title: L('Твой план подготовки', 'Your preparation plan'),
  match: L('совпадение', 'match'), where_strong: L('Где сфера развита', 'Where it thrives'),
  unis_world: L('Сильные вузы мира', 'Top universities worldwide'), unis_uz: L('В Узбекистане', 'In Uzbekistan'),
  your_regions: L('в выбранных странах', 'in your chosen regions'),
  grants: L('Гранты и стипендии для тебя', 'Grants & scholarships for you'),
  salary_uz: L('Узбекистан, в месяц', 'Uzbekistan, monthly'), salary_w: L('США/Европа, в год', 'USA/Europe, yearly'),
  first_steps: L('Первые шаги', 'First steps'), platforms: L('Где искать работу', 'Where to find jobs'),
  salary_note: L('Зарплаты ориентировочные (2026), зависят от опыта и компании.', 'Salaries are approximate (2026) and depend on experience and company.'),
  exams_needed: L('Экзамены и требования', 'Exams & requirements'), roadmap: L('Дорожная карта', 'Roadmap'),
  week_plan: L('Неделя подготовки', 'Your study week'), weak_tips: L('Как прокачать слабые места', 'How to fix weak spots'),
  resources: L('Бесплатные ресурсы', 'Free resources'),
  saved: L('Результат сохранён в кабинете', 'Result saved to your dashboard'),
  retake: L('Пройти заново', 'Retake'), to_profile: L('В кабинет', 'To dashboard'), other_tracks: L('Другие треки', 'Other tracks'),
  profile_note: L('Твой профиль', 'Your profile'),
  eng_warn: L('Для зарубежных вузов подтяни английский до B2+ / IELTS 6.0+', 'For universities abroad, raise your English to B2+ / IELTS 6.0+'),
  age_note_young: L('Тебе ещё рано поступать — отлично! Есть время спокойно подготовиться и попробовать олимпиады.', 'You’re still young — great! You have time to prepare calmly and try olympiads.'),

  // главная вошедшего и повторный тест
  home_title: L('Начнём<br>твой <em>путь</em>', 'Let’s start<br>your <em>journey</em>'),
  home_sub: L('Пройди тест. Каждая попытка сохраняется в кабинете — можно проходить снова и смотреть, как меняется результат.',
              'Take the test. Every attempt is saved to your dashboard — retake any time and see how your result changes.'),
  home_done: L('пройден', 'taken'), home_again: L('Пройти ещё раз', 'Take again'),
  rt_title: L('Пройти тест ещё раз?', 'Take the test again?'),
  rt_text: L('Ты уже проходил(а) этот тест. Новая попытка сохранится отдельно — прошлые результаты останутся в кабинете.', 'You’ve already taken this test. The new attempt is saved separately — your previous results stay in your dashboard.'),
  rt_count: L('Попыток', 'Attempts'), rt_yes: L('Да, пройти ещё раз', 'Yes, take it again'), rt_last: L('Открыть последний результат', 'Open my last result'),
  cancel: L('Отмена', 'Cancel'), attempt: L('Попытка', 'Attempt'),

  // profile
  hello: L('Привет', 'Hi'), member_since: L('С нами с', 'Member since'),
  my_results: L('Мои результаты', 'My results'), no_results: L('Пока нет результатов. Пройди первый тест!', 'No results yet. Take your first test!'),
  open: L('Открыть', 'Open'), delete: L('Удалить', 'Delete'), new_test: L('Новый тест', 'New test'),

  // результат: почему подходит, PDF, поделиться
  why_title: L('Почему тебе подходит — твои ответы', 'Why it fits you — your answers'),
  pdf_btn: L('Скачать PDF', 'Download PDF'), share_btn: L('Поделиться', 'Share'),
  pdf_hint: L('В окне печати выбери «Сохранить как PDF»', 'In the print dialog choose “Save as PDF”'),
  share_title: L('Мне подходит', 'My best fit'), share_cta: L('Пройди тест и узнай свой путь', 'Take the test and find your path'),
  share_saved: L('Картинка сохранена — отправь её в Telegram или Instagram', 'Image saved — send it to Telegram or Instagram'),
  report_for: L('Отчёт для', 'Report for'), report_date: L('Дата', 'Date'),

  // калькулятор шансов
  ch_title: L('Калькулятор шансов', 'Admission chances'),
  ch_lead: L('Введи свои баллы — покажем, куда ты поступишь с запасом, куда реально, а куда это мечта.', 'Enter your scores — see where you’re safe, where it’s realistic and where it’s a dream.'),
  ch_ielts: L('IELTS', 'IELTS'), ch_no_ielts: L('Ещё не сдавал(а)', 'Not taken yet'),
  ch_sat: L('SAT (если есть)', 'SAT (if any)'), ch_gpa: L('Средний балл в школе (из 5)', 'School average (out of 5)'),
  ch_olymp: L('Олимпиады', 'Olympiads'), ch_ol0: L('Нет', 'None'), ch_ol1: L('Областные', 'Regional'),
  ch_ol2: L('Республиканские', 'National'), ch_ol3: L('Международные', 'International'),
  ch_ru: L('Знаю русский (для вузов России)', 'I speak Russian (for Russian universities)'),
  ch_field: L('Направление', 'Field'), ch_countries: L('Страны', 'Countries'), ch_all: L('Все', 'All'),
  ch_safe: L('С запасом', 'Safe'), ch_match: L('Реально', 'Realistic'), ch_reach: L('Мечта', 'Dream'),
  ch_safe_d: L('Твои баллы выше обычных требований', 'Your scores are above typical requirements'),
  ch_match_d: L('Баллы на уровне требований — шансы хорошие', 'Scores match requirements — good chances'),
  ch_reach_d: L('Очень высокий конкурс или не хватает баллов', 'Very competitive or scores fall short'),
  ch_need_ielts: L('нужен IELTS', 'needs IELTS'), ch_need_sat: L('нужен SAT', 'needs SAT'), ch_need_ru: L('нужен русский', 'needs Russian'),
  ch_found: L('Foundation / 1 курс', 'Foundation / 1st year'), ch_kolleg: L('Studienkolleg', 'Studienkolleg'),
  ch_lottery: L('конкурс < 10%', 'acceptance < 10%'),
  ch_tip: L('Подними IELTS до', 'Raise your IELTS to'), ch_tip2: L('— и станет реальнее ещё', '— and this many more become realistic:'),
  ch_note: L('Оценка ориентировочная: вузы смотрят ещё эссе, рекомендации и достижения. Требования проверяй на сайте вуза. «Foundation» — после 11 классов школы Узбекистана многие вузы Великобритании, Нидерландов и Австралии просят подготовительный год или 1 курс вуза; Германия — Studienkolleg.',
    'An estimate only: universities also weigh essays, references and achievements. Check requirements on the university website. “Foundation” — after Uzbekistan’s 11-year school, many UK, Dutch and Australian universities ask for a foundation year or 1 year of university; Germany — Studienkolleg.'),

  // калькулятор стоимости
  co_title: L('Калькулятор стоимости', 'Cost calculator'),
  co_lead: L('Сколько стоит учёба и жизнь в другой стране — в долларах и сумах. И какие гранты это покроют.', 'What studying and living abroad costs — in dollars and soums. And which grants cover it.'),
  co_country: L('Страна', 'Country'), co_type: L('Вуз', 'University'), co_pub: L('Государственный', 'Public'), co_priv: L('Частный', 'Private'),
  co_field: L('Направление (необязательно)', 'Field (optional)'), co_years: L('Лет учёбы', 'Years of study'), co_style: L('Образ жизни', 'Lifestyle'),
  co_eco: L('Эконом', 'Budget'), co_mid: L('Средний', 'Average'), co_comf: L('Комфорт', 'Comfort'),
  co_tuition: L('Обучение в год', 'Tuition per year'), co_living: L('Жизнь в год', 'Living per year'),
  co_once: L('Виза, страховка, перелёты в год', 'Visa, insurance, flights per year'),
  co_year: L('Итого за год', 'Total per year'), co_total: L('За всю учёбу', 'Whole programme'),
  co_month: L('в месяц', 'per month'), co_rate: L('Курс ЦБ', 'CBU rate'),
  co_grants: L('Гранты, которые это покрывают', 'Grants that cover it'),
  co_full: L('покрывает всё: обучение и жизнь', 'covers everything: tuition and living'),
  co_tuit: L('покрывает обучение', 'covers tuition'), co_part: L('покрывает часть обучения', 'covers part of tuition'),
  co_left: L('останется платить в год', 'left to pay per year'), co_no_grants: L('Крупных грантов для этой страны нет — смотри стипендии самих вузов.', 'No major grants for this country — check university scholarships.'),
  co_note: L('Цифры ориентировочные (2026) и зависят от города и вуза. Частичные скидки считаем как 50% обучения.', 'Figures are approximate (2026) and depend on the city and university. Partial discounts are counted as 50% of tuition.'),
  sum: L('сум', 'UZS'),

  // календарь: только события, добавленные пользователем
  dl_title: L('Календарь дедлайнов', 'Deadline calendar'),
  dl_lead: L('Здесь только то, что ты добавил(а) сам(а): даты из плана по неделям и свои события. Скачай их в календарь телефона — придут напоминания.', 'Only what you added yourself: dates from your weekly plan and your own events. Download them to your phone calendar to get reminders.'),
  dl_days: L('дн.', 'days'), dl_today: L('сегодня', 'today'), dl_ics: L('В календарь', 'To calendar'),
  dl_ics_all: L('Скачать мой календарь (.ics)', 'Download my calendar (.ics)'),
  dl_ics_hint: L('Открой файл на телефоне — события появятся в календаре, напоминания придут за 30, 7 и 1 день.', 'Open the file on your phone — events appear in your calendar with reminders 30, 7 and 1 day before.'),
  dl_none_mine: L('Календарь пока пуст. Составь план по неделям и добавь его даты — или добавь своё событие ниже.', 'Your calendar is empty. Build a weekly plan and add its dates — or add your own event below.'),
  dl_soon: L('Мои ближайшие события', 'My upcoming events'), dl_open: L('Весь календарь →', 'Full calendar →'),
  dl_note: L('Сроки из списка — ориентир по прошлым годам. Точную дату всегда проверяй на официальном сайте.', 'Deadlines from the list are based on previous years. Always check the exact date on the official website.'),

  // личный план по неделям
  pl_title: L('Мой план по неделям', 'My weekly plan'),
  pl_lead: L('Выбери вуз, направление и дедлайн — сайт сам разложит подготовку по неделям. Потом поправь план под себя и добавь даты в календарь.', 'Pick a university, field and deadline — we’ll spread your prep over the weeks. Then adjust the plan and add its dates to your calendar.'),
  pl_left: L('До подачи осталось', 'Until applications'), pl_weeks: L('нед.', 'wk'),
  pl_week: L('Неделя', 'Week'), pl_now: L('эта неделя', 'this week'), pl_done: L('выполнено', 'done'),
  pl_show_all: L('Показать все недели', 'Show all weeks'), pl_hide: L('Только ближайшие', 'Upcoming only'),
  pl_open: L('План по неделям', 'Weekly plan'),

  // бесплатные ресурсы
  rs_title: L('Бесплатные ресурсы', 'Free resources'),
  rs_lead: L('Проверенные бесплатные курсы и сайты для подготовки к экзаменам и по каждой сфере.', 'Hand-picked free courses and websites for exam prep and every field.'),
  rs_exams: L('Экзамены', 'Exams'), rs_areas: L('Сферы', 'Fields'), rs_all: L('Для всех', 'For everyone'),
  rs_count: L('ресурсов', 'resources'), rs_field: L('Ресурсы по сфере →', 'Resources for this field →'),

  // профессии: день из жизни и сравнение
  cr_title: L('Профессии', 'Careers'),
  cr_lead: L('43 направления: как проходит рабочий день, сколько платят, сколько учиться и что сложного. Сравни любые две.', '43 fields: what a workday looks like, pay, years of study and the hard parts. Compare any two.'),
  cr_search: L('Найти профессию', 'Find a career'), cr_day: L('День из жизни', 'A day in the life'),
  cr_years: L('Учёба до первой работы', 'Study before first job'), cr_years_u: L('лет', 'years'),
  cr_pros: L('Плюсы', 'Pros'), cr_cons: L('Минусы', 'Cons'), cr_path: L('Путь в профессию', 'How to get in'),
  cr_subj: L('Главные предметы', 'Key subjects'), cr_jobs: L('Профессии и зарплаты', 'Jobs and salaries'),
  cr_cmp: L('Сравнить', 'Compare'), cr_cmp_go: L('Сравнить выбранные', 'Compare selected'),
  cr_pick2: L('Отметь две профессии, чтобы сравнить их бок о бок.', 'Tick two careers to compare them side by side.'),
  cr_back: L('← Все профессии', '← All careers'), cr_more: L('Подробнее →', 'Details →'),
  cr_unis: L('Сильные вузы', 'Top universities'), cr_links: L('Дальше', 'Next steps'),

  // навигация внутренних страниц и хаб инструментов
  nav_tools: L('Инструменты', 'Tools'), nav_unis: L('Вузы мира', 'World universities'), nav_start: L('Вузы для меня', 'My universities'),
  nav_parents: L('Для родителей', 'For parents'), nav_centers: L('Учебные центры', 'Learning centres'),
  nav_compare: L('Сравнение', 'Compare'), nav_grades: L('Оценки', 'Grades'), nav_roadmap: { ru: 'Pro', en: 'Pro', uz: 'Pro' },
  tools_title: L('Инструменты', 'Tools'),
  tools_lead: L('Всё, что помогает выбрать путь и поступить: от каталога вузов до калькуляторов шансов и стоимости.', 'Everything that helps you choose a path and get in: from the university catalogue to chances and cost calculators.'),

  // каталог вузов
  cat_title: L('Все вузы мира', 'All universities in the world'),
  cat_lead: L('Сверху — топ-вузы с ценами и сильными направлениями: выбери страну, бюджет и направление. Ниже — все 10 000+ вузов из 200 стран.', 'Top universities with prices and strong fields on top: pick a country, budget and field. Below — all 10,000+ universities in 200 countries.'),
  cat_all_title: L('Все вузы мира', 'All universities in the world'),
  cat_budget_note: L('бюджет — по средней цене государственного вуза в стране', 'budget uses the average public university price in the country'),
  cat_field_note: L('направления известны только у вузов из топа выше', 'fields are known only for the top universities above'),
  cat_search: L('Название вуза', 'University name'), cat_all: L('Все страны', 'All countries'),
  cat_found: L('Найдено', 'Found'), cat_more: L('Показать ещё', 'Show more'),
  cat_site: L('Сайт', 'Website'), cat_google: L('Найти в Google', 'Search Google'),
  cat_empty: L('Ничего не нашлось. Попробуй написать название по-английски.', 'Nothing found. Try the English name.'),
  cat_source: L('Источник: открытый список Hipo university-domains-list (MIT) + вузы Узбекистана от Noventis.', 'Source: open Hipo university-domains-list (MIT) + Uzbek universities added by Noventis.'),
  cat_all_link: L('Все вузы мира →', 'All universities →'),

  // избранное
  fav_title: L('Избранные вузы', 'Saved universities'),
  fav_empty: L('Пока пусто. Нажми ♡ у вуза в списке ниже, в результате теста или в «Вузах мира».', 'Nothing yet. Tap ♡ next to a university below, in your test results or in “World universities”.'),
  fav_lead: L('Твои вузы — с ценой и переходом в калькуляторы. Ниже — подбор новых вузов по стране, бюджету и направлению.', 'Your universities — with prices and links to the calculators. Below — find new ones by country, budget and field.'),
  fav_find: L('Подобрать вузы', 'Find universities'), fav_count: L('Вузов в избранном', 'Saved universities'),
  fav_added: L('Добавлено в избранное', 'Saved'), fav_removed: L('Убрано из избранного', 'Removed'),
  fav_login: L('Войди, чтобы сохранять вузы', 'Log in to save universities'),
  fav_limit: L('В избранном уже 300 вузов — убери лишние', 'You already have 300 saved — remove some first'),
  fav_add: L('В избранное', 'Save'), fav_del: L('Убрать из избранного', 'Remove'),
};

let LANG = (() => { try { return localStorage.getItem('kj_lang') || 'ru'; } catch { return 'ru'; } })();
// Узбекский берём из самой строки (uz) или из словаря uz.js по русскому тексту; нет перевода — показываем русский
const tx = v => {
  if (!v || typeof v !== 'object') return v ?? '';
  if (LANG === 'uz') return v.uz || (typeof UZ !== 'undefined' && UZ[v.ru]) || v.ru;
  return v[LANG] ?? v.ru;
};
// Формат дат и чисел для текущего языка
const locale = () => ({ ru: 'ru-RU', en: 'en-GB', uz: 'uz-Latn-UZ' })[LANG] || 'ru-RU';
const t = key => tx(UI[key]) || key;

function applyI18n(root = document) {
  document.documentElement.lang = LANG;
  root.querySelectorAll('[data-i18n]').forEach(el => { el.innerHTML = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-ph]').forEach(el => { el.placeholder = t(el.dataset.i18nPh); });
  document.querySelectorAll('.lang-toggle button').forEach(b => b.classList.toggle('on', b.dataset.lang === LANG));
}

function setLang(l) {
  LANG = l;
  try { localStorage.setItem('kj_lang', l); } catch {}
  applyI18n();
  document.dispatchEvent(new CustomEvent('langchange'));
}

async function api(path, opts = {}) {
  const res = await fetch(path, {
    method: opts.method || 'GET',
    // любой запрос не GET несёт Content-Type: application/json (сервер другого не принимает); без тела — пустой объект
    headers: (opts.method || 'GET') !== 'GET' || opts.body ? { 'Content-Type': 'application/json' } : {},
    body: opts.body ? JSON.stringify(opts.body) : (opts.method || 'GET') !== 'GET' ? '{}' : undefined,
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

let ME = null;
let ME_ADMIN = false; // сервер сказал is_admin (роль по ADMIN_EMAILS); только для показа пункта «Админка», доступ проверяет сервер
let ME_INFO = { providers: [], has_password: true };   // способы входа вошедшего (для кабинета)
let ME_OK = false;  // true — сервер ответил надёжно (200), и «гость» значит именно гость
let VISIT_DONE = false;   // визит за эту загрузку уже ушёл (через /api/me или маяком)
const isAdminPage = () => /^\/(admin|center)(\.html)?\/?$/.test(location.pathname);
let ME_P = null;    // промис последней загрузки /api/me (чтобы дождаться его, а не гадать)
function loadMe() {
  // первый вызов за загрузку страницы несёт данные визита (сервер сам запишет); повторные — без них
  let qs = '';
  if (!VISIT_DONE && !isAdminPage()) {
    VISIT_DONE = true;
    try {
      qs = '?vp=' + encodeURIComponent(location.pathname) + '&vid=' + encodeURIComponent(visitorId())
        + '&vr=' + encodeURIComponent(visitSource()) + '&vl=' + encodeURIComponent(LANG);
    } catch { qs = ''; }
  }
  ME_P = api('/api/me' + qs).then(r => {
    if (qs && !r.ok) visitRetry();   // /api/me не ответил — визит уйдёт маяком
    ME = r.data.user || null;
    ME_ADMIN = !!(ME && r.data.is_admin === true);
    ME_INFO = { providers: Array.isArray(r.data.providers) ? r.data.providers : [], has_password: r.data.has_password !== false };
    ME_OK = r.ok;
    renderNavAuth();
    return ME;
  });
  ME_P.catch(() => { if (qs) visitRetry(); });
  return ME_P;
}
// ждём, пока станет известно, кто пользователь (не запускает второй запрос)
const whenMe = () => (ME_P || loadMe()).catch(() => null);

// подсказка для главной: «пользователь вошёл» (см. main.js). Возвращает true, если запись удалась.
function setHomeHint(on) {
  try {
    if (on) localStorage.setItem('kj_home_user', '1'); else localStorage.removeItem('kj_home_user');
    return (localStorage.getItem('kj_home_user') === '1') === !!on;
  } catch { return false; }
}

function renderNavAuth() {
  const box = document.querySelector('.nav-auth');
  if (!box) return;
  if (ME) {
    const adm = ME_ADMIN ? `<a class="btn btn-ghost nav-admin" href="/admin">${tx({ ru: 'Админка', en: 'Admin', uz: 'Admin' })}</a>` : '';
    box.innerHTML = adm + `<a class="btn btn-ghost" href="/profile"><span class="avatar">${escapeHtml(ME.name[0] || '?').toUpperCase()}</span><span data-i18n="nav_profile">${t('nav_profile')}</span></a>`;
  } else {
    box.innerHTML = `<a class="btn btn-ghost" href="/auth" data-i18n="nav_login">${t('nav_login')}</a>`;
  }
  document.dispatchEvent(new CustomEvent('authchange'));   // меню ☰ обновляет пункт «Войти / Кабинет»
}

async function logout() {
  setHomeHint(false);
  try { await api('/api/logout', { method: 'POST' }); } catch {}
  location.href = '/';
}

// Для поиска: старое и новое узбекское написание совпадают (Toshkent = Toşkent, oʻ = ö), регистр и диакритика не важны
function searchFold(s) {
  return String(s).normalize('NFC').toLowerCase()
    .replace(/ş/g, 'sh').replace(/ç/g, 'ch').replace(/[ʻʼ'‘’`]/g, '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '');
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Окно с вопросом. buttons: [{ v, label, gold }] → промис со значением v нажатой кнопки (null — закрыли)
function ask(title, html, buttons) {
  return new Promise(resolve => {
    const back = document.createElement('div');
    back.className = 'modal-back';
    back.innerHTML = `<div class="modal" role="dialog" aria-modal="true"><h3>${title}</h3>${html ? `<div class="modal-body"><p>${html}</p></div>` : ''}
      <div class="row">${buttons.map((b, i) => `<button type="button" class="btn ${b.gold ? 'btn-gold' : 'btn-ghost'}" data-i="${i}">${b.label}</button>`).join('')}</div></div>`;
    const close = v => { back.remove(); removeEventListener('keydown', onKey); resolve(v); };
    const onKey = e => { if (e.key === 'Escape') close(null); };
    back.addEventListener('click', e => {
      if (e.target === back) return close(null);
      const b = e.target.closest('[data-i]');
      if (b) close(buttons[b.dataset.i].v);
    });
    addEventListener('keydown', onKey);
    document.body.appendChild(back);
    back.querySelector('.btn-gold, .btn').focus();
  });
}

function toast(msg) {
  let el = document.querySelector('.toast');
  if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.appendChild(el); }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), 2800);
}

// Название страны по коду ISO (UZ → Узбекистан) или подпись региона из REGIONS (us → США / Канада)
function placeName(code) {
  if (LANG === 'uz' && typeof UZ_REGIONS !== 'undefined' && UZ_REGIONS[code]) return UZ_REGIONS[code];
  if (/^[A-Z]{2}$/.test(code)) {
    try { return new Intl.DisplayNames([LANG], { type: 'region' }).of(code); } catch { return code; }
  }
  return typeof REGIONS !== 'undefined' && REGIONS[code] ? tx(REGIONS[code]) : code;
}

// Название вуза для показа: вузы, записанные по-русски, на узбекском берём из словаря
const nm = n => (LANG === 'uz' && typeof UZ !== 'undefined' && UZ[n]) || n;

// ---------- избранные вузы ----------
// Ключ вуза — название + место (код страны или региона). Список грузится один раз на страницу.
const favKey = (name, place) => place + '|' + name;
let FAVS = null;
async function loadFavs() {
  if (FAVS) return FAVS;
  const r = ME ? await api('/api/favorites') : { ok: false };
  FAVS = new Map((r.ok ? r.data.favorites : []).map(f => [favKey(f.name, f.place), f]));
  return FAVS;
}
// Вход и избранное грузим в фоне: страница рисуется сразу, потом сердечки и nav-auth обновляются.
// after(ME) вызывается, когда всё загрузилось (даже если сервер не ответил — тогда ME = null).
function loadAuthBg(after) {
  return loadMe().then(() => loadFavs()).catch(() => {}).then(() => {
    paintHearts();
    if (after) { try { Promise.resolve(after(ME)).catch(e => console.error(e)); } catch (e) { console.error(e); } }
    return ME;
  });
}
const heart = (name, place, web = '') => {
  const on = FAVS && FAVS.has(favKey(name, place));
  return `<button class="heart ${on ? 'on' : ''}" type="button" data-name="${escapeHtml(name)}" data-place="${escapeHtml(place)}" data-web="${escapeHtml(web)}"
    aria-label="${t(on ? 'fav_del' : 'fav_add')}" title="${t(on ? 'fav_del' : 'fav_add')}">${on ? '♥' : '♡'}</button>`;
};
// все сердечки на странице обновляются одинаково
function paintHearts() {
  document.querySelectorAll('.heart').forEach(b => {
    const on = FAVS && FAVS.has(favKey(b.dataset.name, b.dataset.place));
    b.classList.toggle('on', !!on);
    b.textContent = on ? '♥' : '♡';
    b.title = t(on ? 'fav_del' : 'fav_add');
    b.setAttribute('aria-label', b.title);
  });
}
document.addEventListener('click', async e => {
  const b = e.target.closest('.heart');
  if (!b) return;
  e.preventDefault();
  if (!ME) { toast(t('fav_login')); setTimeout(() => location.href = '/auth?next=' + encodeURIComponent(location.pathname + location.search), 900); return; }
  await loadFavs();
  const { name, place, web } = b.dataset, key = favKey(name, place);
  const had = FAVS.has(key);
  const r = await api('/api/favorites', { method: had ? 'DELETE' : 'POST', body: { name, place, web } });
  if (!r.ok) return toast(t({ too_many: 'err_too_many', fav_limit: 'fav_limit' }[r.data.error] || 'err_server'));
  if (had) FAVS.delete(key); else FAVS.set(key, { name, place, web });
  paintHearts();
  toast(t(had ? 'fav_removed' : 'fav_added'));
  document.dispatchEvent(new CustomEvent('favchange'));
});

document.addEventListener('langchange', () => { if (ME) renderNavAuth(); });

// Счётчик посещений: один раз на загрузку страницы, в фоне, ответ не ждём. Без cookie, id посетителя — случайный (kj_vid).
let VID_MEM = '';
function visitorId() {
  const gen = () => {
    const a = new Uint8Array(12);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(a);
    else a.forEach((_, i) => { a[i] = Math.random() * 256; });
    return Array.from(a, b => b.toString(16).padStart(2, '0')).join('');   // hex: без перекоса
  };
  try {
    let v = localStorage.getItem('kj_vid');
    if (!v || !/^[A-Za-z0-9_-]{6,40}$/.test(v)) { v = gen(); localStorage.setItem('kj_vid', v); }
    return v;
  } catch { return VID_MEM || (VID_MEM = gen()); }
}
// откуда пришёл: метка в ссылке (?from=ig, ?from=chatgpt, utm_source=chatgpt.com) важнее реферера — приложения его часто не передают
const VISIT_FROM = { ig: 'https://instagram.com/', chatgpt: 'https://chatgpt.com/', 'chatgpt.com': 'https://chatgpt.com/' };
function visitSource() {
  const q = new URLSearchParams(location.search), k = q.get('from') || q.get('utm_source') || '';
  return Object.prototype.hasOwnProperty.call(VISIT_FROM, k) ? VISIT_FROM[k] : document.referrer || '';
}
function sendVisit() {
  if (VISIT_DONE || isAdminPage()) return;   // уже ушёл вместе с /api/me; свои заходы в админку не пишем
  VISIT_DONE = true;
  try {
    const body = JSON.stringify({ path: location.pathname, vid: visitorId(), ref: visitSource(), lang: LANG });
    if (!(navigator.sendBeacon && navigator.sendBeacon('/api/visit', body))) {
      fetch('/api/visit', { method: 'POST', body, headers: { 'Content-Type': 'text/plain' }, keepalive: true, credentials: 'same-origin' }).catch(() => {});
    }
  } catch {}
}
// визит через /api/me не прошёл: снять флаг и отправить маяком (сразу, если load уже был, иначе — по load)
function visitRetry() {
  VISIT_DONE = false;
  if (document.readyState === 'complete') setTimeout(sendVisit, 0);
}
// после отрисовки (не блокируем страницу); из bfcache (pageshow persisted) повторно не шлём
if (document.readyState === 'complete') setTimeout(sendVisit, 0); else addEventListener('load', () => setTimeout(sendVisit, 0), { once: true });

// ---------- Pro: платный пакет (страница /roadmap). Один список — для главной, результатов тестов и страницы оплаты ----------
// Цена здесь — для показа; настоящую к оплате отдаёт сервер (ROADMAP_PRICE_USD, ROADMAP_PRICE_UZS). Меняешь там — поменяй и здесь.
const PRO_PRICE = { uzs: 60000, usd: 4.99 };   // главная цена — в сумах (их списывает Click), доллары — справочно
const proSum = uzs => Number(uzs).toLocaleString('ru-RU') + ' ' + t('sum');
const proItems = () => [
  { ru: 'Личная дорожная карта поступления — для выбранных стран', en: 'A personal admission roadmap for the countries you choose', uz: 'Tanlangan davlatlar uçun şaxsiy qabul yöl xaritasi' },
  { ru: 'Требования по каждой стране: что уже есть, чего не хватает и что уточнить', en: 'Requirements per country: what you have, what is missing and what to check', uz: 'Har bir davlat talablari: nima bor, nima yetişmaydi va nimani aniqlaş kerak' },
  { ru: 'Гранты: на какие можно подать, что проверить и ближайшие сроки', en: 'Grants: which ones you may apply for, what to check and the nearest deadlines', uz: 'Grantlar: qaysilariga topşiriş mumkin, nimani tekşiriş kerak va yaqin muddatlar' },
  { ru: 'Что подтянуть: от текущего уровня до нужного, часы и недели', en: 'What to improve: from your current level to the required one, hours and weeks', uz: 'Nimani yaxşilaş: hozirgi darajadan kerakligigaça, soat va haftalar' },
  { ru: 'Этапы по неделям с датами и задачами, которые можно отмечать', en: 'Week-by-week stages with dates and tasks to tick off', uz: 'Sana va belgilanadigan vazifalar bilan haftalik bosqiçlar' },
  { ru: 'Виза: документы, сроки, подтверждение средств', en: 'Visa: documents, timing, proof of funds', uz: 'Viza: hujjatlar, muddatlar, mablağ tasdiği' },
].map(x => tx(x));
function proHtml() {
  if (isHidden('roadmap')) return '';
  const T = (ru, en, uz) => tx({ ru, en, uz });
  return `<section class="pro-box" aria-label="Noventis Pro">
    <span class="kicker">Noventis Pro</span>
    <h2>${T('Перейти на Pro', 'Go Pro', 'Pro ga ötiş')}</h2>
    <p class="pro-lead">${T('Что входит в пакет Pro:', 'What the Pro package includes:', 'Pro paketiga nimalar kiradi:')}</p>
    <ul>${proItems().map(x => `<li>${escapeHtml(x)}</li>`).join('')}</ul>
    <a class="btn btn-gold btn-lg" href="/roadmap"><span>${T('Перейти на Pro', 'Go Pro', 'Pro ga ötiş')}</span><span class="arrow">→</span></a>
    <p class="pro-price"><b>${proSum(PRO_PRICE.uzs)}</b><span>≈ $${PRO_PRICE.usd} · ${T('разовая оплата, одна карта, не подписка', 'one-time payment, one roadmap, not a subscription', 'bir martalik tölov, bitta xarita, obuna emas')}</span></p>
  </section>`;
}

// ---------- меню для телефона и планшета (≤1000px верхнее меню скрыто) ----------
// Кнопка ☰ в шапке открывает лист со всеми разделами. Пункты — один список для всех страниц (скрытые разделы не показываем).
const NAV_ITEMS = [
  ['/test', () => tx({ ru: 'Пройти тест', en: 'Take the test', uz: 'Testdan ötiş' })],
  ['/tools', () => t('nav_tools')], ['/catalog', () => t('nav_unis')], ['/start', () => t('nav_start')],
  ['/parent', () => t('nav_parents')], ['/centers', () => t('nav_centers')],
  ['/path', () => tx({ ru: 'Конвейер поступления', en: 'Admission pipeline', uz: 'Qabul konveyeri' })],
  ['/compare', () => t('nav_compare')], ['/grades', () => t('nav_grades')], ['/roadmap', () => t('nav_roadmap')],
];
function mountBurger() {
  const right = document.querySelector('.nav .nav-right');
  if (!right || document.querySelector('.nav-burger')) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'nav-burger';
  btn.setAttribute('aria-expanded', 'false');
  btn.setAttribute('aria-controls', 'nav-sheet');
  btn.innerHTML = '<span></span><span></span><span></span>';
  right.appendChild(btn);
  const sheet = document.createElement('div');
  sheet.className = 'nav-sheet';
  sheet.id = 'nav-sheet';
  sheet.hidden = true;
  document.body.appendChild(sheet);
  const here = location.pathname.replace(/\.html$|\/+$/g, '') || '/';
  const paint = () => {
    btn.setAttribute('aria-label', tx({ ru: 'Меню', en: 'Menu', uz: 'Menyu' }));
    sheet.innerHTML = `<nav>${NAV_ITEMS.filter(([h]) => !isHidden(h.slice(1))).map(([h, n]) =>
      `<a href="${h}"${here === h ? ' aria-current="page"' : ''}>${escapeHtml(n())}</a>`).join('')}
      <a class="nav-sheet-acc" href="${ME ? '/profile' : '/auth'}">${escapeHtml(ME ? t('nav_profile') : t('nav_login'))}</a></nav>`;
  };
  const open = on => {
    sheet.hidden = !on;
    btn.setAttribute('aria-expanded', String(on));
    document.documentElement.classList.toggle('sheet-open', on);
  };
  paint();
  btn.addEventListener('click', () => open(sheet.hidden));
  sheet.addEventListener('click', e => { if (e.target === sheet || e.target.closest('a')) open(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !sheet.hidden) { open(false); btn.focus(); } });
  addEventListener('resize', () => { if (innerWidth > 1000 && !sheet.hidden) open(false); }, { passive: true });
  document.addEventListener('langchange', paint);
  document.addEventListener('authchange', paint);
}

// Ссылки на политику и удаление данных внизу каждой страницы. У главной свой footer (там ссылки уже есть) — второй не добавляем.
function mountLegalFooter() {
  if (document.querySelector('footer') || document.querySelector('.auth') || isAdminPage()) return;
  const f = document.createElement('footer');
  f.className = 'legal-foot';
  f.innerHTML = '<div class="container"><span class="legal-links"><a href="/privacy" data-i18n="legal_privacy"></a><a href="/terms" data-i18n="legal_terms"></a><a href="/delete-data" data-i18n="legal_delete"></a></span></div>';
  document.body.appendChild(f);
}

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.lang-toggle button').forEach(b => b.addEventListener('click', () => setLang(b.dataset.lang)));
  mountLegalFooter();
  applyI18n();
  mountBurger();
  const nav = document.querySelector('.nav');
  if (nav) {
    const onScroll = () => nav.classList.toggle('scrolled', scrollY > 30);
    addEventListener('scroll', onScroll, { passive: true }); onScroll();
  }
});

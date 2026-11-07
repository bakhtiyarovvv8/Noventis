'use strict';
// Данные для платной «Дорожной карты студента». Лежат на сервере (lib/), а не в public/.
// Тексты для показа — {ru, en, uz}. check:true = «уточнить на официальном сайте», не выдумывать.
// Откуда взято:
//  - страны, названия, сроки подачи, документы, правила по языкам — из public/js/start-data.js (START_RULES) и deadlines-data.js (скопировано и сведено);
//  - расходы на жизнь/обучение — диапазоны из public/js/abroad.js (COUNTRIES), средний балл и SAT — по unis-data.js;
//  - гранты, виза, подготовка — сверено поиском 2026-11-07 (официальные сайты в src; где нашлись только пересказы — check:true).
//  - verified:true ставится только для полей, подтверждённых официальным источником (см. v у грантов и verifiedFields у виз); всё остальное — «уточнить».
const T = (ru, en, uz) => ({ ru, en, uz });

// IELTS -> TOEFL iBT (тот же ориентир, что в start-data.js)
const TOEFL_OF = { 5.5: 46, 6: 60, 6.5: 79, 7: 94, 7.5: 102, 8: 110 };

const NAMES = {
  US: T('США', 'USA', 'AQSH'), CA: T('Канада', 'Canada', 'Kanada'), GB: T('Великобритания', 'United Kingdom', 'Buyuk Britaniya'),
  IE: T('Ирландия', 'Ireland', 'Irlandiya'), DE: T('Германия', 'Germany', 'Germaniya'), AT: T('Австрия', 'Austria', 'Avstriya'),
  CH: T('Швейцария', 'Switzerland', 'Shveytsariya'), NL: T('Нидерланды', 'Netherlands', 'Niderlandiya'), BE: T('Бельгия', 'Belgium', 'Belgiya'),
  SE: T('Швеция', 'Sweden', 'Shvetsiya'), FI: T('Финляндия', 'Finland', 'Finlyandiya'), FR: T('Франция', 'France', 'Fransiya'),
  IT: T('Италия', 'Italy', 'Italiya'), ES: T('Испания', 'Spain', 'Ispaniya'), HU: T('Венгрия', 'Hungary', 'Vengriya'),
  PL: T('Польша', 'Poland', 'Polsha'), CZ: T('Чехия', 'Czechia', 'Chexiya'), KR: T('Южная Корея', 'South Korea', 'Janubiy Koreya'),
  JP: T('Япония', 'Japan', 'Yaponiya'), CN: T('Китай', 'China', 'Xitoy'), HK: T('Гонконг', 'Hong Kong', 'Gonkong'),
  SG: T('Сингапур', 'Singapore', 'Singapur'), MY: T('Малайзия', 'Malaysia', 'Malayziya'), TR: T('Турция', 'Türkiye', 'Turkiya'),
  AE: T('ОАЭ', 'UAE', 'BAA'), QA: T('Катар', 'Qatar', 'Qatar'), SA: T('Саудовская Аравия', 'Saudi Arabia', 'Saudiya Arabistoni'),
  AU: T('Австралия', 'Australia', 'Avstraliya'), NZ: T('Новая Зеландия', 'New Zealand', 'Yangi Zelandiya'),
  RU: T('Россия', 'Russia', 'Rossiya'), KZ: T('Казахстан', 'Kazakhstan', 'Qozogʻiston'), UZ: T('Узбекистан', 'Uzbekistan', 'Oʻzbekiston'),
};

// ---------- документы ----------
const DOCS = {
  cert: T('Аттестат о среднем образовании с оценками', 'Secondary school certificate with grades', 'Oʻrta taʼlim attestati (baholar bilan)'),
  diploma: T('Диплом бакалавра с приложением (оценки)', 'Bachelor diploma with transcript', 'Bakalavr diplomi va ilova (baholar)'),
  translation: T('Нотариальный перевод документов об образовании', 'Notarised translation of education documents', 'Taʼlim hujjatlarining notarial tarjimasi'),
  apostille: T('Апостиль на документах об образовании (Минюст Узбекистана)', 'Apostille on education documents (Uzbek Ministry of Justice)', 'Taʼlim hujjatlariga apostil (Oʻzbekiston Adliya vazirligi)'),
  passport: T('Загранпаспорт (срок действия не менее 1,5 лет)', 'Passport (valid at least 1.5 years)', 'Xorijiy pasport (kamida 1,5 yil amal qiladi)'),
  essay: T('Мотивационное письмо / эссе', 'Motivation letter / essay', 'Motivatsion xat / esse'),
  recs: T('Рекомендательные письма (2 шт.)', 'Recommendation letters (2)', 'Tavsiya xatlari (2 ta)'),
  cv: T('Резюме (CV)', 'CV / résumé', 'Rezyume (CV)'),
  portfolio: T('Портфолио работ', 'Portfolio of work', 'Ishlar portfolyosi'),
  finance: T('Подтверждение финансов (выписка со счёта, спонсор)', 'Proof of funds (bank statement, sponsor)', 'Moliyaviy taʼminot tasdigʻi (bank hisobi, homiy)'),
  medical: T('Медицинская справка', 'Medical certificate', 'Tibbiy maʼlumotnoma'),
  langcert: T('Сертификат по языку (IELTS / TOEFL / Duolingo)', 'Language certificate (IELTS / TOEFL / Duolingo)', 'Til sertifikati (IELTS / TOEFL / Duolingo)'),
  workref: T('Справка с места работы / рекомендация работодателя', 'Employer reference / work certificate', 'Ish joyidan maʼlumotnoma / ish beruvchi tavsiyasi'),
};

// ---------- признание аттестата 11 лет (только для бакалавриата) ----------
const ROUTES = {
  direct: T('Аттестат 11 классов обычно принимают напрямую — подтвердить у вуза', 'The 11-year certificate is usually accepted directly — confirm with the university', '11 yillik attestat odatda toʻgʻridan-toʻgʻri qabul qilinadi — oliygohdan tasdiqlang'),
  foundation: T('Часто нужен Foundation (1 год) или 1-й курс вуза; это общий ориентир, не проверенный по официальному сайту — уточнить у вуза', 'Often a Foundation year (1 year) or a first university year is required; this is a general guideline not confirmed on an official site — check with the university', 'Koʻpincha Foundation (1 yil) yoki oliygohda 1-kurs kerak; bu umumiy mezon, rasmiy saytda tasdiqlanmagan — oliygohdan aniqlang'),
  studienkolleg: T('С аттестатом 11 классов обычно нужен Studienkolleg (подготовительный год) или 1 год вуза в Узбекистане (DAAD; решение — по базе anabin); немецкий при подаче в Studienkolleg — минимум B1, часто B2 (Бавария B1+/B2, Гейдельберг B2/C1; studienkollegs.de)', 'With the 11-year certificate you usually need a Studienkolleg (preparatory year) or 1 year at a university in Uzbekistan (DAAD; decided via the anabin database); German when applying to a Studienkolleg — at least B1, often B2 (Bavaria B1+/B2, Heidelberg B2/C1; studienkollegs.de)', '11 yillik attestat bilan odatda Studienkolleg (tayyorlov yili) yoki Oʻzbekiston oliygohida 1 yil kerak (DAAD; qaror anabin bazasi boʻyicha); Studienkollegga topshirishda nemis tili — kamida B1, koʻpincha B2 (Bavariya B1+/B2, Geydelberg B2/C1; studienkollegs.de)'),
  year1: T('Часто просят 1 год обучения в вузе Узбекистана или подготовительную программу', 'Often a year at a university in Uzbekistan or a preparatory programme is requested', 'Koʻpincha Oʻzbekiston oliygohida 1 yil yoki tayyorlov dasturi talab qilinadi'),
  check: T('Признание аттестата 11 лет — уточнить у вуза и в базе ENIC-NARIC', 'Recognition of the 11-year certificate — check with the university and the ENIC-NARIC database', '11 yillik attestatni tan olish — oliygoh va ENIC-NARIC bazasida aniqlang'),
};

// ---------- местный язык (путь «без английского» или обязательный) ----------
// key — ключ курса/подготовки; need — уровень, req — обязателен ли для бакалавриата/магистратуры без англоязычной программы
const LOCAL = {
  DE: { key: 'german', lang: T('Немецкий', 'German', 'Nemis tili'), need: { bachelor: 'B2', master: 'C1' }, req: { bachelor: true, master: false }, exam: 'TestDaF / DSH / Goethe',
    t: T('Немецкий для Studienkolleg: минимум B1, часто B2 (Бавария B1+/B2, Гейдельберг B2/C1 — studienkollegs.de); планируйте до B2. Затем экзамен Feststellungsprüfung; для программ на немецком — C1 (TestDaF / DSH)', 'German for a Studienkolleg: at least B1, often B2 (Bavaria B1+/B2, Heidelberg B2/C1 — studienkollegs.de); plan up to B2. Then the Feststellungsprüfung; for German-taught programmes C1 (TestDaF / DSH)', 'Studienkolleg uchun nemis tili: kamida B1, koʻpincha B2 (Bavariya B1+/B2, Geydelberg B2/C1 — studienkollegs.de); B2 gacha rejalashtiring. Soʻng Feststellungsprüfung; nemis tilidagi dasturlar uchun C1 (TestDaF / DSH)') },
  AT: { key: 'german', lang: T('Немецкий', 'German', 'Nemis tili'), need: { bachelor: 'B2', master: 'C1' }, req: { bachelor: true, master: false }, exam: 'ÖSD / Goethe',
    t: T('Немецкий: B2–C1 для программ на немецком; подготовительный курс (Vorstudienlehrgang) для аттестата Узбекистана', 'German: B2–C1 for German-taught programmes; preparatory course (Vorstudienlehrgang) for the Uzbek certificate', 'Nemis tili: nemis tilidagi dasturlar uchun B2–C1; Oʻzbekiston attestati uchun tayyorlov kursi (Vorstudienlehrgang)') },
  FR: { key: null, lang: T('Французский', 'French', 'Frantsuz tili'), need: { bachelor: 'B2', master: 'B2' }, req: { bachelor: false, master: false }, exam: 'DELF / TCF',
    t: T('Французский B2 (DELF/TCF) для программ на французском', 'French B2 (DELF/TCF) for French-taught programmes', 'Frantsuz tili B2 (DELF/TCF) — frantsuz tilidagi dasturlar uchun') },
  IT: { key: null, lang: T('Итальянский', 'Italian', 'Italyan tili'), need: { bachelor: 'B2', master: 'B2' }, req: { bachelor: false, master: false }, exam: 'TOLC / CILS',
    t: T('Вступительный тест вуза (например TOLC) и итальянский B2 для программ на итальянском', 'University entrance test (e.g. TOLC) and Italian B2 for Italian-taught programmes', 'Oliygoh kirish testi (masalan TOLC) va italyan tili B2 — italyan tilidagi dasturlar uchun') },
  ES: { key: null, lang: T('Испанский', 'Spanish', 'Ispan tili'), need: { bachelor: 'B2', master: 'B2' }, req: { bachelor: false, master: false }, exam: 'DELE',
    t: T('Испанский B2 для программ на испанском; допуск через UNEDasiss — уточнить', 'Spanish B2 for Spanish-taught programmes; admission via UNEDasiss — to confirm', 'Ispan tili B2 — ispan tilidagi dasturlar uchun; UNEDasiss orqali qabul — aniqlashtirish kerak') },
  KR: { key: 'topik', lang: T('Корейский', 'Korean', 'Koreys tili'), need: { bachelor: 'TOPIK 3–4', master: 'TOPIK 3–4' }, req: { bachelor: false, master: false }, exam: 'TOPIK',
    t: T('TOPIK 3–4 для программ на корейском (для программ на английском достаточно IELTS)', 'TOPIK 3–4 for Korean-taught programmes (IELTS is enough for English-taught)', 'Koreys tilidagi dasturlar uchun TOPIK 3–4 (inglizcha dasturlar uchun IELTS yetarli)') },
  JP: { key: 'japanese', lang: T('Японский', 'Japanese', 'Yapon tili'), need: { bachelor: 'JLPT N2 / EJU', master: 'JLPT N2' }, req: { bachelor: false, master: false }, exam: 'EJU / JLPT',
    t: T('EJU или JLPT N2 для программ на японском (для программ на английском — IELTS/TOEFL)', 'EJU or JLPT N2 for Japanese-taught programmes (IELTS/TOEFL for English-taught)', 'Yapon tilidagi dasturlar uchun EJU yoki JLPT N2 (inglizcha dasturlar uchun IELTS/TOEFL)') },
  CN: { key: 'hsk', lang: T('Китайский', 'Chinese', 'Xitoy tili'), need: { bachelor: 'HSK 4–5', master: 'HSK 4–5' }, req: { bachelor: false, master: false }, exam: 'HSK',
    t: T('HSK 4–5 для программ на китайском (для программ на английском — IELTS/TOEFL)', 'HSK 4–5 for Chinese-taught programmes (IELTS/TOEFL for English-taught)', 'Xitoy tilidagi dasturlar uchun HSK 4–5 (inglizcha dasturlar uchun IELTS/TOEFL)') },
  RU: { key: 'russian', lang: T('Русский', 'Russian', 'Rus tili'), need: { bachelor: 'ТРКИ B1–B2', master: 'ТРКИ B2' }, req: { bachelor: true, master: true }, exam: 'ТРКИ + экзамены вуза',
    t: T('Русский язык (ТРКИ B1–B2) и вступительные испытания вуза (математика/профильный предмет)', 'Russian language (TORFL B1–B2) and the university entrance exams (maths/subject)', 'Rus tili (TRKI B1–B2) va oliygohning kirish sinovlari (matematika/profil fan)') },
  KZ: { key: 'russian', lang: T('Русский / казахский', 'Russian / Kazakh', 'Rus / qozoq tili'), need: { bachelor: 'B1–B2', master: 'B2' }, req: { bachelor: true, master: true }, exam: 'тест вуза',
    t: T('Вступительное тестирование вуза и русский/казахский язык — уточнить', 'University entrance testing and Russian/Kazakh language — to confirm', 'Oliygoh kirish testi va rus/qozoq tili — aniqlashtirish kerak') },
  TR: { key: null, lang: T('Турецкий', 'Turkish', 'Turk tili'), need: { bachelor: 'SAT / YÖS', master: '—' }, req: { bachelor: false, master: false }, exam: 'YÖS / SAT',
    t: T('Вузы Турции принимают SAT или свой экзамен (YÖS) — уточнить у вуза', 'Turkish universities accept SAT or their own exam (YÖS) — check with the university', 'Turkiya oliygohlari SAT yoki oʻz imtihonini (YÖS) qabul qiladi — oliygohdan aniqlang') },
  HU: { key: null, lang: T('Венгерский', 'Hungarian', 'Venger tili'), need: { bachelor: '—', master: '—' }, req: { bachelor: false, master: false }, exam: 'экзамены вуза',
    t: T('Вступительные экзамены/собеседование вуза — уточнить у каждого вуза', 'University entrance exams/interview — check with each university', 'Oliygohning kirish imtihonlari/suhbat — har bir oliygohdan aniqlang') },
  CZ: { key: null, lang: T('Чешский', 'Czech', 'Chex tili'), need: { bachelor: '—', master: '—' }, req: { bachelor: false, master: false }, exam: 'экзамены вуза',
    t: T('Вступительные экзамены вуза (математика/профильные) — уточнить', 'University entrance exams (maths/subject) — to confirm', 'Oliygoh kirish imtihonlari (matematika/profil) — aniqlashtirish kerak') },
};

// ---------- стоимость и жизнь (абрoad.js COUNTRIES; tuition = от нижней госуд. до верхней частной, в год; live — в месяц, USD) ----------
const COST = {
  UZ: [700, 5000, 250, 500], KR: [3000, 9000, 700, 1100], JP: [3600, 12000, 900, 1300], CN: [2500, 8000, 400, 800], MY: [3000, 9000, 400, 700],
  SG: [15000, 30000, 1200, 1800], HK: [18000, 24000, 1100, 1700], TR: [500, 15000, 400, 700], DE: [350, 15000, 950, 1300], HU: [3000, 12000, 500, 800],
  PL: [2000, 7000, 500, 800], IT: [200, 16000, 800, 1200], CZ: [3000, 12000, 600, 900], NL: [9000, 20000, 1100, 1500], GB: [18000, 45000, 1300, 1900],
  US: [25000, 65000, 1200, 2000], CA: [20000, 45000, 1000, 1600], AU: [22000, 40000, 1300, 1900], AE: [12000, 30000, 1200, 2000], RU: [2500, 8000, 400, 700],
  KZ: [2000, 7000, 400, 700], FR: [3000, 20000, 900, 1400], ES: [2000, 25000, 800, 1200], CH: [1100, 40000, 1800, 2500], AT: [1600, 20000, 900, 1300],
  BE: [1200, 12000, 900, 1300], IE: [20000, 30000, 1200, 1700], SE: [12000, 17000, 1000, 1400], FI: [12000, 18000, 900, 1300], NZ: [25000, 35000, 1200, 1700],
  QA: [4000, 60000, 1000, 1600], SA: [0, 20000, 500, 900],
};
// средний балл аттестата по вузам страны (unis-data.js, шкала 5): [минимум, медиана]; sat — диапазон ориентиров там, где есть
const GPA = {
  US: [3.9, 4.8], CA: [3.8, 4.5], GB: [3.6, 4.4], IE: [3.9, 4.3], DE: [4.0, 4.3], AT: [4.1, 4.2], CH: [4.5, 5.0], NL: [4.2, 4.4], BE: [4.1, 4.2], SE: [4.3, 4.5],
  FI: [4.4, 4.4], FR: [3.8, 4.6], IT: [4.0, 4.2], ES: [4.0, 4.1], HU: [3.7, 4.0], PL: [3.4, 4.1], CZ: [3.8, 4.0], KR: [3.5, 4.3], JP: [3.8, 4.4], CN: [3.5, 4.3],
  HK: [4.0, 4.7], SG: [4.7, 4.9], MY: [3.5, 4.0], TR: [3.4, 4.1], AE: [3.5, 4.2], QA: [4.2, 4.7], SA: [4.2, 4.5], AU: [3.8, 4.4], NZ: [4.0, 4.2], RU: [4.0, 4.4],
  KZ: [3.8, 4.0], UZ: [3.5, 3.8],
};
const SAT_RANGE = { US: [1150, 1560], FR: [1450, 1450], IT: [1350, 1350], JP: [1450, 1450], SG: [1350, 1450], TR: [1200, 1350], AE: [1200, 1500], QA: [1400, 1400] };

// ---------- сводная таблица стран ----------
// [cc, IELTS бак., IELTS маг., SAT (req/rec/none), путь аттестата, эссе, рекомендации, апостиль, медсправка,
//  сроки бакалавриата [сентябрь, февраль], сроки магистратуры [сентябрь, февраль], тип визы, интересные заметки]
// срок = [месяц, день, сдвиг года относительно года начала учёбы]; null = нет набора
const ROWS = [
  ['US', 6.5, 6.5, 'rec', 'direct', 1, 1, 0, 0, [[1, 5, 0], null], [[12, 15, -1], null], 'US'],
  ['CA', 6.5, 6.5, 'none', 'foundation', 1, 0, 0, 0, [[1, 15, 0], null], [[1, 15, 0], null], 'CA'],
  ['GB', 6.0, 6.5, 'none', 'foundation', 1, 1, 0, 0, [[1, 13, 0], null], [[6, 30, 0], null], 'GB'],
  ['IE', 6.5, 6.5, 'none', 'foundation', 0, 0, 0, 0, [[2, 1, 0], null], [[5, 31, 0], null], 'IE'],
  ['DE', 6.0, 6.5, 'none', 'studienkolleg', 1, 0, 1, 0, [[7, 15, 0], [1, 15, 0]], [[5, 31, 0], [11, 15, -1]], 'DE'],
  ['AT', 6.0, 6.5, 'none', 'studienkolleg', 1, 0, 1, 0, [[9, 5, 0], [2, 5, 0]], [[9, 5, 0], [2, 5, 0]], 'SCH_AT'],
  ['CH', 6.5, 6.5, 'none', 'check', 1, 0, 1, 0, [[4, 30, 0], null], [[12, 15, -1], null], 'SCH_CH'],
  ['NL', 6.0, 6.5, 'none', 'foundation', 1, 0, 1, 0, [[5, 1, 0], null], [[4, 1, 0], null], 'NL'],
  ['BE', 6.0, 6.5, 'none', 'year1', 0, 0, 1, 0, [[3, 1, 0], null], [[3, 1, 0], null], 'SCH_BE'],
  ['SE', 6.5, 6.5, 'none', 'year1', 0, 0, 1, 0, [[1, 15, 0], null], [[1, 15, 0], null], 'SE'],
  ['FI', 6.5, 6.5, 'none', 'year1', 0, 0, 1, 0, [[1, 15, 0], null], [[1, 15, 0], null], 'SCH_FI'],
  ['FR', 6.0, 6.0, 'none', 'year1', 1, 0, 1, 0, [[1, 31, 0], null], [[4, 30, 0], null], 'FR'],
  ['IT', 6.0, 6.0, 'none', 'foundation', 0, 0, 1, 0, [[4, 30, 0], null], [[4, 30, 0], null], 'SCH_IT'],
  ['ES', 6.0, 6.0, 'none', 'year1', 0, 0, 1, 0, [[7, 15, 0], null], [[7, 15, 0], null], 'SCH_ES'],
  ['HU', 6.0, 6.0, 'none', 'check', 1, 1, 1, 1, [[1, 15, 0], null], [[1, 15, 0], null], 'SCH_HU'],
  ['PL', 6.0, 6.0, 'none', 'check', 0, 0, 1, 0, [[7, 31, 0], null], [[7, 31, 0], null], 'SCH_PL'],
  ['CZ', 6.0, 6.0, 'none', 'check', 0, 0, 1, 1, [[4, 30, 0], null], [[4, 30, 0], null], 'SCH_CZ'],
  ['KR', 6.0, 6.0, 'none', 'check', 1, 1, 1, 1, [[6, 15, 0], [11, 30, -1]], [[6, 15, 0], [11, 30, -1]], 'KR'],
  ['JP', 6.0, 6.0, 'rec', 'check', 1, 1, 0, 0, [[5, 31, 0], null], [[5, 31, 0], null], 'JP'],
  ['CN', 6.0, 6.0, 'none', 'check', 1, 1, 1, 1, [[6, 30, 0], null], [[6, 30, 0], null], 'CN'],
  ['HK', 6.0, 6.5, 'rec', 'check', 1, 0, 0, 0, [[1, 31, 0], null], [[3, 31, 0], null], 'ASIA'],
  ['SG', 6.5, 6.5, 'rec', 'check', 1, 1, 0, 0, [[2, 28, 0], null], [[1, 31, 0], null], 'ASIA'],
  ['MY', 5.5, 6.0, 'none', 'check', 0, 0, 0, 1, [[7, 31, 0], [12, 15, -1]], [[7, 31, 0], [12, 15, -1]], 'ASIA'],
  ['TR', 6.0, 6.0, 'rec', 'check', 0, 0, 1, 1, [[7, 31, 0], null], [[7, 31, 0], null], 'TR'],
  ['AE', 6.0, 6.5, 'rec', 'check', 0, 0, 1, 1, [[6, 30, 0], null], [[6, 30, 0], null], 'GULF'],
  ['QA', 6.0, 6.5, 'rec', 'check', 0, 0, 1, 1, [[6, 30, 0], null], [[6, 30, 0], null], 'GULF'],
  ['SA', 6.0, 6.0, 'none', 'check', 0, 0, 1, 1, [[6, 30, 0], null], [[6, 30, 0], null], 'GULF'],
  ['AU', 6.0, 6.5, 'none', 'foundation', 1, 0, 0, 0, [[5, 31, 0], [11, 30, -1]], [[5, 31, 0], [11, 30, -1]], 'AU'],
  ['NZ', 6.0, 6.5, 'none', 'foundation', 1, 0, 0, 0, [[5, 31, 0], [11, 30, -1]], [[5, 31, 0], [11, 30, -1]], 'NZ'],
  ['RU', null, null, 'none', 'direct', 0, 0, 1, 1, [[7, 20, 0], null], [[7, 20, 0], null], 'RU'],
  ['KZ', null, null, 'none', 'direct', 0, 0, 1, 1, [[8, 1, 0], null], [[8, 1, 0], null], 'KZ'],
  ['UZ', null, null, 'none', 'direct', 0, 0, 0, 0, [[7, 15, 0], null], [[7, 15, 0], null], null],
];
// день старта учёбы в месяц-день, если не 09-01 / 02-01
const START_MD = { AU: { sep: '07-15' }, NZ: { sep: '07-15' }, KR: { feb: '03-01' }, JP: { sep: '10-01' } };

// сроки-подсказки (текст) — из start-data.js START_RULES.dl
const DL_NOTE = {
  US: T('Early — около 1 ноября, Regular — 1–15 января; у каждого вуза свои даты', 'Early about 1 November, Regular 1–15 January; each university has its own dates', 'Early — taxminan 1-noyabr, Regular — 1–15-yanvar; har bir oliygohning oʻz sanalari bor'),
  GB: T('UCAS: основной срок на 2027 — 13 января 2027; Оксфорд, Кембридж и медицина — середина октября (на 2027 уже прошёл). Магистратура — скользящая подача', 'UCAS: main 2027 deadline is 13 January 2027; Oxford, Cambridge and medicine — mid-October (passed for 2027). Master’s — rolling', 'UCAS: 2027 uchun asosiy muddat — 2027-yil 13-yanvar; Oksford, Kembrij va tibbiyot — oktabr oʻrtalari (2027 uchun oʻtgan). Magistratura — doimiy qabul'),
  DE: T('Зимний семестр — до 15 июля, летний — до 15 января (uni-assist); у многих магистерских программ и Studienkolleg сроки раньше', 'Winter semester by 15 July, summer by 15 January (uni-assist); many master’s programmes and Studienkollegs are earlier', 'Qishki semestr — 15-iyulgacha, yozgi — 15-yanvargacha (uni-assist); koʻp magistratura va Studienkolleg muddatlari erta'),
};

// ---------- виза (по странам) ----------
// type — название визы; where — куда подавать из Узбекистана; adm — документ о зачислении; funds — подтверждение средств;
// proc — типичный срок рассмотрения в неделях [мин, макс]; before — за сколько недель до начала учёбы начинать сбор; fee — сбор
const VD = {
  passport: T('Загранпаспорт', 'Passport', 'Xorijiy pasport'),
  photo: T('Фото по требованиям консульства', 'Photos meeting consulate requirements', 'Konsullik talablariga mos fotosurat'),
  form: T('Анкета на визу (онлайн или бумажная)', 'Visa application form (online or paper)', 'Viza anketasi (onlayn yoki qogʻoz)'),
  insurance: T('Медицинская страховка на весь срок', 'Health insurance for the whole stay', 'Butun muddatga tibbiy sugʻurta'),
  medical: T('Медицинская справка / обследование (если требуют)', 'Medical certificate / examination (if required)', 'Tibbiy maʼlumotnoma / koʻrik (talab qilinsa)'),
  police: T('Справка о несудимости (если требуют)', 'Police certificate (if required)', 'Sudlanmaganlik haqida maʼlumotnoma (talab qilinsa)'),
  housing: T('Подтверждение жилья (общежитие или аренда)', 'Proof of accommodation (dorm or rental)', 'Turar joy tasdigʻi (yotoqxona yoki ijara)'),
  biometrics: T('Биометрия (отпечатки, фото) в визовом центре', 'Biometrics (fingerprints, photo) at the visa centre', 'Biometriya (barmoq izlari, foto) viza markazida'),
  fee: T('Оплата визового сбора', 'Visa fee payment', 'Viza yigʻimini toʻlash'),
  funds: T('Подтверждение средств на обучение и жизнь', 'Proof of funds for tuition and living', 'Oʻqish va yashash uchun mablagʻ tasdigʻi'),
};
const WHERE = {
  embassy: T('Посольство или консульство в Ташкенте (запись на подачу — на сайте)', 'Embassy or consulate in Tashkent (book an appointment on its website)', 'Toshkentdagi elchixona yoki konsullik (qabulga yozilish uning saytida)'),
  embassy_or_vfs: T('Посольство или визовый центр страны, обслуживающий Узбекистан (адрес и запись — на сайте МИД страны)', 'Embassy or visa application centre serving Uzbekistan (address and booking on the country’s foreign-ministry site)', 'Oʻzbekistonga xizmat koʻrsatuvchi elchixona yoki viza markazi (manzil va yozilish — davlat tashqi ishlar vazirligi saytida)'),
  online_vac: T('Заявка онлайн, затем биометрия в визовом центре', 'Online application, then biometrics at a visa application centre', 'Onlayn ariza, soʻng viza markazida biometriya'),
  online: T('Заявка онлайн на сайте миграционной службы', 'Online application on the immigration service website', 'Migratsiya xizmati saytida onlayn ariza'),
  university: T('Заявку подаёт вуз; консульство выдаёт визу по готовому разрешению', 'The university files the application; the consulate issues the visa on the approval', 'Arizani oliygoh topshiradi; konsullik tayyor ruxsat boʻyicha viza beradi'),
  exempt: T('Виза для граждан Узбекистана не нужна; нужна регистрация и документы вуза', 'No visa for Uzbek citizens; registration and university documents are needed', 'Oʻzbekiston fuqarolari uchun viza kerak emas; roʻyxatdan oʻtish va oliygoh hujjatlari kerak'),
};
const FEE_GENERIC = T('Сбор платится при подаче; точную сумму смотрите на официальном сайте (часто добавляются сборы визового центра и страховка)', 'The fee is paid when you apply; see the official site for the exact amount (visa-centre fees and insurance are often extra)', 'Yigʻim topshirishda toʻlanadi; aniq summani rasmiy saytda koʻring (viza markazi yigʻimlari va sugʻurta koʻpincha qoʻshimcha)');
const FUNDS_ASK = T('Сумма указана в требованиях консульства или в приглашении вуза — уточнить', 'The amount is set by the consulate or in the university invitation — check', 'Summa konsullik talablarida yoki oliygoh taklifnomasida koʻrsatiladi — aniqlang');
const ADM = {
  I20: T('Форма I-20 от вуза (сначала зачисление и I-20; по номеру из I-20 затем платится сбор SEVIS I-901)', 'Form I-20 from the university (admission and I-20 come first; the SEVIS I-901 fee is then paid using the number on the I-20)', 'Oliygohdan I-20 shakli (avval qabul va I-20; keyin I-20 dagi raqam boʻyicha SEVIS I-901 yigʻimi toʻlanadi)'),
  CAS: T('CAS (Confirmation of Acceptance for Studies) от вуза', 'CAS (Confirmation of Acceptance for Studies) from the university', 'Oliygohdan CAS (Confirmation of Acceptance for Studies)'),
  LOA: T('Письмо о зачислении (LOA) и, где нужно, PAL/CAQ', 'Letter of acceptance (LOA) and, where required, PAL/CAQ', 'Qabul xati (LOA) va kerak boʻlsa PAL/CAQ'),
  COE: T('Confirmation of Enrolment (CoE) от вуза', 'Confirmation of Enrolment (CoE) from the university', 'Oliygohdan Confirmation of Enrolment (CoE)'),
  offer: T('Письмо о зачислении (offer / Zulassung) от вуза', 'Admission letter (offer / Zulassung) from the university', 'Oliygohdan qabul xati (offer / Zulassung)'),
  JW: T('Admission Notice и форма JW201 / JW202', 'Admission Notice and form JW201 / JW202', 'Admission Notice va JW201 / JW202 shakli'),
  COEJP: T('Certificate of Eligibility (COE) — его запрашивает вуз в миграционной службе Японии', 'Certificate of Eligibility (COE) — requested by the university from Japan’s immigration service', 'Certificate of Eligibility (COE) — uni Yaponiya migratsiya xizmatidan oliygoh soʻraydi'),
  invite: T('Приглашение на учёбу, оформленное вузом через МВД', 'Study invitation arranged by the university through the Interior Ministry', 'Oliygoh IIV orqali rasmiylashtirgan oʻqish taklifnomasi'),
};
// verifiedFields — какие части записи подтверждены по официальному источнику: 'funds' (сумма средств), 'steps' (порядок подачи).
// verified = true только если подтверждены и сумма (если она есть), и порядок; иначе фронтенд показывает «уточнить».
function V(type, where, adm, funds, proc, before, url, extra = {}) {
  const o = Object.assign({ type, where, adm, funds, proc, before, fee: FEE_GENERIC, url, src: url, year: 2026, check: true, verifiedFields: [],
    needs: { insurance: true, medical: false, police: false, housing: false } }, extra);
  o.verified = o.verifiedFields.includes('steps') && (!o.funds || o.verifiedFields.includes('funds'));
  o.check = !o.verified;
  return o;
}
const VISA = {
  US: V(T('Студенческая виза F-1', 'F-1 student visa', 'F-1 talaba vizasi'), T('Порядок: 1) зачисление и форма I-20 от вуза; 2) оплата сбора SEVIS I-901 по номеру из I-20; 3) анкета DS-160 онлайн; 4) оплата визового сбора и собеседование в Посольстве США в Ташкенте (запись на сайте)', 'Order: 1) admission and the I-20 from the university; 2) pay the SEVIS I-901 fee using the number on the I-20; 3) DS-160 online; 4) pay the visa fee and attend the interview at the US Embassy in Tashkent (book on the site)', 'Tartib: 1) oliygohdan qabul va I-20; 2) I-20 dagi raqam boʻyicha SEVIS I-901 yigʻimini toʻlash; 3) DS-160 onlayn; 4) viza yigʻimini toʻlash va AQSH elchixonasida suhbat (yozilish saytda)'), ADM.I20,
    { text: T('Банковская выписка/спонсор на сумму из I-20 (обучение + жизнь на первый год)', 'Bank statement/sponsor for the amount shown on the I-20 (tuition + first-year living)', 'I-20 dagi summaga bank hisobi/homiy (oʻqish + birinchi yil yashash)'), usd: null }, [2, 8], 14,
    'https://travel.state.gov/content/travel/en/us-visas/study/student-visa.html', { needs: { insurance: false, medical: false, police: false, housing: false }, verifiedFields: ['steps', 'funds'] }),
  CA: V(T('Разрешение на учёбу (Study Permit)', 'Study Permit', 'Oʻqish ruxsatnomasi (Study Permit)'), WHERE.online_vac, ADM.LOA,
    { text: T('Подтверждение средств (IRCC): 23 448 канадских долларов на жизнь за год для одного человека при подаче с 1 сентября 2026 (до 31 августа 2026 было 22 895) + оплата обучения за первый год и дорога; сумма пересматривается', 'Proof of funds (IRCC): CAD 23,448 for a year of living for one person when applying on or after 1 September 2026 (it was CAD 22,895 until 31 August 2026) + first-year tuition and travel; the amount is revised', 'Mablagʻ tasdigʻi (IRCC): 2026-yil 1-sentabrdan topshirilganda bir kishi uchun bir yillik yashashga 23 448 Kanada dollari (31-avgustgacha 22 895 edi) + birinchi yil oʻqish va yoʻl; summa qayta koʻriladi'), usd: 17200 }, [4, 12], 16,
    'https://www.canada.ca/en/immigration-refugees-citizenship/services/study-canada/study-permit.html', { needs: { insurance: false, medical: true, police: true, housing: false }, verifiedFields: ['funds'],
      src: 'https://www.canada.ca/en/immigration-refugees-citizenship/services/study-canada/study-permit/get-documents/financial-support.html' }),
  GB: V(T('Студенческая виза (Student visa)', 'Student visa', 'Talaba vizasi (Student visa)'), WHERE.online_vac, ADM.CAS,
    { text: T('Деньги на счёте не менее 28 дней подряд: за 1-й год обучения + на жизнь — около £1 529/мес в Лондоне, £1 171/мес вне Лондона (до 9 мес); суммы обновляются — уточнить', 'Funds held for 28 days in a row: first-year tuition + living — about £1,529/month in London, £1,171/month elsewhere (up to 9 months); amounts are updated — check', 'Hisobda 28 kun ketma-ket: 1-yil oʻqish + yashash — Londonda oyiga taxminan £1 529, boshqa joyda £1 171 (9 oygacha); summalar yangilanadi — aniqlang'), usd: 16000 }, [3, 6], 12,
    'https://www.gov.uk/student-visa', { needs: { insurance: false, medical: true, police: false, housing: false } }),
  IE: V(T('Учебная виза (Study visa, тип D)', 'Study visa (type D)', 'Oʻqish vizasi (D turi)'), T('Заявка онлайн (AVATS), документы — по инструкции иммиграционной службы Ирландии', 'Online application (AVATS), documents as instructed by Irish Immigration', 'Onlayn ariza (AVATS), hujjatlar Irlandiya immigratsiya xizmati koʻrsatmasiga muvofiq'), ADM.offer,
    { text: T('Оплата обучения и подтверждение средств на жизнь (около 10 000 € на год) — уточнить', 'Tuition paid and proof of living funds (around €10,000 a year) — check', 'Oʻqish toʻlovi va yashash mablagʻi tasdigʻi (yiliga taxminan 10 000 €) — aniqlang'), usd: 11000 }, [4, 8], 14,
    'https://www.irishimmigration.ie/coming-to-study-in-ireland/', { needs: { insurance: true, medical: false, police: false, housing: false } }),
  DE: V(T('Национальная виза D для учёбы (Visum zu Studienzwecken)', 'National D visa for study', 'Oʻqish uchun milliy D viza'), T('Посольство Германии в Ташкенте (запись на сайте); для Studienkolleg — виза для поступающих', 'German Embassy in Tashkent (book on the site); for Studienkolleg — a visa for applicants', 'Germaniya elchixonasi Toshkentda (yozilish saytda); Studienkolleg uchun — abituriyent vizasi'), ADM.offer,
    { text: T('Блокированный счёт (Sperrkonto): около 11 904 € на год (992 €/мес) — сумма пересматривается, уточнить', 'Blocked account (Sperrkonto): about €11,904 a year (€992/month) — the amount is revised, check', 'Bloklangan hisob (Sperrkonto): yiliga taxminan 11 904 € (oyiga 992 €) — summa qayta koʻriladi, aniqlang'), usd: 13000 }, [6, 12], 20,
    'https://tashkent.diplo.de/', { needs: { insurance: true, medical: false, police: false, housing: false } }),
  SCH: V(T('Национальная виза D для учёбы (Schengen, долгосрочная)', 'National D visa for study (long-stay Schengen)', 'Oʻqish uchun milliy D viza (Shengen, uzoq muddatli)'), WHERE.embassy_or_vfs, ADM.offer,
    { text: T('Подтверждение средств на жизнь (выписка/спонсор); сумма у каждой страны своя — уточнить на сайте МИД', 'Proof of living funds (statement/sponsor); the amount differs per country — check the foreign-ministry site', 'Yashash mablagʻi tasdigʻi (hisob/homiy); summa har bir davlatda boshqa — tashqi ishlar vazirligi saytida aniqlang'), usd: null }, [4, 12], 18,
    'https://visa.vfsglobal.com/', { needs: { insurance: true, medical: true, police: true, housing: true } }),
  NL: V(T('Разрешение на проживание для учёбы (MVV + VVR)', 'Residence permit for study (MVV + VVR)', 'Oʻqish uchun yashash ruxsatnomasi (MVV + VVR)'), T('Вуз сам подаёт заявку в иммиграционную службу (IND); студент получает MVV в посольстве', 'The university applies to the IND; the student collects the MVV at the embassy', 'Oliygoh IND ga ariza beradi; talaba MVV ni elchixonada oladi'), ADM.offer,
    { text: T('Подтверждение средств (IND, 2026): 1 130,77 € в месяц для вуза/университета (на 12 месяцев ≈ 13 570 €), без платы за обучение; сумма меняется каждый год 1 января', 'Proof of funds (IND, 2026): €1,130.77 per month for a university (≈ €13,570 for 12 months), excluding tuition; the amount changes every 1 January', 'Mablagʻ tasdigʻi (IND, 2026): oliygoh uchun oyiga 1 130,77 € (12 oyga ≈ 13 570 €), oʻqish toʻlovisiz; summa har yili 1-yanvarda oʻzgaradi'), usd: 14800 }, [4, 10], 18,
    'https://ind.nl/en/income-requirements-study', { needs: { insurance: true, medical: false, police: false, housing: false }, verifiedFields: ['funds'], src: 'https://ind.nl/en/required-amounts-income-requirements' }),
  SE: V(T('Вид на жительство для учёбы', 'Residence permit for studies', 'Oʻqish uchun yashash ruxsatnomasi'), T('Заявка онлайн в Миграционное агентство Швеции (Migrationsverket), биометрия в посольстве', 'Online application to the Swedish Migration Agency, biometrics at an embassy', 'Shvetsiya Migratsiya agentligiga onlayn ariza, biometriya elchixonada'), ADM.offer,
    { text: T('Подтверждение средств на жизнь (Migrationsverket, higher education): не менее 10 656 крон в месяц при подаче в 2026 году; меньше, если вуз даёт бесплатное жильё или питание, больше — если едут члены семьи', 'Proof of living funds (Migrationsverket, higher education): at least SEK 10,656 a month if you apply in 2026; less if the university provides free housing or food, more if family members come with you', 'Yashash mablagʻi tasdigʻi (Migrationsverket, higher education): 2026-yilda topshirilganda oyiga kamida 10 656 kron; oliygoh bepul uy-joy yoki ovqat bersa kamroq, oila aʼzolari kelsa koʻproq'), usd: 13500 }, [6, 14], 20,
    'https://www.migrationsverket.se/en/you-want-to-apply/study/higher-education.html', { needs: { insurance: true, medical: false, police: false, housing: false }, verifiedFields: ['funds'] }),
  FR: V(T('Долгосрочная студенческая виза (VLS-TS étudiant)', 'Long-stay student visa (VLS-TS)', 'Uzoq muddatli talaba vizasi (VLS-TS)'), T('Через платформу «Études en France» / Campus France, затем консульство или визовый центр', 'Via “Études en France” / Campus France, then the consulate or visa centre', '«Études en France» / Campus France orqali, soʻng konsullik yoki viza markazi'), ADM.offer,
    { text: T('Не менее 615 € в месяц (подтверждение на весь год) — сумму уточнить на Campus France', 'At least €615 a month (proof for the year) — check on Campus France', 'Oyiga kamida 615 € (butun yilga tasdiq) — Campus France saytida aniqlang'), usd: 8000 }, [4, 10], 18,
    'https://www.campusfrance.org', { needs: { insurance: true, medical: true, police: false, housing: true } }),
  JP: V(T('Студенческая виза (Student, с COE)', 'Student visa (with COE)', 'Talaba vizasi (COE bilan)'), T('Вуз запрашивает COE в миграционной службе Японии, затем виза в Посольстве Японии в Ташкенте', 'The university requests the COE from Japan’s immigration service, then the visa at the Japanese Embassy in Tashkent', 'Oliygoh Yaponiya migratsiya xizmatidan COE soʻraydi, soʻng Toshkentdagi Yaponiya elchixonasida viza'), ADM.COEJP,
    { text: T('Подтверждение средств на обучение и жизнь (выписка/спонсор) — сумму уточнить у вуза', 'Proof of funds for tuition and living (statement/sponsor) — ask the university for the amount', 'Oʻqish va yashash mablagʻ tasdigʻi (hisob/homiy) — summani oliygohdan soʻrang'), usd: null }, [6, 12], 20,
    'https://www.uz.emb-japan.go.jp/', { needs: { insurance: false, medical: false, police: false, housing: false } }),
  KR: V(T('Студенческая виза D-2 (степень) / D-4 (язык)', 'Student visa D-2 (degree) / D-4 (language)', 'Talaba vizasi D-2 (daraja) / D-4 (til)'), T('Посольство Республики Корея в Ташкенте; вуз выдаёт приглашение и подтверждение', 'Embassy of the Republic of Korea in Tashkent; the university issues the invitation and confirmation', 'Koreya Respublikasi elchixonasi Toshkentda; oliygoh taklifnoma va tasdiq beradi'), ADM.offer,
    { text: T('Банковская выписка (часто около 10–20 тыс. долларов, зависит от вуза) — уточнить у вуза и посольства', 'Bank statement (often around USD 10–20k depending on the university) — check with the university and embassy', 'Bank hisobi (oliygohga qarab koʻpincha taxminan 10–20 ming dollar) — oliygoh va elchixonadan aniqlang'), usd: null }, [2, 6], 12,
    'https://www.hikorea.go.kr', { needs: { insurance: true, medical: true, police: false, housing: false } }),
  CN: V(T('Студенческая виза X1 (обучение более 180 дней)', 'X1 student visa (study over 180 days)', 'X1 talaba vizasi (180 kundan ortiq oʻqish)'), T('Посольство или визовый центр Китая в Ташкенте; после въезда — вид на жительство', 'Chinese Embassy or visa centre in Tashkent; a residence permit is issued after arrival', 'Xitoy elchixonasi yoki viza markazi Toshkentda; kirgandan soʻng yashash ruxsatnomasi'), ADM.JW,
    { text: FUNDS_ASK, usd: null }, [1, 4], 10, 'https://www.visaforchina.cn/', { needs: { insurance: true, medical: true, police: false, housing: false } }),
  ASIA: V(T('Студенческий пропуск / виза (оформляет вуз)', 'Student pass / visa (arranged by the university)', 'Talaba ruxsatnomasi / vizasi (oliygoh rasmiylashtiradi)'), WHERE.university, ADM.offer,
    { text: FUNDS_ASK, usd: null }, [2, 8], 12, 'https://www.moe.gov.sg', { needs: { insurance: true, medical: true, police: false, housing: false } }),
  TR: V(T('Студенческая виза и вид на жительство (öğrenci ikamet)', 'Student visa and residence permit (öğrenci ikamet)', 'Talaba vizasi va yashash ruxsatnomasi (öğrenci ikamet)'), T('Виза в консульстве Турции; после въезда — вид на жительство через e-Ikamet (göç idaresi)', 'Visa at a Turkish consulate; after arrival a residence permit via e-Ikamet', 'Turkiya konsulligida viza; kirgandan soʻng e-Ikamet orqali yashash ruxsatnomasi'), ADM.offer,
    { text: FUNDS_ASK, usd: null }, [2, 6], 12, 'https://www.mfa.gov.tr/', { needs: { insurance: true, medical: false, police: false, housing: false } }),
  GULF: V(T('Студенческая виза (оформляет вуз)', 'Student visa (arranged by the university)', 'Talaba vizasi (oliygoh rasmiylashtiradi)'), WHERE.university, ADM.offer,
    { text: FUNDS_ASK, usd: null }, [2, 8], 12, 'https://u.ae/en/information-and-services/visa-and-emirates-id', { needs: { insurance: true, medical: true, police: false, housing: false } }),
  AU: V(T('Студенческая виза (subclass 500)', 'Student visa (subclass 500)', 'Talaba vizasi (subclass 500)'), WHERE.online, ADM.COE,
    { text: T('Подтверждение средств: не менее 29 710 австралийских долларов на жизнь за год + обучение и дорога; сумма меняется — проверьте Document Checklist Tool на сайте Home Affairs', 'Proof of funds: at least AUD 29,710 a year for living + tuition and travel; the amount changes — check the Document Checklist Tool on the Home Affairs site', 'Mablagʻ tasdigʻi: yashash uchun bir yilga kamida 29 710 Avstraliya dollari + oʻqish va yoʻl; summa oʻzgaradi — Home Affairs saytidagi Document Checklist Tool da tekshiring'), usd: 19300 }, [4, 12], 16,
    'https://immi.homeaffairs.gov.au/visas/getting-a-visa/visa-listing/student-500', { needs: { insurance: true, medical: true, police: true, housing: false }, verifiedFields: ['funds'], src: 'https://immi.homeaffairs.gov.au/visas/getting-a-visa/visa-listing/student-500' }),
  NZ: V(T('Студенческая виза (Fee Paying Student Visa)', 'Fee Paying Student Visa', 'Talaba vizasi (Fee Paying Student Visa)'), WHERE.online, ADM.offer,
    { text: FUNDS_ASK, usd: null }, [4, 12], 16, 'https://www.immigration.govt.nz/visas/fee-paying-student-visa', { needs: { insurance: true, medical: true, police: true, housing: false } }),
  RU: V(T('Виза не нужна (безвизовый режим): миграционный учёт и документы вуза', 'No visa (visa-free regime): migration registration and university documents', 'Viza kerak emas (vizasiz rejim): migratsion hisob va oliygoh hujjatlari'), T('Граждане Узбекистана въезжают в Россию без визы. Для учёбы вуз выдаёт документы о зачислении и помогает с миграционным учётом/регистрацией (сроки и порядок для студентов, в том числе при пребывании свыше 15 дней, — уточнить в вузе, МВД России и посольстве)', 'Uzbek citizens enter Russia without a visa. For studying, the university issues the admission documents and helps with migration registration (terms and procedure for students, including stays over 15 days — check with the university, the Russian Interior Ministry and the embassy)', 'Oʻzbekiston fuqarolari Rossiyaga vizasiz kiradi. Oʻqish uchun oliygoh qabul hujjatlarini beradi va migratsion hisob/roʻyxatdan oʻtishda yordam beradi (talabalar uchun muddat va tartib, shu jumladan 15 kundan ortiq turish — oliygoh, Rossiya IIV va elchixonadan aniqlang)'), ADM.offer,
    null, [0, 2], 4, 'https://education-in-russia.com', { needs: { insurance: true, medical: true, police: false, housing: false }, exempt: true,
      src: 'https://www.mid.ru' }),
  KZ: V(T('Виза не нужна: регистрация и документы вуза', 'No visa: registration and university documents', 'Viza kerak emas: roʻyxatdan oʻtish va oliygoh hujjatlari'), WHERE.exempt, ADM.offer,
    null, [0, 2], 4, 'https://www.gov.kz', { needs: { insurance: true, medical: true, police: false, housing: false }, exempt: true }),
};
// Шенген: у каждой страны своя официальная ссылка (не визовый оператор VFS)
const SCH_URL = {
  AT: 'https://www.bmeia.gv.at', CH: 'https://www.sem.admin.ch', BE: 'https://diplomatie.belgium.be', FI: 'https://migri.fi',
  IT: 'https://vistoperitalia.esteri.it', ES: 'https://www.exteriores.gob.es', HU: 'https://konzuliszolgalat.kormany.hu', PL: 'https://www.gov.pl/web/diplomacy', CZ: 'https://www.mzv.gov.cz',
};
Object.keys(SCH_URL).forEach(cc => { VISA['SCH_' + cc] = Object.assign({}, VISA.SCH, { url: SCH_URL[cc], src: SCH_URL[cc] }); });
delete VISA.SCH;

// ---------- гранты для граждан Узбекистана ----------
// countries: ['*'] = любая страна; ageMax — максимальный возраст (включительно) на момент подачи, по степеням (null = нет ограничения / не нашли);
// dl — крайняя дата подачи [месяц, день] по степеням;
// start — старт учёбы по степеням: [месяц старта, сдвиг года относительно года подачи]; связка «подача в месяц M -> старт в месяц S того же/следующего года»
//   (например MEXT бакалавриат: подача весной года Y -> старт апрель Y+1, т.е. [4, 1]);
// v — какие поля подтверждены по официальному источнику: 'ageMax.bachelor' / 'ageMax.master', 'workYears', 'gpaMin.bachelor' / 'gpaMin.master',
//   'deadline' (срок), 'uzbekistan' (участие Узбекистана), 'start' (месяц старта). Жёсткое «не подходите» — только по правилу из v, иначе статус maybe.
// workYearsSoft — опыт нужен только части программ (не жёсткий фильтр); dlText — текст, если срок примерный; check:true — «уточнить»
// ann — реально объявленные циклы по степеням: {deadline:'YYYY-MM-DD', start:'YYYY-MM'}. Только такой цикл может считаться «срок подтверждён» (и только если 'deadline' есть в v);
//   все циклы на будущие годы считает код сам по dl/start — они всегда «примерно». ageMin — минимальный возраст; workYears — число или {степень: лет}.
const G = (o) => Object.assign({ check: true, ageMax: {}, ageMin: {}, ann: {}, workYears: null, workYearsSoft: null, gpaMin: {}, v: [], year: 2026, start: {}, dlText: null }, o);
const GRANTS = [
  G({ id: 'eyuf', name: T('El-Yurt Umidi (Президентская стипендия)', 'El-Yurt Umidi (presidential scholarship)', 'El-Yurt Umidi (Prezident stipendiyasi)'), countries: ['*'], degrees: ['bachelor', 'master'],
    ageMax: { bachelor: 30, master: 40 }, ageMin: { master: 22 }, workYears: { master: 1 },
    dl: { bachelor: [4, 30], master: [4, 30] }, start: { bachelor: [9, 0], master: [9, 0] },
    // второй конкурс 2026: приём 1–15.11.2026 до 23:59 (объявлен 29.10.2026; пока только по СМИ — talimxabarlari.uz/82175, el-yurt.uz не открылся); старт учёбы 2027/28 — наше допущение
    ann: { bachelor: { deadline: '2026-11-15', start: '2027-09' }, master: { deadline: '2026-11-15', start: '2027-09' } },
    dlText: T('Второй конкурс 2026: приём документов 1–15 ноября 2026 до 23:59 (объявлен 29 октября, по сообщениям СМИ — сверьте на el-yurt.uz). Дальше — весна, обычно апрель (в 2026 первый конкурс шёл до 24 апреля)', 'Second 2026 round: applications 1–15 November 2026 until 23:59 (announced 29 October, per media — check el-yurt.uz). After that — spring, usually April (in 2026 the first round ran until 24 April)', '2026-yilgi ikkinchi tanlov: hujjatlar 2026-yil 1–15-noyabr 23:59 gacha (29-oktabrda eʼlon qilingan, OAV maʼlumoti — el-yurt.uz da tekshiring). Keyin — bahor, odatda aprel (2026-yilda birinchi tanlov 24-aprelgacha davom etgan)'),
    lang: T('Сертификат языка (для магистратуры обычно B2) и зачисление или условное зачисление в зарубежный вуз', 'Language certificate (usually B2 for master’s) and admission or conditional admission to a foreign university', 'Til sertifikati (magistratura uchun odatda B2) va xorijiy oliygohga qabul yoki shartli qabul'),
    covers: T('Обучение и проживание за счёт фонда — точный состав уточнить в объявлении набора', 'Study and living costs paid by the foundation — see the call for the exact list', 'Oʻqish va yashash xarajatlari fond hisobidan — aniq roʻyxatni eʼlonda koʻring'),
    note: T('Только граждане Узбекистана; конкурсы объявляются на сайте фонда (el-yurt.uz). Правила второго конкурса 2026 (по СМИ, на официальном сайте не сверено): бакалавриат — до 30 лет; магистратура — 22–40 лет и не менее 1 года стажа; PhD — 25–45 лет и 2 года стажа (PhD в карте не считается). Срок на другие годы примерный. После учёбы обычно нужно работать в Узбекистане.', 'Uzbek citizens only; calls are posted on the foundation site (el-yurt.uz). Rules of the second 2026 round (per media, not checked on the official site): bachelor’s — up to 30; master’s — ages 22–40 and at least 1 year of experience; PhD — ages 25–45 and 2 years of experience (PhD is not covered by the map). Dates for other years are approximate. Graduates usually must work in Uzbekistan afterwards.', 'Faqat Oʻzbekiston fuqarolari; tanlovlar fond saytida (el-yurt.uz) eʼlon qilinadi. 2026-yilgi ikkinchi tanlov qoidalari (OAV maʼlumoti, rasmiy saytda tekshirilmagan): bakalavriat — 30 yoshgacha; magistratura — 22–40 yosh va kamida 1 yil tajriba; PhD — 25–45 yosh va 2 yil tajriba (PhD xaritada hisoblanmaydi). Boshqa yillar uchun muddat taxminiy. Oʻqishdan soʻng odatda Oʻzbekistonda ishlash kerak.'),
    url: 'https://el-yurt.uz', src: 'https://el-yurt.uz', v: [] }),
  G({ id: 'chevening', name: T('Chevening (магистратура в Великобритании)', 'Chevening (UK master’s)', 'Chevening (Buyuk Britaniyada magistratura)'), countries: ['GB'], degrees: ['master'],
    workYears: 2, dl: { master: [10, 6] }, start: { master: [9, 1] }, ann: { master: { deadline: '2026-10-06', start: '2027-09' } },
    lang: T('Английский на уровне, который требует выбранный вуз (обычно IELTS 6.5–7.0); 3 вуза в заявке', 'English at the level of your chosen university (usually IELTS 6.5–7.0); three universities in the application', 'Tanlangan oliygoh talab qilgan ingliz tili (odatda IELTS 6.5–7.0); arizada 3 ta oliygoh'),
    covers: T('Обучение, ежемесячное содержание, перелёт, виза и сборы — полное финансирование на 1 год', 'Tuition, monthly stipend, flights, visa and fees — full funding for 1 year', 'Oʻqish, oylik stipendiya, parvoz, viza va yigʻimlar — 1 yilga toʻliq moliyalashtirish'),
    note: T('Нужен диплом бакалавра и не менее 2 лет (2 800 часов) опыта работы после него; набор на 2027/28 закрылся 6 октября 2026, следующий — в начале августа–октября 2027. После учёбы нужно вернуться на родину минимум на 2 года.', 'A bachelor’s degree and at least 2 years (2,800 hours) of work experience after it; the 2027/28 call closed on 6 October 2026, the next opens around August–October 2027. After the course you must return home for at least 2 years.', 'Bakalavr diplomi va undan keyin kamida 2 yil (2 800 soat) ish tajribasi; 2027/28 qabuli 2026-yil 6-oktabrda yopilgan, keyingisi 2027-yil avgust–oktabr. Oʻqishdan soʻng kamida 2 yil vatanga qaytish kerak.'),
    url: 'https://www.chevening.org/scholarship/uzbekistan/', src: 'https://www.chevening.org/scholarship/uzbekistan/', v: ['workYears', 'deadline', 'uzbekistan', 'start'] }),
  G({ id: 'daad', name: T('DAAD — магистратура в Германии', 'DAAD — master’s in Germany', 'DAAD — Germaniyada magistratura'), countries: ['DE'], degrees: ['master'],
    workYearsSoft: 2, dl: { master: [10, 15] }, start: { master: [10, 1] },
    lang: T('Английский или немецкий в зависимости от программы (обычно IELTS 6.5 или немецкий B2–C1)', 'English or German depending on the programme (usually IELTS 6.5 or German B2–C1)', 'Dasturga qarab ingliz yoki nemis tili (odatda IELTS 6.5 yoki nemis tili B2–C1)'),
    covers: T('Ежемесячная стипендия, страховка, часто обучение и перелёт — зависит от программы', 'Monthly stipend, insurance, often tuition and travel — depends on the programme', 'Oylik stipendiya, sugʻurta, koʻpincha oʻqish va parvoz — dasturga bogʻliq'),
    note: T('DAAD — не одна стипендия, а много программ. Опыт работы 2 года (после бакалавра) нужен для части программ — например EPOS (по базе DAAD; страны из списка OECD-DAC); другие программы DAAD опыта не требуют. Сроки у программ разные — обычно июль–октябрь. Какая программа подходит именно вам и участвует ли в ней Узбекистан — смотрите в базе стипендий DAAD (daad.de).', 'DAAD is not one scholarship but many programmes. Two years of work experience (after the bachelor’s) is required for some of them — e.g. EPOS (per the DAAD database; OECD-DAC countries); other DAAD programmes do not require it. Dates differ by programme — usually July–October. Which programme fits you and whether Uzbekistan takes part — see the DAAD scholarship database (daad.de).', 'DAAD — bitta stipendiya emas, koʻp dasturlar. 2 yillik ish tajribasi (bakalavrdan keyin) ba’zi dasturlar uchun kerak — masalan EPOS (DAAD bazasiga koʻra; OECD-DAC roʻyxatidagi davlatlar); boshqa DAAD dasturlari tajribani talab qilmaydi. Muddatlar dasturga qarab farq qiladi — odatda iyul–oktabr. Sizga qaysi dastur mos va Oʻzbekiston ishtirok etadimi — DAAD stipendiya bazasida (daad.de) koʻring.'),
    url: 'https://www.daad.de', src: 'https://www.daad.de', v: [] }),
  G({ id: 'erasmus', name: T('Erasmus Mundus (совместные магистерские программы)', 'Erasmus Mundus (joint master’s programmes)', 'Erasmus Mundus (qoʻshma magistratura dasturlari)'),
    countries: ['FR', 'DE', 'IT', 'ES', 'NL', 'BE', 'SE', 'FI', 'PL', 'CZ', 'AT', 'HU', 'IE'], degrees: ['master'], dl: { master: [1, 15] }, start: { master: [9, 0] },
    lang: T('Обычно IELTS 6.5 (у каждой программы свой минимум)', 'Usually IELTS 6.5 (each programme sets its own minimum)', 'Odatda IELTS 6.5 (har bir dasturning oʻz minimumi bor)'),
    covers: T('Обычно полное финансирование: обучение, дорога, ежемесячное содержание', 'Usually full funding: tuition, travel, monthly allowance', 'Odatda toʻliq moliyalashtirish: oʻqish, yoʻl, oylik stipendiya'),
    note: T('Заявку подают в каждую программу отдельно; сроки у программ разные — октябрь–январь. Ограничений по возрасту нет.', 'You apply to each programme separately; dates differ — October–January. There is no age limit.', 'Har bir dasturga alohida topshiriladi; muddatlar har xil — oktabr–yanvar. Yosh chegarasi yoʻq.'),
    url: 'https://erasmus-plus.ec.europa.eu', src: 'https://erasmus-plus.ec.europa.eu', v: [] }),
  G({ id: 'sh', name: T('Stipendium Hungaricum (Венгрия)', 'Stipendium Hungaricum (Hungary)', 'Stipendium Hungaricum (Vengriya)'), countries: ['HU'], degrees: ['bachelor', 'master'],
    dl: { bachelor: [1, 15], master: [1, 15] }, start: { bachelor: [9, 0], master: [9, 0] },
    lang: T('Язык программы (чаще английский, IELTS около 6.0); у вузов могут быть вступительные экзамены', 'Language of the programme (often English, IELTS about 6.0); universities may add entrance exams', 'Dastur tili (koʻpincha ingliz, IELTS taxminan 6.0); oliygohlarda kirish imtihonlari boʻlishi mumkin'),
    covers: T('Обучение, ежемесячная стипендия, общежитие или жилищная помощь, медстраховка', 'Tuition, monthly stipend, dormitory or housing allowance, health insurance', 'Oʻqish, oylik stipendiya, yotoqxona yoki uy-joy yordami, tibbiy sugʻurta'),
    note: T('Узбекистан участвует (министерство высшего образования; в 2026/27 было 110 мест). Набор 2026/27 закрылся 15 января 2026, на 2027/28 ожидается около 15 января 2027 — дату ещё не объявили, ориентир. Внутренние сроки партнёра в Узбекистане могут быть раньше.', 'Uzbekistan takes part (Ministry of Higher Education; 110 places in 2026/27). The 2026/27 call closed 15 January 2026; for 2027/28 about 15 January 2027 is expected — not announced yet, a benchmark. Local partner deadlines in Uzbekistan may be earlier.', 'Oʻzbekiston ishtirok etadi (Oliy taʼlim vazirligi; 2026/27 da 110 oʻrin). 2026/27 qabuli 2026-yil 15-yanvarda yopilgan, 2027/28 uchun taxminan 2027-yil 15-yanvar kutilmoqda — hali eʼlon qilinmagan, mezon. Oʻzbekistondagi hamkorning ichki muddatlari erta boʻlishi mumkin.'),
    url: 'https://stipendiumhungaricum.hu', src: 'https://stipendiumhungaricum.hu', v: ['uzbekistan', 'previousDeadline'] }),
  G({ id: 'mext', name: T('MEXT — стипендия правительства Японии', 'MEXT — Japanese Government Scholarship', 'MEXT — Yaponiya hukumati stipendiyasi'), countries: ['JP'], degrees: ['bachelor', 'master'],
    ageMax: { bachelor: 24, master: 34 }, dl: { bachelor: [5, 31], master: [5, 31] }, start: { bachelor: [4, 1], master: [4, 1] },
    lang: T('Японский (год подготовки входит) или английский для программ на английском; на отборе — экзамены', 'Japanese (a preparatory year is included) or English for English-taught programmes; exams during selection', 'Yapon tili (tayyorlov yili kiradi) yoki inglizcha dasturlar uchun ingliz tili; tanlovda imtihonlar'),
    covers: T('Обучение, ежемесячная стипендия, перелёт', 'Tuition, monthly stipend, flight', 'Oʻqish, oylik stipendiya, parvoz'),
    note: T('Через Посольство Японии в Ташкенте. Бакалавриат: приём весной–в начале лета (в других странах — апрель–май, срок посольства в Ташкенте — уточнить), старт учёбы — в апреле следующего года (studyinjapan.go.jp: «прибытие в Японию в следующем апреле»). Возраст бакалавриата: родился не ранее 2 апреля 2002 для набора на 2027 (по объявлению посольства Японии), то есть около 24 лет к старту; магистратура — до 34 (не подтверждено).', 'Via the Japanese Embassy in Tashkent. Bachelor’s: applications in spring–early summer (April–May in other countries; the Tashkent embassy’s date — check), studies start the following April (studyinjapan.go.jp: “arriving in Japan next April”). Bachelor’s age: born no earlier than 2 April 2002 for the 2027 call (per a Japanese embassy announcement), i.e. about 24 at the start; master’s up to 34 (not confirmed).', 'Toshkentdagi Yaponiya elchixonasi orqali. Bakalavriat: bahor–yoz boshida qabul (boshqa davlatlarda aprel–may, Toshkent elchixonasi muddati — aniqlang), oʻqish keyingi yil aprelda boshlanadi (studyinjapan.go.jp: «keyingi aprelda Yaponiyaga kelish»). Bakalavriat yoshi: 2027 qabuli uchun 2002-yil 2-apreldan oldin tugʻilmagan (Yaponiya elchixonasi eʼloniga koʻra), yaʼni boshlanishda taxminan 24 yosh; magistratura — 34 gacha (tasdiqlanmagan).'),
    url: 'https://www.studyinjapan.go.jp/en/smap-stopj-applications-undergraduate.html', src: 'https://www.studyinjapan.go.jp/en/smap-stopj-applications-undergraduate.html', v: ['ageMax.bachelor', 'start'] }),
  G({ id: 'csc', name: T('CSC — стипендия правительства Китая', 'CSC — Chinese Government Scholarship', 'CSC — Xitoy hukumati stipendiyasi'), countries: ['CN'], degrees: ['bachelor', 'master'],
    ageMax: { bachelor: 25, master: 35 }, dl: { bachelor: [3, 31], master: [3, 31] }, start: { bachelor: [9, 0], master: [9, 0] },
    lang: T('HSK 4–5 для программ на китайском; для программ на английском — IELTS/TOEFL (минимум у вуза)', 'HSK 4–5 for Chinese-taught programmes; IELTS/TOEFL for English-taught (the university sets the minimum)', 'Xitoy tilidagi dasturlar uchun HSK 4–5; inglizcha dasturlar uchun IELTS/TOEFL (minimumni oliygoh belgilaydi)'),
    covers: T('Обучение, общежитие, ежемесячное содержание, страховка', 'Tuition, accommodation, monthly allowance, insurance', 'Oʻqish, yotoqxona, oylik stipendiya, sugʻurta'),
    note: T('Подача через сайт CSC и/или через выбранный вуз; сроки зависят от вуза и тип программы (декабрь–апрель). Возраст (Chinese University Program): в источниках бакалавриат — «моложе 25» (или «до 25»), магистратура — «моложе 35» (или «до 35»); граничный возраст 25/35 официально не подтверждён — проверьте на campuschina.org, в других программах CSC и у отдельных вузов рамки другие. Сроки программы — с начала января до начала апреля.', 'Applications via the CSC site and/or the chosen university; dates depend on the university and programme type (December–April). Age (Chinese University Program): sources say bachelor’s “under 25” (or “up to 25”), master’s “under 35” (or “up to 35”); the borderline age 25/35 is not officially confirmed — check campuschina.org; other CSC programmes and some universities use other limits. The programme window runs from early January to early April.', 'CSC sayti va/yoki tanlangan oliygoh orqali; muddatlar oliygoh va dastur turiga bogʻliq (dekabr–aprel). Yosh (Chinese University Program): manbalarda bakalavriat — «25 dan kichik» (yoki «25 gacha»), magistratura — «35 dan kichik» (yoki «35 gacha»); 25/35 chegara yoshi rasman tasdiqlanmagan — campuschina.org da tekshiring; boshqa CSC dasturlari va ayrim oliygohlarda chegara boshqa. Dastur muddati yanvar boshidan aprel boshigacha.'),
    url: 'https://www.campuschina.org', src: 'https://www.campuschina.org/content/details3_74779.html', v: [] }),
  G({ id: 'gks', name: T('GKS — правительственная стипендия Кореи', 'GKS — Global Korea Scholarship', 'GKS — Koreya hukumati stipendiyasi'), countries: ['KR'], degrees: ['bachelor', 'master'],
    ageMax: { bachelor: 24, master: 39 }, gpaMin: { bachelor: 65 }, dl: { bachelor: [9, 30], master: [3, 1] }, start: { bachelor: [3, 1], master: [9, 0] },
    lang: T('Корейский (год языковой подготовки входит); для программ на английском — английский', 'Korean (a year of language training is included); English for English-taught programmes', 'Koreys tili (bir yillik til tayyorlovi kiradi); inglizcha dasturlar uchun ingliz tili'),
    covers: T('Перелёт, ежемесячное содержание, обучение, год языка, страховка', 'Airfare, monthly allowance, tuition, language year, insurance', 'Parvoz, oylik stipendiya, oʻqish, til yili, sugʻurta'),
    note: T('Бакалавриат (GKS-U): два трека — через Посольство Кореи (срок обычно около 30 сентября, у отдельных посольств сдвигается на октябрь) и через вуз (срок около конца октября). Возраст — младше 25 лет (в объявлении 2026 года: родился не ранее 1 марта 2001, то есть для следующего набора не ранее 1 марта 2002), оценка — в условиях GKS-U указано «80% или топ-20%» для 100-балльной шкалы, для шкал 4.0 и 5.0 — CGPA 2.64 из 4.0 и 3.23 из 5.0 (около 65%); мы считаем порог мягко (около 65%, не жёстко), сверьте со своей шкалой на studyinkorea.go.kr / NIIED. Год языковой подготовки обычно начинается в марте — уточнить. Магистратура (GKS-G) — весной, возраст до 40 не подтверждён. Сроки и квоты меняются — studyinkorea.go.kr и посольство Кореи в Ташкенте.', 'Bachelor’s (GKS-U): two tracks — via the Korean Embassy (deadline usually about 30 September; some embassies move it to October) and via a university (about the end of October). Age — under 25 (the 2026 notice: born no earlier than 1 March 2001, i.e. no earlier than 1 March 2002 for the next call), grades — the GKS-U conditions give “80% or top 20%” for a 100-point scale, and CGPA 2.64 of 4.0 and 3.23 of 5.0 for the other scales (about 65%); we treat the threshold softly (about 65%, not a hard filter) — check it against your own scale on studyinkorea.go.kr / NIIED. The language year usually starts in March — check. Master’s (GKS-G) — in spring, age under 40 not confirmed. Dates and quotas change — studyinkorea.go.kr and the Korean Embassy in Tashkent.', 'Bakalavriat (GKS-U): ikki trek — Koreya elchixonasi orqali (muddat odatda 30-sentabr atrofida, ayrim elchixonalarda oktabrga suriladi) va oliygoh orqali (oktabr oxiri atrofida). Yosh — 25 dan kichik (2026 eʼloni: 2001-yil 1-martdan oldin tugʻilmagan, yaʼni keyingi qabul uchun 2002-yil 1-martdan oldin emas), baho — GKS-U shartlarida 100 ballik shkala uchun «80% yoki top-20%», 4.0 va 5.0 shkalalari uchun 4.0 dan CGPA 2.64 va 5.0 dan 3.23 (taxminan 65%); chegarani yumshoq hisoblaymiz (taxminan 65%, qatʼiy emas) — oʻz shkalangiz boʻyicha studyinkorea.go.kr / NIIED da tekshiring. Til yili odatda martda boshlanadi — aniqlang. Magistratura (GKS-G) — bahorda, 40 yoshgacha tasdiqlanmagan. Muddat va kvotalar oʻzgaradi — studyinkorea.go.kr va Koreya elchixonasi Toshkentda.'),
    url: 'https://www.studyinkorea.go.kr', src: 'https://www.studyinkorea.go.kr', v: ['ageMax.bachelor'] }),
  G({ id: 'turkiye', name: T('Türkiye Bursları (стипендия Турции)', 'Türkiye Scholarships (Türkiye Bursları)', 'Türkiye Bursları (Turkiya stipendiyasi)'), countries: ['TR'], degrees: ['bachelor', 'master'],
    ageMax: { bachelor: 21, master: 30 }, gpaMin: { bachelor: 70, master: 75 }, dl: { bachelor: [2, 20], master: [2, 20] }, start: { bachelor: [9, 0], master: [9, 0] },
    ann: { bachelor: { deadline: '2026-02-20', start: '2026-09' }, master: { deadline: '2026-02-20', start: '2026-09' } },
    lang: T('Турецкий (год языковой подготовки входит); для программ на английском — английский', 'Turkish (a language preparation year is included); English for English-taught programmes', 'Turk tili (til tayyorlov yili kiradi); inglizcha dasturlar uchun ingliz tili'),
    covers: T('Обучение, жильё, ежемесячная стипендия, медстраховка, перелёт, год турецкого', 'Tuition, housing, monthly stipend, health insurance, flight, Turkish language year', 'Oʻqish, uy-joy, oylik stipendiya, tibbiy sugʻurta, parvoz, turk tili yili'),
    note: T('Подача на turkiyeburslari.gov.tr обычно с 10 января по 20 февраля. Возраст на дату окончания подачи: бакалавриат до 21, магистратура до 30; средний балл около 70% (бакалавриат), 75% (магистратура), 90% (медицина). Цифры по пересказам — сверить с сайтом.', 'Apply on turkiyeburslari.gov.tr, usually 10 January–20 February. Age at the closing date: bachelor’s under 21, master’s under 30; GPA about 70% (bachelor’s), 75% (master’s), 90% (health sciences). Figures are from secondary summaries — check the site.', 'turkiyeburslari.gov.tr da odatda 10-yanvardan 20-fevralgacha. Yopilish sanasidagi yosh: bakalavriat 21 gacha, magistratura 30 gacha; oʻrtacha ball taxminan 70% (bakalavriat), 75% (magistratura), 90% (tibbiyot). Raqamlar ikkilamchi manbalardan — saytda tekshiring.'),
    url: 'https://www.turkiyeburslari.gov.tr', src: 'https://www.turkiyeburslari.gov.tr', v: ['deadline'] }),
  G({ id: 'fulbright', name: T('Fulbright (магистратура в США)', 'Fulbright (US master’s)', 'Fulbright (AQShda magistratura)'), countries: ['US'], degrees: ['master'],
    dl: { master: [5, 25] }, start: { master: [8, 1] },
    lang: T('Английский — тест TOEFL/IELTS по требованиям программы; на отборе — собеседование', 'English — TOEFL/IELTS as the programme requires; interview during selection', 'Ingliz tili — dastur talabiga koʻra TOEFL/IELTS; tanlovda suhbat'),
    covers: T('Обучение, содержание, перелёт, страховка — состав уточнить в объявлении', 'Tuition, stipend, travel, insurance — see the call for details', 'Oʻqish, stipendiya, yoʻl, sugʻurta — tafsilotlar eʼlonda'),
    note: T('Foreign Student Program через Посольство США: гражданин Узбекистана, проживает в стране, есть диплом бакалавра; не для врачебной практики с пациентами. Прошлый срок — конец мая; следующий набор — уточнить.', 'Foreign Student Program via the US Embassy: Uzbek citizen living in the country with a bachelor’s degree; not for direct patient-care medicine. The last deadline was late May; the next call — check.', 'AQSH elchixonasi orqali Foreign Student Program: Oʻzbekiston fuqarosi, mamlakatda yashaydi, bakalavr diplomi bor; bemor bilan bevosita tibbiyot uchun emas. Oxirgi muddat — may oxiri; keyingi qabul — aniqlang.'),
    url: 'https://uz.usembassy.gov', src: 'https://uz.usembassy.gov', v: [] }),
  // Australia Awards убран: участие Узбекистана не подтверждено (Study Australia называет «ряд развивающихся стран», список — на сайте DFAT, Узбекистан в найденных источниках не назван)
  G({ id: 'ru_quota', name: T('Квота «Образование в России»', '“Education in Russia” quota', '«Education in Russia» kvotasi'), countries: ['RU'], degrees: ['bachelor', 'master'],
    dl: { bachelor: [1, 15], master: [1, 15] }, start: { bachelor: [9, 0], master: [9, 0] },
    lang: T('Русский (подготовительный год входит, если не хватает уровня) и вступительные испытания вуза', 'Russian (a preparatory year is included if the level is not enough) and university entrance tests', 'Rus tili (daraja yetmasa tayyorlov yili kiradi) va oliygoh kirish sinovlari'),
    covers: T('Бесплатное обучение; стипендия и общежитие — зависят от вуза и года', 'Free tuition; stipend and dormitory depend on the university and year', 'Bepul oʻqish; stipendiya va yotoqxona oliygoh va yilga bogʻliq'),
    note: T('Срок подачи на 2027/28 официально ещё не подтверждён (в неофициальных обзорах — декабрь 2026 или январь 2027); ориентир ниже примерный. Подача — на education-in-russia.com, отбор проводит представительство Россотрудничества в Узбекистане. Следите за объявлением.', 'The 2027/28 deadline is not officially confirmed yet (unofficial guides say December 2026 or January 2027); the date below is approximate. Apply on education-in-russia.com; selection is run by the Rossotrudnichestvo office in Uzbekistan. Watch for the announcement.', '2027/28 uchun muddat rasman tasdiqlanmagan (norasmiy sharhlarda 2026-yil dekabr yoki 2027-yil yanvar); quyidagi sana taxminiy. education-in-russia.com orqali topshiriladi, tanlovni Rossotrudnichestvoning Oʻzbekistondagi vakolatxonasi oʻtkazadi. Eʼlonni kuzating.'),
    url: 'https://education-in-russia.com', src: 'https://education-in-russia.com', v: [] }),
  G({ id: 'eiffel', name: T('Eiffel (магистратура во Франции)', 'Eiffel (French master’s)', 'Eiffel (Fransiyada magistratura)'), countries: ['FR'], degrees: ['master'],
    ageMax: { master: 29 }, dl: { master: [1, 8] }, start: { master: [9, 0] },
    lang: T('Язык программы (французский B2 или английский)', 'Language of the programme (French B2 or English)', 'Dastur tili (frantsuz tili B2 yoki ingliz tili)'),
    covers: T('Ежемесячное содержание, перелёт, страховка (обучение обычно по условиям вуза)', 'Monthly allowance, flight, insurance (tuition per the university terms)', 'Oylik stipendiya, parvoz, sugʻurta (oʻqish oliygoh shartlariga koʻra)'),
    note: T('Заявку подаёт французский вуз, а не студент (подтверждено Campus France): нужно выбрать вуз и обратиться в международный отдел; у вуза свой, более ранний срок. Общий срок набора на 2027 — около 6–8 января 2027 (две даты на сайте Campus France). Возраст для магистратуры: по текущим страницам Campus France до 29 лет, но в других материалах — 25: не подтверждено, проверьте.', 'The French university submits the file, not the student (confirmed by Campus France): pick a university and contact its international office; the university sets its own, earlier deadline. The overall 2027 call closes about 6–8 January 2027 (two dates on Campus France). Master’s age: current Campus France pages say up to 29, other materials say 25 — not confirmed, check.', 'Arizani talaba emas, Fransiya oliygohi topshiradi (Campus France tasdiqlagan): oliygohni tanlab xalqaro boʻlimga murojaat qiling; oliygohning oʻz, ertaroq muddati bor. 2027 uchun umumiy qabul taxminan 2027-yil 6–8 yanvarda yopiladi (Campus France saytida ikki sana). Magistratura yoshi: Campus France joriy sahifalarida 29 gacha, boshqa materiallarda 25 — tasdiqlanmagan, tekshiring.'),
    url: 'https://www.campusfrance.org/en/the-france-excellence-eiffel-scholarship-program', src: 'https://www.campusfrance.org/en/actu/call-for-france-excellence-eiffel-applications-2027', v: [] }),
  G({ id: 'nu_kz', name: T('Nazarbayev University (грант для иностранцев)', 'Nazarbayev University (grant for international students)', 'Nazarbayev University (xorijiy talabalar granti)'), countries: ['KZ'], degrees: ['bachelor'],
    dl: { bachelor: [3, 1] }, start: { bachelor: [9, 0] },
    lang: T('Английский (IELTS/TOEFL) и вступительный тест NUET', 'English (IELTS/TOEFL) and the NUET entrance test', 'Ingliz tili (IELTS/TOEFL) va NUET kirish testi'),
    covers: T('Грант для иностранцев (обучение, общежитие, стипендия) — объём уточнить', 'Grant for international students (tuition, dorm, stipend) — check the scope', 'Xorijiy talabalar granti (oʻqish, yotoqxona, stipendiya) — hajmini aniqlang'),
    note: T('На nu.edu.kz нет подтверждённого «гранта для иностранцев» с отдельным сроком: финансовая помощь распределяется университетом по критериям и бюджету, для рассмотрения нужен NUET/SAT и английский (IELTS/TOEFL, у платной программы минимум IELTS 6.0). Приём заявок на 2027/28 открыт с октября 2026, даты на сайте противоречат друг другу — срок ниже примерный, проверьте на nu.edu.kz.', 'nu.edu.kz shows no confirmed “grant for international students” with its own deadline: financial aid is allocated by the university by criteria and budget; NUET/SAT and English (IELTS/TOEFL, IELTS 6.0 for the fee-paying track) are needed. Applications for 2027/28 opened in October 2026; dates on the site are inconsistent — the date below is approximate, check nu.edu.kz.', 'nu.edu.kz da alohida muddatli tasdiqlangan «xorijiy talabalar granti» yoʻq: moliyaviy yordamni universitet mezon va byudjetga koʻra taqsimlaydi; NUET/SAT va ingliz tili (IELTS/TOEFL, pullik trekda IELTS 6.0) kerak. 2027/28 uchun arizalar 2026-yil oktabrdan ochiq, saytdagi sanalar bir-biriga zid — quyidagi muddat taxminiy, nu.edu.kz da tekshiring.'),
    url: 'https://nu.edu.kz/admissions/how-to-apply/foundation-undergraduate/financial-aid-end-scholarships/', src: 'https://nu.edu.kz/admissions/how-to-apply/foundation-undergraduate/financial-aid-end-scholarships/', v: [] }),
  G({ id: 'it_dsu', name: T('Италия: региональная стипендия DSU', 'Italy: DSU regional scholarship', 'Italiya: DSU mintaqaviy stipendiyasi'), countries: ['IT'], degrees: ['bachelor', 'master'],
    dl: { bachelor: [9, 7], master: [9, 7] }, start: { bachelor: [9, 0], master: [9, 0] },
    lang: T('Не отдельный язык: нужен зачисленный студент вуза Италии', 'No separate language test: you must already be enrolled at an Italian university', 'Alohida til testi yoʻq: Italiya oliygohiga qabul qilingan boʻlish kerak'),
    covers: T('Скидка на сборы, питание, жильё, денежная часть — зависит от региона и дохода семьи', 'Fee waiver, meals, housing, a cash part — depends on the region and family income', 'Yigʻim chegirmasi, ovqat, uy-joy, pul qismi — mintaqa va oila daromadiga bogʻliq'),
    note: T('Подача — в год поступления, после зачисления; сроки у каждого региона свои: например в Тоскане на 2026/27 приём шёл с 20 июля до 7 сентября 2026 (ARDSU Toscana / Università di Firenze), в Милане сроки по жилью — конец июля–август. Для иностранцев нужны документы о доходе семьи, переведённые и легализованные — уточнить в вузе и у региональной службы DSU.', 'Applied for in the year of entry, after enrolment; each region has its own dates: e.g. in Tuscany for 2026/27 applications ran from 20 July to 7 September 2026 (ARDSU Toscana / Università di Firenze); Milan housing dates are late July–August. International students need family-income documents, translated and legalised — check with the university and the regional DSU body.', 'Qabul yilida, oliygohga yozilgandan keyin topshiriladi; har bir mintaqaning oʻz muddati bor: masalan Toskanada 2026/27 uchun arizalar 2026-yil 20-iyuldan 7-sentabrgacha (ARDSU Toscana / Università di Firenze), Milanda turar joy muddatlari iyul oxiri–avgust. Xorijiy talabalar uchun tarjima qilingan va legallashtirilgan oila daromadi hujjatlari kerak — oliygoh va mintaqaviy DSU idorasidan aniqlang.'),
    url: 'https://www.universitaly.it', src: 'https://www.dsu.toscana.it/documents/d/ardsu/faq_2026_2027', v: [] }),
];

// ---------- подготовка: ориентиры по времени ----------
// Это ориентиры, а не гарантия. check:true = нет официальной цифры, наше допущение.
const PREP = {
  ielts: { hoursPerBand: 200, minWeeks: 4, resultDays: [3, 13], check: true, year: 2026,
    note: T('Ориентир: около 200 часов занятий на 1 балл IELTS (Cambridge указывает ~200 часов на уровень CEFR; IELTS.org подчёркивает, что единого срока нет — зависит от уровня, родного языка и режима). Результат экзамена приходит за 3–13 дней.', 'Benchmark: about 200 hours of study per 1 IELTS band (Cambridge cites ~200 hours per CEFR level; IELTS.org stresses there is no single answer — it depends on level, first language and routine). Results arrive in 3–13 days.', 'Mezon: IELTS ning 1 balli uchun taxminan 200 soat mashgʻulot (Cambridge CEFR darajasi uchun ~200 soat deydi; IELTS.org yagona muddat yoʻqligini taʼkidlaydi — daraja, ona til va tartibga bogʻliq). Natija 3–13 kunda keladi.'),
    src: ['https://ielts.org/news-and-insights/how-long-will-it-take-to-get-the-ielts-band-score-i-need', 'https://www.cambridgeenglish.org'] },
  sat: { hoursPerGain: 20, pointsPerGain: 115, baseline: 1000, minHours: 60, minWeeks: 8, check: true, year: 2026,
    note: T('Ориентир: College Board и Khan Academy связали 20 часов официальной практики SAT со средним ростом ~115 баллов (это корреляция, не гарантия). Мы берём не менее 60 часов и 8 недель на формат и пробные тесты — наше допущение.', 'Benchmark: College Board and Khan Academy linked 20 hours of official SAT practice to an average ~115-point gain (a correlation, not a guarantee). We use at least 60 hours and 8 weeks for format and mock tests — our assumption.', 'Mezon: College Board va Khan Academy rasmiy SAT mashqlarining 20 soatini oʻrtacha ~115 ball oʻsishi bilan bogʻladi (bu korrelyatsiya, kafolat emas). Format va sinov testlari uchun kamida 60 soat va 8 hafta olamiz — bizning taxminimiz.'),
    src: ['https://newsroom.collegeboard.org/new-data-links-20-hours-personalized-official-sat-practice-khan-academy-115-point-average-score', 'https://satsuite.collegeboard.org'],
    months: [3, 5, 8, 10, 11, 12] },
  // немецкий: накопленные учебные часы по 45 минут для уровней (Goethe-Institut, оценка; источники расходятся)
  // units — диапазон [мин, макс] накопленных уроков по 45 минут до уровня; в планировании берём верхнюю границу.
  // Подтверждено страницами Goethe-Institut: B1 — 350–650 уроков, B2 — 600–800 уроков (разные институты называют 450 и 600 как «опытные значения»).
  // Для A1, A2, C1 диапазона на официальных страницах не нашли — часов нет, показываем «уточнить».
  german: { units: { B1: [350, 650], B2: [600, 800] }, unitMin: 45, check: true, year: 2026,
    note: T('Ориентир Goethe-Institut (уроки по 45 минут, накопленно с нуля): до B1 — примерно 350–650 уроков, до B2 — 600–800 (на страницах разных институтов также «опытные значения» 450 для B1 и 600 для B2); зависит от родного языка и режима. Для плана берём верхнюю границу диапазона.', 'Goethe-Institut benchmark (45-minute units, cumulative from zero): to B1 about 350–650 units, to B2 600–800 (pages of different institutes also give “experience values” of 450 for B1 and 600 for B2); depends on your first language and routine. The plan uses the upper end of the range.', 'Goethe-Institut mezoni (45 daqiqalik darslar, noldan jamlanma): B1 gacha taxminan 350–650 dars, B2 gacha 600–800 (turli institutlar sahifalarida B1 uchun 450, B2 uchun 600 «tajriba qiymatlari» ham keltirilgan); ona til va tartibga bogʻliq. Rejada diapazonning yuqori chegarasi olinadi.'),
    src: ['https://www.goethe.de/ins/ba/de/m/spr/prf/ogf.html', 'https://www.goethe.de/ins/no/de/spr/prf/gzb1/inf.html'] },
  // остальные языки: нет надёжной цифры
  otherLang: { check: true,
    note: T('Для этого языка надёжной нормы часов мы не нашли — сроки уточнить у курсов.', 'We found no reliable hours norm for this language — ask the course providers for timing.', 'Bu til uchun ishonchli soat normasini topmadik — muddatni kurslardan aniqlang.') },
  docs: { weeks: [4, 8], check: true,
    note: T('Ориентир: апостиль и нотариальный перевод аттестата или диплома занимают несколько недель — начинайте за 2 месяца до подачи. Точный срок — в Минюсте и бюро переводов.', 'Benchmark: apostille and notarised translation of the certificate or diploma take several weeks — start 2 months before applying. The exact time — ask the Ministry of Justice and the translation bureau.', 'Mezon: attestat yoki diplomga apostil va notarial tarjima bir necha hafta oladi — topshirishdan 2 oy oldin boshlang. Aniq muddat — Adliya vazirligi va tarjima byurosida.'),
    src: ['https://www.adliya.uz'] },
  letter: { weeks: [3, 5], recsWeeks: 4, check: true,
    note: T('Ориентир (наше допущение): мотивационное письмо — 3–5 недель с 2–3 черновиками; рекомендателей просите за 4 недели до срока.', 'Benchmark (our assumption): a motivation letter takes 3–5 weeks with 2–3 drafts; ask referees 4 weeks before the deadline.', 'Mezon (bizning taxmin): motivatsion xat — 2–3 qoralama bilan 3–5 hafta; tavsiyachilardan muddatdan 4 hafta oldin soʻrang.'),
    src: [] },
};
const SAT_BENCH_NOTE = T('Многие вузы США делают SAT необязательным, но сильный балл помогает; правило этого года — на сайте вуза.', 'Many US universities are test-optional, but a strong score helps; this year’s policy is on the university website.', 'AQShning koʻp oliygohlarida SAT ixtiyoriy, ammo yuqori ball yordam beradi; joriy yil qoidasi oliygoh saytida.');

// ---------- направления с особыми требованиями ----------
const PORTFOLIO_FIELDS = ['design', 'arch', 'media', 'fineart', 'music', 'film', 'fashion', 'gamedev'];
const BUSINESS_FIELDS = ['biz', 'fin', 'acc', 'marketing', 'intlbiz', 'pm', 'fintech', 'hr', 'sales', 'logist', 'ecommerce', 'startup', 'trade', 'realestate', 'agribiz'];
const MED_FIELDS = ['med', 'dent'];
const GMAT_COUNTRIES = ['US', 'CA', 'GB', 'FR', 'ES', 'NL', 'CH', 'SG', 'HK'];
const GRE_COUNTRIES = ['US'];

// ---------- экзамены (календарь) ----------
const EXAMS = {
  sat: { months: PREP.sat.months, url: 'https://satsuite.collegeboard.org', src: 'https://satsuite.collegeboard.org', year: 2026, check: true,
    name: T('SAT — сессия (даты на сайте College Board)', 'SAT — test date (see the College Board site)', 'SAT — sessiya (sanalar College Board saytida)') },
  ielts: { url: 'https://ielts.org', src: 'https://ielts.org', year: 2026, check: true,
    name: T('IELTS — экзамен (даты в центрах IDP / British Council, несколько раз в месяц)', 'IELTS — exam (dates at IDP / British Council centres, several per month)', 'IELTS — imtihon (IDP / British Council markazlarida sanalar, oyiga bir necha marta)') },
};

// официальные сайты по странам (из start-data.js START_RULES.src), год сверки 2026
const SRC = {
  US: 'https://www.commonapp.org', CA: 'https://future.utoronto.ca', GB: 'https://www.ucas.com', IE: 'https://www.cao.ie', DE: 'https://www.uni-assist.de',
  AT: 'https://studyinaustria.at', CH: 'https://ethz.ch/en/studies/bachelor.html', NL: 'https://www.studyinholland.nl', BE: 'https://www.studyinflanders.be',
  SE: 'https://www.universityadmissions.se', FI: 'https://studyinfinland.fi', FR: 'https://www.campusfrance.org', IT: 'https://www.universitaly.it',
  ES: 'https://www.universidades.gob.es', HU: 'https://stipendiumhungaricum.hu', PL: 'https://study.gov.pl', CZ: 'https://www.studyin.cz',
  KR: 'https://www.studyinkorea.go.kr', JP: 'https://www.studyinjapan.go.jp', CN: 'https://www.campuschina.org', HK: 'https://www.hku.hk',
  SG: 'https://www.nus.edu.sg/oam', MY: 'https://educationmalaysia.gov.my', TR: 'https://www.turkiyeburslari.gov.tr', AE: 'https://www.ku.ac.ae',
  QA: 'https://www.qu.edu.qa', SA: 'https://www.kaust.edu.sa', AU: 'https://www.studyaustralia.gov.au', NZ: 'https://www.studywithnewzealand.govt.nz',
  RU: 'https://education-in-russia.com', KZ: 'https://www.gov.kz', UZ: 'https://uzbmb.uz',
};

module.exports = { SRC, T, NAMES, DOCS, ROUTES, LOCAL, COST, GPA, SAT_RANGE, ROWS, START_MD, DL_NOTE, VISA, VD, GRANTS, PREP, SAT_BENCH_NOTE,
  PORTFOLIO_FIELDS, BUSINESS_FIELDS, MED_FIELDS, GMAT_COUNTRIES, GRE_COUNTRIES, EXAMS, TOEFL_OF, WHERE };

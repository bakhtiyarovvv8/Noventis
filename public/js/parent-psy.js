// Тест для родителя «Что вы видите в ребёнке» (/parent без ?pair=). Отдельный от детского: вопросы о наблюдаемом поведении ребёнка
// (взрослый надёжнее описывает поступки, чем угадывает интересы), а не пересказ детского теста.
// Основа: интересы — модель Холланда RIASEC (6 типов: практик, исследователь, творец, помощник, лидер, организатор), по 2 наблюдаемых поведения на тип;
// готовность к учёбе вдали от дома: самостоятельность и устойчивость — наблюдаемые навыки; собственная мотивация — по идеям теории самодетерминации (автономная мотивация);
// условия семьи — бюджет, страны, приоритеты, тревоги, кто принимает решение. Это ориентир для разговора, не психологическая диагностика.
// Без DOM: window.PSY = { QUESTIONS, FREQ, result(answers) }. Тексты {ru,en,uz}; показывать через tx().
// Нужны (подключать раньше): data.js (FIELDS, AREAS), abroad.js (COUNTRIES, GRANT_INFO) — для бюджета и грантов.
// Сравнение «ребёнок — родитель» по ссылке (/parent?pair=) идёт по детскому дереву (adaptive-parent.js), этот тест его не трогает.
(function (root) {
  'use strict';
  const T = (ru, en, uz) => ({ ru, en, uz });

  // шкала частоты для наблюдаемого поведения; 'na' — «не знаю / не замечал(а)» (в подсчёт не идёт)
  const FREQ = [
    { v: '0', t: T('Почти никогда', 'Almost never', 'Deyarli heç qaçon') },
    { v: '1', t: T('Иногда', 'Sometimes', 'Baʼzan') },
    { v: '2', t: T('Часто', 'Often', 'Köpinça') },
    { v: '3', t: T('Почти всегда', 'Almost always', 'Deyarli har doim') },
    { v: 'na', t: T('Не знаю', 'I don’t know', 'Bilmayman') },
  ];

  const BLOCK = {
    see: T('Что вы замечаете', 'What you notice', 'Nimani sezasiz'),
    ready: T('Готовность', 'Readiness', 'Tayyorlik'),
    facts: T('Учёба', 'Studies', 'Öqiş'),
    family: T('Семья', 'Family', 'Oila'),
  };

  // f — частотный вопрос (шкала FREQ); type single/multi — свои варианты. r — тип RIASEC, s — шкала готовности.
  const f = (id, block, q, extra) => ({ id, block, type: 'freq', q, ...extra });
  const QUESTIONS = [
    // --- 1. Наблюдаемое поведение: интересы (RIASEC) ---
    f('r1', 'see', T('Ребёнок сам чинит, собирает или разбирает вещи и технику', 'Your child fixes, builds or takes apart things and gadgets on their own', 'Farzandingiz buyumlar va texnikani özi tuzatadi, yiğadi yoki qismlarga ajratadi'), { r: 'R' }),
    f('r2', 'see', T('Занимается делом руками: мастерит, готовит, ухаживает за растениями или животными', 'Does hands-on things: making, cooking, caring for plants or animals', 'Qöl bilan işlaydi: yasaydi, ovqat pişiradi, ösimlik yoki hayvonlarga qaraydi'), { r: 'R' }),
    f('i1', 'see', T('Сам ищет ответы на то, что заинтересовало: видео, книги, опыты', 'Looks for answers on their own about things that caught their interest: videos, books, experiments', 'Qiziqtirgan narsalarga javobni özi qidiradi: video, kitob, tajribalar'), { r: 'I' }),
    f('i2', 'see', T('Надолго погружается в задачу, головоломку или задачи по математике и физике', 'Gets absorbed for a long time in a problem, a puzzle or maths and physics tasks', 'Masala, boşqotirma yoki matematika va fizika masalalariga uzoq berilib ketadi'), { r: 'I' }),
    f('a1', 'see', T('Рисует, пишет, снимает или сочиняет музыку — без напоминаний', 'Draws, writes, films or makes music — without being reminded', 'Eslatmasdan ham rasm çizadi, yozadi, suratga oladi yoki musiqa bastalaydi'), { r: 'A' }),
    f('a2', 'see', T('Делает по-своему, а не по образцу: оформляет вещи, одежду или комнату в своём стиле', 'Does things their own way rather than by the template: styles their things, clothes or room in their own way', 'Namuna böyiça emas, öziça qiladi: buyumlari, kiyimi yoki xonasini öz uslubida bezaydi'), { r: 'A' }),
    f('s1', 'see', T('Друзья или младшие приходят к ребёнку за помощью и советом', 'Friends or younger kids come to your child for help and advice', 'Döstlari yoki kiçiklar farzandingizga yordam va maslahat sörab keladi'), { r: 'S' }),
    f('s2', 'see', T('Замечает, когда кому-то плохо, и старается помочь', 'Notices when someone is upset and tries to help', 'Kimdir xafa bölsa, sezadi va yordam berişga harakat qiladi'), { r: 'S' }),
    f('e1', 'see', T('Организует других: собирает компанию, берёт на себя главную роль', 'Organises others: gathers a group, takes the lead role', 'Boşqalarni taşkil qiladi: davra yiğadi, boş rolni öz zimmasiga oladi'), { r: 'E' }),
    f('e2', 'see', T('Уговаривает и договаривается: с друзьями, учителями, продавцами', 'Persuades and negotiates: with friends, teachers, sellers', 'Işontiradi va kelişadi: döstlar, öqituvçilar, sotuvçilar bilan'), { r: 'E' }),
    f('c1', 'see', T('Держит вещи и дела в порядке: списки, расписание, аккуратные тетради', 'Keeps things in order: lists, a schedule, neat notebooks', 'Buyum va işlarini tartibda saqlaydi: röyxatlar, jadval, ozoda daftarlar'), { r: 'C' }),
    f('c2', 'see', T('Доводит до конца долгую аккуратную работу: конспекты, таблицы, коллекции', 'Finishes long, careful work: notes, tables, collections', 'Uzoq va puxta işni oxirigaça yetkazadi: konspektlar, jadvallar, kolleksiyalar'), { r: 'C' }),
    // --- 2. Готовность к учёбе вдали от дома ---
    f('rd_self', 'ready', T('Садится за уроки и подготовку сам, без напоминаний', 'Sits down to homework and study on their own, without reminders', 'Dars va tayyorgarlikka eslatmasdan özi ötiradi'), { s: 'auto' }),
    f('rd_life', 'ready', T('Справляется с бытом сам: еда, карманные деньги, свои вещи', 'Handles everyday life alone: food, pocket money, belongings', 'Kundalik işlarni özi uddalaydi: ovqat, çöntak puli, öz buyumlari'), { s: 'auto',
      hint: T('Если вы делаете это за ребёнка — это нормально, просто ответьте как есть', 'If you do this for your child, that’s fine — just answer as it is', 'Agar buni farzandingiz uçun siz qilsangiz — bu odatiy, boriça javob bering') }),
    f('rd_grit', 'ready', T('После неудачи пробует снова, а не бросает', 'After a failure, tries again rather than giving up', 'Muvaffaqiyatsizlikdan keyin taslim bölmay, yana urinib köradi'), { s: 'res' }),
    f('rd_calm', 'ready', T('В трудные моменты (экзамены, ссоры) сохраняет спокойствие', 'Stays calm in hard moments (exams, arguments)', 'Qiyin paytlarda (imtihon, janjal) xotirjamlikni saqlaydi'), { s: 'res' }),
    f('rd_new', 'ready', T('Легко привыкает к новым людям и местам: лагерь, новый класс, поездка', 'Gets used to new people and places easily: a camp, a new class, a trip', 'Yangi odamlar va joylarga tez könikadi: lager, yangi sinf, safar'), { s: 'res' }),
    f('rd_own', 'ready', T('Сам заводит разговор о будущей учёбе или профессии', 'Brings up future studies or a career on their own', 'Kelajakdagi öqiş yoki kasb haqida özi gap oçadi'), { s: 'mot' }),
    f('rd_find', 'ready', T('Сам ищет информацию о вузах, курсах или олимпиадах', 'Looks up information about universities, courses or olympiads on their own', 'Oliygohlar, kurslar yoki olimpiadalar haqida maʼlumotni özi qidiradi'), { s: 'mot' }),
    // --- 3. Учёба: факты ---
    { id: 'english', block: 'facts', type: 'single', q: T('Какой у ребёнка английский сейчас?', 'What is your child’s English like now?', 'Farzandingizning ingliz tili hozir qanday?'), options: [
      { v: 'none', t: T('Почти не знает', 'Hardly any', 'Deyarli bilmaydi') },
      { v: 'basic', t: T('Базовый: простые фразы', 'Basic: simple phrases', 'Boşlanğiç: oddiy iboralar') },
      { v: 'mid', t: T('Средний: смотрит видео, переписывается', 'Intermediate: watches videos, chats', 'Örta: video köradi, yozişadi') },
      { v: 'good', t: T('Свободный или уже есть IELTS', 'Fluent or already has IELTS', 'Erkin yoki IELTS bor') },
      { v: 'na', t: T('Не знаю', 'I don’t know', 'Bilmayman') } ] },
    { id: 'grades', block: 'facts', type: 'single', q: T('Как ребёнок учится в школе?', 'How is your child doing at school?', 'Farzandingiz maktabda qanday öqiydi?'), options: [
      { v: 'top', t: T('Почти одни пятёрки', 'Almost all top marks', 'Deyarli faqat aʼlo') },
      { v: 'good', t: T('В основном 4 и 5', 'Mostly 4s and 5s', 'Asosan 4 va 5') },
      { v: 'mixed', t: T('По-разному, есть тройки', 'Mixed, some 3s', 'Har xil, uçlar ham bor') },
      { v: 'na', t: T('Не знаю', 'I don’t know', 'Bilmayman') } ] },
    // --- 4. Семья ---
    { id: 'budget', block: 'family', type: 'single', q: T('Сколько семья готова тратить в год на учёбу и жизнь?', 'How much can the family spend per year on studies and living?', 'Oila yiliga öqiş va yaşaşga qança sarflay oladi?'),
      hint: T('Примерно, в долларах. Это видите только вы', 'Roughly, in dollars. Only you see this', 'Taxminan, dollarda. Buni faqat siz körasiz'), options: [
      { v: '3', t: T('До $3 000', 'Up to $3,000', '$3 000 gaça') },
      { v: '8', t: T('$3 000 – 8 000', '$3,000 – 8,000', '$3 000 – 8 000') },
      { v: '15', t: T('$8 000 – 15 000', '$8,000 – 15,000', '$8 000 – 15 000') },
      { v: '30', t: T('$15 000 – 30 000', '$15,000 – 30,000', '$15 000 – 30 000') },
      { v: 'max', t: T('Больше $30 000', 'Over $30,000', '$30 000 dan köp') },
      { v: 'grant', t: T('Только если будет грант', 'Only with a grant', 'Faqat grant bölsa') } ] },
    { id: 'regions', block: 'family', type: 'multi', max: 6, q: T('Куда вы готовы отпустить ребёнка учиться?', 'Where are you ready to let your child study?', 'Farzandingizni qayerga öqişga yubora olasiz?'),
      hint: T('Можно выбрать несколько', 'You can pick several', 'Bir neçtasini tanlaş mumkin'), options: [
      { v: 'uz', t: T('Узбекистан', 'Uzbekistan', 'Özbekiston') },
      { v: 'cis', t: T('Россия, Казахстан', 'Russia, Kazakhstan', 'Rossiya, Qozoğiston') },
      { v: 'asia', t: T('Азия: Корея, Япония, Китай, Малайзия', 'Asia: Korea, Japan, China, Malaysia', 'Osiyo: Koreya, Yaponiya, Xitoy, Malayziya') },
      { v: 'me', t: T('Турция и Ближний Восток', 'Türkiye and the Middle East', 'Turkiya va Yaqin Şarq') },
      { v: 'eu', t: T('Европа', 'Europe', 'Yevropa') },
      { v: 'west', t: T('США, Канада, Австралия', 'USA, Canada, Australia', 'AQŞ, Kanada, Avstraliya') } ] },
    { id: 'prio', block: 'family', type: 'multi', max: 2, q: T('Что для вас важнее всего при выборе?', 'What matters most to you in the choice?', 'Tanlovda siz uçun eng muhimi nima?'),
      hint: T('Выберите до двух', 'Pick up to two', 'Ikkitagaça tanlang'), options: [
      { v: 'price', t: T('Цена', 'Price', 'Narx') },
      { v: 'quality', t: T('Качество образования', 'Quality of education', 'Taʼlim sifati') },
      { v: 'job', t: T('Работа после учёбы', 'A job after graduating', 'Öqişdan keyin iş') },
      { v: 'safe', t: T('Безопасность', 'Safety', 'Xavfsizlik') },
      { v: 'near', t: T('Близость к дому', 'Being close to home', 'Uyga yaqinlik') },
      { v: 'prestige', t: T('Престиж вуза', 'University prestige', 'Oliygoh obrösi') } ] },
    { id: 'worry', block: 'family', type: 'multi', max: 3, q: T('Что вас беспокоит больше всего?', 'What worries you most?', 'Sizni eng köp nima taşvişlantiradi?'),
      hint: T('Выберите до трёх', 'Pick up to three', 'Uçtagaça tanlang'), options: [
      { v: 'money', t: T('Хватит ли денег', 'Whether there will be enough money', 'Pul yetarli böladimi') },
      { v: 'lang', t: T('Язык', 'The language', 'Til') },
      { v: 'alone', t: T('Справится ли ребёнок один', 'Whether my child will cope alone', 'Farzandim yolğiz uddalay oladimi') },
      { v: 'safe', t: T('Безопасность', 'Safety', 'Xavfsizlik') },
      { v: 'wrong', t: T('Что выберет не ту профессию', 'Picking the wrong career', 'Notöğri kasb tanlaşi') },
      { v: 'return', t: T('Что не вернётся домой', 'That my child won’t come back home', 'Uyga qaytmasligi') } ] },
    { id: 'decide', block: 'family', type: 'single', q: T('Кто в вашей семье принимает решение об учёбе?', 'Who decides about studies in your family?', 'Oilangizda öqiş haqida kim qaror qiladi?'), options: [
      { v: 'parents', t: T('В основном мы, родители', 'Mostly us, the parents', 'Asosan biz, ota-onalar') },
      { v: 'together', t: T('Вместе с ребёнком', 'Together with the child', 'Farzand bilan birga') },
      { v: 'child', t: T('В основном сам ребёнок', 'Mostly the child', 'Asosan farzandning özi') } ] },
    { id: 'sure', block: 'family', type: 'single', q: T('Насколько вы уверены, что знаете интересы ребёнка?', 'How sure are you that you know your child’s interests?', 'Farzandingiz qiziqişlarini bilişingizga qançalik işonasiz?'), options: [
      { v: 'yes', t: T('Уверены', 'Sure', 'Işonamiz') },
      { v: 'some', t: T('Примерно', 'Roughly', 'Taxminan') },
      { v: 'no', t: T('Скорее нет', 'Not really', 'Unçalik emas') } ] },
  ];

  // ---------- интересы ----------
  const TYPES = {
    R: { n: T('Практик', 'Doer', 'Amaliyotçi'), d: T('Любит делать руками и видеть осязаемый результат: техника, стройка, природа.', 'Likes working with their hands and seeing a tangible result: technology, building, nature.', 'Qöl bilan işlaşni va aniq natijani körişni yaxşi köradi: texnika, quriliş, tabiat.') },
    I: { n: T('Исследователь', 'Thinker', 'Tadqiqotçi'), d: T('Любопытство и анализ: разобраться, почему всё устроено именно так.', 'Curiosity and analysis: figuring out why things work the way they do.', 'Qiziquvçanlik va tahlil: nega hammasi aynan şunday işlaşini tuşuniş.') },
    A: { n: T('Творец', 'Creator', 'Ijodkor'), d: T('Самовыражение и идеи: дизайн, тексты, музыка, видео.', 'Self-expression and ideas: design, writing, music, video.', 'Özini ifoda etiş va ğoyalar: dizayn, matnlar, musiqa, video.') },
    S: { n: T('Помощник', 'Helper', 'Yordamçi'), d: T('Люди и забота: учить, лечить, поддерживать, объяснять.', 'People and care: teaching, healing, supporting, explaining.', 'Odamlar va ğamxörlik: öqitiş, davolaş, qöllab-quvvatlaş, tuşuntiriş.') },
    E: { n: T('Лидер', 'Leader', 'Yetakçi'), d: T('Организовать, убедить, взять ответственность: бизнес, управление, право.', 'Organising, persuading, taking responsibility: business, management, law.', 'Taşkil qiliş, işontiriş, masʼuliyatni oliş: biznes, boşqaruv, huquq.') },
    C: { n: T('Организатор', 'Organiser', 'Taşkilotçi'), d: T('Порядок, системы и точность: финансы, данные, учёт, логистика.', 'Order, systems and precision: finance, data, accounting, logistics.', 'Tartib, tizim va aniqlik: moliya, maʼlumotlar, hisob, logistika.') },
  };
  const ORDER = ['R', 'I', 'A', 'S', 'E', 'C'];
  // тип → области направлений (AREAS из data.js) с весом
  const TYPE_AREAS = {
    R: { eng: 1, agro: .8, ict: .4, serv: .4 }, I: { sci: 1, health: .7, ict: .7, eng: .4 }, A: { arts: 1, hum: .6, soc: .2 },
    S: { edu: 1, health: .6, soc: .6, serv: .3 }, E: { biz: 1, soc: .5, serv: .4 }, C: { ict: .8, biz: .5 },
  };

  // ---------- готовность ----------
  const SCALES = {
    auto: { n: T('Самостоятельность', 'Independence', 'Mustaqillik'),
      tip: {
        low: T('Начните тренировать заранее: пусть ребёнок сам ведёт карманный бюджет на месяц и сам записывается на экзамены. В общежитии это понадобится с первого дня.', 'Start practising early: let your child manage a monthly pocket budget and book their own exams. In a dorm this is needed from day one.', 'Oldindan maşq qilişni boşlang: farzandingiz bir oylik çöntak pulini özi boşqarsin va imtihonlarga özi yozilsin. Yotoqxonada bu birinçi kundan kerak böladi.'),
        mid: T('Основа есть. Передавайте ребёнку по одному «взрослому» делу: оплату, запись к врачу, поездку одному.', 'The basics are there. Hand over one “adult” task at a time: paying bills, booking a doctor, travelling alone.', 'Asos bor. Farzandingizga bittadan «katta» iş topşiring: tölov, şifokorga yoziliş, yolğiz safar.'),
        high: T('Сильная сторона: ребёнок уже многое делает сам — это одно из главных условий спокойной учёбы вдали от дома. Следующий шаг: пусть ребёнок сам составит список документов для поступления.', 'A strength: your child already does a lot alone — one of the key conditions for studying calmly away from home. Next step: let your child draw up the list of admission documents.', 'Kuçli tomoni: farzandingiz köp narsani özi qiladi — bu uydan uzoqda xotirjam öqişning asosiy şartlaridan biri. Keyingi qadam: qabul uçun hujjatlar röyxatini farzandingiz özi tuzsin.') } },
    res: { n: T('Устойчивость', 'Resilience', 'Barqarorlik'),
      tip: {
        low: T('Перед долгим отъездом стоит попробовать короткий: летняя школа, лагерь или курс в другом городе. Так ребёнок привыкнет к новому без большого риска.', 'Before a long move, try a short one: a summer school, a camp or a course in another city. Your child gets used to new things without a big risk.', 'Uzoq safardan oldin qisqasini sinab köring: yozgi maktab, lager yoki boşqa şahardagi kurs. Şunda farzandingiz katta tavakkalsiz yangilikka könikadi.'),
        mid: T('Ребёнок справляется, но не всегда. Помогает привычный распорядок и договорённость созваниваться в определённые дни.', 'Your child copes, but not always. A routine and agreed call days help.', 'Farzandingiz uddalaydi, lekin har doim emas. Odatiy kun tartibi va belgilangan kunlarda qönğiroqlaşiş kelişuvi yordam beradi.'),
        high: T('Сильная сторона: ребёнок умеет пережить неудачу и привыкнуть к новому — это помогает в первый, самый трудный год. Можно заранее обсудить, к кому ребёнок обратится, если в первые недели станет трудно.', 'A strength: your child can get through a setback and adapt — this helps in the first, hardest year. You could talk ahead about who your child will turn to if the first weeks get hard.', 'Kuçli tomoni: farzandingiz muvaffaqiyatsizlikni yengib, yangilikka könika oladi — bu birinçi, eng qiyin yilda yordam beradi. Birinçi haftalarda qiyin bölsa, farzandingiz kimga murojaat qilişini oldindan muhokama qilsangiz böladi.') } },
    mot: { n: T('Собственная мотивация', 'Own motivation', 'Şaxsiy motivatsiya'),
      tip: {
        low: T('Оставьте ребёнку больше места в выборе: предложите самому пройти тест и выбрать 2–3 вуза, а потом обсудите их вместе. Выбор, в котором ребёнок участвовал сам, обычно дольше держит интерес.', 'Give your child more room in the choice: suggest they take the test and pick 2–3 universities, then discuss them together. A choice your child helped make usually keeps interest going longer.', 'Tanlovda farzandingizga köproq örin bering: testdan özi ötib, 2–3 ta oliygohni tanlaşini taklif qiling, keyin ularni birga muhokama qiling. Farzand özi qatnaşgan tanlov odatda qiziqişni uzoqroq saqlaydi.'),
        mid: T('Интерес есть, но неустойчивый. Помогают разговоры о конкретных людях и профессиях: день открытых дверей, встреча со студентом.', 'There is interest, but it comes and goes. Talking about real people and jobs helps: an open day, meeting a student.', 'Qiziqiş bor, lekin barqaror emas. Aniq odamlar va kasblar haqidagi suhbatlar yordam beradi: oçiq eşiklar kuni, talaba bilan uçraşuv.'),
        high: T('Сильная сторона: ребёнок сам думает о будущем. Ваша роль — поддерживать и помогать с информацией. На этой неделе спросите, какие 2–3 вуза ребёнку интересны, и посмотрите их требования вместе.', 'A strength: your child thinks about the future on their own. Your role is to support and help with information. This week, ask which 2–3 universities interest your child and look at their requirements together.', 'Kuçli tomoni: farzandingiz kelajak haqida özi öylaydi. Sizning vazifangiz — qöllab-quvvatlaş va maʼlumot bilan yordam beriş. Şu hafta farzandingizdan qaysi 2–3 ta oliygoh qiziqtirişini sörang va talablarini birga köring.') } },
  };

  // ---------- семья: регионы и бюджет ----------
  const REGIONS = { uz: ['UZ'], cis: ['RU', 'KZ'], asia: ['KR', 'JP', 'CN', 'MY', 'SG', 'HK'], me: ['TR', 'AE', 'QA', 'SA'],
    eu: ['DE', 'AT', 'CH', 'NL', 'BE', 'SE', 'FI', 'FR', 'IT', 'ES', 'HU', 'PL', 'CZ', 'GB', 'IE'], west: ['US', 'CA', 'AU', 'NZ'] };
  const BUDGET = { 3: 3000, 8: 8000, 15: 15000, 30: 30000, max: Infinity, grant: 0 };

  const WORRY = {
    money: T('Деньги: сравните страны с недорогими государственными вузами и гранты в калькуляторе стоимости — плата за обучение в разных странах отличается в десять раз и больше.', 'Money: compare countries with low-cost public universities and grants in the cost calculator — tuition differs between countries by a factor of ten or more.', 'Pul: narx kalkulyatorida arzon davlat oliygohlari bor davlatlar va grantlarni soliştiring — öqiş tölovi davlatlar orasida ön barobar va undan ham köp farq qiladi.'),
    lang: T('Язык: начинайте заранее — подготовка к IELTS требует регулярных занятий; курсы — в разделе «Учебные центры».', 'Language: start early — IELTS preparation takes regular study; courses are in “Learning centres”.', 'Til: oldindan boşlang — IELTS ga tayyorgarlik muntazam maşğulot talab qiladi; kurslar — «Öquv markazlari» bölimida.'),
    alone: T('Самостоятельность: летняя школа или курс в другом городе — хорошая проба до отъезда. Спросите вуз про общежитие для первокурсников и международный офис.', 'Independence: a summer school or a course in another city is a good trial run. Ask the university about first-year housing and its international office.', 'Mustaqillik: yozgi maktab yoki boşqa şahardagi kurs — ketişdan oldin yaxşi sinov. Oliygohdan birinçi kurslar uçun yotoqxona va xalqaro bölim haqida sörang.'),
    safe: T('Безопасность: выбирайте город, где учатся студенты из Узбекистана, и вуз с общежитием. Договоритесь о регулярной связи с первого дня.', 'Safety: choose a city where students from Uzbekistan study and a university with housing. Agree on regular contact from day one.', 'Xavfsizlik: Özbekistondan talabalar öqiydigan şaharni va yotoqxonasi bor oliygohni tanlang. Birinçi kundan muntazam aloqa haqida kelişib oling.'),
    wrong: T('Выбор профессии: пусть ребёнок сам пройдёт тест, потом сравните результаты. Где совпали — опора, где разошлись — повод поговорить.', 'Career choice: let your child take the test, then compare results. Where you agree is a foundation; where you differ is a reason to talk.', 'Kasb tanlovi: farzandingiz testdan özi ötsin, keyin natijalarni soliştiring. Mos kelgan joy — tayanç, farq qilgan joy — suhbat uçun sabab.'),
    return: T('Возвращение: обсудите с ребёнком планы после учёбы заранее и честно — договорённость снижает тревогу у обоих.', 'Coming back: talk openly with your child about plans after graduation early on — an agreement eases worry for both of you.', 'Qaytiş: öqişdan keyingi rejalarni farzandingiz bilan oldindan va oçiq muhokama qiling — kelişuv ikkalangizning ham xavotiringizni kamaytiradi.'),
  };
  const DECIDE = {
    parents: T('Вы принимаете решение в основном сами. Попробуйте оставить ребёнку выбор хотя бы между 2–3 вариантами, которые устраивают вас: так у ребёнка будет больше желания учиться.', 'You mostly decide yourselves. Try leaving your child a choice between 2–3 options you are happy with: they will be more willing to study.', 'Asosan özingiz qaror qilasiz. Farzandingizga sizni qoniqtiradigan kamida 2–3 variant orasida tanlov qoldirib köring: şunda öqişga iştiyoqi köproq böladi.'),
    together: T('Вы решаете вместе: у ребёнка есть свобода выбора, а у вас — понимание рисков. Удобно сесть вдвоём и сравнить результаты обоих тестов.', 'You decide together: your child has freedom of choice and you understand the risks. It helps to sit down and compare the results of both tests.', 'Birga qaror qilasiz: farzandingizda tanlov erkinligi, sizda esa xavflarni tuşuniş bor. Ikkala test natijalarini birga ötirib soliştiriş qulay.'),
    child: T('Ребёнок решает сам. Ваша сильная роль — проверять факты вместе: цены, сроки, требования. Сравнение результатов теста поможет начать разговор.', 'Your child decides. Your strong role is checking facts together: prices, deadlines, requirements. Comparing test results helps start the conversation.', 'Farzandingiz özi qaror qiladi. Sizning kuçli rolingiz — faktlarni birga tekşiriş: narxlar, muddatlar, talablar. Test natijalarini soliştiriş suhbatni boşlaşga yordam beradi.'),
  };
  const ENGLISH = {
    none: T('Английский почти с нуля: начните подготовку уже сейчас. Пробный тест в учебном центре покажет, сколько занятий нужно до уровня зарубежных вузов. Без английского выбор сужается до программ на русском и узбекском или на языке страны (корейский, китайский, немецкий, турецкий) после языковой подготовки.', 'English from almost zero: start preparing now. A practice test at a learning centre will show how much study is needed for universities abroad. Without English the choice narrows to Russian- and Uzbek-taught programmes or ones in the local language (Korean, Chinese, German, Turkish) after language preparation.', 'Ingliz tili deyarli noldan: tayyorgarlikni hozirdan boşlang. Öquv markazidagi sinov testi çet el oliygohlari darajasiga yetiş uçun qança maşğulot kerakligini körsatadi. Ingliz tilisiz tanlov rus va özbek tilidagi yoki til tayyorgarligidan keyin davlat tilidagi (koreys, xitoy, nemis, turk) dasturlarga torayadi.'),
    basic: T('Базовый английский: следующий шаг — пробный тест в учебном центре, он покажет, сколько занятий нужно до уровня зарубежных вузов.', 'Basic English: next step — a practice test at a learning centre to see how much study is needed for universities abroad.', 'Boşlanğiç ingliz tili: keyingi qadam — öquv markazida sinov testi, u çet el oliygohlari uçun qança maşğulot kerakligini körsatadi.'),
    mid: T('Средний английский: хорошая база, следующий шаг — пробный IELTS, чтобы узнать точный уровень.', 'Intermediate English: a good base; next step — a practice IELTS to see the exact level.', 'Örta ingliz tili: yaxşi asos, keyingi qadam — aniq darajani biliş uçun sinov IELTS.'),
    good: T('Сильный английский — большое преимущество: открыта большая часть вузов мира. Проверьте, какой балл IELTS просят выбранные вузы.', 'Strong English is a big advantage: most of the world’s universities are open. Check which IELTS score your chosen universities ask for.', 'Kuçli ingliz tili — katta ustunlik: dunyo oliygohlarining köpçiligi oçiq. Tanlangan oliygohlar qaysi IELTS balini söraşini tekşiring.'),
  };

  // ---------- подсчёт ----------
  // гранты только магистратуры и PhD (DAAD, Chevening, El-Yurt Umidi…) школьнику не подходят
  const forBachelor = g => { const l = g.lvl && typeof g.lvl === 'object' ? g.lvl.ru : g.lvl; return !/^(в основном )?магистратура/.test(l || ''); };
  const num = v => (v === undefined || v === null || v === 'na' ? null : Number(v));
  const avg = xs => { const a = xs.filter(x => x !== null); return a.length ? a.reduce((s, x) => s + x, 0) / a.length : null; };

  function result(ans) {
    const byQ = id => ans[id];
    // интересы
    const types = ORDER.map(k => {
      const a = avg(QUESTIONS.filter(q => q.r === k).map(q => num(byQ(q.id))));
      return { k, pct: a === null ? null : Math.round(a / 3 * 100) };
    });
    const known = types.filter(x => x.pct !== null);
    const sorted = [...known].sort((a, b) => b.pct - a.pct);
    const top = sorted.slice(0, 2).filter(x => x.pct > 0);
    const flat = !sorted.length || sorted[0].pct < 40 || sorted[0].pct - sorted[sorted.length - 1].pct < 15;
    const unknown = QUESTIONS.filter(q => q.r && byQ(q.id) === 'na').length;
    // области и направления
    const areaScore = {};
    known.forEach(x => Object.entries(TYPE_AREAS[x.k]).forEach(([a, w]) => { areaScore[a] = (areaScore[a] || 0) + x.pct * w; }));
    const areas = Object.entries(areaScore).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([a]) => a)
      .filter(a => typeof AREAS !== 'undefined' && AREAS[a]);
    const fields = [];
    areas.forEach(a => AREAS[a].f.forEach(fid => { if (typeof FIELDS !== 'undefined' && FIELDS[fid] && !fields.includes(fid)) fields.push(fid); }));
    // готовность
    const scales = Object.keys(SCALES).map(s => {
      const a = avg(QUESTIONS.filter(q => q.s === s).map(q => num(byQ(q.id))));
      return { s, pct: a === null ? null : Math.round(a / 3 * 100), lvl: a === null ? null : a >= 2 ? 'high' : a >= 1 ? 'mid' : 'low' };
    });
    // бюджет и страны
    const regs = Array.isArray(byQ('regions')) && byQ('regions').length ? byQ('regions') : Object.keys(REGIONS);
    const ccs = [...new Set(regs.flatMap(r => REGIONS[r] || []))];
    const cl = typeof COUNTRIES !== 'undefined' ? COUNTRIES.filter(c => ccs.includes(c.cc)) : [];
    // в Узбекистане считаем, что ребёнок живёт дома: только плата за обучение
    const yearMin = c => (c.cc === 'UZ' ? c.pub[0] : c.pub[0] + c.live[0] * 12 + c.once);
    const b = BUDGET[byQ('budget')];
    let fit = [], grants = [];
    if (byQ('budget') === 'grant') {
      const rank = { full: 0, tuition: 1, partial: 2 };
      grants = cl.filter(c => c.grants.length).map(c => ({ cc: c.cc, grants: c.grants.filter(g => typeof GRANT_INFO !== 'undefined' && GRANT_INFO[g] && forBachelor(GRANT_INFO[g])) })).filter(x => x.grants.length)
        .map(x => ({ ...x, best: Math.min(...x.grants.map(g => rank[GRANT_INFO[g].covers] ?? 3)) })).sort((x, y) => x.best - y.best);
    } else if (b !== undefined) {
      fit = cl.map(c => ({ cc: c.cc, from: yearMin(c) })).filter(x => x.from <= b).sort((x, y) => x.from - y.from);
      // «близость к дому» важнее цены — ближние страны вперёд
      if ((byQ('prio') || []).includes('near')) { const near = ['UZ', 'KZ', 'RU']; fit.sort((x, y) => (near.includes(y.cc) - near.includes(x.cc)) || x.from - y.from); }
    }
    return {
      types, top, flat, unknown, areas, fields,
      scales, fit, grants, budget: byQ('budget') || null,
      english: byQ('english') || null, grades: byQ('grades') || null,
      worries: (byQ('worry') || []).filter(w => WORRY[w]), decide: byQ('decide') || null, sure: byQ('sure') || null,
      prio: byQ('prio') || [],
    };
  }

  root.PSY = { QUESTIONS, FREQ, BLOCK, TYPES, ORDER, SCALES, WORRY, DECIDE, ENGLISH, REGIONS, result };
})(typeof window !== 'undefined' ? window : globalThis);

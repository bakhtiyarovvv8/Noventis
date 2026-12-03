// Родительский режим адаптивного теста Noventis: тексты для родителя, который отвечает «за ребёнка».
// Дерево, ветки, веса и id ответов — те же, что в adaptive-tree.js (копии дерева нет), поэтому результаты
// родителя и ребёнка сравнимы один к одному. Здесь только другие формулировки + тексты экрана сравнения.
// Подключать ПОСЛЕ adaptive-tree.js и только на страницах родительского режима (детской странице не нужен).
// Обращение к родителю — на «вы», без рода (нет «сын/дочь», «он/она»; глаголы про ребёнка — в настоящем или будущем времени).
// Варианты в дереве написаны без первого лица, поэтому свои тексты вариантов здесь нужны только у замещающих вопросов (sk_*).
// Проверка: node scripts/check-tree.js (проверяет и этот файл). Как подключить — в комментарии в конце файла.
(function (root) {
  'use strict';
  const A = root.ADAPTIVE;
  if (!A) throw new Error('adaptive-parent.js: сначала подключите adaptive-tree.js');
  // null в любом языке = взять текст детской версии (там формулировка и так подходит родителю)
  const T = (ru, en, uz) => ({ ru, en, uz });

  // ---------- 1. Вопросы: q — вопрос, hint — подсказка, o — варианты (только те, что в детской версии от первого лица) ----------
  const Q = {
    start: { q: T('Свободный день, никаких заданий. На что ваш ребёнок с удовольствием его потратит?', 'A free day with nothing to do. What would your child happily spend it on?', 'Boʻsh kun, hech qanday topshiriq yoʻq. Farzandingiz uni nimaga mamnuniyat bilan sarflaydi?'),
      hint: T('Можно выбрать до трёх. Отвечайте так, как видите ребёнка вы, — следующие вопросы подстроятся под первый выбор', 'You can pick up to three. Answer the way you see your child — the next questions will adapt to the first choice', 'Uchtagacha tanlash mumkin. Farzandingizni qanday koʻrsangiz, shunday javob bering — keyingi savollar birinchi tanlovga moslashadi'),
      o: { art: T(null, 'Making something original that looks or sounds great: a drawing, a video, a track, an outfit', 'Oʻziga xos chiroyli narsa yaratish: rasm, video, trek, obraz') } },

    b_people: { q: T('За что вашему ребёнку хотелось бы слышать от людей «спасибо»?', 'What would your child most like people to thank them for?', 'Farzandingiz odamlardan nima uchun «rahmat» eshitishni xohlardi?') },
    b_tech: { q: T('Месяц и любые инструменты — что ваш ребёнок захочет довести до рабочего состояния?', 'Given a month and any tools, what would your child want to get working?', 'Bir oy va istalgan asboblar berilsa, farzandingiz nimani ishlaydigan holatga keltirishni xohlaydi?') },
    b_nature: { q: T('Что из живого мира может затянуть вашего ребёнка на целый вечер?', 'Which part of the living world could keep your child hooked for a whole evening?', 'Tirik olamning qaysi qismi farzandingizni butun oqshom band qila oladi?') },
    b_art: { q: T('Над чем ваш ребёнок может сидеть, пока за окном не стемнеет?', 'What could your child work on until it gets dark outside?', 'Farzandingiz tashqari qorongʻi tushguncha nima ustida oʻtira oladi?') },
    b_biz: { q: T('Знакомый открывает бизнес и зовёт вашего ребёнка. За какую часть ребёнок возьмётся?', 'A friend is starting a business and invites your child to join. Which part would your child take on?', 'Tanishingiz biznes ochib, farzandingizni chaqirdi. Farzandingiz qaysi qismini oʻz zimmasiga oladi?') },
    b_own: { q: T('Своё дело через пять лет — что из этого звучит заманчивее для вашего ребёнка?', 'A business of their own five years from now — which would sound most tempting to your child?', 'Besh yildan keyingi oʻz biznesi — farzandingizga qaysi biri jozibaliroq?') },
    b_money: { q: T('Если ребёнку доверят большую сумму — что там будет интереснее всего?', 'If your child were trusted with a large sum of money, what would interest them most?', 'Farzandingizga katta pul ishonib topshirilsa, unga eng qizigʻi nima boʻladi?') },
    b_team: { q: T('В компании сто человек. Где ваш ребёнок принесёт больше всего пользы?', 'A company has a hundred people. Where would your child be most useful?', 'Kompaniyada yuz kishi bor. Farzandingiz qayerda eng koʻp foyda keltiradi?') },
    b_free: { q: T('Работа без офиса — какая свобода нужнее вашему ребёнку?', 'Work without an office — what kind of freedom matters most to your child?', 'Ofissiz ish — farzandingizga qanday erkinlik koʻproq kerak?') },
    b_num: { q: T('Какая задача с числами затягивает вашего ребёнка так, что жалко бросать?', 'Which kind of number problem hooks your child so much they don’t want to stop?', 'Raqamlar bilan qaysi masala farzandingizni toʻxtagisi kelmaydigan darajada band qiladi?') },
    b_words: { q: T('О чём ваш ребёнок может говорить или читать часами?', 'What could your child talk or read about for hours?', 'Farzandingiz nima haqida soatlab gapira yoki oʻqiy oladi?') },

    q_subject: { q: T('На каких уроках у вашего ребёнка время летит быстрее всего?', 'In which lessons does time fly fastest for your child?', 'Farzandingiz uchun qaysi darslarda vaqt eng tez oʻtadi?') },
    q_place: { q: T('Обычный вторник через десять лет. Где вашему ребёнку хотелось бы его провести?', 'An ordinary Tuesday ten years from now. Where would your child like to spend it?', 'Oʻn yildan keyingi oddiy seshanba. Farzandingiz uni qayerda oʻtkazishni xohlardi?') },

    // Замещающие вопросы после «Не знаю, пропустить»
    sk_start: { q: T('Что у вашего ребёнка получается само собой, без усилий?', 'What comes naturally to your child, without much effort?', 'Farzandingizda nimalar oʻz-oʻzidan, kuch sarflamasdan chiqadi?'),
      hint: T('Не страшно, если неясно, что ребёнку интереснее. Ответьте про то, что уже получается', 'It’s fine if it’s unclear what interests your child most. Answer about what they can already do', 'Farzandingizga nima qiziqroq ekani noaniq boʻlsa ham mayli. Allaqachon nimani uddalay olishi haqida javob bering'),
      o: { help: T('Помогать и объяснять — к ребёнку идут за советом', 'Helping and explaining — people come to them for advice', 'Yordam berish va tushuntirish — odamlar undan maslahat soʻrashadi') } },
    sk_habit: { q: T('Чем ваш ребёнок занимается по своей воле, когда никто не заставляет?', 'What does your child do of their own accord, when no one makes them?', 'Hech kim majburlamaganda, farzandingiz oʻz xohishi bilan nima qiladi?'),
      hint: T('Вместо пропущенного вопроса — про привычки ребёнка', 'Instead of the skipped question — about your child’s habits', 'Oʻtkazib yuborilgan savol oʻrniga — farzandingizning odatlari haqida'),
      o: {
        code: T('Сидит в программах, приложениях, играх', 'Plays around with software, apps and games', 'Dasturlar, ilovalar, oʻyinlar bilan band boʻladi'),
        fix: T('Что-то чинит, собирает или строит', 'Fixes, assembles or builds things', 'Biror narsani tuzatadi, yigʻadi yoki quradi'),
        read: T('Читает или смотрит научные видео', 'Reads or watches science videos', 'Ilmiy videolarni oʻqiydi yoki koʻradi'),
        care: T('Помогает родным и друзьям, слушает их', 'Helps family and friends, listens to them', 'Yaqinlari va doʻstlariga yordam beradi, ularni tinglaydi'),
        draw: T('Рисует, снимает, монтирует', 'Draws, films, edits', 'Rasm chizadi, suratga oladi, montaj qiladi'),
        sound: T('Пишет биты, записывает и сводит звук', 'Makes beats, records and mixes sound', 'Bit yozadi, ovoz yozib, miks qiladi'),
        sell: T('Продаёт что-нибудь или считает, как заработать', 'Sells things or works out how to earn money', 'Biror narsa sotadi yoki qanday pul topishni hisoblaydi'),
        sport: T('Тренируется, гуляет, путешествует', 'Trains, goes out, travels', 'Mashq qiladi, sayr qiladi, sayohat qiladi'),
        nature: T('Возится с растениями или животными', 'Spends time with plants or animals', 'Oʻsimliklar yoki hayvonlar bilan ovora boʻladi'),
        langs: T('Учит языки и общается с людьми из других стран', 'Learns languages and chats with people from other countries', 'Til oʻrganadi va boshqa davlatlardagi odamlar bilan muloqot qiladi'),
        cook: T('Готовит и принимает гостей', 'Cooks and hosts guests', 'Ovqat tayyorlaydi va mehmon kutadi'),
        organise: T('Организует друзей: поездки, праздники, проекты', 'Organises friends: trips, parties, projects', 'Doʻstlarini tashkil qiladi: safarlar, bayramlar, loyihalar'),
      } },
    sk_ability: { q: T('Какие задания на уроках даются вашему ребёнку легко?', 'Which school tasks come easily to your child?', 'Darslarda qaysi topshiriqlar farzandingizga oson?'),
      hint: T('Вместо пропущенного вопроса — про то, что у ребёнка получается', 'Instead of the skipped question — about what your child does well', 'Oʻtkazib yuborilgan savol oʻrniga — farzandingizda nima yaxshi chiqishi haqida') },
    sk_style: { q: T('Как ваш ребёнок обычно берётся за большое дело?', 'How does your child usually take on a big task?', 'Farzandingiz katta ishga odatda qanday kirishadi?'),
      hint: T('Вместо пропущенного вопроса — про то, как ребёнок работает', 'Instead of the skipped question — about how your child works', 'Oʻtkazib yuborilgan savol oʻrniga — farzandingizning ishlash uslubi haqida'),
      o: {
        alone: T('Садится в одиночку и глубоко разбирается', 'Sits down alone and digs in deep', 'Yolgʻiz oʻtirib, chuqur oʻrganadi'),
        team: T('Собирает людей и распределяет задачи', 'Gathers people and shares out the tasks', 'Odamlarni yigʻib, vazifalarni taqsimlaydi'),
        hands: T('Сразу пробует руками', 'Tries it with their hands right away', 'Darhol qoʻl bilan sinab koʻradi'),
        talk: T('Сначала со всеми поговорит', 'Talks to everyone first', 'Avval hamma bilan gaplashadi'),
        create: T('Делает по-своему, чтобы было красиво', 'Does it their own way so it looks good', 'Chiroyli boʻlishi uchun oʻzicha qiladi'),
        risk: T('Действует быстро, даже если есть риск', 'Acts fast, even if there’s a risk', 'Xavf boʻlsa ham tez harakat qiladi'),
        outside: T('Идёт туда, где всё происходит: в поле, на объект', 'Goes where things happen: to the field, to the site', 'Hammasi sodir boʻladigan joyga boradi: dalaga, obyektga'),
      } },

    // IT
    it1: { q: T('Ребёнок садится за компьютер «на пять минут», а проходит три часа. Что затянуло?', 'Your child sits down at the computer ‘for five minutes’ and three hours go by. What pulled them in?', 'Farzandingiz kompyuter oldiga «besh daqiqaga» oʻtiradi-yu, uch soat oʻtib ketadi. Uni nima band qildi?') },
    it2: { q: T('За день до сдачи проекта всё ломается. Что ваш ребёнок сделает первым?', 'The day before a project is due, everything breaks. What would your child do first?', 'Loyihani topshirishdan bir kun oldin hammasi buziladi. Farzandingiz birinchi navbatda nima qiladi?') },
    it3: { q: T('Какую летнюю стажировку выберет ваш ребёнок?', 'Which summer internship would your child pick?', 'Farzandingiz qaysi yozgi amaliyotni tanlaydi?') },
    it4: { q: T('Какая похвала была бы дороже всего для вашего ребёнка?', 'Which compliment would mean the most to your child?', 'Farzandingiz uchun qaysi maqtov eng qadrli boʻlardi?') },
    it5: { q: T('Какой вопрос не даёт покоя вашему ребёнку?', 'Which question won’t leave your child alone?', 'Qaysi savol farzandingizga tinchlik bermaydi?') },

    // Техника и энергия
    e1: { q: T('Что ваш ребёнок может разбирать и собирать снова и снова, не уставая?', 'What could your child take apart and put back together again and again without getting tired?', 'Farzandingiz nimani charchamasdan qayta-qayta qismlarga ajratib, yigʻa oladi?') },
    e2: { q: T('Устройство, на которое ушёл целый месяц, не включается. Каким будет первый шаг ребёнка?', 'A device that took a whole month to build won’t switch on. What would your child do first?', 'Bir oy ustida ishlangan qurilma yoqilmayapti. Farzandingizning birinchi qadami qanday boʻladi?') },
    e3: { q: T('Что для вашего ребёнка самое ценное в результате?', 'What’s most valuable to your child in the result?', 'Natijada farzandingiz uchun eng qadrlisi nima?') },
    e4: { q: T('Из этих мест на практику берут только в одно. Куда пойдёт ваш ребёнок?', 'Only one of these places takes interns. Where would your child go?', 'Bu joylardan faqat bittasi amaliyotga oladi. Farzandingiz qayerga boradi?') },
    e5: { q: T('Какое видео ваш ребёнок досмотрит до конца, даже если оно на час?', 'Which video would your child watch to the end even if it’s an hour long?', 'Farzandingiz qaysi videoni bir soatlik boʻlsa ham oxirigacha koʻradi?') },

    // Стройка, города и производство
    c1: { q: T('Что ваш ребёнок может долго рассматривать, когда другие уже ушли?', 'What could your child keep looking at long after others have moved on?', 'Boshqalar ketib qolganda ham farzandingiz nimani uzoq tomosha qila oladi?') },
    c2: { q: T('Ребёнку поручили важную задачу в новом городе-спутнике Ташкента. Что ребёнок возьмёт на себя?', 'Your child is given an important job in a new satellite city near Tashkent. What would they take on?', 'Toshkent yonidagi yangi yoʻldosh shaharda farzandingizga muhim vazifa berildi. U nimani zimmasiga oladi?') },
    c3: { q: T('Что для вашего ребёнка важнее в том, что будет создано?', 'What matters most to your child about what they create?', 'Farzandingiz uchun yaratgan narsasida nima muhimroq?') },
    c4: { q: T('Какое задание на конкурсе возьмёт ваш ребёнок?', 'Which contest task would your child take on?', 'Farzandingiz tanlovda qaysi topshiriqni oladi?') },
    c5: { q: T('Какая новость через 10 лет обрадовала бы вашего ребёнка больше всего?', 'Which news ten years from now would make your child happiest?', 'Oʻn yildan keyin qaysi yangilik farzandingizni eng koʻp xursand qilardi?') },

    // Наука
    s1: { q: T('Какой вопрос может не давать вашему ребёнку уснуть?', 'Which question could keep your child awake at night?', 'Qaysi savol farzandingizni kechasi uxlatmasligi mumkin?') },
    s2: { q: T('Опыт показал то, чего по учебнику быть не должно. Что сделает ваш ребёнок?', 'An experiment shows something the textbook says is impossible. What would your child do?', 'Tajriba darslikka koʻra boʻlishi mumkin boʻlmagan natija berdi. Farzandingiz nima qiladi?') },
    s3: { q: T('Какой рабочий день учёного ближе вашему ребёнку?', 'Which scientist’s workday suits your child best?', 'Olimning qaysi ish kuni farzandingizga yaqinroq?') },
    s4: { q: T('Ради чего вашему ребёнку хотелось бы заниматься наукой?', 'What would make science worth it for your child?', 'Farzandingiz fan bilan nima uchun shugʻullanishni xohlardi?') },
    s5: { q: T('Какое приглашение ваш ребёнок точно не упустит?', 'Which invitation would your child never turn down?', 'Farzandingiz qaysi taklifni hech qachon rad etmaydi?') },

    // Медицина и здоровье
    h1: { q: T('На ребёнка рассчитывают в трудный момент. Где ребёнок точно не растеряется?', 'People are counting on your child at a tough moment. Where would your child definitely keep their head?', 'Qiyin paytda farzandingizga umid bogʻlashmoqda. U qayerda aniq oʻzini yoʻqotmaydi?') },
    h2: { q: T('Сколько лет учёбы ради профессии не пугает вашего ребёнка?', 'How many years of study for a profession don’t scare your child?', 'Kasb uchun necha yillik oʻqish farzandingizni qoʻrqitmaydi?') },
    h3: { q: T('Что вашему ребёнку важнее всего почувствовать после рабочего дня?', 'What would your child most like to feel after a day’s work?', 'Farzandingiz ish kunidan keyin eng koʻp nimani his qilishni xohlardi?') },
    h4: { q: T('Одна неделя волонтёрства — одно место. Куда пойдёт ваш ребёнок?', 'One week of volunteering, one place. Where would your child go?', 'Bir haftalik volontyorlik — bitta joy. Farzandingiz qayerga boradi?') },
    h5: { q: T('Без какого предмета вашему ребёнку было бы скучнее всего?', 'Which subject would your child miss most?', 'Farzandingizga qaysi fansiz eng zerikarli boʻlardi?') },

    // Природа
    n1: { q: T('Где ваш ребёнок может провести целый день и не заскучать?', 'Where could your child spend a whole day without getting bored?', 'Farzandingiz qayerda butun kunni zerikmay oʻtkaza oladi?') },
    n2: { q: T('Летом в кишлаке засуха и падёж скота. За что возьмётся ваш ребёнок?', 'A summer drought hits a village and livestock are dying. What would your child take on?', 'Yozda qishloqda qurgʻoqchilik, chorva nobud boʻlmoqda. Farzandingiz nimaga kirishadi?') },
    n3: { q: T('Что вашему ребёнку дороже в работе с природой?', 'What does your child value most in working with nature?', 'Tabiat bilan ishlashda farzandingiz uchun nima qadrliroq?') },
    n4: { q: T('Одно лето — один проект. Какой выберет ваш ребёнок?', 'One summer, one project. Which would your child pick?', 'Bitta yoz — bitta loyiha. Farzandingiz qaysi birini tanlaydi?') },
    n5: { q: T('Какие предметы даются вашему ребёнку легче?', 'Which subjects come easier to your child?', 'Qaysi fanlar farzandingizga osonroq?') },

    // Бизнес и право
    z1: { q: T('Кофейня, которую ребёнок открыл с друзьями, через месяц продаёт вдвое меньше. Что ребёнок сделает первым?', 'A coffee shop your child opened with friends is selling half as much a month later. What would your child do first?', 'Farzandingiz doʻstlari bilan ochgan qahvaxonada bir oydan keyin savdo ikki baravar tushdi. Farzandingiz birinchi nima qiladi?') },
    z2: { q: T('Что вашему ребёнку важнее всего в будущей работе?', 'What matters most to your child in a future job?', 'Kelajakdagi ishida farzandingiz uchun eng muhimi nima?') },
    z3: { q: T('Команда готовит большой школьный фестиваль. Какую часть ваш ребёнок заберёт без раздумий?', 'A team is putting on a big school festival. Which part would your child grab without thinking?', 'Jamoa katta maktab festivalini tayyorlamoqda. Farzandingiz qaysi qismini oʻylamay oladi?') },
    z4: { q: T('Ребёнку предлагают первую работу, и все варианты неплохие. Что выберет ребёнок?', 'Your child is offered a first job, and every option is decent. Which would they choose?', 'Farzandingizga birinchi ish taklif qilinmoqda, barcha variantlar yomon emas. U qaysi birini tanlaydi?') },
    z5: { q: T('Какой отзыв о работе по-настоящему обрадовал бы вашего ребёнка?', 'Which feedback on their work would make your child genuinely happy?', 'Ishi haqidagi qaysi fikr farzandingizni chin dildan xursand qilardi?') },

    // Деньги и инвестиции
    m1: { q: T('На что ваш ребёнок может смотреть часами, не замечая времени?', 'What could your child watch for hours without noticing the time?', 'Farzandingiz nimani vaqtni sezmay soatlab kuzata oladi?') },
    m2: { q: T('Представьте: курс сума резко упал. Какой будет первая мысль вашего ребёнка?', 'Imagine the som suddenly drops in value. What would your child’s first thought be?', 'Tasavvur qiling: soʻm kursi keskin tushdi. Farzandingizning birinchi fikri qanday boʻladi?') },
    m3: { q: T('Что для вашего ребёнка важнее в деньгах?', 'What matters most to your child about money?', 'Pulda farzandingiz uchun nima muhimroq?') },
    m4: { q: T('Если дать ребёнку 10 миллионов сумов на эксперимент — что ребёнок сделает?', 'If your child got 10 million som to experiment with, what would they do?', 'Farzandingizga tajriba uchun 10 million soʻm berilsa, u nima qiladi?') },
    m5: { q: T('Риск для вашего ребёнка — это…', 'To your child, risk is…', 'Farzandingiz uchun tavakkal — bu…') },

    // Своё дело
    w1: { q: T('Какая бизнес-идея чаще всего крутится в голове у вашего ребёнка?', 'Which business idea keeps spinning in your child’s head?', 'Farzandingiz xayolida qaysi biznes gʻoya tez-tez aylanadi?') },
    w2: { q: T('Денег на старт мало, а начать хочется сейчас. Каким будет первый шаг ребёнка?', 'There’s little money to start with, but your child wants to begin now. What would be the first step?', 'Boshlash uchun pul kam, lekin farzandingiz hozir boshlamoqchi. Uning birinchi qadami qanday boʻladi?') },
    w3: { q: T('Что сильнее всего мотивирует вашего ребёнка в своём деле?', 'What would motivate your child most about having a business of their own?', 'Oʻz biznesida farzandingizni eng koʻp nima ruhlantiradi?') },
    w4: { q: T('Какой день в бизнесе ваш ребёнок запомнит на всю жизнь?', 'Which day in business would your child remember for the rest of their life?', 'Farzandingiz biznesdagi qaysi kunni umr boʻyi eslab qoladi?') },
    w5: { q: T('Чем вашему ребёнку легче всего пожертвовать ради своего дела?', 'What would be easiest for your child to give up for a business of their own?', 'Oʻz biznesi uchun farzandingizga nimadan voz kechish eng oson?') },

    // Общество, право, помощь людям
    o1: { q: T('В школе травят новенького. Что сделает ваш ребёнок?', 'A new student at school is being bullied. What would your child do?', 'Maktabda yangi oʻquvchini tahqirlashyapti. Farzandingiz nima qiladi?') },
    o2: { q: T('Ради чего вашему ребёнку хотелось бы работать с людьми и обществом?', 'What would make working with people and society worth it for your child?', 'Farzandingiz odamlar va jamiyat bilan nima uchun ishlashni xohlardi?') },
    o3: { q: T('Что ваш ребёнок может читать или смотреть до глубокой ночи?', 'What could your child read or watch until late at night?', 'Farzandingiz nimani tun yarmigacha oʻqiy yoki koʻra oladi?') },
    o4: { q: T('На лето можно выбрать только одну стажировку. Какую выберет ваш ребёнок?', 'Only one summer internship is possible. Which would your child choose?', 'Yozga faqat bitta amaliyotni tanlash mumkin. Farzandingiz qaysi birini tanlaydi?') },
    o5: { q: T('Что получается у вашего ребёнка, когда другие уже сдаются?', 'What can your child do when others give up?', 'Boshqalar taslim boʻlganda farzandingizda nima chiqadi?') },

    // Языки и гуманитарные науки
    u1: { q: T('Во что ваш ребёнок может «провалиться» на весь вечер?', 'What could your child get lost in for a whole evening?', 'Farzandingiz butun oqshom nimaga «shoʻngʻib» ketishi mumkin?') },
    u2: { q: T('Ребёнку дали месяц на школьный проект о Самарканде. Что ребёнок будет делать?', 'Your child has a month for a school project on Samarkand. What would they do?', 'Farzandingizga Samarqand haqidagi maktab loyihasi uchun bir oy berildi. U nima qiladi?') },
    u3: { q: T('Сколько языков вашему ребёнку хочется знать?', 'How many languages would your child like to know?', 'Farzandingiz nechta tilni bilishni xohlaydi?') },
    u4: { q: T('Что вашему ребёнку важнее всего в работе со словом?', 'What matters most to your child in working with words?', 'Soʻz bilan ishlashda farzandingiz uchun eng muhimi nima?') },
    u5: { q: T('Какая жизнь через 10 лет ближе вашему ребёнку?', 'Which life ten years from now feels closer to your child?', 'Oʻn yildan keyingi qaysi hayot farzandingizga yaqinroq?') },

    // Искусство и дизайн
    a1: { q: T('Что ваш ребёнок создаёт, когда никто не просит, просто потому что хочется?', 'What does your child make when no one asks, just because they want to?', 'Farzandingiz hech kim soʻramasa ham, shunchaki xohlagani uchun nima yaratadi?') },
    a2: { q: T('Школа просит помочь с праздником. Что ваш ребёнок возьмёт на себя?', 'The school asks for help with a celebration. What would your child take on?', 'Maktab bayramga yordam soʻramoqda. Farzandingiz nimani zimmasiga oladi?') },
    a3: { q: T('Что главное для вашего ребёнка в творческой работе — даже если за это меньше платят?', 'What’s the main thing for your child in creative work — even if it pays less?', 'Ijodiy ishda farzandingiz uchun eng asosiysi nima — hatto kamroq toʻlansa ham?') },
    a4: { q: T('Математика и техника для вашего ребёнка…', 'For your child, math and tech are…', 'Farzandingiz uchun matematika va texnika…') },
    a5: { q: T('Если учиться можно только в одной студии — какую выберет ваш ребёнок?', 'If your child could study at only one studio, which would they choose?', 'Faqat bitta studiyada oʻqish mumkin boʻlsa, farzandingiz qaysi birini tanlaydi?') },

    // Спорт, туризм, гостеприимство
    v1: { q: T('Что заряжает вашего ребёнка так, что усталость не чувствуется?', 'What energises your child so much they don’t feel tired?', 'Farzandingizni charchoqni sezmaydigan darajada nima quvvatlaydi?') },
    v2: { q: T('На выезде с группой всё пошло не по плану: дождь, автобус сломался. Что сделает ваш ребёнок?', 'On a group trip everything goes wrong: rain, the bus breaks down. What would your child do?', 'Guruh bilan safarda hammasi rejadan chiqdi: yomgʻir, avtobus buzildi. Farzandingiz nima qiladi?') },
    v3: { q: T('Что для вашего ребёнка самое ценное в работе?', 'What’s most valuable to your child in work?', 'Ishda farzandingiz uchun eng qadrli narsa nima?') },
    v4: { q: T('Летняя подработка — только одна. Какую возьмёт ваш ребёнок?', 'Only one summer job. Which would your child take?', 'Faqat bitta yozgi ish. Farzandingiz qaysi birini oladi?') },
    v5: { q: T('Какой момент в работе ваш ребёнок запомнит надолго?', 'Which work moment would your child remember for a long time?', 'Farzandingiz ishdagi qaysi lahzani uzoq eslab qoladi?') },

    // Финал
    d_pick: { q: T('Какое из этих направлений больше всего похоже на вашего ребёнка?', 'Which of these fields sounds most like your child?', 'Bu yoʻnalishlardan qaysi biri farzandingizga koʻproq mos?'),
      hint: T(null, 'This is the last question about the field', null),
      o: { all: T('Сложно выбрать — подходят все', 'Hard to choose — they all fit', 'Tanlash qiyin — hammasi mos') } },

    // Для подбора вузов
    q_eng: { q: T('Какой сейчас уровень английского у вашего ребёнка?', 'What’s your child’s English level right now?', 'Farzandingizning ingliz tili hozir qaysi darajada?'),
      hint: T('Нужно для подбора вузов, на направление не влияет. Если не знаете точно — выберите примерно', 'Used to match universities, doesn’t affect the field. If you’re not sure, pick roughly', 'Oliygohlarni tanlash uchun kerak, yoʻnalishga taʼsir qilmaydi. Aniq bilmasangiz, taxminan tanlang'),
      o: { ielts: T(null, 'Has IELTS 6.5+', 'IELTS 6.5+ sertifikati bor') } },
    q_budget: { q: T('Сколько семья готова тратить на учёбу ребёнка в год?', 'How much can your family spend on your child’s studies per year?', 'Oilangiz farzandingiz oʻqishi uchun yiliga qancha sarflashga tayyor?') },
    q_lang: { q: T('На каких языках вашему ребёнку удобно учиться?', 'Which languages is your child comfortable studying in?', 'Farzandingizga qaysi tillarda oʻqish qulay?') },
  };

  // Вопросы-дуэли (d_*): общий текст вопроса и подсказки
  const DUEL = {
    q: T('Какой рабочий день больше понравится вашему ребёнку?', 'Which workday would your child like more?', 'Farzandingizga qaysi ish kuni koʻproq yoqadi?'),
    hint: T('Почти готово: выбираем между направлениями, которые сейчас впереди', 'Almost done: choosing between the fields that are ahead so far', 'Oz qoldi: hozircha oldinda boʻlgan yoʻnalishlar orasidan tanlaymiz'),
  };

  // «Рабочий день» по направлениям для дуэлей — в третьем лице (в детской версии DAY — «пишешь код…»)
  const DAY = {
    it: T('Пишет код нового приложения с командой', 'Writing code for a new app with their team', 'Jamoa bilan yangi ilova kodini yozadi'),
    data: T('Учит модель ИИ предсказывать спрос', 'Teaching an AI model to predict demand', 'Sunʼiy intellekt modelini talabni bashorat qilishga oʻrgatadi'),
    cyber: T('Ищет дыру в защите банка раньше хакеров', 'Finding a hole in a bank’s defences before hackers do', 'Xakerlardan oldin bank himoyasidagi teshikni topadi'),
    gamedev: T('Собирает новый уровень своей игры', 'Building a new level of their game', 'Oʻz oʻyinining yangi bosqichini yaratadi'),
    eng: T('Собирает и испытывает робота', null, 'Robotni yigʻib, sinovdan oʻtkazadi'),
    elec: T('Паяет плату для нового гаджета', null, 'Yangi gadjet uchun plata kavsharlaydi'),
    energy: T('Запускает солнечную электростанцию', null, 'Quyosh elektr stansiyasini ishga tushiradi'),
    petro: T('Ищет газ на месторождении в пустыне', null, 'Choʻldagi konda gaz qidiradi'),
    aero: T('Проверяет двигатель самолёта перед полётом', null, 'Parvoz oldidan samolyot dvigatelini tekshiradi'),
    food: T('Придумывает новый продукт на пищевом заводе', null, 'Oziq-ovqat zavodida yangi mahsulot ishlab chiqadi'),
    arch: T('Рисует проект нового здания', null, 'Yangi bino loyihasini chizadi'),
    math: T('Решает задачу, которую ещё никто не решил', null, 'Hali hech kim yecha olmagan masalani yechadi'),
    phys: T('Ставит опыт в лаборатории физики', null, 'Fizika laboratoriyasida tajriba oʻtkazadi'),
    bio: T('Изучает клетки и ДНК под микроскопом', null, 'Mikroskop ostida hujayra va DNKni oʻrganadi'),
    eco: T('Берёт пробы воды на Арале', null, 'Orolda suv namunalarini oladi'),
    med: T('Ставит диагноз и лечит пациента', null, 'Bemorga tashxis qoʻyib, davolaydi'),
    dent: T('Возвращает человеку здоровую улыбку', null, 'Insonga sogʻlom tabassumini qaytaradi'),
    pharm: T('Создаёт и проверяет новое лекарство', null, 'Yangi dori yaratib, sinab koʻradi'),
    nurse: T('Помогает человеку снова ходить после травмы', null, 'Jarohatdan keyin insonga yana yurishga yordam beradi'),
    agro: T('Выращивает урожай с дронами и датчиками', null, 'Dron va datchiklar yordamida hosil yetishtiradi'),
    vet: T('Лечит собак, кошек и лошадей', null, 'Itlar, mushuklar va otlarni davolaydi'),
    biz: T('Запускает свой стартап и ведёт команду', 'Launching their startup and leading a team', 'Oʻz startapini ochib, jamoani boshqaradi'),
    fin: T('Решает, куда вложить миллион долларов', null, 'Million dollarni qayerga sarmoya qilishni hal qiladi'),
    acc: T('Проверяет отчёт компании до последней цифры', null, 'Kompaniya hisobotini oxirgi raqamigacha tekshiradi'),
    marketing: T('Придумывает рекламу, о которой все говорят', null, 'Hamma gapiradigan reklama oʻylab topadi'),
    logist: T('Ведёт груз из Китая в Ташкент без задержек', null, 'Yukni Xitoydan Toshkentga kechikishsiz olib keladi'),
    law: T('Защищает клиента в суде', null, 'Sudda mijozni himoya qiladi'),
    psy: T('Помогает человеку пережить трудный период', null, 'Insonga qiyin davrni yengishga yordam beradi'),
    soc: T('Проводит опрос и узнаёт, что волнует молодёжь', null, 'Soʻrovnoma oʻtkazib, yoshlarni nima qiziqtirishini bilib oladi'),
    ir: T('Ведёт переговоры с делегацией другой страны', null, 'Boshqa davlat delegatsiyasi bilan muzokara olib boradi'),
    media: T('Готовит репортаж для миллиона зрителей', null, 'Million tomoshabin uchun reportaj tayyorlaydi'),
    pubadm: T('Готовит проект, который улучшит жизнь в городе', 'Preparing a project to improve life in the city', 'Shahardagi hayotni yaxshilaydigan loyiha tayyorlaydi'),
    design: T('Рисует дизайн приложения в Figma', null, 'Figmada ilova dizaynini chizadi'),
    fineart: T('Пишет картину для своей выставки', 'Painting a picture for their exhibition', 'Oʻz koʻrgazmasi uchun rasm chizadi'),
    music: T('Репетирует перед концертом', null, 'Konsert oldidan mashq qiladi'),
    film: T('Снимает и монтирует фильм', null, 'Film suratga olib, montaj qiladi'),
    fashion: T('Шьёт коллекцию для показа', null, 'Moda namoyishi uchun kolleksiya tikadi'),
    hist: T('Раскапывает древний город у Самарканда', null, 'Samarqand yaqinidagi qadimiy shaharni qazib oʻrganadi'),
    philo: T('Спорит о том, что такое справедливость', null, 'Adolat nima ekanligi haqida bahslashadi'),
    ling: T('Переводит книгу или переговоры', null, 'Kitob yoki muzokarani tarjima qiladi'),
    edu: T('Ведёт урок, после которого всё понятно', null, 'Hamma narsa tushunarli boʻladigan dars oʻtadi'),
    tourism: T('Принимает туристов в своём отеле в Бухаре', 'Welcoming tourists to their hotel in Bukhara', 'Buxorodagi oʻz mehmonxonasida sayyohlarni kutib oladi'),
    sport: T('Готовит команду к чемпионату', null, 'Jamoani chempionatga tayyorlaydi'),
    startup: T('Показывает инвесторам своё приложение и просит деньги на запуск', 'Pitching their app to investors and asking for launch money', 'Investorlarga oʻz ilovasini koʻrsatib, ishga tushirish uchun pul soʻraydi'),
    realestate: T('Показывает квартиру покупателю и закрывает сделку', null, 'Xaridorga kvartirani koʻrsatib, bitimni yopadi'),
    civil: T('Ведёт стройку жилого дома: бригада, сроки, качество', null, 'Turar-joy binosi qurilishini boshqaradi: brigada, muddatlar, sifat'),
    trade: T('Следит за графиками и делает сделку на бирже', null, 'Grafiklarni kuzatib, birjada bitim tuzadi'),
    ecommerce: T('Запускает новый товар в своём онлайн-магазине', 'Launching a new product in their online shop', 'Oʻz onlayn doʻkonida yangi tovarni sotuvga chiqaradi'),
    horeca: T('Открывает новое меню в своём ресторане', 'Launching a new menu at their restaurant', 'Oʻz restoranida yangi menyuni taqdim etadi'),
    fintech: T('Добавляет новую функцию в платёжное приложение', null, 'Toʻlov ilovasiga yangi funksiya qoʻshadi'),
    hr: T('Проводит собеседование и находит человека в команду', null, 'Suhbat oʻtkazib, jamoaga kerakli odamni topadi'),
    sales: T('Договаривается с крупным клиентом о большой покупке', null, 'Yirik mijoz bilan katta xarid boʻyicha kelishadi'),
    intlbiz: T('Подписывает контракт с партнёром из другой страны', null, 'Boshqa davlatdagi hamkor bilan shartnoma imzolaydi'),
    agribiz: T('Продаёт урожай своей фермы за границу', 'Selling their farm’s harvest abroad', 'Oʻz fermasi hosilini chet elga sotadi'),
    creator: T('Снимает ролик для своего канала с сотнями тысяч подписчиков', 'Filming a video for their channel with hundreds of thousands of followers', 'Yuz minglab obunachisi bor oʻz kanali uchun video oladi'),
    pm: T('Ведёт проект и следит, чтобы команда успела к сроку', null, 'Loyihani boshqarib, jamoa muddatga ulgurishini kuzatadi'),
    aviation: T('Ведёт самолёт из Ташкента в Стамбул', null, 'Samolyotni Toshkentdan Istanbulga uchiradi'),
    ux: T('Смотрит, как люди пользуются приложением, и переделывает экран, где они путаются', null, 'Odamlar ilovadan qanday foydalanishini kuzatib, chalkashadigan ekranni qayta chizadi'),
    indesign: T('Рисует и печатает на 3D-принтере новую модель наушников', null, 'Yangi quloqchin modelini chizib, 3D printerda chop etadi'),
    neuro: T('Изучает на томографе, как мозг запоминает новые слова', null, 'Tomografda miya yangi soʻzlarni qanday eslab qolishini oʻrganadi'),
    bioinf: T('Пишет программу, которая ищет в ДНК ген болезни', null, 'DNKdan kasallik genini izlaydigan dastur yozadi'),
    biomed: T('Настраивает бионический протез руки для пациента', null, 'Bemor uchun bionik qoʻl protezini sozlaydi'),
    pubhealth: T('По данным больниц находит, откуда пошла вспышка, и останавливает её', null, 'Kasalxona maʼlumotlari orqali kasallik qayerdan tarqalganini topib, uni toʻxtatadi'),
    chemeng: T('Запускает установку, которая делает удобрения из природного газа', null, 'Tabiiy gazdan oʻgʻit ishlab chiqaradigan qurilmani ishga tushiradi'),
    materials: T('Испытывает новый сплав — лёгкий, но прочный, как сталь', null, 'Yengil, lekin poʻlatdek mustahkam yangi qotishmani sinovdan oʻtkazadi'),
    auto: T('Испытывает на треке новый электромобиль', null, 'Trekda yangi elektromobilni sinovdan oʻtkazadi'),
    telecom: T('Запускает вышку 5G, чтобы связь появилась в горном районе', null, 'Togʻli hududda aloqa paydo boʻlishi uchun 5G minorasini ishga tushiradi'),
    urban: T('Рисует новую схему автобусов, чтобы в городе стало меньше пробок', null, 'Shahardagi tirbandliklar kamayishi uchun avtobuslarning yangi sxemasini chizadi'),
    socwork: T('Помогает семье в беде получить жильё и поддержку', null, 'Qiyin ahvoldagi oilaga uy-joy va yordam olishga koʻmaklashadi'),
    forensic: T('Исследует улики в лаборатории и находит след, который раскрывает дело', null, 'Laboratoriyada ashyoviy dalillarni tekshirib, ishni ochadigan izni topadi'),
    actuary: T('Считает, сколько должна стоить страховка, чтобы компания не прогорела', null, 'Kompaniya kasodga uchramasligi uchun sugʻurta qancha turishi kerakligini hisoblaydi'),
    culinary: T('Придумывает новое блюдо для меню и ведёт кухню в час пик', null, 'Menyu uchun yangi taom oʻylab topib, eng qizgʻin paytda oshxonani boshqaradi'),
    sound: T('Сводит звук для фильма в студии', null, 'Studiyada film uchun ovozni miks qiladi'),
  };

  // ---------- 2. Тексты экранов родительского режима ----------
  // {n} в строке — подставить число (например, процент совпадения).
  const UI = {
    // Отдельный тест родителя (без пары)
    soloTitle: T('Тест для родителей', 'Test for parents', 'Ota-onalar uchun test'),
    soloIntro: T('Отвечайте о ребёнке так, как видите сами. Правильных и неправильных ответов нет. В конце покажем направления и вузы, которые могут подойти.', 'Answer the questions about your child the way you see them. There are no right or wrong answers. At the end we’ll show fields and universities that may fit.', 'Farzandingiz haqidagi savollarga uni qanday koʻrsangiz, shunday javob bering. Toʻgʻri yoki notoʻgʻri javob yoʻq. Oxirida mos kelishi mumkin boʻlgan yoʻnalishlar va oliygohlarni koʻrsatamiz.'),
    soloTip: T('Совет: попросите ребёнка тоже пройти тест — потом сравните ответы и обсудите вместе.', 'Tip: ask your child to take the test too — then compare your answers and talk it over together.', 'Maslahat: farzandingizdan ham testni topshirishini soʻrang — keyin javoblarni solishtirib, birga muhokama qiling.'),
    start: T('Начать тест', 'Start the test', 'Testni boshlash'),
    soloResultTitle: T('По вашим ответам ребёнку могут подойти', 'Based on your answers, your child may suit', 'Javoblaringizga koʻra farzandingizga mos kelishi mumkin'),
    soloResultNote: T('Это ваш взгляд со стороны. Окончательный выбор лучше делать вместе с ребёнком.', 'This is your view from the outside. It’s best to make the final choice together with your child.', 'Bu sizning chetdan qarashingiz. Yakuniy tanlovni farzandingiz bilan birga qilgan maʼqul.'),
    soloInviteChild: T('Предложить ребёнку пройти тест', 'Invite your child to take the test', 'Farzandingizga testni taklif qilish'),
    soloInviteText: T('Отправьте ребёнку ссылку. Когда ребёнок пройдёт тест, вы увидите, где ваши ответы совпали.', 'Send your child the link. Once they finish the test, you’ll see where your answers match.', 'Farzandingizga havolani yuboring. U testni topshirgach, javoblaringiz qayerda mos kelganini koʻrasiz.'),

    // Пара: экран ребёнка после теста (обращение к ребёнку — как на сайте: «ты» в RU, «siz» в UZ)
    pairInviteTitle: T('Сравни с родителем', 'Compare with a parent', 'Ota-onangiz bilan solishtiring'),
    pairInviteText: T('Отправь ссылку родителю: родитель ответит на те же вопросы о тебе, а потом вы вместе увидите, где ваши ответы совпали.', 'Send the link to a parent: they’ll answer the same questions about you, and then you’ll both see where your answers match.', 'Havolani ota-onangizga yuboring: ular siz haqingizda xuddi shu savollarga javob beradi, keyin javoblaringiz qayerda mos kelganini birga koʻrasiz.'),
    pairInviteButton: T('Отправить ссылку родителю', 'Send the link to a parent', 'Havolani ota-onaga yuborish'),
    linkCopied: T('Ссылка скопирована', 'Link copied', 'Havola nusxalandi'),
    pairWaiting: T('Родитель ещё не ответил. Сравнение появится, когда тест будет пройден.', 'Your parent hasn’t answered yet. The comparison will appear once the test is done.', 'Ota-onangiz hali javob bermadi. Test topshirilgach, solishtiruv paydo boʻladi.'),

    // Пара: родитель открыл ссылку
    pairIntroTitle: T('Ваш ребёнок прошёл тест и приглашает вас', 'Your child has taken the test and invites you', 'Farzandingiz testni topshirdi va sizni taklif qilmoqda'),
    pairIntro: T('Ответьте на те же вопросы так, как видите ребёнка вы. Результат ребёнка покажем в конце, на экране сравнения.', 'Answer the same questions the way you see your child. We’ll show your child’s result at the end, on the comparison screen.', 'Xuddi shu savollarga farzandingizni qanday koʻrsangiz, shunday javob bering. Farzandingiz natijasini oxirida, solishtiruv ekranida koʻrsatamiz.'),
    pairPrivacy: T('Экран сравнения увидите вы оба.', 'You will both see the comparison screen.', 'Solishtiruv ekranini ikkalangiz ham koʻrasiz.'),

    // Экран сравнения пары
    compareTitle: T('Ребёнок и родитель: сравнение', 'Child and parent: comparison', 'Farzand va ota-ona: solishtiruv'),
    childLabel: T('Ребёнок', 'Child', 'Farzand'),
    parentLabel: T('Родитель', 'Parent', 'Ota-ona'),
    childTop: T('Выбор ребёнка', 'Child’s choice', 'Farzandning tanlovi'),
    parentTop: T('Как видит родитель', 'How the parent sees it', 'Ota-ona qanday koʻradi'),
    matchPct: T('Совпадение: {n}%', 'Match: {n}%', 'Moslik: {n}%'),
    matchTitle: T('Вы совпали', 'You agree', 'Fikrlaringiz mos keldi'),
    matchText: T('Эти направления выбрали вы оба — хорошая опора для решения.', 'You both picked these fields — a solid starting point for a decision.', 'Bu yoʻnalishlarni ikkalangiz ham tanladingiz — qaror uchun yaxshi tayanch.'),
    topSame: T('Главное направление у вас совпало.', 'Your main field is the same.', 'Asosiy yoʻnalishingiz bir xil chiqdi.'),
    diffTitle: T('Здесь мнения расходятся', 'Here your views differ', 'Bu yerda fikrlar farq qiladi'),
    diffText: T('Это нормально: ребёнок и родитель видят разное. Важно не кто прав, а почему так получилось.', 'That’s normal: a child and a parent see different things. What matters is not who’s right, but why it turned out this way.', 'Bu tabiiy: farzand va ota-ona turli narsalarni koʻradi. Muhimi kim haqligi emas, nega shunday chiqqani.'),
    noMatch: T('В топ-3 совпадений нет. Это не плохо — это хороший повод поговорить.', 'No matches in the top 3. That’s not bad — it’s a good reason to talk.', 'Top-3 da mosliklar yoʻq. Bu yomon emas — gaplashish uchun yaxshi sabab.'),
    discussTitle: T('Обсудите вместе', 'Talk it over together', 'Birga muhokama qiling'),
    discussText: T('Спросите друг друга: что привлекает в этом направлении и что смущает? Посмотрите вузы и требования вместе.', 'Ask each other: what attracts you to this field, and what worries you? Look at the universities and requirements together.', 'Bir-biringizdan soʻrang: bu yoʻnalishda nima jalb qiladi va nima xavotirga soladi? Oliygohlar va talablarni birga koʻrib chiqing.'),
    answersDiffTitle: T('Вопросы, где ответы разные', 'Questions where your answers differ', 'Javoblar farq qilgan savollar'),
    answersDiffNote: T('Тест подстраивается под ответы, поэтому часть вопросов у вас могла отличаться. Сравниваем только общие вопросы.', 'The test adapts to the answers, so some of your questions may have been different. We only compare the questions you both had.', 'Test javoblarga moslashadi, shuning uchun ayrim savollaringiz farq qilgan boʻlishi mumkin. Faqat umumiy savollarni solishtiramiz.'),
    childAnswer: T('Ответ ребёнка', 'Child’s answer', 'Farzandning javobi'),
    parentAnswer: T('Ответ родителя', 'Parent’s answer', 'Ota-onaning javobi'),
    noAnswer: T('Этого вопроса не было', 'Didn’t get this question', 'Bu savol boʻlmagan'),
  };

  // ---------- Сборка: null → текст детской версии ----------
  const fill = (p, child) => (p ? { ru: p.ru ?? child.ru, en: p.en ?? child.en, uz: p.uz ?? child.uz } : null);
  const { NODES } = A;
  const BY_T = new Map(); // объект детского текста варианта → текст для родителя (для why())
  for (const [id, p] of Object.entries(Q)) {
    const n = NODES[id];
    if (!n) continue; // проверка в check-tree.js сообщит об ошибке
    p.q = fill(p.q, n.q);
    if (p.hint) p.hint = fill(p.hint, n.hint || {});
    for (const v of Object.keys(p.o || {})) {
      const o = v === 'all' && n.extra ? n.extra : (n.options || []).find(x => x.v === v);
      p.o[v] = fill(p.o[v], o ? o.t : {});
      if (o) BY_T.set(o.t, p.o[v]);
    }
  }
  for (const f of Object.keys(DAY)) DAY[f] = fill(DAY[f], A.DAY[f] || {});

  // Текст варианта для родителя. node — узел (в т.ч. собранный d_pick), o — вариант
  function optionText(node, o) {
    if (node.duel) return DAY[o.v] || o.t;
    const p = Q[node.id];
    return (p && p.o && p.o[o.v]) || o.t;
  }

  // Узел для показа родителю: те же id, v, веса и переходы, другие тексты.
  // node — то, что вернул ADAPTIVE.nextQuestion(answers).
  function forParent(node) {
    if (!node) return node;
    const p = node.duel ? DUEL : (Q[node.id] || {});
    const out = { ...node, parent: true, q: p.q || node.q, hint: p.hint || node.hint,
      options: (node.options || []).map(o => ({ ...o, t: optionText(node, o) })) };
    if (node.extra) out.extra = { ...node.extra, t: optionText(node, node.extra) };
    return out;
  }

  // «Почему подходит» для родителя: тот же расчёт, тексты ответов — в третьем лице
  const why = (fid, answers) => A.why(fid, answers).map(it => ({ ...it, t: BY_T.get(it.t) || it.t }));

  A.PARENT = { Q, DUEL, DAY, UI, forParent, optionText, why };
})(typeof window !== 'undefined' ? window : globalThis);

/* ======================== ДЛЯ FRONTEND ========================
Подключение (только страницы родительского режима): data.js → adaptive-tree.js → adaptive-parent.js. Всё в window.ADAPTIVE.PARENT.

Тест родителя идёт по тому же дереву и тем же функциям, меняются только тексты:
  let node = ADAPTIVE.nextQuestion(answers);
  const view = ADAPTIVE.PARENT.forParent(node);   // показать view.q, view.hint, view.options[i].t через tx()
  answers.push({ id: node.id, v });               // v, id, пропуск (ADAPTIVE.SKIP) — как в детском тесте
  ADAPTIVE.result(answers)                        // итог в том же формате → можно сравнивать с итогом ребёнка
  ADAPTIVE.PARENT.why(fieldId, answers)           // «почему подходит» с текстами для родителя

Тексты экранов: ADAPTIVE.PARENT.UI.<ключ> → {ru,en,uz}, показывать через tx(). В matchPct заменить {n} на число.
  Отдельный тест: soloTitle, soloIntro, soloTip, start, soloResultTitle, soloResultNote, soloInviteChild, soloInviteText.
  Ребёнок зовёт родителя: pairInviteTitle, pairInviteText, pairInviteButton, linkCopied, pairWaiting.
  Родитель открыл ссылку: pairIntroTitle, pairIntro, pairPrivacy.
  Сравнение: compareTitle, childLabel, parentLabel, childTop, parentTop, matchPct, matchTitle, matchText, topSame,
    diffTitle, diffText, noMatch, discussTitle, discussText, answersDiffTitle, answersDiffNote, childAnswer, parentAnswer, noAnswer.

Как сравнивать (предложение): «Вы совпали» — направления, которые есть в top обоих result(); «Здесь мнения расходятся» —
  направления из top только одного; topSame — если совпал top[0]. По вопросам: сравнивать только id, которые есть в обоих
  answers (ветки могут разойтись); текст ответа ребёнка — из NODES (o.t), родителя — PARENT.optionText(node, o).
Тексты с «{ru,en,uz}» лежат прямо в объектах, uz.js для них не нужен.
================================================================ */

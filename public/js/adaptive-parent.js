// Родительский режим адаптивного теста Noventis: тексты для родителя, который отвечает «за ребёнка».
// Дерево, ветки, веса и id ответов — те же, что в adaptive-tree.js (копии дерева нет), поэтому результаты
// родителя и ребёнка сравнимы один к одному. Здесь только другие формулировки + тексты экрана сравнения.
// Подключать ПОСЛЕ adaptive-tree.js и только на страницах родительского режима (детской странице не нужен).
// Обращение к родителю — на «вы», без рода (нет «сын/дочь», «он/она»; глаголы про ребёнка — в настоящем времени).
// Проверка: node scripts/check-tree.js (проверяет и этот файл). Как подключить — в комментарии в конце файла.
(function (root) {
  'use strict';
  const A = root.ADAPTIVE;
  if (!A) throw new Error('adaptive-parent.js: сначала подключите adaptive-tree.js');
  // null в любом языке = взять текст детской версии (там формулировка и так подходит родителю)
  const T = (ru, en, uz) => ({ ru, en, uz });

  // ---------- 1. Вопросы: q — вопрос, hint — подсказка, o — варианты (только те, что в детской версии от первого лица) ----------
  const Q = {
    start: { q: T('Что интересует вашего ребёнка?', 'What interests your child?', 'Farzandingizni nimalar qiziqtiradi?'),
      hint: T('Можно выбрать до трёх. Отвечайте так, как видите ребёнка вы, — следующие вопросы подстроятся под первый выбор', 'You can pick up to three. Answer the way you see your child — the next questions will adapt to the first choice', 'Uchtagacha tanlash mumkin. Farzandingizni qanday koʻrsangiz, shunday javob bering — keyingi savollar birinchi tanlovga moslashadi'),
      o: { free: T(null, 'Freedom: working outside an office — self-employed, in the sky, on the move', 'Erkinlik: ofisdan tashqarida ishlash — oʻzi uchun, osmonda, safarlarda') } },

    b_people: { q: T('Что вашему ребёнку хочется делать для людей?', 'What would your child like to do for people?', 'Farzandingiz odamlar uchun nimalar qilishni xohlaydi?') },
    b_tech: { q: T('Что в технике тянет вашего ребёнка?', 'What in tech pulls your child in?', 'Texnikada farzandingizni nimalar tortadi?') },
    b_nature: { q: T('Что в природе интересно вашему ребёнку?', 'What in nature interests your child?', 'Tabiatda farzandingizga nimalar qiziq?') },
    b_art: { q: T('Какое творчество близко вашему ребёнку?', 'Which kinds of creativity are close to your child?', 'Qaysi ijod turlari farzandingizga yaqin?') },
    b_biz: { q: T('Что в бизнесе интересно вашему ребёнку?', 'What in business interests your child?', 'Biznesda farzandingizga nimalar qiziq?'),
      o: { ownbiz: T(null, 'A business of their own: construction, property, a shop, a café, imports', 'Oʻz biznesi: qurilish, koʻchmas mulk, doʻkon, kafe, import') } },
    b_own: { q: T('Какое своё дело по душе вашему ребёнку?', 'Which kinds of business of their own appeal to your child?', 'Oʻz biznesining qaysi turlari farzandingizga yaqin?') },
    b_money: { q: T('Что в мире денег интересно вашему ребёнку?', 'What in the world of money interests your child?', 'Pul olamida farzandingizga nimalar qiziq?') },
    b_team: { q: T('Какая работа с людьми в бизнесе по душе вашему ребёнку?', 'Which kinds of work with people in business suit your child?', 'Biznesda odamlar bilan qanday ishlar farzandingizga yaqin?') },
    b_free: { q: T('Какая работа без офиса по душе вашему ребёнку?', 'Which jobs outside an office suit your child?', 'Ofissiz qaysi ishlar farzandingizga yaqin?'),
      o: {
        blogger: T(null, 'Blogger: filming and running their own channel', 'Bloger: suratga olish va oʻz kanalini yuritish'),
        builder: T(null, 'Building: a site manager or their own construction firm', 'Qurish: prorab yoki oʻz qurilish kompaniyasi'),
        ownbiz: T(null, 'A business of their own: a shop, a café, a service', 'Oʻz biznesi: doʻkon, kafe, xizmat'),
      } },
    b_num: { q: T('Что вашему ребёнку нравится делать с числами?', 'What does your child like doing with numbers?', 'Farzandingizga raqamlar bilan nimalar qilish yoqadi?') },
    b_words: { q: T('Что из этого интересно вашему ребёнку?', 'Which of these interest your child?', 'Bulardan qaysilari farzandingizga qiziq?') },

    q_subject: { q: T('Какие школьные предметы ближе вашему ребёнку?', 'Which school subjects does your child like?', 'Qaysi maktab fanlari farzandingizga yaqin?') },
    q_place: { q: T('Где вашему ребёнку было бы приятно работать каждый день?', 'Where would your child enjoy working every day?', 'Farzandingizga har kuni qayerlarda ishlash yoqardi?'),
      o: { anywhere: T('Где захочется: с ноутбуком и телефоном, на себя', 'Anywhere they like: with a laptop and phone, self-employed', 'Qayerda xohlasa: noutbuk va telefon bilan, oʻzi uchun') } },

    // Замещающие вопросы после «Не знаю, пропустить»
    sk_start: { q: T('Что у вашего ребёнка хорошо получается?', 'What is your child good at?', 'Farzandingizda nimalar yaxshi chiqadi?'),
      hint: T('Не страшно, если неясно, что ребёнку интереснее. Ответьте про то, что уже получается', 'It’s fine if it’s unclear what interests your child most. Answer about what they can already do', 'Farzandingizga nima qiziqroq ekani noaniq boʻlsa ham mayli. Allaqachon nimani uddalay olishi haqida javob bering'),
      o: { help: T('Помогать и объяснять — к ребёнку идут за советом', 'Helping and explaining — people come to them for advice', 'Yordam berish va tushuntirish — odamlar undan maslahat soʻrashadi') } },
    sk_habit: { q: T('Чем ваш ребёнок часто занимается сам, без заданий?', 'What does your child often do on their own, without being asked?', 'Farzandingiz oʻzi, topshiriqsiz koʻpincha nimalar bilan shugʻullanadi?'),
      hint: T('Вместо пропущенного вопроса — про привычки ребёнка', 'Instead of the skipped question — about your child’s habits', 'Oʻtkazib yuborilgan savol oʻrniga — farzandingizning odatlari haqida'),
      o: {
        code: T('Сидит в программах, приложениях, играх', 'Plays around with software, apps and games', 'Dasturlar, ilovalar, oʻyinlar bilan band boʻladi'),
        fix: T('Что-то чинит, собирает или строит', 'Fixes, assembles or builds things', 'Biror narsani tuzatadi, yigʻadi yoki quradi'),
        read: T('Читает или смотрит научные видео', 'Reads or watches science videos', 'Ilmiy videolarni oʻqiydi yoki koʻradi'),
        care: T('Помогает родным и друзьям, слушает их', 'Helps family and friends, listens to them', 'Yaqinlari va doʻstlariga yordam beradi, ularni tinglaydi'),
        draw: T('Рисует, снимает, монтирует', 'Draws, films, edits', 'Rasm chizadi, suratga oladi, montaj qiladi'),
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
        alone: T('Садится один и глубоко разбирается', 'Sits down alone and digs in deep', 'Yolgʻiz oʻtirib, chuqur oʻrganadi'),
        team: T('Собирает людей и распределяет задачи', 'Gathers people and shares out the tasks', 'Odamlarni yigʻib, vazifalarni taqsimlaydi'),
        hands: T('Сразу пробует руками', 'Tries it with their hands right away', 'Darhol qoʻl bilan sinab koʻradi'),
        talk: T('Сначала со всеми поговорит', 'Talks to everyone first', 'Avval hamma bilan gaplashadi'),
        create: T('Делает по-своему, чтобы было красиво', 'Does it their own way so it looks good', 'Chiroyli boʻlishi uchun oʻzicha qiladi'),
        risk: T('Действует быстро, даже если есть риск', 'Acts fast, even if there’s a risk', 'Xavf boʻlsa ham tez harakat qiladi'),
        outside: T('Идёт туда, где всё происходит: в поле, на объект', 'Goes where things happen: to the field, to the site', 'Hammasi sodir boʻladigan joyga boradi: dalaga, obyektga'),
      } },

    // IT
    it1: { q: T('Чем вашему ребёнку приятно заняться в выходные?', 'What does your child enjoy doing on weekends?', 'Dam olish kunlari farzandingizga nimalar bilan shugʻullanish yoqadi?'),
      o: { app: T(null, 'Make their own app or website', 'Oʻz ilovasi yoki saytini yaratish') } },
    it2: { q: T('Какие результаты обрадуют вашего ребёнка?', 'Which results would make your child happy?', 'Qaysi natijalar farzandingizni xursand qiladi?'),
      o: {
        users: T('Приложением ребёнка пользуются тысячи людей', 'Thousands of people use their app', 'Uning ilovasidan minglab odamlar foydalanadi'),
        model: T('Модель ребёнка угадала, что будет завтра', 'Their model predicted what happens tomorrow', 'Uning modeli ertaga nima boʻlishini toʻgʻri topdi'),
        safe: T('Никто не смог взломать систему ребёнка', 'No one could hack their system', 'Hech kim uning tizimini buza olmadi'),
        play: T('Друзья не могут оторваться от игры, созданной ребёнком', 'Their friends can’t stop playing the game they made', 'Doʻstlari u yaratgan oʻyindan ajrala olmayapti'),
      } },
    it3: { q: T('Как ваш ребёнок относится к математике?', 'How does your child feel about math?', 'Farzandingizning matematikaga munosabati qanday?'),
      o: {
        love: T('Любит: формулы и графики — это интересно', 'Loves it: formulas and graphs are fun', 'Yaxshi koʻradi: formulalar va grafiklar qiziq'),
        tool: T('Нормально, если математика помогает что-то сделать', 'It’s fine if it helps them build something', null),
        logic: T('Больше любит логические загадки', 'Prefers logic puzzles', 'Mantiqiy topishmoqlarni koʻproq yoqtiradi'),
        story: T('Ребёнку ближе картинка и история', 'More into visuals and stories', 'Unga rasm va hikoya yaqinroq'),
      } },
    it4: { q: T('Какие роли в команде подходят вашему ребёнку?', 'Which roles in a team suit your child?', 'Jamoada qaysi rollar farzandingizga mos?'),
      o: {
        builder: T('Строит систему, чтобы всё работало', 'Builds the system so everything works', 'Hammasi ishlashi uchun tizim quradi'),
        analyst: T('Копается в цифрах и находит ответ', 'Digs into numbers and finds the answer', 'Raqamlarni tahlil qilib, javob topadi'),
        guard: T('Проверяет, где слабое место', 'Checks where the weak spot is', 'Zaif joy qayerdaligini tekshiradi'),
        creator: T('Придумывает миры и идеи', 'Invents worlds and ideas', 'Olamlar va gʻoyalar oʻylab topadi'),
        lead: T('Организует всех и следит за сроками', 'Organises everyone and keeps deadlines', 'Hammani tashkil qilib, muddatlarni kuzatadi'),
      } },
    it5: { q: T('Что вашему ребёнку хочется понять глубже?', 'What would your child like to understand better?', 'Farzandingiz nimalarni chuqurroq tushunishni xohlaydi?') },

    // Инженерия
    e1: { q: T('Что вашему ребёнку хотелось бы создать?', 'What would your child like to create?', 'Farzandingiz nimalarni yaratishni xohlardi?'),
      o: { house: T(null, 'A beautiful building to their own design', 'Oʻz loyihasi boʻyicha chiroyli bino') } },
    e2: { q: T('Где вашему ребёнку интересно работать?', 'Where would your child like to work?', 'Farzandingizga qayerlarda ishlash qiziq?') },
    e3: { q: T('Что для вашего ребёнка важно в работе?', 'What matters to your child in work?', 'Ishda farzandingiz uchun nimalar muhim?'),
      o: { solid: T(null, 'That what they build is solid and people live in it', 'Qurgani mustahkam boʻlishi va unda odamlar yashashi') } },
    e4: { q: T('Что вашему ребёнку даётся легко?', 'What comes easily to your child?', 'Farzandingizga nimalar oson?') },
    e5: { q: T('Какие новости обрадовали бы вашего ребёнка?', 'Which news would make your child happy?', 'Qaysi yangiliklar farzandingizni xursand qilardi?'),
      o: { complex: T('Компания ребёнка сдала новый жилой комплекс', 'Their company finished a new housing complex', 'Uning kompaniyasi yangi turar-joy majmuasini topshirdi') } },

    // Наука
    s1: { q: T('Что вашему ребёнку интересно понять?', 'What would your child like to understand?', 'Farzandingizga nimalarni tushunish qiziq?') },
    s2: { q: T('Олимпиады по каким предметам ближе вашему ребёнку?', 'Which subject olympiads suit your child?', 'Qaysi fan olimpiadalari farzandingizga yaqin?') },
    s3: { q: T('Как вашему ребёнку нравится работать?', 'How does your child like to work?', 'Farzandingizga qanday ishlash yoqadi?') },
    s4: { q: T('Какими результатами ваш ребёнок гордился бы?', 'Which results would your child be proud of?', 'Farzandingiz qaysi natijalar bilan faxrlanardi?') },
    s5: { q: T('Что из этого могло бы стать работой мечты для вашего ребёнка?', 'Which of these could be your child’s dream job?', 'Bulardan qaysilari farzandingizning orzusidagi ish boʻlishi mumkin?') },

    // Медицина
    h1: { q: T('Как вашему ребёнку хочется помогать людям?', 'How would your child like to help people?', 'Farzandingiz odamlarga qanday yordam berishni xohlaydi?') },
    h2: { q: T('Сколько лет учёбы в вузе нормально для вашего ребёнка?', 'How many years is your child ready to study?', 'Farzandingiz oliygohda necha yil oʻqishga tayyor?'),
      o: { four: T('4 года — хочется быстрее начать работать', '4 years — keen to start working sooner', '4 yil — tezroq ishlashni boshlamoqchi') } },
    h3: { q: T('Что у вашего ребёнка хорошо получается?', 'What is your child good at?', 'Farzandingizda nimalar yaxshi chiqadi?'),
      o: {
        calm: T('Не теряется, когда кому-то плохо', 'Stays calm when someone feels bad', 'Kimgadir yomon boʻlsa, oʻzini yoʻqotmaydi'),
        animals: T('Находит общий язык с животными', 'Gets along with animals', 'Hayvonlar bilan til topishadi'),
      } },
    h4: { q: T('Где вашему ребёнку хочется работать?', 'Where would your child like to work?', 'Farzandingiz qayerlarda ishlashni xohlaydi?'),
      o: { clinic: T(null, 'In their own clinic', 'Oʻz klinikasida') } },
    h5: { q: T('Какой школьный предмет ближе вашему ребёнку?', 'Which school subject feels closer to your child?', 'Maktab fanlaridan qaysi biri farzandingizga yaqinroq?') },

    // Природа
    n1: { q: T('Что из этого близко вашему ребёнку?', 'Which of these are close to your child?', 'Bulardan qaysilari farzandingizga yaqin?') },
    n2: { q: T('Где вашему ребёнку хочется работать?', 'Where would your child like to work?', 'Farzandingiz qayerlarda ishlashni xohlaydi?') },
    n3: { q: T('Какие задачи Узбекистана вашему ребёнку хотелось бы решить в первую очередь?', 'Which problems in Uzbekistan would your child solve first?', 'Farzandingiz Oʻzbekistonning qaysi muammolarini birinchi navbatda hal qilardi?') },
    n4: { q: T('Что приятно вашему ребёнку?', 'What feels good to your child?', 'Farzandingizga nimalar yoqimli?') },
    n5: { q: T('Какие предметы даются вашему ребёнку легче?', 'Which subjects come easier to your child?', 'Qaysi fanlar farzandingizga osonroq?') },

    // Бизнес и право
    z1: { q: T('Какие дела по душе вашему ребёнку?', 'Which kinds of work suit your child?', 'Qaysi ishlar farzandingizga yoqadi?') },
    z2: { q: T('Какие у вашего ребёнка сильные стороны?', 'What are your child’s strengths?', 'Farzandingizning kuchli tomonlari qaysilar?'),
      o: { argue: T(null, 'Arguing and proving their point', 'Bahslashish va haqligini isbotlash') } },
    z3: { q: T('Где вашему ребёнку хочется работать?', 'Where would your child like to work?', 'Farzandingiz qayerlarda ishlashni xohlaydi?') },
    z4: { q: T('Что порадует вашего ребёнка?', 'What would make your child happy?', 'Farzandingizni nimalar xursand qiladi?'),
      o: {
        team: T('Компания ребёнка выросла вдвое', 'Their company doubled in size', 'Uning kompaniyasi ikki baravar oʻsdi'),
        viral: T('Реклама ребёнка набрала миллион просмотров', 'Their ad got a million views', 'Uning reklamasi million marta koʻrildi'),
        contract: T('Крупный контракт подписан благодаря ребёнку', 'A big contract was signed thanks to them', 'Yirik shartnoma uning sharofati bilan imzolandi'),
        hire: T('Новичок, найденный ребёнком, стал звездой команды', 'Someone they hired became the team’s star', 'U yollagan odam jamoaning yulduziga aylandi'),
        win: T(null, 'They won a case in court', 'Sudda ishni yutdi'),
      } },
    z5: { q: T('Какие школьные предметы ближе вашему ребёнку?', 'Which school subjects feel closer to your child?', 'Maktab fanlaridan qaysilari farzandingizga yaqinroq?') },

    // Деньги и инвестиции
    m1: { q: T('Что из этого близко вашему ребёнку?', 'Which of these are close to your child?', 'Bulardan qaysilari farzandingizga yaqin?') },
    m2: { q: T('Какие у вашего ребёнка сильные стороны?', 'What are your child’s strengths?', 'Farzandingizning kuchli tomonlari qaysilar?') },
    m3: { q: T('Где вашему ребёнку хочется работать?', 'Where would your child like to work?', 'Farzandingiz qayerlarda ishlashni xohlaydi?') },
    m4: { q: T('Что порадует вашего ребёнка?', 'What would make your child happy?', 'Farzandingizni nimalar xursand qiladi?'),
      o: { users: T('Миллион людей платят через приложение ребёнка', 'A million people pay through their app', 'Million kishi uning ilovasi orqali toʻlaydi') } },
    m5: { q: T('Как ваш ребёнок относится к риску?', 'How does your child feel about risk?', 'Farzandingizning tavakkalchilikka munosabati qanday?'),
      o: {
        love: T('Любит риск, если всё просчитано', 'Likes risk if it’s calculated', 'Hisoblangan boʻlsa, tavakkalni yoqtiradi'),
        safe: T('Предпочитает надёжность и точность', 'Prefers reliability and precision', 'Ishonchlilik va aniqlikni afzal koʻradi'),
      } },

    // Своё дело
    w1: { q: T('Какие виды бизнеса вашему ребёнку хотелось бы построить?', 'What kinds of business would your child like to build?', 'Farzandingiz qanday bizneslarni qurishni xohlaydi?') },
    w2: { q: T('С чего, по-вашему, ребёнок начнёт?', 'Where do you think your child would start?', 'Sizningcha, farzandingiz nimadan boshlaydi?'),
      o: {
        deal: T('Поможет кому-то купить квартиру и получит комиссию', null, 'Kimgadir kvartira olishga yordam berib, komissiya oladi'),
        market: T('Выставит товары на Uzum или в Instagram', null, 'Tovarlarni Uzum yoki Instagramʼga qoʻyadi'),
        kitchen: T('Поработает на кухне и в зале, чтобы понять всё изнутри', null, 'Hammasini ichidan tushunish uchun oshxona va zalda ishlab koʻradi'),
        fair: T('Поедет на выставку за границу искать поставщиков', null, 'Yetkazib beruvchilarni izlash uchun chet eldagi koʻrgazmaga boradi'),
        land: T('Возьмёт землю и посадит первый сад', 'Get some land and plant a first orchard', 'Yer olib, birinchi bogʻini ekadi'),
      } },
    w3: { q: T('Где ваш ребёнок хочет проводить рабочий день?', 'Where does your child want to spend the workday?', 'Farzandingiz ish kunini qayerlarda oʻtkazishni xohlaydi?'),
      o: {
        cowork: T(null, 'In a coworking space with their team', 'Oʻz jamoasi bilan kovorkingda'),
        hall: T(null, 'In their own restaurant or hotel, among guests', 'Oʻz restorani yoki mehmonxonasida, mehmonlar orasida'),
      } },
    w4: { q: T('Какие успехи были бы приятны вашему ребёнку?', 'Which successes would feel good to your child?', 'Qaysi muvaffaqiyatlar farzandingizga yoqimli boʻlardi?'),
      o: {
        users: T('Сервисом ребёнка пользуются сотни тысяч людей', 'Hundreds of thousands of people use their service', 'Uning xizmatidan yuz minglab odamlar foydalanadi'),
        record: T('Дом продан за рекордную цену', 'A house sold for a record price', 'Uy rekord narxda sotildi'),
        opened: T('В новый дом от компании ребёнка въехали первые семьи', 'The first families moved into a new building from their company', 'Uning kompaniyasi qurgan yangi uyga birinchi oilalar koʻchib kirdi'),
        queue: T('У ресторана ребёнка очередь', 'There’s a queue at their restaurant', 'Uning restorani oldida navbat'),
        container: T('Первый контейнер товаров ребёнка ушёл в Европу', 'Their first container of goods left for Europe', 'Uning tovarlarining birinchi konteyneri Yevropaga joʻnadi'),
        harvest: T('Урожай ребёнка продаётся в магазинах другой страны', 'Their harvest is sold in shops in another country', 'Uning hosili boshqa davlat doʻkonlarida sotilmoqda'),
      } },
    w5: { q: T('Что вашему ребёнку важно узнать, чтобы начать?', 'What does your child need to learn to get started?', 'Boshlash uchun farzandingiz nimalarni bilishi kerak?') },

    // Общество и медиа
    o1: { q: T('Что вашему ребёнку хочется менять к лучшему?', 'What would your child like to change for the better?', 'Farzandingiz nimalarni yaxshi tomonga oʻzgartirishni xohlaydi?') },
    o2: { q: T('Где вашему ребёнку хочется работать?', 'Where would your child like to work?', 'Farzandingiz qayerlarda ishlashni xohlaydi?') },
    o3: { q: T('Что у вашего ребёнка хорошо получается?', 'What is your child good at?', 'Farzandingizda nimalar yaxshi chiqadi?') },
    o4: { q: T('Что ваш ребёнок любит читать или смотреть?', 'What does your child like to read or watch?', 'Farzandingiz nimalarni oʻqish yoki koʻrishni yoqtiradi?') },
    o5: { q: T('Какие школьные предметы ближе вашему ребёнку?', 'Which school subjects feel closer to your child?', 'Maktab fanlaridan qaysilari farzandingizga yaqinroq?'),
      o: { any: T('Любой — ребёнку нравится его объяснять', 'Any — they like explaining it', 'Istalgani — uni tushuntirish unga yoqadi') } },

    // Языки и гуманитарные науки
    u1: { q: T('Что затягивает вашего ребёнка надолго?', 'What can keep your child hooked for hours?', 'Farzandingizni uzoq vaqt nimalar band qila oladi?') },
    u2: { q: T('Как вашему ребёнку нравится работать?', 'How does your child like to work?', 'Farzandingizga qanday ishlash yoqadi?') },
    u3: { q: T('Сколько языков вашему ребёнку хочется знать?', 'How many languages would your child like to know?', 'Farzandingiz nechta tilni bilishni xohlaydi?') },
    u4: { q: T('Какие книги или видео выберет ваш ребёнок?', 'Which books or videos would your child choose?', 'Farzandingiz qaysi kitob yoki videolarni tanlaydi?') },
    u5: { q: T('Где, по-вашему, ребёнок видит себя через 10 лет?', 'Where do you think your child sees themselves in 10 years?', 'Sizningcha, farzandingiz 10 yildan keyin oʻzini qayerda koʻradi?'),
      o: { lecturer: T('Преподаёт в университете и пишет книги', null, 'Universitetda dars berib, kitob yozadi') } },

    // Искусство и дизайн
    a1: { q: T('Чем ваш ребёнок занимается в свободное время?', 'What does your child do in their free time?', 'Farzandingiz boʻsh vaqtida nimalar qiladi?'),
      o: {
        logos: T('Рисует логотипы, обложки, стикеры', 'Draws logos, covers, stickers', 'Logotip, muqova, stikerlar chizadi'),
        paint: T('Пишет картины', 'Paints pictures', 'Rasm chizadi'),
        songs: T('Играет или поёт', 'Plays music or sings', 'Cholgʻu chaladi yoki kuylaydi'),
        edits: T('Снимает и монтирует видео', 'Shoots and edits videos', 'Video suratga olib, montaj qiladi'),
        outfits: T('Придумывает образы, шьёт', 'Puts together outfits, sews', 'Obrazlar oʻylab topadi, tikadi'),
        rooms: T('Строит дома в Minecraft, планирует комнату', 'Builds houses in Minecraft, plans rooms', 'Minecraftʼda uy quradi, xonani rejalashtiradi'),
        chars: T('Придумывает персонажей для игр', 'Invents game characters', 'Oʻyinlar uchun qahramonlar oʻylab topadi'),
        blog: T('Снимает сторис и ролики для своего канала', 'Makes stories and videos for their own channel', 'Oʻz kanali uchun storis va videolar oladi'),
      } },
    a2: { q: T('С чем вашему ребёнку хочется работать?', 'What would your child like to work with?', 'Farzandingiz nimalar bilan ishlashni xohlaydi?'),
      o: { instrument: T(null, 'An instrument or their voice', null) } },
    a3: { q: T('Что для вашего ребёнка важно в работе?', 'What matters to your child in work?', 'Ishda farzandingiz uchun nimalar muhim?'),
      o: {
        free: T(null, 'Expressing themselves freely', 'Oʻzini erkin ifoda etish'),
        audience: T('Чтобы ребёнка смотрели и ждали новые выпуски', 'That people watch them and wait for new episodes', 'Uni koʻrishlari va yangi sonlarni kutishlari'),
      } },
    a4: { q: T('Математика и техника для вашего ребёнка…', 'For your child, math and tech are…', 'Farzandingiz uchun matematika va texnika…'),
      o: {
        ok_code: T('Нормально, может и код писать', 'Fine, they can write code too', 'Mayli, kod ham yoza oladi'),
        pure_art: T(null, 'They’d rather do pure creative work', null),
        gear: T('Любит технику: камеры, звук, свет', 'Likes gear: cameras, sound, lighting', 'Texnikani yoqtiradi: kamera, ovoz, yorugʻlik'),
        stats: T('Нормально: любит смотреть статистику просмотров', 'Fine: likes checking view stats', 'Yaxshi: koʻrishlar statistikasini koʻrishni yoqtiradi'),
      } },
    a5: { q: T('Где вашему ребёнку хочется работать?', 'Where would your child like to work?', 'Farzandingiz qayerlarda ishlashni xohlaydi?'),
      o: {
        gallery: T(null, 'In their own workshop, with exhibitions', 'Oʻz ustaxonasida, koʻrgazmalar bilan'),
        anywhere: T(null, 'Anywhere — they can run their channel from home', 'Istalgan joyda — oʻz kanalini uydan yurita oladi'),
      } },

    // Спорт и туризм
    v1: { q: T('Что близко вашему ребёнку?', 'What’s close to your child?', 'Farzandingizga nimalar yaqin?') },
    v2: { q: T('Где вашему ребёнку хочется работать?', 'Where would your child like to work?', 'Farzandingiz qayerlarda ishlashni xohlaydi?') },
    v3: { q: T('Какие навыки у вашего ребёнка сильные?', 'Which skills are your child’s strengths?', 'Farzandingizning qaysi koʻnikmalari kuchli?') },
    v4: { q: T('Что приятно вашему ребёнку?', 'What feels good to your child?', 'Farzandingizga nimalar yoqimli?'),
      o: {
        won: T('Команда победила по плану ребёнка', 'The team won thanks to their plan', 'Jamoa uning rejasi bilan gʻalaba qozondi'),
        dish: T('Гости вернулись ради блюда ребёнка', 'Guests came back for their dish', 'Mehmonlar uning taomi uchun qaytib kelishdi'),
      } },
    v5: { q: T('Кем, по-вашему, ребёнок видит себя через 10 лет?', 'Who do you think your child sees themselves as in 10 years?', 'Sizningcha, farzandingiz 10 yildan keyin oʻzini kim sifatida koʻradi?') },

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
    it: T('Пишет код нового приложения с командой', null, 'Jamoa bilan yangi ilova kodini yozadi'),
    data: T('Учит модель ИИ предсказывать спрос', null, 'Sunʼiy intellekt modelini talabni bashorat qilishga oʻrgatadi'),
    cyber: T('Ищет дыру в защите банка раньше хакеров', null, 'Xakerlardan oldin bank himoyasidagi teshikni topadi'),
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

// Адаптивный тест Noventis: готовое дерево вопросов (без живого ИИ) + чистые функции выбора следующего вопроса и итога.
// Без DOM. Подключать после data.js (нужен FIELDS для названий направлений в финальном вопросе).
// Ключи весов — только id из FIELDS (data.js). Проверка дерева: node scripts/check-tree.js
// Формат и как подключить — в комментарии в конце файла.
// Вопросы — про ситуации, «поток» (когда забываешь о времени), выбор между равноценными вариантами и ценности,
// а не «что тебе нравится». Варианты — без первого лица (их же видит родитель в adaptive-parent.js), RU — без рода.
(function (root) {
  'use strict';
  const T = (ru, en, uz) => ({ ru, en, uz });
  const O = (v, t, w, next) => (next ? { v, t, w, next } : { v, t, w });

  // ---------- 1. Широкие вопросы (для всех) ----------
  const NODES = {
    start: { skippable: true, skip: 'sk_start', q: T('Свободный день, никаких заданий. На что его не жалко потратить?', 'A free day with nothing you have to do. What would you happily spend it on?', 'Boʻsh kun, hech qanday topshiriq yoʻq. Uni nimaga sarflashga achinmaysiz?'),
      hint: T('Можно выбрать до трёх — следующие вопросы подстроятся под первый выбранный', 'You can pick up to three — the next questions will adapt to the first one you pick', 'Uchtagacha tanlash mumkin — keyingi savollar birinchi tanlaganingizga moslashadi'),
      options: [
        O('people', T('Выслушать друга и помочь разобраться с его проблемой', 'Listening to a friend and helping them sort out a problem', 'Doʻstni tinglab, muammosini hal qilishga yordam berish'), { psy: 2, edu: 2, med: 1, soc: 1, nurse: 1, sport: 1, tourism: 1, socwork: 1 }, 'b_people'),
        O('tech', T('Разобрать гаджет или программу и понять, как они устроены внутри', 'Taking apart a gadget or an app to see how it works inside', 'Gadjet yoki dasturni ochib, ichida qanday ishlashini tushunish'), { it: 2, eng: 2, elec: 1, cyber: 1, gamedev: 1, aero: 1, auto: 1, telecom: 1 }, 'b_tech'),
        O('nature', T('Наблюдать, как устроено живое: животные, растения, тело, клетки', 'Watching how living things work: animals, plants, the body, cells', 'Tirik mavjudotlar qanday tuzilganini kuzatish: hayvonlar, oʻsimliklar, tana, hujayralar'), { bio: 2, eco: 2, agro: 1, vet: 1, med: 1, neuro: 1, bioinf: 1 }, 'b_nature'),
        O('art', T('Сделать что-то своё и красивое: рисунок, видео, трек, образ', 'Making something of your own that looks or sounds great: a drawing, a video, a track, an outfit', 'Oʻzingizga xos chiroyli narsa yaratish: rasm, video, trek, obraz'), { design: 2, fineart: 1, music: 1, film: 1, fashion: 1, arch: 1, ux: 1, indesign: 1, sound: 1 }, 'b_art'),
        O('business', T('Придумать, как заработать на идее, и договориться с людьми', 'Figuring out how to make money from an idea and striking deals with people', 'Gʻoyadan qanday pul topishni oʻylab, odamlar bilan kelishish'), { biz: 2, marketing: 1, startup: 1, sales: 1, fin: 1, law: 1, logist: 1 }, 'b_biz'),
        O('numbers', T('Сидеть над головоломкой или задачей, пока не сойдётся', 'Working on a puzzle or a problem until it finally clicks', 'Jumboq yoki masala ustida yechilmaguncha oʻtirish'), { math: 2, data: 2, phys: 1, fin: 1, acc: 1, actuary: 1 }, 'b_num'),
        O('words', T('Читать, спорить, разбираться, что происходит в мире и почему', 'Reading, debating, working out what’s happening in the world and why', 'Oʻqish, bahslashish, dunyoda nima boʻlayotganini va nega ekanini tushunish'), { ling: 2, ir: 2, hist: 1, media: 1, philo: 1, soc: 1 }, 'b_words'),
        O('free', T('Быть в дороге и в движении — без офиса и жёсткого расписания', 'Being on the road and on the move — with no office and no fixed schedule', 'Yoʻlda va harakatda boʻlish — ofissiz va qatʼiy jadvalsiz'), { trade: 1, realestate: 1, aviation: 1, creator: 1, startup: 1, civil: 1 }, 'b_free'),
      ] },

    // 2-й вопрос зависит от первого ответа
    b_people: { skippable: true, skip: 'sk_habit', q: T('За что тебе хотелось бы, чтобы люди говорили «спасибо»?', 'What would you most like people to thank you for?', 'Odamlar sizga nima uchun «rahmat» deyishini xohlardingiz?'), next: 'q_subject', options: [
      O('heal', T('Вылечить и поставить на ноги', 'Treating them and getting them back on their feet', 'Davolab, oyoqqa turgʻizish'), { med: 3, nurse: 2, dent: 2, pharm: 1, biomed: 1 }),
      O('mind', T('Выслушать и помочь пережить тяжёлое время', 'Listening and helping them through a hard time', 'Tinglab, ogʻir davrni yengishga yordam berish'), { psy: 3, edu: 1, neuro: 1 }),
      O('teach', T('Объяснить сложное так, что наконец стало понятно', 'Explaining something hard so that it finally makes sense', 'Murakkab narsani nihoyat tushunarli boʻladigan qilib tushuntirish'), { edu: 3, ling: 1, psy: 1 }),
      O('protect', T('Заступиться, когда с человеком поступили несправедливо', 'Standing up for someone who was treated unfairly', 'Adolatsizlikka uchragan odamni himoya qilish'), { law: 3, pubadm: 1, forensic: 1 }),
      O('support', T('Найти помощь тому, кто остался совсем один', 'Finding help for someone who has been left all alone', 'Butunlay yolgʻiz qolgan odamga yordam topib berish'), { socwork: 3, psy: 1, soc: 1 }),
      O('move', T('Зарядить энергией и довести до первой победы', 'Firing them up and getting them to their first win', 'Gʻayrat berib, birinchi gʻalabagacha olib borish'), { sport: 3, edu: 1 }),
      O('host', T('Принять гостей так, что им хочется вернуться', 'Hosting guests so well they want to come back', 'Mehmonlarni qaytib kelgisi keladigan qilib kutib olish'), { tourism: 3, horeca: 1, ling: 1 }),
      O('feed', T('Накормить так, что запомнят надолго', 'Cooking a meal they’ll remember for a long time', 'Uzoq eslab qoladigan qilib mehmon qilish'), { culinary: 3, horeca: 1 }),
      O('team', T('Помочь найти работу по силам и вырасти в ней', 'Helping them find work that suits them and grow in it', 'Kuchiga mos ish topib, unda oʻsishga yordam berish'), { hr: 3, pm: 1 }),
      O('health', T('Сделать так, чтобы целый район болел реже', 'Making a whole neighbourhood get ill less often', 'Butun mahalla kamroq kasal boʻladigan qilish'), { pubhealth: 3, med: 1 }),
    ] },
    b_tech: { skippable: true, skip: 'sk_habit', q: T('Тебе дают месяц и любые инструменты. Что хочется довести до рабочего состояния?', 'You get a month and any tools you want. What would you get working?', 'Sizga bir oy va istalgan asboblar berildi. Nimani ishlaydigan holatga keltirishni xohlaysiz?'), next: 'q_subject', options: [
      O('code', T('Приложение, которым реально пользуются друзья', 'An app that friends actually use', 'Doʻstlar haqiqatan foydalanadigan ilova'), { it: 3, gamedev: 1, data: 1 }),
      O('ai', T('Бота, который учится на данных и отвечает без подсказок', 'A bot that learns from data and answers without help', 'Maʼlumotlardan oʻrganib, yordamsiz javob beradigan bot'), { data: 3, it: 1, math: 1 }),
      O('secure', T('Защиту, которую не пробьёт ни один взломщик', 'Security that no hacker can break', 'Hech bir xaker buza olmaydigan himoya'), { cyber: 3, it: 1 }),
      O('games', T('Игру с первым настоящим уровнем', 'A game with its first real level', 'Birinchi haqiqiy bosqichi bor oʻyin'), { gamedev: 3, it: 1, design: 1 }),
      O('ux', T('Экран приложения, в котором любой разберётся за секунду', 'An app screen anyone can figure out in a second', 'Har kim bir soniyada tushunib oladigan ilova ekrani'), { ux: 3, design: 1, it: 1 }),
      O('machines', T('Робота на моторах и датчиках', 'A robot with motors and sensors', 'Motor va datchikli robot'), { eng: 3, auto: 1, elec: 1 }),
      O('car', T('Старый мотор или электросамокат — разобрать и сделать быстрее', 'An old engine or an e-scooter — take it apart and make it faster', 'Eski motor yoki elektrosamokat — ochib, tezroq qilish'), { auto: 3, eng: 1 }),
      O('power', T('Плату с датчиками и небольшую солнечную панель', 'A circuit board with sensors and a small solar panel', 'Datchikli plata va kichik quyosh paneli'), { elec: 3, energy: 2 }),
      O('net', T('Связь там, где её нет: Wi-Fi на даче, рация, антенна', 'Signal where there isn’t any: Wi-Fi at a country house, a radio, an antenna', 'Aloqa yoʻq joyda aloqa: dala hovlida Wi-Fi, ratsiya, antenna'), { telecom: 3, elec: 1 }),
      O('sky', T('Дрон или модель ракеты', 'A drone or a model rocket', 'Dron yoki raketa modeli'), { aero: 3, aviation: 2, phys: 1 }),
      O('med', T('Прибор, который помогает врачам или людям после травмы', 'A device that helps doctors or people after an injury', 'Shifokorlarga yoki jarohat olganlarga yordam beradigan qurilma'), { biomed: 3, elec: 1, med: 1 }),
      O('build', T('Макет здания или моста, который выдержит нагрузку', 'A model building or bridge that can take the load', 'Yukka chidaydigan bino yoki koʻprik maketi'), { civil: 3, arch: 2, eng: 1 }),
    ] },
    b_nature: { skippable: true, skip: 'sk_habit', q: T('Что из живого мира может затянуть тебя на целый вечер?', 'Which part of the living world could keep you hooked for a whole evening?', 'Tirik olamning qaysi qismi sizni butun oqshom band qila oladi?'), next: 'q_subject', options: [
      O('animals', T('Повадки животных: почему они ведут себя так', 'How animals behave and why', 'Hayvonlarning odatlari: nega ular shunday qiladi'), { vet: 3, bio: 1, agro: 1 }),
      O('plants', T('Как из семечка получается урожай', 'How a seed turns into a harvest', 'Urugʻdan qanday qilib hosil chiqadi'), { agro: 3, eco: 1, food: 1, agribiz: 1 }),
      O('planet', T('Климат, вода, горы, чистый воздух', 'Climate, water, mountains, clean air', 'Iqlim, suv, togʻlar, toza havo'), { eco: 3, energy: 1, petro: 1 }),
      O('body', T('Что происходит в теле, когда человек болеет', 'What happens in the body when someone gets ill', 'Odam kasal boʻlganda tanada nima sodir boʻladi'), { med: 3, pharm: 1, nurse: 1, dent: 1, pubhealth: 1 }),
      O('brain', T('Как мозг запоминает, пугается и принимает решения', 'How the brain remembers, gets scared and makes decisions', 'Miya qanday eslab qoladi, qoʻrqadi va qaror qabul qiladi'), { neuro: 3, psy: 1, bio: 1 }),
      O('dna', T('Код ДНК: почему дети похожи на родителей', 'The DNA code: why children look like their parents', 'DNK kodi: nega bolalar ota-onasiga oʻxshaydi'), { bioinf: 3, bio: 2 }),
      O('lab', T('Опыты: реакции, вещества, что из чего сделано', 'Experiments: reactions, substances, what things are made of', 'Tajribalar: reaksiyalar, moddalar, nima nimadan yasalgan'), { bio: 2, pharm: 2, chemeng: 1, forensic: 1 }),
      O('food', T('Как делают и хранят еду и почему еда портится', 'How food is made and stored and why it goes off', 'Oziq-ovqat qanday tayyorlanadi, saqlanadi va nega buziladi'), { food: 3, agro: 1, culinary: 1 }),
      O('earth', T('Недра: нефть, газ, золото', 'What’s underground: oil, gas, gold', 'Yer osti boyliklari: neft, gaz, oltin'), { petro: 3, eco: 1, materials: 1 }),
      O('farmbiz', T('Ферма или теплицы как бизнес', 'A farm or greenhouses as a business', 'Biznes sifatida ferma yoki issiqxonalar'), { agribiz: 3, agro: 1 }),
    ] },
    b_art: { skippable: true, skip: 'sk_habit', q: T('Над чем ты можешь сидеть, пока за окном не стемнеет?', 'What could you work on until it gets dark outside?', 'Tashqari qorongʻi tushguncha nima ustida oʻtira olasiz?'), next: 'q_subject', options: [
      O('draw', T('Рисунок, от которого невозможно оторваться', 'A drawing that’s impossible to put down', 'Koʻz uzib boʻlmaydigan rasm'), { fineart: 3, design: 1 }),
      O('design', T('Логотип или постер: двигать детали, пока не станет идеально', 'A logo or poster: moving things around until it’s perfect', 'Logotip yoki poster: mukammal boʻlguncha detallarni surish'), { design: 3, marketing: 1, ux: 1 }),
      O('ux', T('Переделать неудобное приложение, чтобы стало понятно', 'Redoing a clunky app so it makes sense', 'Noqulay ilovani tushunarli qilib qayta ishlash'), { ux: 3, design: 1, it: 1 }),
      O('object', T('Придумать вещь: лампу, стул, корпус для гаджета', 'Inventing an object: a lamp, a chair, a case for a gadget', 'Buyum oʻylab topish: chiroq, stul, gadjet korpusi'), { indesign: 3, design: 1, eng: 1 }),
      O('film', T('Монтаж ролика — кадр за кадром', 'Editing a video frame by frame', 'Videoni kadrma-kadr montaj qilish'), { film: 3, media: 1 }),
      O('music', T('Мелодия, которую хочется сыграть ещё раз', 'A melody you want to play one more time', 'Yana bir bor chalgisi keladigan kuy'), { music: 3, sound: 1 }),
      O('sound', T('Звук: записать, свести, подобрать эффекты', 'Sound: recording, mixing, finding the right effects', 'Ovoz: yozish, miks qilish, effektlar tanlash'), { sound: 3, music: 1, film: 1 }),
      O('fashion', T('Образ: одежда, ткань, стиль', 'A look: clothes, fabric, style', 'Obraz: kiyim, mato, uslub'), { fashion: 3, design: 1 }),
      O('space', T('План комнаты или дома мечты', 'A plan for a dream room or house', 'Orzudagi xona yoki uy rejasi'), { arch: 3, design: 1, urban: 1 }),
      O('games', T('Мир и персонажи для игры', 'A world and characters for a game', 'Oʻyin uchun olam va qahramonlar'), { gamedev: 3, design: 1, film: 1 }),
      O('blog', T('Сторис и ролики для личного канала', 'Stories and videos for a personal channel', 'Shaxsiy kanal uchun storis va videolar'), { creator: 3, film: 1 }),
    ] },
    // Бизнес: часть вариантов ведёт в уточняющий подвопрос (b_own, b_money, b_team), остальные — сразу к предметам
    b_biz: { skippable: true, skip: 'sk_habit', q: T('Знакомый открывает бизнес и зовёт тебя. За какую часть ты возьмёшься?', 'A friend is starting a business and asks you to join. Which part would you take on?', 'Tanishingiz biznes ochib, sizni chaqirdi. Qaysi qismini oʻz zimmangizga olasiz?'), next: 'q_subject', options: [
      O('ownbiz', T('Лучше запустить не чужой, а свой бизнес', 'Better to start a business of one’s own instead', 'Begona emas, oʻz biznesini ochgan yaxshi'), { startup: 2, biz: 1 }, 'b_own'),
      O('stock', T('Деньги: где взять, куда вложить, как приумножить', 'The money: where to get it, where to invest it, how to grow it', 'Pul: qayerdan olish, qayerga sarmoya qilish, qanday koʻpaytirish'), { fin: 1, trade: 1, fintech: 1, actuary: 1 }, 'b_money'),
      O('team', T('Люди: продажи, найм, кто чем занят', 'The people: sales, hiring, who does what', 'Odamlar: savdo, yollash, kim nima bilan band'), { sales: 1, hr: 1, pm: 1, biz: 1 }, 'b_team'),
      O('ads', T('Сделать так, чтобы о нём узнал весь город', 'Getting the whole city to hear about it', 'Butun shahar u haqda bilib olishiga erishish'), { marketing: 3, creator: 1, ecommerce: 1 }),
      O('law', T('Договоры и законы — чтобы никто не обманул', 'Contracts and laws — so no one gets cheated', 'Shartnomalar va qonunlar — hech kim aldamasligi uchun'), { law: 3, biz: 1 }),
      O('trade', T('Поставки: вовремя привезти товар из другой страны', 'Supplies: getting goods in from another country on time', 'Taʼminot: tovarni boshqa davlatdan oʻz vaqtida olib kelish'), { logist: 2, intlbiz: 2 }),
      O('travel', T('Гости и кухня, если это кафе или отель', 'Guests and the kitchen, if it’s a café or hotel', 'Agar kafe yoki mehmonxona boʻlsa — mehmonlar va oshxona'), { tourism: 2, horeca: 2, culinary: 1 }),
    ] },
    b_own: { skippable: true, skip: 'sk_habit', next: 'q_subject',
      q: T('Своё дело через пять лет — что звучит заманчивее?', 'Your own business five years from now — which sounds most tempting?', 'Besh yildan keyingi oʻz biznesingiz — qaysi biri jozibaliroq?'), options: [
      O('startup', T('Приложение, которым пользуется вся страна', 'An app the whole country uses', 'Butun mamlakat foydalanadigan ilova'), { startup: 3, it: 1 }),
      O('build', T('Компания, которая строит целые кварталы', 'A company that builds whole neighbourhoods', 'Butun mahallalar quradigan kompaniya'), { civil: 3, realestate: 1, urban: 1 }),
      O('property', T('Несколько квартир, которые приносят доход каждый месяц', 'A few flats that bring in money every month', 'Har oy daromad keltiradigan bir nechta kvartira'), { realestate: 3, fin: 1 }),
      O('shop', T('Онлайн-магазин с тысячами заказов', 'An online shop with thousands of orders', 'Minglab buyurtmali onlayn doʻkon'), { ecommerce: 3, marketing: 1 }),
      O('food', T('Кафе, у которого стоит очередь', 'A café with a queue outside', 'Oldida navbat turadigan kafe'), { horeca: 3, culinary: 1, tourism: 1 }),
      O('import', T('Торговля с другими странами: контейнеры, контракты, поездки', 'Trade with other countries: containers, contracts, trips', 'Boshqa davlatlar bilan savdo: konteynerlar, shartnomalar, safarlar'), { intlbiz: 3, logist: 1 }),
      O('farm', T('Сад или теплицы, чей урожай едет за границу', 'An orchard or greenhouses whose harvest goes abroad', 'Hosili chet elga ketadigan bogʻ yoki issiqxonalar'), { agribiz: 3, agro: 1 }),
    ] },
    b_money: { skippable: true, skip: 'sk_habit', next: 'q_subject',
      q: T('Тебе доверили большую сумму. Что здесь интереснее всего?', 'You’ve been trusted with a large sum of money. What’s most interesting here?', 'Sizga katta pul ishonib topshirildi. Bunda eng qizigʻi nima?'), options: [
      O('trade', T('Поймать момент на бирже раньше других', 'Catching the right moment on the exchange before others do', 'Birjada qulay paytni boshqalardan oldin tutish'), { trade: 3, fin: 1 }),
      O('invest', T('Решить, в какие компании вложить на годы вперёд', 'Deciding which companies to invest in for years ahead', 'Yillar oldinga qaysi kompaniyalarga sarmoya qilishni hal qilish'), { fin: 3, trade: 1 }),
      O('bank', T('Сделать приложение, через которое эти деньги двигаются', 'Building the app these payments run through', 'Bu pullar harakatlanadigan ilovani yaratish'), { fintech: 3, it: 1 }),
      O('count', T('Проверить каждую цифру, чтобы не потерялся ни один сум', 'Checking every figure so not a single som goes missing', 'Bitta soʻm ham yoʻqolmasligi uchun har bir raqamni tekshirish'), { acc: 3, fin: 1 }),
      O('risk', T('Посчитать, чем всё может обернуться и как застраховаться', 'Working out what could go wrong and how to insure against it', 'Nima xavf solishi mumkinligini va qanday sugʻurtalanishni hisoblash'), { actuary: 3, math: 1, fin: 1 }),
      O('property', T('Вложить в квартиры и землю — то, что можно потрогать', 'Putting it into flats and land — things you can touch', 'Kvartira va yerga — ushlab koʻrsa boʻladigan narsaga sarmoya qilish'), { realestate: 3, fin: 1 }),
    ] },
    b_team: { skippable: true, skip: 'sk_habit', next: 'q_subject',
      q: T('В компании сто человек. Где от тебя будет больше всего пользы?', 'A company has a hundred people. Where would you be most useful?', 'Kompaniyada yuz kishi bor. Siz qayerda eng koʻp foyda keltirasiz?'), options: [
      O('sell', T('Ездить к клиентам и закрывать сделки', 'Visiting clients and closing deals', 'Mijozlarga borib, bitimlarni yopish'), { sales: 3, marketing: 1 }),
      O('hire', T('Находить людей и понимать, кому где лучше', 'Finding people and seeing where each one fits best', 'Odamlarni topib, kimga qayer yaxshiroq ekanini tushunish'), { hr: 3, psy: 1 }),
      O('manage', T('Держать под контролем весь проект и сроки', 'Keeping the whole project and its deadlines on track', 'Butun loyiha va muddatlarni nazoratda tutish'), { pm: 3, biz: 1 }),
      O('lead', T('Решать, куда компании двигаться дальше', 'Deciding where the company goes next', 'Kompaniya keyin qayerga qarab harakatlanishini hal qilish'), { biz: 3, startup: 1 }),
      O('broker', T('Сводить продавцов и покупателей за процент', 'Bringing buyers and sellers together for a cut', 'Sotuvchi va xaridorlarni foiz evaziga uchrashtirish'), { realestate: 2, sales: 1, trade: 1 }),
    ] },
    // Работа без офиса
    b_free: { skippable: true, skip: 'sk_habit', next: 'q_subject',
      q: T('Работа без офиса — какая свобода тебе нужнее?', 'Work without an office — what kind of freedom matters most to you?', 'Ofissiz ish — qanday erkinlik sizga koʻproq kerak?'), options: [
      O('trader', T('Торговать на бирже из любой точки мира', 'Trading on the exchange from anywhere in the world', 'Dunyoning istalgan joyidan birjada savdo qilish'), { trade: 3, fin: 1 }),
      O('broker', T('Каждый день новые люди, встречи и сделки', 'New people, meetings and deals every day', 'Har kuni yangi odamlar, uchrashuvlar va bitimlar'), { realestate: 3, sales: 1 }),
      O('pilot', T('Сегодня Ташкент, завтра Стамбул', 'Tashkent today, Istanbul tomorrow', 'Bugun Toshkent, ertaga Istanbul'), { aviation: 3, tourism: 1 }),
      O('blogger', T('Решать без начальника, что снимать и о чём говорить', 'Deciding what to film and talk about, with no boss', 'Nimani suratga olish va nima haqida gapirishni boshliqsiz hal qilish'), { creator: 3, media: 1 }),
      O('builder', T('Работать на объекте, где за год вырастает дом', 'Working on a site where a building rises within a year', 'Bir yilda bino qad koʻtaradigan obyektda ishlash'), { civil: 3, eng: 1 }),
      O('ownbiz', T('Вести своё дело: магазин, кафе, сервис', 'Running a business of one’s own: a shop, a café, a service', 'Oʻz ishini yuritish: doʻkon, kafe, xizmat'), { startup: 3, ecommerce: 1, horeca: 1 }),
      O('travel', T('Показывать людям горы и древние города', 'Showing people mountains and ancient cities', 'Odamlarga togʻlar va qadimiy shaharlarni koʻrsatish'), { tourism: 3 }),
      O('coach', T('Тренировать на поле, а не сидеть за столом', 'Coaching out on the field instead of sitting at a desk', 'Stol ortida oʻtirmay, maydonda mashq qildirish'), { sport: 3 }),
      O('chef', T('Готовить на фестивалях, свадьбах и выездах', 'Cooking at festivals, weddings and outdoor events', 'Festivallar, toʻylar va sayyor tadbirlarda ovqat tayyorlash'), { culinary: 3, horeca: 1 }),
    ] },
    b_num: { skippable: true, skip: 'sk_habit', q: T('Какая задача с числами затягивает так, что жалко бросать?', 'Which kind of number problem hooks you so much you don’t want to stop?', 'Raqamlar bilan qaysi masala toʻxtagingiz kelmaydigan darajada band qiladi?'), next: 'q_subject', options: [
      O('pure', T('Красивая олимпиадная задача с неожиданным решением', 'A beautiful olympiad problem with an unexpected solution', 'Kutilmagan yechimli chiroyli olimpiada masalasi'), { math: 3, phys: 1 }),
      O('data', T('Таблица с тысячами строк, где спрятана закономерность', 'A table with thousands of rows hiding a pattern', 'Minglab qatorli, ichida qonuniyat yashiringan jadval'), { data: 3, math: 1 }),
      O('money', T('Посчитать, выгодно ли дело и где теряются деньги', 'Working out if a business pays off and where money is lost', 'Ish foydalimi va pul qayerda yoʻqolayotganini hisoblash'), { fin: 2, acc: 2 }),
      O('risk', T('Вероятность: какой шанс, что случится плохое, и сколько это стоит', 'Probability: the chance something bad happens, and what it costs', 'Ehtimollik: yomon narsa sodir boʻlish ehtimoli qancha va bu qanchaga tushadi'), { actuary: 3, math: 1, data: 1 }),
      O('physics', T('Рассчитать полёт мяча, планеты или ракеты', 'Calculating the flight of a ball, a planet or a rocket', 'Toʻp, sayyora yoki raketa parvozini hisoblash'), { phys: 3, aero: 1 }),
      O('calc', T('Выдержит ли мост и сколько нужно металла', 'Whether a bridge will hold and how much steel it needs', 'Koʻprik chidaydimi va qancha metall kerak'), { eng: 3, civil: 1, materials: 1 }),
      O('code', T('Алгоритм, который решает задачу быстрее всех', 'An algorithm that solves the task faster than any other', 'Masalani hammadan tez yechadigan algoritm'), { it: 3, cyber: 1 }),
      O('dna', T('Числа в биологии: геномы, эпидемии, рост бактерий', 'Numbers in biology: genomes, epidemics, bacterial growth', 'Biologiyadagi raqamlar: genomlar, epidemiyalar, bakteriyalar oʻsishi'), { bioinf: 3, pubhealth: 1, bio: 1 }),
      O('market', T('Графики курсов и цен, которые меняются каждую минуту', 'Exchange-rate and price charts that change every minute', 'Har daqiqa oʻzgaradigan kurs va narx grafiklari'), { trade: 3, fin: 1 }),
    ] },
    b_words: { skippable: true, skip: 'sk_habit', q: T('О чём ты можешь говорить или читать часами?', 'What could you talk or read about for hours?', 'Nima haqida soatlab gapira yoki oʻqiy olasiz?'), next: 'q_subject', options: [
      O('langs', T('Как звучит и устроен чужой язык', 'How a foreign language sounds and works', 'Begona til qanday jaranglaydi va qanday tuzilgan'), { ling: 3, ir: 1, tourism: 1 }),
      O('history', T('Что было тысячу лет назад на этой самой улице', 'What happened on this very street a thousand years ago', 'Ming yil oldin aynan shu koʻchada nima boʻlgan'), { hist: 3, philo: 1 }),
      O('news', T('Истории людей, которые ещё никто не рассказал', 'People’s stories that nobody has told yet', 'Hali hech kim aytib bermagan odamlar hikoyalari'), { media: 3, creator: 2 }),
      O('world', T('Почему страны ссорятся и мирятся', 'Why countries fall out and make up', 'Davlatlar nega urishadi va yarashadi'), { ir: 3, pubadm: 1, soc: 1 }),
      O('ideas', T('Что справедливо и бывает ли один верный ответ', 'What’s fair, and whether there’s ever one right answer', 'Nima adolatli va yagona toʻgʻri javob boʻladimi'), { philo: 3, hist: 1, law: 1 }),
      O('society', T('Почему люди в толпе ведут себя иначе, чем поодиночке', 'Why people act differently in a crowd than on their own', 'Nega odamlar olomon ichida yolgʻizdagidan boshqacha harakat qiladi'), { soc: 3, psy: 2 }),
      O('crime', T('Детективы: как по мелким следам находят правду', 'Detective stories: how small clues lead to the truth', 'Detektivlar: mayda izlar orqali haqiqat qanday topiladi'), { forensic: 3, law: 1 }),
      O('city', T('Почему в одних городах жить удобно, а в других — нет', 'Why some cities are easy to live in and others aren’t', 'Nega baʼzi shaharlarda yashash qulay, boshqalarida esa yoʻq'), { urban: 3, pubadm: 1, arch: 1 }),
      O('teach', T('Как объяснить сложное младшим', 'How to explain hard things to younger kids', 'Kichiklarga murakkab narsani qanday tushuntirish'), { edu: 3, ling: 1 }),
    ] },

    // Значения v совпадают с p_subjects из data.js — подходят для summary.subjects
    q_subject: { skippable: true, skip: 'sk_ability', q: T('На каких уроках время летит быстрее всего?', 'In which lessons does time fly fastest?', 'Qaysi darslarda vaqt eng tez oʻtadi?'), next: 'q_place', options: [
      O('math', T('Математика', 'Math', 'Matematika'), { math: 2, it: 1, data: 1, fin: 1, eng: 1, acc: 1, trade: 1, fintech: 1, actuary: 1 }),
      O('phys', T('Физика', 'Physics', 'Fizika'), { phys: 2, eng: 1, elec: 1, energy: 1, aero: 1, civil: 1, aviation: 1, auto: 1, telecom: 1, biomed: 1, materials: 1 }),
      O('chem', T('Химия', 'Chemistry', 'Kimyo'), { pharm: 2, chemeng: 2, bio: 1, food: 1, petro: 1, med: 1, materials: 1, forensic: 1 }),
      O('bio', T('Биология', 'Biology', 'Biologiya'), { med: 2, bio: 1, vet: 1, agro: 1, eco: 1, dent: 1, nurse: 1, neuro: 1, bioinf: 1, pubhealth: 1 }),
      O('cs', T('Информатика', 'Computer science', 'Informatika'), { it: 2, data: 1, cyber: 1, gamedev: 1, ux: 1, telecom: 1, bioinf: 1 }),
      O('hist', T('История', 'History', 'Tarix'), { hist: 2, law: 1, ir: 1, philo: 1, pubadm: 1 }),
      O('lit', T('Литература', 'Literature', 'Adabiyot'), { media: 2, ling: 1, philo: 1, edu: 1, creator: 1 }),
      O('lang', T('Иностранные языки', 'Foreign languages', 'Chet tillari'), { ling: 2, ir: 1, tourism: 1, intlbiz: 1, aviation: 1 }),
      O('geo', T('География', 'Geography', 'Geografiya'), { eco: 2, tourism: 1, logist: 1, petro: 1, intlbiz: 1, urban: 1 }),
      O('econ', T('Экономика / обществознание', 'Economics / social studies', 'Iqtisodiyot / jamiyatshunoslik'), { fin: 1, biz: 1, acc: 1, soc: 1, law: 1, marketing: 1, startup: 1, sales: 1, hr: 1, realestate: 1, ecommerce: 1, agribiz: 1, socwork: 1 }),
      O('art', T('Рисование / черчение', 'Art / technical drawing', 'Rasm / chizmachilik'), { fineart: 2, design: 1, arch: 1, fashion: 1, indesign: 1, ux: 1 }),
      O('music', T('Музыка', 'Music', 'Musiqa'), { music: 2, film: 1, sound: 1 }),
      O('pe', T('Физкультура', 'PE / sports', 'Jismoniy tarbiya'), { sport: 2, nurse: 1 }),
    ] },
    q_place: { skippable: true, skip: 'sk_style', q: T('Обычный вторник через десять лет. Где тебе хотелось бы его провести?', 'An ordinary Tuesday ten years from now. Where would you like to spend it?', 'Oʻn yildan keyingi oddiy seshanba. Uni qayerda oʻtkazishni xohlardingiz?'), next: '@lead', options: [
      O('pc', T('За компьютером', 'At a computer', 'Kompyuter oldida'), { it: 2, data: 2, cyber: 2, gamedev: 1, acc: 1, fintech: 1, trade: 1, ecommerce: 1, ux: 1, bioinf: 1, actuary: 1 }),
      O('lab', T('В лаборатории или клинике', 'In a lab or clinic', 'Laboratoriya yoki klinikada'), { med: 2, bio: 2, pharm: 2, dent: 2, nurse: 1, neuro: 1, forensic: 1, biomed: 1, materials: 1 }),
      O('office', T('В офисе: встречи и переговоры', 'In an office: meetings and negotiations', 'Ofisda: uchrashuvlar va muzokaralar'), { biz: 2, law: 2, fin: 1, marketing: 1, pubadm: 1, ir: 1, hr: 1, pm: 1, sales: 1 }),
      O('studio', T('В студии или мастерской', 'In a studio or workshop', 'Studiya yoki ustaxonada'), { design: 2, fineart: 2, music: 2, film: 2, fashion: 2, sound: 2, creator: 1, indesign: 1, ux: 1, arch: 1 }),
      O('site', T('На стройке, заводе или в цеху', 'On a construction site, at a plant or in a workshop', 'Qurilish maydonida, zavodda yoki sexda'), { eng: 2, energy: 2, petro: 2, civil: 2, chemeng: 2, auto: 2, elec: 1, aero: 1, arch: 1, food: 1, materials: 1, telecom: 1 }),
      O('people', T('Среди людей: класс, центр, кабинет', 'Among people: a classroom, a centre, a consulting room', 'Odamlar orasida: sinfxona, markaz, maslahat xonasi'), { edu: 2, psy: 2, socwork: 2, nurse: 1, soc: 1, hr: 1, pubhealth: 1 }),
      O('outdoor', T('На природе', 'Outdoors', 'Tabiat qoʻynida'), { agro: 2, eco: 2, vet: 1, sport: 1, agribiz: 1 }),
      O('move', T('В разъездах и поездках', 'On the move, travelling', 'Safarlarda, yoʻlda'), { tourism: 2, logist: 1, ir: 1, media: 1, sport: 1, intlbiz: 1, sales: 1, realestate: 1 }),
      O('sky', T('В небе или в аэропорту', 'In the sky or at an airport', 'Osmonda yoki aeroportda'), { aviation: 3, aero: 1 }),
      O('kitchen', T('На кухне ресторана или в отеле', 'In a restaurant kitchen or a hotel', 'Restoran oshxonasida yoki mehmonxonada'), { culinary: 2, horeca: 2, tourism: 1 }),
      O('city', T('На улицах города — замечать, что можно улучшить', 'Out on city streets, noticing what could be improved', 'Shahar koʻchalarida — nimani yaxshilash mumkinligini payqab'), { urban: 3, pubadm: 1, civil: 1, pubhealth: 1 }),
      O('anywhere', T('Где угодно: с ноутбуком и телефоном, без офиса', 'Anywhere: with a laptop and a phone, no office', 'Istalgan joyda: noutbuk va telefon bilan, ofissiz'), { startup: 2, creator: 1, trade: 1, ecommerce: 1 }),
      O('library', T('В тишине: книги и мысли', 'Somewhere quiet: books and thoughts', 'Sokin joyda: kitoblar va fikrlar'), { hist: 2, philo: 2, math: 1, ling: 1 }),
    ] },

    // ---------- 1б. Замещающие вопросы после «Не знаю, пропустить» (про умения и привычки) ----------
    // У узла с skippable: true есть кнопка «Не знаю, пропустить»: в answers пишется { id: <пропущенный>, v: '@skip' } (ADAPTIVE.SKIP),
    // следующим идёт узел из его поля skip. Пропущен start → sk_start (у вариантов свой next, как у start).
    // sk_habit / sk_ability / sk_style → next '@resume': дальше идём так, как шли бы после пропущенного (его next или правило).
    // Ответ '@skip' весов не даёт и в result() не попадает.
    sk_start: { q: T('Что у тебя получается само собой, без усилий?', 'What comes naturally to you, without much effort?', 'Sizda nimalar oʻz-oʻzidan, kuch sarflamasdan chiqadi?'),
      hint: T('Не страшно, если пока не знаешь, что интереснее. Ответь про то, что уже умеешь', 'It’s fine not to know yet what interests you. Answer about what you can already do', 'Nima qiziqligini hali bilmasangiz ham mayli. Allaqachon nima qila olishingiz haqida javob bering'),
      options: [
      O('help', T('Помогать и объяснять — ко мне идут за советом', 'Helping and explaining — people come to me for advice', 'Yordam berish va tushuntirish — odamlar mendan maslahat soʻrashadi'), { edu: 2, psy: 1, med: 1, nurse: 1, hr: 1, socwork: 1 }, 'b_people'),
      O('fix', T('Разбираться в технике и программах', 'Figuring out gadgets and software', 'Texnika va dasturlarni tushunish'), { it: 2, eng: 2, elec: 1, auto: 1, telecom: 1 }, 'b_tech'),
      O('care', T('Ухаживать за растениями и животными', 'Looking after plants and animals', 'Oʻsimlik va hayvonlarni parvarish qilish'), { agro: 2, vet: 2, bio: 1 }, 'b_nature'),
      O('create', T('Рисовать, снимать, придумывать', 'Drawing, filming, inventing things', 'Rasm chizish, suratga olish, oʻylab topish'), { design: 2, film: 1, fineart: 1, creator: 1, ux: 1, indesign: 1, sound: 1 }, 'b_art'),
      O('deal', T('Договариваться, продавать, зарабатывать', 'Negotiating, selling, earning money', 'Kelishish, sotish, pul topish'), { biz: 2, sales: 2, startup: 1, trade: 1 }, 'b_biz'),
      O('count', T('Считать в уме и решать задачи', 'Doing mental maths and solving problems', 'Xayolan hisoblash va masala yechish'), { math: 2, data: 1, fin: 1, acc: 1, actuary: 1 }, 'b_num'),
      O('talk', T('Писать, выступать, учить языки', 'Writing, speaking in public, learning languages', 'Yozish, nutq soʻzlash, til oʻrganish'), { ling: 2, media: 1, ir: 1, creator: 1 }, 'b_words'),
      O('active', T('Быть в движении: спорт, поездки, новые места', 'Being on the move: sport, trips, new places', 'Harakatda boʻlish: sport, safarlar, yangi joylar'), { sport: 1, tourism: 1, aviation: 1, realestate: 1, civil: 1 }, 'b_free'),
    ] },
    sk_habit: { next: '@resume', q: T('Чем ты занимаешься по своей воле, когда никто не заставляет?', 'What do you do of your own accord, when no one makes you?', 'Hech kim majburlamaganda, oʻz xohishingiz bilan nima qilasiz?'),
      hint: T('Вместо пропущенного вопроса — про твои привычки', 'Instead of the skipped question — about your habits', 'Oʻtkazib yuborilgan savol oʻrniga — odatlaringiz haqida'),
      options: [
      O('code', T('Сижу в программах, приложениях, играх', 'Playing around with software, apps and games', 'Dasturlar, ilovalar, oʻyinlar bilan band boʻlaman'), { it: 2, gamedev: 1, data: 1, fintech: 1, ux: 1 }),
      O('fix', T('Что-то чиню, собираю или строю', 'Fixing, assembling or building things', 'Biror narsani tuzataman, yigʻaman yoki quraman'), { eng: 2, civil: 1, elec: 1, auto: 1, indesign: 1 }),
      O('read', T('Читаю или смотрю научные видео', 'Reading or watching science videos', 'Ilmiy videolarni oʻqiyman yoki koʻraman'), { phys: 1, bio: 1, hist: 1, philo: 1, math: 1, neuro: 1 }),
      O('care', T('Помогаю родным и друзьям, слушаю их', 'Helping family and friends, listening to them', 'Yaqinlarim va doʻstlarimga yordam beraman, ularni tinglayman'), { psy: 2, nurse: 1, med: 1, edu: 1, socwork: 1 }),
      O('draw', T('Рисую, снимаю, монтирую', 'Drawing, filming, editing', 'Rasm chizaman, suratga olaman, montaj qilaman'), { creator: 2, design: 1, film: 1, fineart: 1 }),
      O('sound', T('Пишу биты, записываю и свожу звук', 'Making beats, recording and mixing sound', 'Bit yozaman, ovoz yozib, miks qilaman'), { sound: 2, music: 1 }),
      O('sell', T('Продаю что-нибудь или считаю, как заработать', 'Selling things or working out how to earn money', 'Biror narsa sotaman yoki qanday pul topishni hisoblayman'), { startup: 1, sales: 1, ecommerce: 1, trade: 1, biz: 1, realestate: 1 }),
      O('sport', T('Тренируюсь, гуляю, путешествую', 'Training, going out, travelling', 'Mashq qilaman, sayr qilaman, sayohat qilaman'), { sport: 2, tourism: 1, aviation: 1 }),
      O('nature', T('Вожусь с растениями или животными', 'Spending time with plants or animals', 'Oʻsimliklar yoki hayvonlar bilan ovora boʻlaman'), { agro: 1, vet: 1, agribiz: 1, eco: 1 }),
      O('langs', T('Учу языки и общаюсь с людьми из других стран', 'Learning languages and chatting with people from other countries', 'Til oʻrganaman va boshqa davlatlardagi odamlar bilan muloqot qilaman'), { ling: 2, ir: 1, intlbiz: 1 }),
      O('cook', T('Готовлю и принимаю гостей', 'Cooking and hosting guests', 'Ovqat tayyorlayman va mehmon kutaman'), { culinary: 2, horeca: 1, food: 1, tourism: 1 }),
      O('organise', T('Организую друзей: поездки, праздники, проекты', 'Organising friends: trips, parties, projects', 'Doʻstlarimni tashkil qilaman: safarlar, bayramlar, loyihalar'), { pm: 2, hr: 1, biz: 1 }),
    ] },
    sk_ability: { next: '@resume', q: T('Какие задания на уроках даются тебе легко?', 'Which school tasks come easily to you?', 'Darslarda qaysi topshiriqlar sizga oson?'),
      hint: T('Вместо пропущенного вопроса — про то, что у тебя получается', 'Instead of the skipped question — about what you do well', 'Oʻtkazib yuborilgan savol oʻrniga — sizda nima yaxshi chiqishi haqida'),
      options: [
      O('calc', T('Вычисления и логические задачи', 'Calculations and logic problems', 'Hisob-kitoblar va mantiqiy masalalar'), { math: 2, it: 1, data: 1, fin: 1, acc: 1, trade: 1, actuary: 1 }),
      O('exp', T('Опыты и лабораторные', 'Experiments and lab work', 'Tajribalar va laboratoriya ishlari'), { bio: 1, pharm: 1, phys: 1, food: 1, med: 1, chemeng: 1, forensic: 1 }),
      O('essay', T('Сочинения и пересказ', 'Essays and retelling', 'Insho va qayta hikoya qilish'), { media: 2, creator: 1, ling: 1, law: 1 }),
      O('map', T('Карты, страны, маршруты', 'Maps, countries, routes', 'Xaritalar, davlatlar, yoʻnalishlar'), { logist: 1, intlbiz: 1, tourism: 1, aviation: 1, eco: 1, urban: 1 }),
      O('draw', T('Чертежи и рисунки', 'Technical drawings and pictures', 'Chizmalar va rasmlar'), { arch: 1, design: 1, civil: 1, fineart: 1, indesign: 1 }),
      O('speak', T('Выступления и споры', 'Presentations and debates', 'Nutqlar va bahslar'), { law: 1, sales: 1, ir: 1, pubadm: 1, hr: 1 }),
      O('pe', T('Физкультура и командные игры', 'PE and team games', 'Jismoniy tarbiya va jamoaviy oʻyinlar'), { sport: 2, aviation: 1, nurse: 1 }),
      O('project', T('Групповые проекты: распределить роли и довести до конца', 'Group projects: sharing out roles and finishing the job', 'Guruh loyihalari: rollarni taqsimlash va oxiriga yetkazish'), { pm: 2, biz: 1, hr: 1, startup: 1 }),
    ] },
    sk_style: { one: true, next: '@resume', q: T('Как ты обычно берёшься за большое дело?', 'How do you usually take on a big task?', 'Katta ishga odatda qanday kirishasiz?'),
      hint: T('Вместо пропущенного вопроса — про твой стиль работы', 'Instead of the skipped question — about how you work', 'Oʻtkazib yuborilgan savol oʻrniga — ishlash uslubingiz haqida'),
      options: [
      O('alone', T('Сажусь в одиночку и глубоко разбираюсь', 'I sit down alone and dig in deep', 'Yolgʻiz oʻtirib, chuqur oʻrganaman'), { math: 1, data: 1, it: 1, hist: 1, philo: 1, acc: 1, actuary: 1 }),
      O('team', T('Собираю людей и распределяю задачи', 'I gather people and share out the tasks', 'Odamlarni yigʻib, vazifalarni taqsimlayman'), { pm: 2, biz: 1, hr: 1, pubadm: 1 }),
      O('hands', T('Сразу пробую руками', 'I try it with my hands right away', 'Darhol qoʻl bilan sinab koʻraman'), { eng: 1, civil: 1, elec: 1, food: 1, horeca: 1, auto: 1, culinary: 1 }),
      O('talk', T('Сначала со всеми поговорю', 'I talk to everyone first', 'Avval hamma bilan gaplashaman'), { sales: 1, psy: 1, edu: 1, ir: 1, tourism: 1, realestate: 1, socwork: 1 }),
      O('create', T('Делаю по-своему, чтобы было красиво', 'I do it my own way so it looks good', 'Chiroyli boʻlishi uchun oʻzimcha qilaman'), { design: 1, fineart: 1, fashion: 1, creator: 1, arch: 1, indesign: 1, sound: 1 }),
      O('risk', T('Действую быстро, даже если есть риск', 'I act fast, even if there’s a risk', 'Xavf boʻlsa ham tez harakat qilaman'), { trade: 2, startup: 2, aviation: 1 }),
      O('outside', T('Иду туда, где всё происходит: в поле, на объект', 'I go where things happen: to the field, to the site', 'Hammasi sodir boʻladigan joyga boraman: dalaga, obyektga'), { agro: 1, eco: 1, petro: 1, civil: 1, agribiz: 1, urban: 1 }),
    ] },

    // ---------- 2. Ветки внутри лидирующей группы (по 5 вопросов) ----------
    // В каждой группе — смесь: «поток» (что затягивает), ситуация, выбор одного из равноценных вариантов (one: true), ценности, итог/гордость.
    // IT
    it1: { q: T('Ты садишься за компьютер «на пять минут», а проходит три часа. Что затянуло?', 'You sit down at the computer ‘for five minutes’ and three hours go by. What pulled you in?', 'Kompyuter oldiga «besh daqiqaga» oʻtirasiz-u, uch soat oʻtib ketadi. Sizni nima band qildi?'), options: [
      O('app', T('Чинить код, который почти заработал', 'Fixing code that almost works', 'Deyarli ishlab ketgan kodni tuzatish'), { it: 3 }),
      O('stats', T('Копаться в таблице и строить графики', 'Digging through a spreadsheet and making charts', 'Jadvalni titkilab, grafiklar tuzish'), { data: 3 }),
      O('bug', T('Искать, где в системе дыра', 'Looking for a hole in a system', 'Tizimdagi teshikni izlash'), { cyber: 3 }),
      O('level', T('Собирать уровень и проверять, интересно ли играть', 'Building a level and testing if it’s fun to play', 'Bosqich yasab, oʻynash qiziqmi tekshirish'), { gamedev: 3 }),
      O('screens', T('Двигать кнопки на экране, пока не станет удобно', 'Moving buttons around a screen until it feels right', 'Ekrandagi tugmalarni qulay boʻlguncha surish'), { ux: 3 }),
      O('net', T('Настраивать роутер и сеть, чтобы всё летало', 'Tuning a router and network until everything flies', 'Hammasi tez ishlashi uchun router va tarmoqni sozlash'), { telecom: 3, cyber: 1 }),
    ] },
    it2: { one: true, q: T('За день до сдачи проекта всё ломается. Что ты делаешь первым?', 'The day before a project is due, everything breaks. What do you do first?', 'Loyihani topshirishdan bir kun oldin hammasi buziladi. Birinchi navbatda nima qilasiz?'), options: [
      O('code', T('Открыть код и искать строчку, которая всё сломала', 'Open the code and hunt for the line that broke everything', 'Kodni ochib, hammasini buzgan qatorni izlash'), { it: 3 }),
      O('logs', T('Собрать логи и цифры: когда и где всё началось', 'Gather the logs and numbers: when and where it started', 'Loglar va raqamlarni yigʻish: qachon va qayerda boshlangan'), { data: 3 }),
      O('intruder', T('Проверить, не залез ли кто-то чужой', 'Check whether an outsider got in', 'Begona kimdir kirib olmaganini tekshirish'), { cyber: 3 }),
      O('fun', T('Убрать лишнее и спасти самое интересное для игрока', 'Cut the extras and save what’s most fun for the player', 'Ortiqchasini olib tashlab, oʻyinchi uchun eng qiziq qismini saqlab qolish'), { gamedev: 3 }),
      O('user', T('Понять, что пользователь заметит первым, и чинить это', 'Work out what users will notice first and fix that', 'Foydalanuvchi birinchi nimani payqashini tushunib, oʻshani tuzatish'), { ux: 3 }),
      O('link', T('Проверить связь: сервер, сеть, провода', 'Check the connection: server, network, cables', 'Aloqani tekshirish: server, tarmoq, simlar'), { telecom: 3 }),
      O('lead', T('Собрать команду и решить, кто что чинит', 'Get the team together and decide who fixes what', 'Jamoani yigʻib, kim nimani tuzatishini hal qilish'), { pm: 2, it: 1 }),
    ] },
    it3: { one: true, q: T('Какую летнюю стажировку выбираешь?', 'Which summer internship do you pick?', 'Qaysi yozgi amaliyotni tanlaysiz?'), options: [
      O('startup', T('Стартап: код для приложения, которое выйдет через месяц', 'A startup: code for an app launching next month', 'Startap: bir oydan keyin chiqadigan ilova uchun kod'), { it: 3, startup: 1 }),
      O('bank', T('Банк: по данным угадывать, кто вернёт кредит', 'A bank: predicting from data who’ll repay a loan', 'Bank: maʼlumotlarga qarab kim kreditni qaytarishini topish'), { data: 3, fin: 1 }),
      O('redteam', T('Команда, которую нанимают, чтобы законно взломать компанию', 'A team hired to hack a company — legally', 'Kompaniyani qonuniy buzish uchun yollanadigan jamoa'), { cyber: 3 }),
      O('studio', T('Игровая студия: придумывать бой с боссом', 'A game studio: designing a boss fight', 'Oʻyin studiyasi: boss bilan jangni oʻylab topish'), { gamedev: 3 }),
      O('product', T('Uzum или Payme: смотреть, где люди путаются в приложении', 'Uzum or Payme: watching where people get lost in the app', 'Uzum yoki Payme: odamlar ilovada qayerda chalkashishini kuzatish'), { ux: 3 }),
      O('operator', T('Мобильный оператор: запуск 5G в новом районе', 'A mobile operator: launching 5G in a new district', 'Mobil operator: yangi tumanda 5G ishga tushirish'), { telecom: 3 }),
    ] },
    it4: { q: T('Какая похвала была бы для тебя дороже всего?', 'Which compliment would mean the most to you?', 'Qaysi maqtov siz uchun eng qadrli boʻlardi?'), options: [
      O('stable', T('«Работает быстро и ни разу не упало»', '‘It runs fast and has never crashed’', '«Tez ishlaydi va biror marta ham qulamagan»'), { it: 3 }),
      O('forecast', T('«Прогноз сбылся точь-в-точь»', '‘The forecast came true exactly’', '«Bashorat aynan toʻgʻri chiqdi»'), { data: 3 }),
      O('leak', T('«Утечки данных так и не случилось»', '‘The data leak never happened’', '«Maʼlumotlar sizib chiqishi umuman sodir boʻlmadi»'), { cyber: 3 }),
      O('round', T('«Ещё один раунд — невозможно оторваться!»', '‘Just one more round — impossible to stop!’', '«Yana bir raund — toʻxtab boʻlmaydi!»'), { gamedev: 3 }),
      O('granny', T('«Даже бабушка разобралась без подсказок»', '‘Even grandma figured it out without help’', '«Hatto buvijon ham yordamsiz tushunib oldi»'), { ux: 3 }),
      O('village', T('«Связь есть даже в горном кишлаке»', '‘There’s signal even in a mountain village’', '«Hatto togʻ qishlogʻida ham aloqa bor»'), { telecom: 3 }),
    ] },
    it5: { q: T('Какой вопрос не даёт тебе покоя?', 'Which question won’t leave you alone?', 'Qaysi savol sizga tinchlik bermaydi?'), options: [
      O('gpt', T('Как нейросеть «понимает», что на картинке кошка', 'How a neural network ‘knows’ a picture shows a cat', 'Neyrotarmoq rasmda mushuk borligini qanday «tushunadi»'), { data: 3 }),
      O('apps', T('Как Telegram выдерживает миллионы сообщений', 'How Telegram handles millions of messages', 'Telegram millionlab xabarlarga qanday bardosh beradi'), { it: 3, telecom: 1 }),
      O('hackers', T('Как хакеры крадут пароли и как им помешать', 'How hackers steal passwords and how to stop them', 'Xakerlar parollarni qanday oʻgʻirlaydi va ularga qanday toʻsqinlik qilish'), { cyber: 3 }),
      O('graphics', T('Почему в одни игры хочется играть, а в другие нет', 'Why some games are addictive and others aren’t', 'Nega baʼzi oʻyinlarni oʻynagi keladi, boshqalarini esa yoʻq'), { gamedev: 3 }),
      O('habits', T('Почему одни приложения удобные, а другие раздражают', 'Why some apps are a joy and others are irritating', 'Nega baʼzi ilovalar qulay, boshqalari esa asabni buzadi'), { ux: 3 }),
      O('signal', T('Как звонок за секунду долетает до другой страны', 'How a call reaches another country in a second', 'Qoʻngʻiroq boshqa davlatga bir soniyada qanday yetib boradi'), { telecom: 3 }),
      O('chip', T('Как работает процессор', 'How a processor works', 'Protsessor qanday ishlaydi'), { elec: 2, eng: 1 }),
    ] },

    // Техника и энергия
    e1: { q: T('Что ты можешь разбирать и собирать снова и снова, не уставая?', 'What could you take apart and put back together again and again without getting tired?', 'Nimani charchamasdan qayta-qayta qismlarga ajratib, yigʻa olasiz?'), options: [
      O('robot', T('Робота: моторы, датчики, движения', 'A robot: motors, sensors, movement', 'Robot: motorlar, datchiklar, harakat'), { eng: 3 }),
      O('gadget', T('Плату: какой провод куда идёт и что за что отвечает', 'A circuit board: which wire goes where and what does what', 'Plata: qaysi sim qayerga boradi va nima nimaga javob beradi'), { elec: 3 }),
      O('solar', T('Солнечную панель с аккумулятором', 'A solar panel with a battery', 'Akkumulyatorli quyosh paneli'), { energy: 3 }),
      O('rocket', T('Дрон или модель самолёта', 'A drone or a model plane', 'Dron yoki samolyot modeli'), { aero: 3 }),
      O('car', T('Двигатель, коробку передач, электромотор машины', 'A car engine, gearbox or electric motor', 'Mashina dvigateli, uzatmalar qutisi yoki elektromotori'), { auto: 3 }),
      O('prosthesis', T('Механическую руку или пульсометр', 'A mechanical hand or a heart-rate monitor', 'Mexanik qoʻl yoki puls oʻlchagich'), { biomed: 3 }),
    ] },
    e2: { one: true, q: T('Устройство, на которое ушёл целый месяц, не включается. Твой первый шаг?', 'A device that took a whole month to build won’t switch on. Your first move?', 'Bir oy ustida ishlangan qurilma yoqilmayapti. Birinchi qadamingiz?'), options: [
      O('mech', T('Проверить механику: может, что-то заклинило', 'Check the mechanics: maybe something’s jammed', 'Mexanikani tekshirish: balki biror narsa tiqilib qolgandir'), { eng: 3 }),
      O('meter', T('Взять мультиметр и прозвонить схему', 'Grab a multimeter and test the circuit', 'Multimetr olib, sxemani tekshirish'), { elec: 3 }),
      O('power', T('Проверить питание: откуда идёт энергия и куда уходит', 'Check the power: where the energy comes from and where it goes', 'Quvvatni tekshirish: energiya qayerdan keladi va qayerga ketadi'), { energy: 3 }),
      O('balance', T('Пересчитать вес и баланс — вдруг дело в этом', 'Recalculate the weight and balance — maybe that’s the issue', 'Ogʻirlik va muvozanatni qayta hisoblash — balki gap shundadir'), { aero: 3 }),
      O('garage', T('Как в автосервисе: проверить узел за узлом', 'Like at a garage: check one part after another', 'Avtoservisdagidek: qismma-qism tekshirib chiqish'), { auto: 3 }),
      O('safety', T('Сначала подумать, безопасно ли это для того, кто будет его носить', 'First think whether it’s safe for the person who’ll wear it', 'Avval uni taqib yuradigan odam uchun xavfsizmi, oʻylab koʻrish'), { biomed: 3 }),
    ] },
    e3: { q: T('Что для тебя самое ценное в результате?', 'What’s most valuable to you in the result?', 'Natijada siz uchun eng qadrlisi nima?'), options: [
      O('precise', T('Работает точно, как часы, годами', 'It works like clockwork for years', 'Yillab soatdek aniq ishlaydi'), { eng: 3, elec: 1 }),
      O('small', T('Помещается в ладонь, а умеет многое', 'It fits in a palm but can do a lot', 'Kaftga sigʻadi, lekin koʻp narsani uddalaydi'), { elec: 3 }),
      O('green', T('Планета становится чище', 'The planet gets cleaner', 'Sayyora tozaroq boʻladi'), { energy: 3, eco: 1 }),
      O('speed', T('Скорость и высота', 'Speed and altitude', 'Tezlik va balandlik'), { aero: 3 }),
      O('road', T('На этом каждый день ездят тысячи людей', 'Thousands of people ride in it every day', 'Har kuni minglab odamlar unda yuradi'), { auto: 3 }),
      O('life', T('Человек снова может ходить, слышать или видеть', 'A person can walk, hear or see again', 'Inson yana yura, eshita yoki koʻra oladi'), { biomed: 3, med: 1 }),
    ] },
    e4: { one: true, q: T('Из этих мест на практику берут только в одно. Куда идёшь?', 'Only one of these places will take you for an internship. Where do you go?', 'Bu joylardan faqat bittasi amaliyotga oladi. Qayerga borasiz?'), options: [
      O('robots', T('Цех, где собирают роботов-манипуляторов', 'A workshop that builds robotic arms', 'Robot-manipulyatorlar yigʻiladigan sex'), { eng: 3 }),
      O('chips', T('Лаборатория, где разрабатывают чипы', 'A lab that designs chips', 'Chiplar ishlab chiqiladigan laboratoriya'), { elec: 3 }),
      O('plant', T('Солнечная станция в пустыне', 'A solar plant in the desert', 'Choʻldagi quyosh stansiyasi'), { energy: 3 }),
      O('hangar', T('Ангар, где обслуживают самолёты', 'A hangar where planes are serviced', 'Samolyotlarga xizmat koʻrsatiladigan angar'), { aero: 3, aviation: 1 }),
      O('carplant', T('Автозавод, который начинает выпускать электромобили', 'A car plant starting to make electric cars', 'Elektromobillar ishlab chiqarishni boshlayotgan avtozavod'), { auto: 3 }),
      O('clinic', T('Клиника, где настраивают томографы и протезы', 'A clinic where scanners and prosthetics are set up', 'Tomograf va protezlar sozlanadigan klinika'), { biomed: 3 }),
    ] },
    e5: { q: T('Какое видео ты досмотришь до конца, даже если оно на час?', 'Which video would you watch to the end even if it’s an hour long?', 'Qaysi videoni bir soatlik boʻlsa ham oxirigacha koʻrasiz?'), options: [
      O('robot', T('Как робота учат держать равновесие', 'How a robot is taught to keep its balance', 'Robot muvozanat saqlashga qanday oʻrgatiladi'), { eng: 3 }),
      O('chip', T('Как в чип размером с ноготь помещаются миллиарды деталей', 'How billions of parts fit on a chip the size of a fingernail', 'Tirnoqdek chipga milliardlab detal qanday sigʻadi'), { elec: 3, materials: 1 }),
      O('grid', T('Как электричество доходит от станции до розетки', 'How electricity gets from a power plant to a socket', 'Elektr stansiyadan rozetkagacha qanday yetib keladi'), { energy: 3 }),
      O('sat', T('Как спутник выводят на орбиту', 'How a satellite is put into orbit', 'Sunʼiy yoʻldosh orbitaga qanday chiqariladi'), { aero: 3, telecom: 1 }),
      O('ev', T('Почему электромобиль так быстро разгоняется и сколько живёт батарея', 'Why electric cars accelerate so fast and how long the battery lasts', 'Nega elektromobil shunchalik tez tezlashadi va batareyasi qancha yashaydi'), { auto: 3 }),
      O('bionic', T('Как бионический протез слушается мыслей', 'How a bionic prosthesis responds to thoughts', 'Bionik protez fikrga qanday boʻysunadi'), { biomed: 3, neuro: 1 }),
    ] },

    // Стройка, города и производство
    c1: { q: T('Что ты можешь долго рассматривать, когда другие уже ушли?', 'What could you keep looking at long after others have moved on?', 'Boshqalar ketib qolganda ham nimani uzoq tomosha qila olasiz?'), options: [
      O('house', T('Необычное здание: как его придумали', 'An unusual building: how it was designed', 'Gʻaroyib bino: qanday oʻylab topilgan'), { arch: 3 }),
      O('crane', T('Стройку: как за месяц вырастают этажи', 'A construction site: floors rising within a month', 'Qurilish: bir oyda qavatlar qanday koʻtariladi'), { civil: 3 }),
      O('map', T('Карту города: пробки, парки, новые районы', 'A city map: traffic jams, parks, new districts', 'Shahar xaritasi: tirbandliklar, bogʻlar, yangi tumanlar'), { urban: 3 }),
      O('rig', T('Буровую вышку и как нефть достают с глубины', 'A drilling rig and how oil is brought up from deep down', 'Burgʻulash minorasi va neft chuqurlikdan qanday chiqariladi'), { petro: 3 }),
      O('plant', T('Завод с трубами и котлами: что в них во что превращается', 'A plant with pipes and tanks: what turns into what inside', 'Quvurlar va qozonli zavod: ichida nima nimaga aylanadi'), { chemeng: 3 }),
      O('micro', T('Металл или пластик под микроскопом: откуда прочность', 'Metal or plastic under a microscope: where its strength comes from', 'Mikroskop ostidagi metall yoki plastik: mustahkamlik qayerdan'), { materials: 3 }),
      O('line', T('Линию, где печенье или сок выходят тысячами', 'A production line turning out biscuits or juice by the thousand', 'Pechenye yoki sharbat minglab chiqadigan liniya'), { food: 3 }),
    ] },
    c2: { q: T('Тебе поручили важную задачу в новом городе-спутнике Ташкента. Что берёшь на себя?', 'You’re given an important job in a new satellite city near Tashkent. What do you take on?', 'Toshkent yonidagi yangi yoʻldosh shaharda sizga muhim vazifa berildi. Nimani zimmangizga olasiz?'), options: [
      O('look', T('Придумать, как будут выглядеть главные здания', 'Designing what the main buildings will look like', 'Asosiy binolar qanday koʻrinishini oʻylab topish'), { arch: 3 }),
      O('build', T('Построить их в срок и без брака', 'Getting them built on time with no defects', 'Ularni muddatida va nuqsonsiz qurish'), { civil: 3 }),
      O('plan', T('Решить, где пройдут дороги, школы и парки, чтобы было удобно всем', 'Deciding where roads, schools and parks go so it works for everyone', 'Hammaga qulay boʻlishi uchun yoʻllar, maktablar va bogʻlar qayerda boʻlishini hal qilish'), { urban: 3 }),
      O('gas', T('Провести газ и найти, откуда его брать', 'Bringing in gas and finding where to get it from', 'Gaz oʻtkazish va uni qayerdan olishni topish'), { petro: 3 }),
      O('water', T('Запустить станцию очистки воды', 'Launching the water treatment plant', 'Suv tozalash stansiyasini ishga tushirish'), { chemeng: 3, eco: 1 }),
      O('materials', T('Подобрать бетон, стекло и утеплитель, которые выдержат жару', 'Choosing concrete, glass and insulation that can stand the heat', 'Jaziramaga chidaydigan beton, shisha va issiqlik izolyatsiyasini tanlash'), { materials: 3 }),
      O('factory', T('Открыть местный завод, который кормит весь город', 'Opening a local factory that feeds the whole city', 'Butun shaharni boqadigan mahalliy zavod ochish'), { food: 3 }),
    ] },
    c3: { q: T('Что для тебя важнее в том, что ты создашь?', 'What matters most to you about what you create?', 'Yaratgan narsangizda siz uchun nima muhimroq?'), options: [
      O('beauty', T('Чтобы на это приезжали посмотреть', 'That people come just to see it', 'Uni koʻrish uchun odamlar kelishi'), { arch: 3 }),
      O('solid', T('Чтобы стояло сто лет и было надёжным', 'That it stands for a hundred years and is solid', 'Yuz yil turishi va mustahkam boʻlishi'), { civil: 3 }),
      O('fair', T('Чтобы стало удобно тысячам людей, а не только богатым', 'That it makes life easier for thousands, not just the rich', 'Faqat boylarga emas, minglab odamlarga qulay boʻlishi'), { urban: 3, pubadm: 1 }),
      O('salary', T('Высокая зарплата, даже если работать вахтой далеко от дома', 'A high salary, even working rotation shifts far from home', 'Uydan uzoqda vaxta usulida boʻlsa ham, yuqori maosh'), { petro: 3 }),
      O('scale', T('Чтобы из сырья получалось то, что нужно всей стране', 'Turning raw materials into what the whole country needs', 'Xomashyodan butun mamlakatga kerakli narsa chiqishi'), { chemeng: 3 }),
      O('new', T('Создать то, чего в мире ещё не было', 'Creating something the world has never had', 'Dunyoda hali boʻlmagan narsani yaratish'), { materials: 3, phys: 1 }),
      O('safe', T('Чтобы люди ели вкусно и безопасно', 'That people eat tasty, safe food', 'Odamlar mazali va xavfsiz ovqatlanishi'), { food: 3 }),
    ] },
    c4: { one: true, q: T('Какое задание на конкурсе ты возьмёшь?', 'Which contest task would you take on?', 'Tanlovda qaysi topshiriqni olasiz?'), options: [
      O('school', T('Нарисовать проект школы будущего', 'Design the school of the future', 'Kelajak maktabi loyihasini chizish'), { arch: 3 }),
      O('bridge', T('Собрать из палочек мост, который выдержит 10 кг', 'Build a stick bridge that holds 10 kg', 'Choʻplardan 10 kg koʻtaradigan koʻprik yasash'), { civil: 3, eng: 1 }),
      O('traffic', T('Придумать, как убрать пробки у школы', 'Figure out how to get rid of traffic jams near the school', 'Maktab yonidagi tirbandlikni qanday yoʻqotishni oʻylab topish'), { urban: 3 }),
      O('drill', T('Найти по карте недр, где бурить', 'Use a map of the underground to find where to drill', 'Yer osti xaritasi boʻyicha qayerni burgʻulashni topish'), { petro: 3 }),
      O('soap', T('Получить мыло или биотопливо из отходов', 'Make soap or biofuel from waste', 'Chiqindilardan sovun yoki bioyoqilgʻi olish'), { chemeng: 3 }),
      O('strong', T('Сделать самый прочный и лёгкий материал из подручного', 'Make the strongest, lightest material from everyday stuff', 'Qoʻl ostidagi narsalardan eng mustahkam va yengil material yasash'), { materials: 3 }),
      O('snack', T('Придумать полезный перекус, который долго хранится', 'Invent a healthy snack that keeps for a long time', 'Uzoq saqlanadigan foydali gazak oʻylab topish'), { food: 3 }),
    ] },
    c5: { q: T('Какая новость через 10 лет обрадовала бы тебя больше всего?', 'Which news ten years from now would make you happiest?', 'Oʻn yildan keyin qaysi yangilik sizni eng koʻp xursand qilardi?'), options: [
      O('symbol', T('Новый символ Ташкента построен по этому проекту', 'Tashkent’s new landmark was built to this design', 'Toshkentning yangi ramzi shu loyiha asosida qurildi'), { arch: 3 }),
      O('complex', T('Жилой комплекс на 5000 семей сдан раньше срока', 'A housing complex for 5,000 families was finished ahead of schedule', '5000 oilalik turar-joy majmuasi muddatidan oldin topshirildi'), { civil: 3, realestate: 1 }),
      O('jams', T('Пробок в городе стало вдвое меньше', 'The city’s traffic jams were cut in half', 'Shahardagi tirbandliklar ikki baravar kamaydi'), { urban: 3 }),
      O('field', T('Открыто крупное месторождение газа', 'A major gas field was discovered', 'Yirik gaz koni ochildi'), { petro: 3 }),
      O('clean', T('Новый завод делает удобрения без вредных выбросов', 'A new plant makes fertiliser with no harmful emissions', 'Yangi zavod zararli chiqindilarsiz oʻgʻit ishlab chiqarmoqda'), { chemeng: 3, eco: 1 }),
      O('battery', T('Создан материал для батарей, который служит вдвое дольше', 'A battery material that lasts twice as long was created', 'Ikki baravar uzoq xizmat qiladigan batareya materiali yaratildi'), { materials: 3, energy: 1 }),
      O('juice', T('Узбекские соки и сухофрукты покупает вся Европа', 'All of Europe is buying Uzbek juices and dried fruit', 'Butun Yevropa oʻzbek sharbatlari va quritilgan mevalarini sotib olmoqda'), { food: 3, agribiz: 1 }),
    ] },

    // Наука
    s1: { q: T('Какой вопрос может не давать тебе уснуть?', 'Which question could keep you awake at night?', 'Qaysi savol sizni kechasi uxlatmasligi mumkin?'), options: [
      O('primes', T('Есть ли у простых чисел закономерность', 'Whether prime numbers follow a pattern', 'Tub sonlarning qonuniyati bormi'), { math: 3 }),
      O('universe', T('Что было до Большого взрыва', 'What came before the Big Bang', 'Katta portlashdan oldin nima boʻlgan'), { phys: 3 }),
      O('dna', T('Как одна клетка превращается в целого человека', 'How one cell becomes a whole person', 'Bitta hujayra qanday qilib butun insonga aylanadi'), { bio: 3 }),
      O('climate', T('Сколько воды останется в Узбекистане через 30 лет', 'How much water Uzbekistan will have in 30 years', '30 yildan keyin Oʻzbekistonda qancha suv qoladi'), { eco: 3 }),
      O('data', T('Можно ли по данным предсказать, что люди купят завтра', 'Whether data can predict what people will buy tomorrow', 'Maʼlumotlar orqali odamlar ertaga nima sotib olishini bashorat qilish mumkinmi'), { data: 3 }),
      O('brain', T('Почему мы забываем сны', 'Why we forget our dreams', 'Nega biz tushlarimizni unutamiz'), { neuro: 3 }),
      O('genome', T('Можно ли по ДНК узнать, чем человек заболеет', 'Whether DNA can tell which illness someone will get', 'DNK orqali odam qanday kasallikka chalinishini bilish mumkinmi'), { bioinf: 3 }),
    ] },
    s2: { one: true, q: T('Опыт показал то, чего по учебнику быть не должно. Что ты делаешь?', 'An experiment shows something the textbook says is impossible. What do you do?', 'Tajriba darslikka koʻra boʻlishi mumkin boʻlmagan natija berdi. Nima qilasiz?'), options: [
      O('proof', T('Перепроверить вывод на бумаге шаг за шагом', 'Recheck the reasoning on paper step by step', 'Xulosani qogʻozda qadamma-qadam qayta tekshirish'), { math: 3 }),
      O('repeat', T('Повторить опыт и заново откалибровать приборы', 'Repeat the experiment and recalibrate the instruments', 'Tajribani takrorlab, asboblarni qayta sozlash'), { phys: 3 }),
      O('samples', T('Ещё раз посмотреть живые образцы под микроскопом', 'Look at the living samples under the microscope again', 'Tirik namunalarni mikroskop ostida yana koʻrish'), { bio: 3 }),
      O('field', T('Поехать на место и взять новые пробы', 'Go out to the site and take new samples', 'Joyiga borib, yangi namunalar olish'), { eco: 3 }),
      O('more', T('Собрать в десять раз больше данных', 'Collect ten times more data', 'Oʻn baravar koʻp maʼlumot yigʻish'), { data: 3 }),
      O('bias', T('Проверить, не видим ли мы то, что хотим увидеть', 'Check whether we’re just seeing what we want to see', 'Koʻrmoqchi boʻlgan narsamizni koʻrayotgan emasmizmi, tekshirish'), { neuro: 3, psy: 1 }),
      O('rerun', T('Заново прогнать данные ДНК через программу', 'Run the DNA data through the program again', 'DNK maʼlumotlarini dasturdan qayta oʻtkazish'), { bioinf: 3 }),
    ] },
    s3: { one: true, q: T('Каким был бы идеальный рабочий день учёного для тебя?', 'What would a scientist’s perfect workday look like for you?', 'Siz uchun olimning ideal ish kuni qanday boʻlardi?'), options: [
      O('paper', T('Тишина, доска и одна задача на весь день', 'Quiet, a whiteboard and one problem for the whole day', 'Sokinlik, doska va kun boʻyi bitta masala'), { math: 3 }),
      O('devices', T('Лаборатория с лазерами и приборами', 'A lab with lasers and instruments', 'Lazer va asboblar bor laboratoriya'), { phys: 3 }),
      O('micro', T('Пробирки, микроскоп, живые клетки', 'Test tubes, a microscope, living cells', 'Probirkalar, mikroskop, tirik hujayralar'), { bio: 3 }),
      O('trips', T('Экспедиция: горы, реки, палатка', 'An expedition: mountains, rivers, a tent', 'Ekspeditsiya: togʻlar, daryolar, chodir'), { eco: 3 }),
      O('models', T('Ноутбук и миллионы строк данных', 'A laptop and millions of rows of data', 'Noutbuk va millionlab qator maʼlumot'), { data: 3 }),
      O('people', T('Эксперимент с людьми: внимание, память, реакция', 'Experiments with people: attention, memory, reaction', 'Odamlar bilan tajriba: diqqat, xotira, reaksiya'), { neuro: 3 }),
      O('genes', T('Код, который ищет мутации в геноме', 'Code that hunts for mutations in a genome', 'Genomdagi mutatsiyalarni izlaydigan kod'), { bioinf: 3 }),
    ] },
    s4: { q: T('Ради чего тебе хотелось бы заниматься наукой?', 'What would make science worth it for you?', 'Fan bilan nima uchun shugʻullanishni xohlardingiz?'), options: [
      O('beauty', T('Ради красоты идеи — пусть даже пока бесполезной', 'For the beauty of an idea, even if no one needs it yet', 'Gʻoya goʻzalligi uchun, hozircha hech kimga kerak boʻlmasa ham'), { math: 3, phys: 1 }),
      O('law', T('Чтобы открыть закон, который войдёт в учебники', 'To discover a law that ends up in textbooks', 'Darsliklarga kiradigan qonunni kashf qilish uchun'), { phys: 3 }),
      O('cure', T('Чтобы появилось новое лекарство или вакцина', 'So a new medicine or vaccine can exist', 'Yangi dori yoki vaksina paydo boʻlishi uchun'), { bio: 3, pharm: 1 }),
      O('save', T('Чтобы спасти озеро, лес или вид животных', 'To save a lake, a forest or an animal species', 'Koʻl, oʻrmon yoki hayvon turini saqlab qolish uchun'), { eco: 3 }),
      O('facts', T('Чтобы компании решали по фактам, а не наугад', 'So companies decide based on facts, not guesswork', 'Kompaniyalar taxmin bilan emas, faktlar asosida qaror qilishi uchun'), { data: 3 }),
      O('mind', T('Чтобы понять, откуда берутся мысли и чувства', 'To understand where thoughts and feelings come from', 'Fikr va tuygʻular qayerdan paydo boʻlishini tushunish uchun'), { neuro: 3 }),
      O('disease', T('Чтобы найти ген, из-за которого болеют тысячи', 'To find the gene behind an illness that affects thousands', 'Minglab odamlar kasal boʻlishiga sabab boʻlgan genni topish uchun'), { bioinf: 3, med: 1 }),
    ] },
    s5: { q: T('Какое приглашение ты точно не упустишь?', 'Which invitation would you never turn down?', 'Qaysi taklifni hech qachon rad etmaysiz?'), options: [
      O('uni', T('Летняя школа математики в Европе', 'A summer maths school in Europe', 'Yevropadagi yozgi matematika maktabi'), { math: 3 }),
      O('cern', T('Экскурсия в CERN с учёными', 'A tour of CERN with real scientists', 'Olimlar bilan CERNga ekskursiya'), { phys: 3 }),
      O('biotech', T('Неделя в биолаборатории', 'A week in a biology lab', 'Biologiya laboratoriyasida bir hafta'), { bio: 3 }),
      O('aral', T('Экспедиция на Арал', 'An expedition to the Aral Sea', 'Orolga ekspeditsiya'), { eco: 3 }),
      O('hack', T('Хакатон по анализу данных', 'A data science hackathon', 'Maʼlumotlar tahlili boʻyicha xakaton'), { data: 3 }),
      O('brainlab', T('Лаборатория, где мозг изучают на томографе', 'A lab that studies the brain with scanners', 'Miya tomografda oʻrganiladigan laboratoriya'), { neuro: 3 }),
      O('genelab', T('Проект по расшифровке генома редкого растения', 'A project decoding the genome of a rare plant', 'Noyob oʻsimlik genomini oʻqish loyihasi'), { bioinf: 3 }),
    ] },

    // Медицина и здоровье
    h1: { q: T('На тебя рассчитывают в трудный момент. Где ты точно не растеряешься?', 'People are counting on you at a tough moment. Where would you definitely keep your head?', 'Qiyin paytda sizga umid bogʻlashmoqda. Qayerda aniq oʻzingizni yoʻqotmaysiz?'), options: [
      O('treat', T('Понять по признакам, что с человеком, и решить, как лечить', 'Working out from the symptoms what’s wrong and how to treat it', 'Belgilariga qarab odamda nima borligini tushunib, qanday davolashni hal qilish'), { med: 3 }),
      O('smile', T('Тонкая работа с зубами, пока пациент нервничает', 'Delicate work on teeth while the patient is nervous', 'Bemor hayajonlanayotganda tishlar ustida nozik ish'), { dent: 3 }),
      O('drugs', T('Подобрать лекарство и проверить, что оно не навредит', 'Choosing a medicine and checking it won’t do harm', 'Dori tanlab, zarar qilmasligini tekshirish'), { pharm: 3 }),
      O('care', T('Ночная смена: следить, чтобы больному стало легче', 'A night shift: making sure the patient feels better', 'Tungi smena: bemorning ahvoli yengillashishini kuzatish'), { nurse: 3 }),
      O('pets', T('Помочь сбитой собаке, которая боится людей', 'Helping a dog hit by a car that’s scared of people', 'Mashina urib ketgan, odamlardan qoʻrqadigan itga yordam berish'), { vet: 3 }),
      O('talk', T('Остаться рядом с человеком, которому очень тяжело', 'Staying with someone who’s going through something very hard', 'Juda ogʻir ahvoldagi odam yonida qolish'), { psy: 3 }),
      O('outbreak', T('Во время вспышки гриппа решить, как защитить весь город', 'During a flu outbreak, deciding how to protect the whole city', 'Gripp tarqalganda butun shaharni qanday himoya qilishni hal qilish'), { pubhealth: 3 }),
    ] },
    h2: { one: true, q: T('Сколько лет учёбы ради профессии тебя не пугает?', 'How many years of study for a profession don’t scare you?', 'Kasb uchun necha yillik oʻqish sizni qoʻrqitmaydi?'), options: [
      O('long', T('6 лет и больше — ради сильной профессии', '6+ years — for a strong profession', '6 yil va undan koʻp — kuchli kasb uchun'), { med: 3, dent: 1 }),
      O('five', T('Около 5 лет', 'About 5 years', 'Taxminan 5 yil'), { dent: 2, pharm: 2, vet: 2 }),
      O('four', T('4 года — и скорее начать работать', '4 years — and start working sooner', '4 yil — va tezroq ishlashni boshlash'), { nurse: 3, psy: 1 }),
      O('master', T('4 года бакалавриата, дальше — по ситуации', '4 years of a bachelor’s, then see how it goes', '4 yil bakalavriat, keyin — vaziyatga qarab'), { pubhealth: 3, psy: 1 }),
      O('any', T('Неважно, лишь бы было интересно', 'Doesn’t matter, as long as it’s interesting', 'Farqi yoʻq, faqat qiziq boʻlsa'), { psy: 2, med: 1 }),
    ] },
    h3: { q: T('Что тебе важнее всего почувствовать после рабочего дня?', 'What would you most like to feel after a day’s work?', 'Ish kunidan keyin eng koʻp nimani his qilishni xohlardingiz?'), options: [
      O('calm', T('Чья-то жизнь спасена', 'Someone’s life was saved', 'Kimningdir hayoti saqlab qolindi'), { med: 3, nurse: 1 }),
      O('hands', T('Работа сделана идеально, до миллиметра', 'The work is perfect, to the millimetre', 'Ish millimetrgacha mukammal bajarildi'), { dent: 3 }),
      O('chem', T('Формула найдена — лекарство работает', 'The formula is found — the medicine works', 'Formula topildi — dori ishlaydi'), { pharm: 3 }),
      O('care', T('Пациент улыбнулся и сказал «спасибо»', 'A patient smiled and said ‘thank you’', 'Bemor jilmayib, «rahmat» dedi'), { nurse: 3 }),
      O('animals', T('Животное, которое никому не верило, подошло само', 'An animal that trusted no one came over on its own', 'Hech kimga ishonmagan hayvon oʻzi yaqin keldi'), { vet: 3 }),
      O('listen', T('Человек понял себя чуть лучше', 'Someone understood themselves a little better', 'Inson oʻzini biroz yaxshiroq tushundi'), { psy: 3 }),
      O('stats', T('В районе стало меньше больных — это видно по цифрам', 'Fewer people in the district are ill — the numbers show it', 'Tumanda bemorlar kamaydi — bu raqamlarda koʻrinib turibdi'), { pubhealth: 3 }),
    ] },
    h4: { one: true, q: T('Одна неделя волонтёрства — одно место. Куда?', 'One week of volunteering, one place. Where?', 'Bir haftalik volontyorlik — bitta joy. Qayerga?'), options: [
      O('hospital', T('Приёмный покой больницы', 'A hospital emergency room', 'Kasalxonaning qabul boʻlimi'), { med: 3 }),
      O('clinic', T('Детская стоматология', 'A children’s dental clinic', 'Bolalar stomatologiyasi'), { dent: 3 }),
      O('pharma', T('Аптека и лаборатория, где проверяют лекарства', 'A pharmacy and a lab that tests medicines', 'Dorixona va dorilar tekshiriladigan laboratoriya'), { pharm: 3 }),
      O('rehab', T('Реабилитационный центр после травм', 'A rehab centre for people after injuries', 'Jarohatdan keyingi reabilitatsiya markazi'), { nurse: 3, sport: 1 }),
      O('vet', T('Приют для бездомных животных', 'A shelter for stray animals', 'Uysiz hayvonlar boshpanasi'), { vet: 3 }),
      O('office', T('Телефон доверия для подростков', 'A helpline for teenagers', 'Oʻsmirlar uchun ishonch telefoni'), { psy: 3, socwork: 1 }),
      O('vaccine', T('Кампания прививок по кишлакам', 'A vaccination campaign across villages', 'Qishloqlar boʻylab emlash kampaniyasi'), { pubhealth: 3 }),
    ] },
    h5: { one: true, q: T('Без какого предмета тебе было бы скучнее всего?', 'Which subject would you miss most?', 'Qaysi fansiz sizga eng zerikarli boʻlardi?'), options: [
      O('bio', T('Биология', 'Biology', 'Biologiya'), { med: 2, vet: 1, nurse: 1 }),
      O('chem', T('Химия', 'Chemistry', 'Kimyo'), { pharm: 3, dent: 1 }),
      O('both', T('Биология и химия одинаково', 'Biology and chemistry equally', 'Biologiya va kimyo bir xil'), { med: 2, dent: 2 }),
      O('soc', T('Обществознание, люди', 'Social studies, people', 'Jamiyatshunoslik, odamlar'), { psy: 3 }),
      O('mathbio', T('Математика вместе с биологией', 'Maths together with biology', 'Biologiya bilan birga matematika'), { pubhealth: 3 }),
      O('pe', T('Физкультура', 'PE', 'Jismoniy tarbiya'), { nurse: 2, sport: 1 }),
    ] },

    // Природа и сельское хозяйство
    n1: { q: T('Где ты можешь провести целый день и не заскучать?', 'Where could you spend a whole day without getting bored?', 'Qayerda butun kunni zerikmay oʻtkaza olasiz?'), options: [
      O('farm', T('В саду: подрезать, поливать, смотреть, как растёт', 'In an orchard: pruning, watering, watching things grow', 'Bogʻda: butash, sugʻorish, oʻsishini kuzatish'), { agro: 3 }),
      O('animals', T('Рядом с лошадьми, собаками или овцами', 'With horses, dogs or sheep', 'Otlar, itlar yoki qoʻylar yonida'), { vet: 3 }),
      O('protect', T('В горах или у реки — замечать, что меняется', 'In the mountains or by a river, noticing what’s changing', 'Togʻda yoki daryo boʻyida — nima oʻzgarayotganini payqash'), { eco: 3 }),
      O('food', T('На кухне-лаборатории, пробуя новые рецепты продуктов', 'In a test kitchen, trying new food recipes', 'Sinov oshxonasida yangi mahsulot retseptlarini sinash'), { food: 3, culinary: 1 }),
      O('genes', T('У микроскопа с семенами и листьями', 'At a microscope with seeds and leaves', 'Urugʻ va barglar bilan mikroskop yonida'), { bio: 3, agro: 1 }),
    ] },
    n2: { q: T('Летом в кишлаке засуха и падёж скота. За что ты берёшься?', 'A summer drought hits a village and livestock are dying. What do you take on?', 'Yozda qishloqda qurgʻoqchilik, chorva nobud boʻlmoqda. Nimaga kirishasiz?'), options: [
      O('water', T('Перевести поля на капельный полив', 'Switch the fields to drip irrigation', 'Dalalarni tomchilatib sugʻorishga oʻtkazish'), { agro: 3 }),
      O('herd', T('Лечить и прививать скот', 'Treat and vaccinate the livestock', 'Chorvani davolash va emlash'), { vet: 3 }),
      O('river', T('Выяснить, куда ушла вода и как её вернуть', 'Find out where the water went and how to bring it back', 'Suv qayerga ketganini va uni qanday qaytarishni aniqlash'), { eco: 3 }),
      O('save', T('Сохранить урожай: сушить, консервировать', 'Save the harvest: dry it, preserve it', 'Hosilni saqlab qolish: quritish, konservalash'), { food: 3 }),
      O('crops', T('Найти сорт, который выживет почти без воды', 'Find a variety that survives with almost no water', 'Deyarli suvsiz yashay oladigan nav topish'), { bio: 3, agro: 1 }),
      O('sell', T('Помочь фермерам продать то, что осталось, подороже', 'Help farmers sell what’s left for a better price', 'Fermerlarga qolgan hosilni qimmatroq sotishga yordam berish'), { agribiz: 3 }),
    ] },
    n3: { q: T('Что тебе дороже в работе с природой?', 'What do you value most in working with nature?', 'Tabiat bilan ishlashda siz uchun nima qadrliroq?'), options: [
      O('harvest', T('Видеть плоды своего труда каждый сезон', 'Seeing the results of the work every season', 'Har mavsum mehnat samarasini koʻrish'), { agro: 3 }),
      O('puppy', T('Живое существо, которому стало лучше', 'A living creature that’s feeling better', 'Ahvoli yaxshilangan tirik jon'), { vet: 3 }),
      O('future', T('То, что останется детям через 50 лет', 'What will be left for children in 50 years', '50 yildan keyin bolalarga nima qolishi'), { eco: 3 }),
      O('taste', T('Продукт, который стоит на полке в каждом магазине', 'A product on the shelf in every shop', 'Har bir doʻkon peshtaxtasida turadigan mahsulot'), { food: 3 }),
      O('truth', T('Найти ответ, которого ещё никто не знал', 'Finding an answer nobody knew before', 'Hali hech kim bilmagan javobni topish'), { bio: 3 }),
    ] },
    n4: { one: true, q: T('Одно лето — один проект. Какой выбираешь?', 'One summer, one project. Which do you pick?', 'Bitta yoz — bitta loyiha. Qaysi birini tanlaysiz?'), options: [
      O('drones', T('Вырастить урожай с дронами и датчиками', 'Growing a crop with drones and sensors', 'Dron va datchiklar yordamida hosil yetishtirish'), { agro: 3 }),
      O('horses', T('Помогать ветеринару на конной ферме', 'Helping a vet at a horse farm', 'Ot fermasida veterinarga yordam berish'), { vet: 3 }),
      O('reserve', T('Считать птиц и брать пробы воды в заповеднике', 'Counting birds and testing water at a nature reserve', 'Qoʻriqxonada qushlarni sanash va suv namunalarini olish'), { eco: 3 }),
      O('yogurt', T('Придумать новый вкус йогурта на молочном заводе', 'Inventing a new yogurt flavour at a dairy', 'Sut zavodida yangi yogurt taʼmini oʻylab topish'), { food: 3 }),
      O('tube', T('Вырастить растение в пробирке', 'Growing a plant in a test tube', 'Probirkada oʻsimlik oʻstirish'), { bio: 3 }),
    ] },
    n5: { q: T('Какие предметы даются тебе легче?', 'Which subjects come easier to you?', 'Qaysi fanlar sizga osonroq?'), options: [
      O('bio', T('Биология', 'Biology', 'Biologiya'), { vet: 2, agro: 1, bio: 1 }),
      O('chem', T('Химия', 'Chemistry', 'Kimyo'), { food: 2, bio: 2 }),
      O('geo', T('География', 'Geography', 'Geografiya'), { eco: 3 }),
      O('econ', T('Экономика', 'Economics', 'Iqtisodiyot'), { agro: 2, biz: 1 }),
    ] },

    // Бизнес и управление: компания, реклама, продажи, люди, проекты, логистика, право
    z1: { one: true, q: T('Вы с друзьями открыли кофейню, а через месяц продажи упали вдвое. Что ты делаешь первым?', 'You and your friends opened a coffee shop, and a month later sales halved. What do you do first?', 'Doʻstlaringiz bilan qahvaxona ochdingiz, bir oydan keyin savdo ikki baravar tushdi. Birinchi nima qilasiz?'), options: [
      O('start', T('Решить, что менять в самой идее: место, цены, меню', 'Decide what to change in the idea itself: location, prices, menu', 'Gʻoyaning oʻzida nimani oʻzgartirishni hal qilish: joy, narx, menyu'), { biz: 3 }),
      O('runway', T('Посчитать, на сколько месяцев хватит денег', 'Work out how many months the money will last', 'Pul necha oyga yetishini hisoblash'), { fin: 3 }),
      O('receipts', T('Сверить все чеки и расходы: где утекают деньги', 'Check every receipt and expense: where is money leaking', 'Barcha cheklar va xarajatlarni solishtirish: pul qayerdan oqib ketyapti'), { acc: 3 }),
      O('promo', T('Запустить акцию и рекламу в Instagram', 'Launch a promo and Instagram ads', 'Aksiya va Instagramʼda reklama boshlash'), { marketing: 3 }),
      O('deliver', T('Переделать закупки и доставку, чтобы ничего не заканчивалось', 'Rework supplies and deliveries so nothing runs out', 'Hech narsa tugab qolmasligi uchun xarid va yetkazishni qayta tashkil qilish'), { logist: 3 }),
      O('lease', T('Перечитать договор аренды — может, можно платить меньше', 'Reread the lease — maybe the rent can be cut', 'Ijara shartnomasini qayta oʻqish — balki kamroq toʻlash mumkindir'), { law: 3 }),
      O('sell', T('Обойти офисы рядом и договориться о заказах', 'Go round nearby offices and set up orders', 'Yaqin ofislarni aylanib, buyurtmalar boʻyicha kelishish'), { sales: 3 }),
      O('people', T('Поговорить с бариста: может, проблема в команде', 'Talk to the baristas — maybe the problem is the team', 'Baristalar bilan gaplashish — balki muammo jamoadadir'), { hr: 3 }),
      O('project', T('Расписать план спасения по неделям и раздать задачи', 'Draw up a week-by-week rescue plan and hand out tasks', 'Haftalarga boʻlingan qutqaruv rejasini tuzib, vazifalarni taqsimlash'), { pm: 3 }),
    ] },
    z2: { q: T('Что тебе важнее всего в будущей работе?', 'What matters most to you in your future job?', 'Kelajakdagi ishingizda siz uchun eng muhimi nima?'), options: [
      O('lead', T('Самостоятельно принимать большие решения', 'Making big decisions independently', 'Katta qarorlarni mustaqil qabul qilish'), { biz: 3, startup: 1 }),
      O('money', T('Высокий доход и понятный рост', 'High income and a clear path up', 'Yuqori daromad va aniq oʻsish'), { fin: 3 }),
      O('stable', T('Стабильность и порядок: знать, что будет завтра', 'Stability and order: knowing what tomorrow brings', 'Barqarorlik va tartib: ertaga nima boʻlishini bilish'), { acc: 3 }),
      O('create', T('Творить так, чтобы идеи видели тысячи', 'Being creative and having thousands see the ideas', 'Gʻoyalarni minglab odamlar koʻradigan qilib ijod qilish'), { marketing: 3 }),
      O('move', T('Постоянное движение: страны, грузы, маршруты', 'Constant motion: countries, cargo, routes', 'Doimiy harakat: davlatlar, yuklar, yoʻnalishlar'), { logist: 3 }),
      O('justice', T('Справедливость: чтобы правила соблюдались', 'Fairness: rules being followed', 'Adolat: qoidalarga rioya qilinishi'), { law: 3 }),
      O('win', T('Азарт: каждый день новая цель и бонус за результат', 'The thrill: a new target every day and a bonus for results', 'Hayajon: har kuni yangi maqsad va natija uchun bonus'), { sales: 3 }),
      O('people', T('Видеть, как растут люди вокруг', 'Watching the people around grow', 'Atrofdagi odamlar oʻsayotganini koʻrish'), { hr: 3 }),
      O('order', T('Доводить сложное дело до конца без хаоса', 'Seeing a complex job through without chaos', 'Murakkab ishni tartibsizliksiz oxiriga yetkazish'), { pm: 3 }),
    ] },
    z3: { q: T('Команда готовит большой школьный фестиваль. Какую часть ты заберёшь без раздумий?', 'Your team is putting on a big school festival. Which part do you grab without thinking?', 'Jamoa katta maktab festivalini tayyorlamoqda. Qaysi qismini oʻylamay olasiz?'), options: [
      O('vision', T('Общий план и главное решение, каким будет фестиваль', 'The overall plan and the big call on what the festival will be', 'Umumiy reja va festival qanday boʻlishi haqidagi asosiy qaror'), { biz: 3 }),
      O('budget', T('Бюджет: найти деньги и не уйти в минус', 'The budget: finding money and not going into the red', 'Byudjet: pul topish va zararga kirmaslik'), { fin: 3 }),
      O('books', T('Учёт: кто сколько потратил, все чеки на месте', 'The accounts: who spent what, every receipt in place', 'Hisob: kim qancha sarfladi, barcha cheklar joyida'), { acc: 3 }),
      O('posters', T('Афиши и соцсети, чтобы пришла вся школа', 'Posters and social media so the whole school comes', 'Butun maktab kelishi uchun afishalar va ijtimoiy tarmoqlar'), { marketing: 3 }),
      O('stage', T('Вовремя привезти сцену, звук и еду', 'Getting the stage, sound and food there on time', 'Sahna, ovoz va ovqatni oʻz vaqtida olib kelish'), { logist: 3 }),
      O('permits', T('Разрешения и правила — чтобы никто не придрался', 'Permits and rules — so no one can object', 'Ruxsatnomalar va qoidalar — hech kim eʼtiroz bildirmasligi uchun'), { law: 3 }),
      O('sponsors', T('Уговорить спонсоров дать деньги или призы', 'Talking sponsors into giving money or prizes', 'Homiylarni pul yoki sovgʻa berishga koʻndirish'), { sales: 3 }),
      O('volunteers', T('Собрать волонтёров и понять, кому что поручить', 'Gathering volunteers and working out who does what', 'Volontyorlarni yigʻib, kimga nima topshirishni tushunish'), { hr: 3 }),
      O('timeline', T('График: кто, что и к какому дню', 'The timeline: who does what by which day', 'Jadval: kim, nima va qaysi kunga'), { pm: 3 }),
    ] },
    z4: { one: true, q: T('Тебе предлагают первую работу, и все варианты неплохие. Что выбираешь?', 'You’re offered a first job, and every option is decent. Which do you choose?', 'Sizga birinchi ish taklif qilinmoqda va barcha variantlar yomon emas. Qaysi birini tanlaysiz?'), options: [
      O('ceo', T('Помощник директора крупной компании', 'Assistant to the head of a big company', 'Yirik kompaniya direktori yordamchisi'), { biz: 3 }),
      O('fund', T('Младший аналитик в инвестфонде', 'Junior analyst at an investment fund', 'Investitsiya fondida kichik tahlilchi'), { fin: 3 }),
      O('audit', T('Аудитор в международной фирме', 'Auditor at an international firm', 'Xalqaro firmada auditor'), { acc: 3 }),
      O('agency', T('Креатив в рекламном агентстве', 'Creative at an ad agency', 'Reklama agentligida kreativ'), { marketing: 3 }),
      O('port', T('Логист в порту или на складе Uzum', 'Logistics at a port or an Uzum warehouse', 'Portda yoki Uzum omborida logist'), { logist: 3 }),
      O('court', T('Помощник юриста в суде', 'Legal assistant at a court', 'Sudda yurist yordamchisi'), { law: 3 }),
      O('sales', T('Менеджер по продажам с процентом от сделок', 'Sales manager earning a cut of every deal', 'Bitimlardan foiz oladigan savdo menejeri'), { sales: 3 }),
      O('recruit', T('Рекрутер в IT-компании', 'Recruiter at a tech company', 'IT kompaniyada rekruter'), { hr: 3 }),
      O('coord', T('Помощник руководителя проекта', 'Project coordinator', 'Loyiha rahbari yordamchisi'), { pm: 3 }),
    ] },
    z5: { q: T('Какой отзыв о твоей работе обрадовал бы по-настоящему?', 'Which feedback on your work would make you genuinely happy?', 'Ishingiz haqidagi qaysi fikr sizni chin dildan xursand qilardi?'), options: [
      O('team', T('Компания выросла вдвое за год', 'The company doubled in a year', 'Kompaniya bir yilda ikki baravar oʻsdi'), { biz: 3 }),
      O('profit', T('Вложения принесли больше, чем ждали', 'The investments earned more than expected', 'Sarmoyalar kutilganidan koʻp foyda keltirdi'), { fin: 3 }),
      O('balance', T('Проверка не нашла ни одной ошибки', 'The audit found not a single error', 'Tekshiruv birorta ham xato topmadi'), { acc: 3 }),
      O('viral', T('Реклама набрала миллион просмотров', 'The ad got a million views', 'Reklama million marta koʻrildi'), { marketing: 3 }),
      O('ontime', T('Груз прошёл три границы и пришёл точно в срок', 'The cargo crossed three borders and arrived right on time', 'Yuk uchta chegaradan oʻtib, aynan oʻz vaqtida yetib keldi'), { logist: 3 }),
      O('win', T('Суд встал на сторону клиента', 'The court sided with the client', 'Sud mijoz tomonini oldi'), { law: 3 }),
      O('contract', T('Подписан самый крупный контракт года', 'The biggest contract of the year was signed', 'Yilning eng yirik shartnomasi imzolandi'), { sales: 3 }),
      O('hire', T('Новичок в команде стал её звездой', 'A newcomer to the team became its star', 'Jamoaga yangi kelgan odam uning yulduziga aylandi'), { hr: 3 }),
      O('launch', T('Проект запущен день в день', 'The project launched exactly on schedule', 'Loyiha aynan belgilangan kunda ishga tushdi'), { pm: 3 }),
    ] },

    // Деньги и инвестиции
    m1: { q: T('На что ты можешь смотреть часами, не замечая времени?', 'What could you watch for hours without noticing the time?', 'Nimani vaqtni sezmay soatlab kuzata olasiz?'), options: [
      O('chart', T('Как прыгают графики курсов', 'How exchange-rate charts jump around', 'Kurs grafiklari qanday sakraydi'), { trade: 3 }),
      O('invest', T('Отчёты компаний: кто растёт, а кто нет', 'Company reports: who’s growing and who isn’t', 'Kompaniyalar hisobotlari: kim oʻsyapti, kim yoʻq'), { fin: 3 }),
      O('audit', T('Таблица, где всё должно сойтись до сума', 'A spreadsheet where everything has to add up to the last som', 'Hammasi soʻmigacha mos kelishi kerak boʻlgan jadval'), { acc: 3 }),
      O('app', T('Как Click и Payme устроены изнутри', 'How Click and Payme work inside', 'Click va Payme ichidan qanday tuzilgan'), { fintech: 3 }),
      O('flat', T('Объявления о квартирах: где цена занижена', 'Flat listings: spotting the underpriced ones', 'Kvartira eʼlonlari: qayerda narx past'), { realestate: 3 }),
      O('odds', T('Статистика: какой шанс попасть в аварию или заболеть', 'Statistics: the odds of a car crash or getting ill', 'Statistika: avariyaga tushish yoki kasal boʻlish ehtimoli'), { actuary: 3 }),
    ] },
    m2: { one: true, q: T('Представь: курс сума резко упал. Твоя первая мысль?', 'Imagine the som suddenly drops in value. Your first thought?', 'Tasavvur qiling: soʻm kursi keskin tushdi. Birinchi fikringiz?'), options: [
      O('chance', T('Это шанс заработать — быстро сделать сделку', 'It’s a chance to profit — make a trade fast', 'Bu pul topish imkoniyati — tezda bitim tuzish'), { trade: 3 }),
      O('move', T('Пересчитать, куда переложить деньги компании', 'Recalculate where to move the company’s money', 'Kompaniya pulini qayerga oʻtkazishni qayta hisoblash'), { fin: 3 }),
      O('report', T('Проверить, как это меняет отчёт и налоги', 'Check how it changes the report and taxes', 'Bu hisobot va soliqlarni qanday oʻzgartirishini tekshirish'), { acc: 3 }),
      O('load', T('Выдержит ли платёжное приложение наплыв людей', 'Whether the payments app will cope with the rush of users', 'Toʻlov ilovasi odamlar oqimiga bardosh beradimi'), { fintech: 3 }),
      O('flats', T('Цены на квартиры поплывут — пора покупать или продавать', 'Flat prices will shift — time to buy or sell', 'Kvartira narxlari oʻzgaradi — sotib olish yoki sotish vaqti'), { realestate: 3 }),
      O('reserve', T('Посчитать, сколько теперь будут стоить страховки и хватит ли резервов', 'Work out what insurance will cost now and whether reserves will hold', 'Endi sugʻurta qanchaga tushishini va zaxiralar yetishini hisoblash'), { actuary: 3 }),
    ] },
    m3: { q: T('Что для тебя важнее в деньгах?', 'What matters most to you about money?', 'Pulda siz uchun nima muhimroq?'), options: [
      O('freedom', T('Свобода: работать откуда угодно и без начальника', 'Freedom: working from anywhere with no boss', 'Erkinlik: istalgan joydan, boshliqsiz ishlash'), { trade: 3 }),
      O('big', T('Большие решения и большая ответственность', 'Big decisions and big responsibility', 'Katta qarorlar va katta masʼuliyat'), { fin: 3 }),
      O('stable', T('Стабильность: работа, которая нужна в любой кризис', 'Stability: a job that’s needed in any crisis', 'Barqarorlik: har qanday inqirozda kerak boʻladigan ish'), { acc: 3 }),
      O('new', T('Новое: технологии, которые меняют привычки миллионов', 'Something new: tech that changes the habits of millions', 'Yangilik: millionlab odamlar odatini oʻzgartiradigan texnologiyalar'), { fintech: 3 }),
      O('assets', T('То, что можно потрогать: дома, земля, ключи в руках', 'Things you can touch: houses, land, keys in hand', 'Ushlab koʻrsa boʻladigan narsalar: uylar, yer, qoʻldagi kalitlar'), { realestate: 3 }),
      O('rare', T('Редкая профессия, где сильную математику ценят очень дорого', 'A rare profession where strong maths is highly paid', 'Kuchli matematika juda qimmat baholanadigan noyob kasb'), { actuary: 3, math: 1 }),
    ] },
    m4: { one: true, q: T('Тебе дали 10 миллионов сумов на эксперимент. Что делаешь?', 'You’re given 10 million som to experiment with. What do you do?', 'Tajriba uchun sizga 10 million soʻm berildi. Nima qilasiz?'), options: [
      O('trade', T('Попробовать торговать на бирже маленькими сделками', 'Try trading on the exchange in small amounts', 'Birjada kichik bitimlar bilan savdo qilib koʻrish'), { trade: 3 }),
      O('spread', T('Разложить по разным вложениям и следить целый год', 'Spread it across different investments and track it for a year', 'Turli sarmoyalarga taqsimlab, bir yil kuzatish'), { fin: 3 }),
      O('track', T('Учитывать каждую трату, чтобы понять, куда уходят деньги', 'Track every expense to see where the money goes', 'Pul qayerga ketishini tushunish uchun har bir xarajatni hisobga olish'), { acc: 3 }),
      O('bot', T('Сделать бота для учёта трат и продавать подписку', 'Build an expense-tracking bot and sell subscriptions', 'Xarajatlarni hisoblaydigan bot yasab, obuna sotish'), { fintech: 3 }),
      O('garage', T('Вложить в долю гаража или участка', 'Put it into a share of a garage or a plot of land', 'Garaj yoki yer uchastkasi ulushiga sarmoya qilish'), { realestate: 3 }),
      O('insure', T('Рассчитать страховку телефонов для друзей так, чтобы не уйти в убыток', 'Work out phone insurance for friends that won’t lose money', 'Doʻstlar uchun zarar qilmaydigan telefon sugʻurtasini hisoblash'), { actuary: 3 }),
    ] },
    m5: { one: true, q: T('Риск для тебя — это…', 'To you, risk is…', 'Siz uchun tavakkal — bu…'), options: [
      O('love', T('Азарт, если всё просчитано', 'A thrill, as long as it’s calculated', 'Hisoblangan boʻlsa — hayajon'), { trade: 3 }),
      O('plan', T('Нормально, если есть план', 'Fine, as long as there’s a plan', 'Reja boʻlsa — mayli'), { fin: 3 }),
      O('safe', T('То, чего лучше избегать: точность надёжнее', 'Something to avoid: precision is safer', 'Undan qochgan maʼqul: aniqlik ishonchliroq'), { acc: 3 }),
      O('tech', T('Задача для хорошей программы', 'A job for good software', 'Yaxshi dastur uchun vazifa'), { fintech: 3 }),
      O('assets', T('Повод вложиться в то, что не обесценится: дома, землю', 'A reason to invest in what won’t lose value: houses, land', 'Qadrsizlanmaydigan narsaga — uylar va yerga sarmoya qilish uchun sabab'), { realestate: 3 }),
      O('measure', T('Число, которое можно посчитать и оценить в деньгах', 'A number that can be calculated and priced', 'Hisoblab, pulda baholasa boʻladigan raqam'), { actuary: 3 }),
    ] },

    // Своё дело
    w1: { q: T('Какая бизнес-идея крутится у тебя в голове чаще всего?', 'Which business idea keeps spinning in your head?', 'Qaysi biznes gʻoya xayolingizda tez-tez aylanadi?'), options: [
      O('tech', T('Приложение, которое решит проблему, которая всех бесит', 'An app that fixes a problem that annoys everyone', 'Hammaning jahlini chiqaradigan muammoni hal qiladigan ilova'), { startup: 3 }),
      O('homes', T('Купить квартиру, отремонтировать и продать дороже', 'Buying a flat, renovating it and selling it for more', 'Kvartira olib, taʼmirlab, qimmatroqqa sotish'), { realestate: 3 }),
      O('build', T('Бригада, которая строит дома под ключ', 'A crew that builds turnkey houses', 'Kalit topshiriladigan uylar quradigan brigada'), { civil: 3 }),
      O('shop', T('Товар, который можно продавать на Uzum', 'A product to sell on Uzum', 'Uzumʼda sotsa boʻladigan tovar'), { ecommerce: 3 }),
      O('cafe', T('Кафе с особенной атмосферой', 'A café with a special atmosphere', 'Oʻziga xos muhitli kafe'), { horeca: 3 }),
      O('import', T('Привезти из Китая или Турции то, чего здесь нет', 'Bringing in something from China or Turkey that isn’t sold here', 'Bu yerda yoʻq narsani Xitoy yoki Turkiyadan olib kelish'), { intlbiz: 3 }),
      O('farm', T('Теплицы с клубникой круглый год', 'Greenhouses growing strawberries all year round', 'Yil boʻyi qulupnay oʻstiradigan issiqxonalar'), { agribiz: 3 }),
    ] },
    w2: { one: true, q: T('Денег на старт мало, а начать хочется уже сейчас. Какой первый шаг?', 'There’s little money to start with, but you want to begin now. What’s the first step?', 'Boshlash uchun pul kam, lekin hozir boshlagingiz keladi. Birinchi qadam qanday?'), options: [
      O('idea', T('Сделать прототип и показать инвесторам', 'Build a prototype and show it to investors', 'Prototip yasab, investorlarga koʻrsatish'), { startup: 3 }),
      O('deal', T('Помочь кому-то купить квартиру и получить комиссию', 'Help someone buy a flat and earn a commission', 'Kimgadir kvartira olishga yordam berib, komissiya olish'), { realestate: 3 }),
      O('repair', T('Брать небольшие заказы на ремонт', 'Take on small renovation jobs', 'Kichik taʼmirlash buyurtmalarini olish'), { civil: 3 }),
      O('market', T('Выставить первые товары на Uzum или в Instagram', 'Put the first products up on Uzum or Instagram', 'Birinchi tovarlarni Uzum yoki Instagramʼga qoʻyish'), { ecommerce: 3 }),
      O('kitchen', T('Поработать в чужом кафе, чтобы понять всё изнутри', 'Work in someone else’s café to learn it from the inside', 'Hammasini ichidan tushunish uchun birovning kafesida ishlab koʻrish'), { horeca: 3 }),
      O('fair', T('Поехать на выставку за границу искать поставщиков', 'Go to a trade fair abroad to find suppliers', 'Yetkazib beruvchilarni izlash uchun chet eldagi koʻrgazmaga borish'), { intlbiz: 3 }),
      O('land', T('Арендовать клочок земли и посадить первый сад', 'Rent a patch of land and plant a first orchard', 'Kichik yer ijaraga olib, birinchi bogʻni ekish'), { agribiz: 3 }),
    ] },
    w3: { q: T('Что сильнее всего мотивирует тебя в своём деле?', 'What motivates you most about having your own business?', 'Oʻz biznesingizda sizni eng koʻp nima ruhlantiradi?'), options: [
      O('scale', T('Шанс вырасти в огромную компанию', 'The chance to grow into a huge company', 'Ulkan kompaniyaga aylanish imkoniyati'), { startup: 3 }),
      O('passive', T('Доход, который идёт даже во время отдыха', 'Income that keeps coming even on holiday', 'Dam olish paytida ham keladigan daromad'), { realestate: 3 }),
      O('visible', T('Видеть, как растёт то, что построено с нуля', 'Watching something built from scratch rise up', 'Noldan qurilgan narsaning qad koʻtarishini koʻrish'), { civil: 3 }),
      O('flexible', T('Работать с ноутбука в любое время', 'Working from a laptop at any hour', 'Istalgan vaqtda noutbukdan ishlash'), { ecommerce: 3 }),
      O('guests', T('Гости, которые уходят счастливыми', 'Guests who leave happy', 'Baxtli boʻlib ketadigan mehmonlar'), { horeca: 3 }),
      O('world', T('Поездки и партнёры из разных стран', 'Travel and partners from different countries', 'Safarlar va turli davlatlardan hamkorlar'), { intlbiz: 3 }),
      O('land', T('Своя земля и дело, которое кормит людей', 'Owning land and doing work that feeds people', 'Oʻz yeri va odamlarni boqadigan ish'), { agribiz: 3 }),
    ] },
    w4: { q: T('Какой день в бизнесе ты запомнишь на всю жизнь?', 'Which day in business would you remember for the rest of your life?', 'Biznesdagi qaysi kunni umr boʻyi eslab qolasiz?'), options: [
      O('users', T('Сервисом пользуются сто тысяч человек', 'A hundred thousand people use the service', 'Xizmatdan yuz ming kishi foydalanmoqda'), { startup: 3 }),
      O('record', T('Дом продан за рекордную цену', 'A house sold for a record price', 'Uy rekord narxda sotildi'), { realestate: 3 }),
      O('opened', T('В новый дом въехали первые семьи', 'The first families moved into a new building', 'Yangi uyga birinchi oilalar koʻchib kirdi'), { civil: 3 }),
      O('orders', T('Тысяча заказов за один день', 'A thousand orders in one day', 'Bir kunda ming buyurtma'), { ecommerce: 3 }),
      O('queue', T('У кафе очередь на улице', 'A queue outside the café', 'Kafe oldida koʻchada navbat'), { horeca: 3 }),
      O('container', T('Первый контейнер товаров ушёл в Европу', 'The first container of goods left for Europe', 'Tovarlarning birinchi konteyneri Yevropaga joʻnadi'), { intlbiz: 3 }),
      O('harvest', T('Урожай продаётся в магазинах другой страны', 'The harvest is sold in shops in another country', 'Hosil boshqa davlat doʻkonlarida sotilmoqda'), { agribiz: 3 }),
    ] },
    w5: { one: true, q: T('Чем легче всего пожертвовать ради своего дела?', 'What would be easiest to give up for your own business?', 'Oʻz biznesingiz uchun nimadan voz kechish eng oson?'), options: [
      O('salary', T('Стабильной зарплатой — ради шанса на большой успех', 'A steady salary — for a shot at big success', 'Barqaror maoshdan — katta muvaffaqiyat imkoniyati uchun'), { startup: 3 }),
      O('evenings', T('Свободными вечерами — показы бывают когда угодно', 'Free evenings — viewings can happen at any time', 'Boʻsh oqshomlardan — koʻrsatuvlar istalgan vaqtda boʻladi'), { realestate: 3 }),
      O('comfort', T('Чистой одеждой и кондиционером — работа на объекте', 'Clean clothes and air conditioning — it’s site work', 'Toza kiyim va konditsionerdan — ish obyektda'), { civil: 3 }),
      O('faces', T('Живым общением — почти всё через экран', 'Face-to-face contact — almost everything is on a screen', 'Jonli muloqotdan — deyarli hammasi ekran orqali'), { ecommerce: 3 }),
      O('weekends', T('Выходными и праздниками — в эти дни больше всего гостей', 'Weekends and holidays — that’s when most guests come', 'Dam olish va bayram kunlaridan — aynan shunda mehmonlar eng koʻp'), { horeca: 3 }),
      O('home', T('Домашним уютом — полжизни в самолётах', 'Home comforts — half the time on planes', 'Uy qulayligidan — umrning yarmi samolyotda'), { intlbiz: 3 }),
      O('city', T('Городской жизнью — жить ближе к полям', 'City life — living closer to the fields', 'Shahar hayotidan — dalalarga yaqinroq yashash'), { agribiz: 3 }),
    ] },

    // Общество, право, медиа, помощь людям
    o1: { q: T('В школе травят новенького. Что ты сделаешь?', 'A new student at school is being bullied. What would you do?', 'Maktabda yangi oʻquvchini tahqirlashyapti. Nima qilasiz?'), options: [
      O('mind', T('Поговорить с новеньким наедине и поддержать', 'Talk to the new student privately and offer support', 'Yangi oʻquvchi bilan yolgʻiz gaplashib, qoʻllab-quvvatlash'), { psy: 3 }),
      O('society', T('Понять, почему класс так себя ведёт и кто заводила', 'Work out why the class acts this way and who’s behind it', 'Sinf nega shunday qilayotganini va kim boshlovchi ekanini tushunish'), { soc: 3 }),
      O('world', T('Собрать обе стороны и помирить', 'Get both sides together and make peace', 'Ikki tomonni yigʻib, yarashtirish'), { ir: 3 }),
      O('rules', T('Предложить школе правила против травли', 'Propose anti-bullying rules to the school', 'Maktabga tahqirlashga qarshi qoidalar taklif qilish'), { pubadm: 3 }),
      O('justice', T('Разобраться, какие права нарушены и кто отвечает', 'Figure out which rights were broken and who’s responsible', 'Qaysi huquqlar buzilganini va kim javobgarligini aniqlash'), { law: 3 }),
      O('info', T('Сделать пост или ролик, чтобы об этом заговорили', 'Make a post or video so people start talking about it', 'Bu haqda gapirishlari uchun post yoki video qilish'), { media: 3 }),
      O('school', T('Провести классный час так, чтобы дошло до всех', 'Run a class discussion that gets through to everyone', 'Hammaga yetib boradigan sinf soatini oʻtkazish'), { edu: 3 }),
      O('family', T('Узнать, что у новенького дома, и найти, кто поможет семье', 'Find out what’s going on at home and who can help the family', 'Yangi oʻquvchining uyida nima borligini bilib, oilaga kim yordam berishini topish'), { socwork: 3 }),
      O('evidence', T('Собрать скриншоты и доказательства, чтобы никто не отвертелся', 'Collect screenshots and evidence so no one can wriggle out', 'Hech kim qochib qutula olmasligi uchun skrinshot va dalillar yigʻish'), { forensic: 3 }),
    ] },
    o2: { q: T('Ради чего тебе хотелось бы работать с людьми и обществом?', 'What would make working with people and society worth it for you?', 'Odamlar va jamiyat bilan nima uchun ishlashni xohlardingiz?'), options: [
      O('happy', T('Чтобы один человек стал счастливее', 'So that one person becomes happier', 'Bir inson baxtliroq boʻlishi uchun'), { psy: 3 }),
      O('understand', T('Чтобы понять, как на самом деле живёт страна', 'To understand how the country really lives', 'Mamlakat aslida qanday yashashini tushunish uchun'), { soc: 3 }),
      O('peace', T('Чтобы страны договаривались, а не воевали', 'So that countries negotiate instead of fighting', 'Davlatlar urushmay, kelishishi uchun'), { ir: 3 }),
      O('city', T('Чтобы город работал лучше для всех', 'So the city works better for everyone', 'Shahar hamma uchun yaxshiroq ishlashi uchun'), { pubadm: 3, urban: 1 }),
      O('weak', T('Чтобы закон защищал слабых', 'So the law protects the weak', 'Qonun zaiflarni himoya qilishi uchun'), { law: 3 }),
      O('truth', T('Чтобы люди знали правду', 'So people know the truth', 'Odamlar haqiqatni bilishi uchun'), { media: 3 }),
      O('learn', T('Чтобы дети любили учиться', 'So children love learning', 'Bolalar oʻqishni yaxshi koʻrishi uchun'), { edu: 3 }),
      O('nobody', T('Чтобы никто не остался без помощи', 'So no one is left without help', 'Hech kim yordamsiz qolmasligi uchun'), { socwork: 3 }),
      O('guilty', T('Чтобы виновного нашли, а невиновного не наказали', 'So the guilty are found and the innocent aren’t punished', 'Aybdor topilishi va aybsiz jazolanmasligi uchun'), { forensic: 3, law: 1 }),
    ] },
    o3: { q: T('Что ты можешь читать или смотреть до глубокой ночи?', 'What could you read or watch until late at night?', 'Nimani tun yarmigacha oʻqiy yoki koʻra olasiz?'), options: [
      O('psy', T('Разборы, почему люди поступают так, а не иначе', 'Breakdowns of why people act the way they do', 'Odamlar nega aynan shunday qilishi haqidagi tahlillar'), { psy: 3 }),
      O('trends', T('Опросы и исследования о молодёжи', 'Surveys and research about young people', 'Yoshlar haqida soʻrovnoma va tadqiqotlar'), { soc: 3 }),
      O('summits', T('Саммиты и переговоры мировых лидеров', 'Summits and talks between world leaders', 'Jahon yetakchilarining sammit va muzokaralari'), { ir: 3 }),
      O('reforms', T('Как в других странах решают проблемы городов', 'How other countries solve city problems', 'Boshqa davlatlarda shahar muammolari qanday hal qilinadi'), { pubadm: 3 }),
      O('trials', T('Громкие судебные дела', 'High-profile court cases', 'Shov-shuvli sud ishlari'), { law: 3 }),
      O('invest', T('Журналистские расследования', 'Investigative journalism', 'Jurnalistik surishtiruvlar'), { media: 3 }),
      O('schools', T('Как учат в лучших школах мира', 'How the world’s best schools teach', 'Dunyoning eng yaxshi maktablarida qanday oʻqitiladi'), { edu: 3 }),
      O('stories', T('Истории людей, которые выбрались из беды', 'Stories of people who pulled through hard times', 'Ogʻir ahvoldan chiqqan odamlar hikoyalari'), { socwork: 3, psy: 1 }),
      O('dna', T('Как раскрывают преступления по ДНК и отпечаткам', 'How crimes are solved with DNA and fingerprints', 'Jinoyatlar DNK va barmoq izlari orqali qanday ochiladi'), { forensic: 3 }),
    ] },
    o4: { one: true, q: T('На лето можно выбрать только одну стажировку. Какую?', 'You can choose only one summer internship. Which one?', 'Yozga faqat bitta amaliyotni tanlash mumkin. Qaysi birini?'), options: [
      O('cabinet', T('Центр психологической помощи', 'A psychological support centre', 'Psixologik yordam markazi'), { psy: 3 }),
      O('research', T('Исследовательский центр — опросы по всей стране', 'A research centre running nationwide surveys', 'Tadqiqot markazi — butun mamlakat boʻylab soʻrovnomalar'), { soc: 3 }),
      O('embassy', T('Посольство или представительство ООН', 'An embassy or a UN office', 'Elchixona yoki BMT vakolatxonasi'), { ir: 3 }),
      O('ministry', T('Хокимият, команда городских реформ', 'City hall, on the city reform team', 'Hokimiyat, shahar islohotlari jamoasi'), { pubadm: 3 }),
      O('court', T('Юридическая фирма', 'A law firm', 'Yuridik firma'), { law: 3 }),
      O('newsroom', T('Редакция новостей', 'A newsroom', 'Yangiliklar tahririyati'), { media: 3 }),
      O('camp', T('Помогать вести смену в детском лагере', 'Helping run a session at a children’s camp', 'Bolalar lagerida smenani olib borishga yordam berish'), { edu: 3 }),
      O('care', T('Детский дом или центр для пожилых', 'An orphanage or a centre for the elderly', 'Bolalar uyi yoki keksalar markazi'), { socwork: 3 }),
      O('lab', T('Криминалистическая лаборатория', 'A forensic lab', 'Kriminalistika laboratoriyasi'), { forensic: 3 }),
    ] },
    o5: { q: T('Что у тебя получается, когда другие уже сдаются?', 'What can you do when others give up?', 'Boshqalar taslim boʻlganda sizda nima chiqadi?'), options: [
      O('listen', T('Выслушать и не перебивать, даже когда тяжело', 'Listening without interrupting, even when it’s hard', 'Qiyin boʻlsa ham, gapni boʻlmay tinglash'), { psy: 3 }),
      O('survey', T('Найти закономерность в ответах сотни людей', 'Finding a pattern in hundreds of people’s answers', 'Yuzlab odamlar javoblarida qonuniyat topish'), { soc: 3 }),
      O('negotiate', T('Договориться с тем, кто думает совсем иначе', 'Reaching agreement with someone who thinks completely differently', 'Butunlay boshqacha fikrlaydigan odam bilan kelishish'), { ir: 3 }),
      O('organise', T('Организовать дело для сотен людей', 'Organising something for hundreds of people', 'Yuzlab odamlar uchun ishni tashkil qilish'), { pubadm: 3 }),
      O('logic', T('Найти дыру в чужом аргументе', 'Finding the hole in someone’s argument', 'Birovning dalilidagi teshikni topish'), { law: 3 }),
      O('write', T('Написать так, что дочитают до конца', 'Writing so people read to the end', 'Oxirigacha oʻqiladigan qilib yozish'), { media: 3 }),
      O('explain', T('Объяснить в пятый раз — и не разозлиться', 'Explaining for the fifth time without getting annoyed', 'Beshinchi marta tushuntirish — va jahl qilmaslik'), { edu: 3 }),
      O('stay', T('Не бросить человека, даже если ему уже ничего не хочется', 'Not giving up on someone even when they no longer want anything', 'Odam hech narsani xohlamay qolganda ham uni tashlab ketmaslik'), { socwork: 3 }),
      O('detail', T('Заметить мелочь, которую все пропустили', 'Noticing a detail everyone else missed', 'Hamma eʼtibordan chetda qoldirgan mayda narsani payqash'), { forensic: 3 }),
    ] },

    // Гуманитарные науки и языки
    u1: { q: T('Во что ты можешь «провалиться» на весь вечер?', 'What could you get lost in for a whole evening?', 'Butun oqshom nimaga «shoʻngʻib» ketishingiz mumkin?'), options: [
      O('ancient', T('Древние цивилизации, Великий шёлковый путь', 'Ancient civilisations, the Great Silk Road', 'Qadimiy sivilizatsiyalar, Buyuk ipak yoʻli'), { hist: 3 }),
      O('meaning', T('Вопросы о смысле и правде', 'Questions about meaning and truth', 'Maʼno va haqiqat haqidagi savollar'), { philo: 3 }),
      O('langs', T('Как устроены языки', 'How languages work', 'Tillar qanday tuzilgan'), { ling: 3 }),
      O('stories', T('Истории, статьи, видео', 'Stories, articles, videos', 'Hikoyalar, maqolalar, videolar'), { media: 3 }),
      O('explain', T('Объяснять другим', 'Explaining things to others', 'Boshqalarga tushuntirish'), { edu: 3 }),
      O('politics', T('Мировая политика', 'World politics', 'Jahon siyosati'), { ir: 3 }),
    ] },
    u2: { q: T('Тебе дали месяц на школьный проект о Самарканде. Что ты делаешь?', 'You have a month for a school project on Samarkand. What do you do?', 'Samarqand haqidagi maktab loyihasi uchun sizga bir oy berildi. Nima qilasiz?'), options: [
      O('archive', T('Искать старые документы в архиве и музее', 'Dig up old documents in archives and museums', 'Arxiv va muzeyda eski hujjatlarni izlash'), { hist: 3 }),
      O('debate', T('Разобраться, что значил город для людей разных веков', 'Explore what the city meant to people in different centuries', 'Shahar turli asrlardagi odamlar uchun nimani anglatganini tushunish'), { philo: 3 }),
      O('translate', T('Перевести древние надписи и сравнить языки', 'Translate old inscriptions and compare languages', 'Qadimiy yozuvlarni tarjima qilib, tillarni solishtirish'), { ling: 3 }),
      O('interview', T('Снять ролик с интервью местных жителей', 'Film a video interviewing local people', 'Mahalliy aholidan intervyu olib, video tayyorlash'), { media: 3 }),
      O('class', T('Превратить проект в игру-урок для младших', 'Turn the project into a game-lesson for younger kids', 'Loyihani kichiklar uchun oʻyin-darsga aylantirish'), { edu: 3 }),
      O('talks', T('Показать, как город связывал страны на Шёлковом пути', 'Show how the city linked countries along the Silk Road', 'Shahar Ipak yoʻlida davlatlarni qanday bogʻlaganini koʻrsatish'), { ir: 3, hist: 1 }),
    ] },
    u3: { one: true, q: T('Сколько языков тебе хочется знать?', 'How many languages would you like to know?', 'Nechta tilni bilishni xohlaysiz?'), options: [
      O('one', T('Одного-двух хватит', 'One or two is enough', 'Bitta-ikkitasi yetarli'), { hist: 1, philo: 1, edu: 1, media: 1 }),
      O('three', T('Три', 'Three', 'Uchta'), { ir: 2, ling: 1 }),
      O('many', T('Четыре и больше', 'Four or more', 'Toʻrtta va undan koʻp'), { ling: 3, ir: 1 }),
    ] },
    u4: { q: T('Что тебе важнее всего в работе со словом?', 'What matters most to you in working with words?', 'Soʻz bilan ishlashda siz uchun eng muhimi nima?'), options: [
      O('memory', T('Сохранить память о прошлом', 'Keeping the memory of the past alive', 'Oʻtmish xotirasini saqlash'), { hist: 3 }),
      O('essence', T('Докопаться до сути, даже если ответа нет', 'Getting to the heart of things, even without an answer', 'Javob boʻlmasa ham, mohiyatga yetib borish'), { philo: 3 }),
      O('bridge', T('Чтобы люди понимали друг друга через границы', 'Helping people understand each other across borders', 'Odamlar chegaralar osha bir-birini tushunishi'), { ling: 3 }),
      O('voice', T('Чтобы голос был слышен тысячам', 'Having a voice that thousands hear', 'Ovozi minglab odamlarga eshitilishi'), { media: 3, creator: 1 }),
      O('spark', T('Зажечь интерес у тех, кому было скучно', 'Sparking interest in those who were bored', 'Zerikkanlarda qiziqish uygʻotish'), { edu: 3 }),
      O('country', T('Влиять на то, как страна говорит с миром', 'Shaping how the country speaks to the world', 'Mamlakat dunyo bilan qanday gaplashishiga taʼsir qilish'), { ir: 3 }),
    ] },
    u5: { one: true, q: T('Какая жизнь через 10 лет тебе ближе?', 'Which life ten years from now feels closer to you?', 'Oʻn yildan keyingi qaysi hayot sizga yaqinroq?'), options: [
      O('museum', T('Тихий институт и экспедиции на раскопки', 'A quiet institute and trips to excavations', 'Sokin institut va qazishmalarga ekspeditsiyalar'), { hist: 3 }),
      O('lecturer', T('Лекции в университете и собственные книги', 'University lectures and writing books', 'Universitetda maʼruzalar va kitoblar yozish'), { philo: 3 }),
      O('translator', T('Переводы для международных компаний из любой страны', 'Translating for international companies from anywhere', 'Istalgan davlatdan xalqaro kompaniyalar uchun tarjima'), { ling: 3 }),
      O('editor', T('Своя редакция или известный канал', 'Running a newsroom or a well-known channel', 'Tahririyat yoki mashhur kanal yuritish'), { media: 3 }),
      O('director', T('Своя школа или учебный центр', 'Running a school or a learning centre', 'Maktab yoki oʻquv markazi yuritish'), { edu: 3 }),
      O('embassy', T('Посольство и переезды каждые три года', 'Embassy work and moving every three years', 'Elchixonada ish va har uch yilda koʻchish'), { ir: 3 }),
    ] },

    // Искусство и дизайн
    a1: { q: T('Что ты создаёшь, когда никто не просит, просто потому что хочется?', 'What do you make when no one asks, just because you want to?', 'Hech kim soʻramasa ham, shunchaki xohlaganingiz uchun nima yaratasiz?'), options: [
      O('logos', T('Логотипы, обложки, стикеры', 'Logos, covers, stickers', 'Logotiplar, muqovalar, stikerlar'), { design: 3 }),
      O('paint', T('Картины и скетчи', 'Paintings and sketches', 'Rasmlar va eskizlar'), { fineart: 3 }),
      O('songs', T('Песни: играть, петь, сочинять', 'Songs: playing, singing, writing', 'Qoʻshiqlar: chalish, kuylash, bastalash'), { music: 3 }),
      O('edits', T('Короткие фильмы с сюжетом', 'Short films with a plot', 'Syujetli qisqa filmlar'), { film: 3 }),
      O('outfits', T('Образы и перешитая одежда', 'Outfits and reworked clothes', 'Obrazlar va qayta tikilgan kiyimlar'), { fashion: 3 }),
      O('blog', T('Ролики и сторис для подписчиков', 'Videos and stories for followers', 'Obunachilar uchun video va storislar'), { creator: 3 }),
      O('redesign', T('Редизайн знакомых приложений: «как было бы удобнее»', 'Redesigns of familiar apps: ‘how it could be easier’', 'Tanish ilovalar redizayni: «qanday qulayroq boʻlardi»'), { ux: 3 }),
      O('objects', T('Модели вещей: от подставки для телефона до кресла', 'Models of objects: from a phone stand to an armchair', 'Buyumlar modellari: telefon tagligidan kreslogacha'), { indesign: 3 }),
      O('beats', T('Биты, звуковые эффекты, подкасты', 'Beats, sound effects, podcasts', 'Bitlar, ovoz effektlari, podkastlar'), { sound: 3 }),
    ] },
    a2: { q: T('Школа просит помочь с праздником. Что ты берёшь на себя?', 'Your school asks for help with a celebration. What do you take on?', 'Maktab bayramga yordam soʻramoqda. Nimani zimmangizga olasiz?'), options: [
      O('poster', T('Афишу и оформление зала', 'The poster and the hall decorations', 'Afisha va zalni bezash'), { design: 3 }),
      O('mural', T('Большое панно на стене', 'A large mural on the wall', 'Devorga katta pano'), { fineart: 3 }),
      O('perform', T('Выступление на сцене', 'Performing on stage', 'Sahnada chiqish'), { music: 3 }),
      O('movie', T('Фильм о празднике', 'A film about the event', 'Bayram haqida film'), { film: 3 }),
      O('costumes', T('Костюмы для выступающих', 'Costumes for the performers', 'Chiqish qiluvchilar uchun liboslar'), { fashion: 3 }),
      O('live', T('Прямой эфир и соцсети праздника', 'The live stream and the event’s social media', 'Jonli efir va bayramning ijtimoiy tarmoqlari'), { creator: 3 }),
      O('site', T('Сайт для регистрации, понятный с первого клика', 'A sign-up site that’s clear from the first click', 'Birinchi bosishdanoq tushunarli roʻyxatdan oʻtish sayti'), { ux: 3 }),
      O('prizes', T('Придумать и сделать сувениры и призы', 'Designing and making souvenirs and prizes', 'Esdalik sovgʻalari va mukofotlarni oʻylab topib yasash'), { indesign: 3 }),
      O('sound', T('Звук: микрофоны, музыка, колонки', 'The sound: mics, music, speakers', 'Ovoz: mikrofonlar, musiqa, kolonkalar'), { sound: 3 }),
    ] },
    a3: { q: T('Что главное для тебя в творческой работе — даже если за это меньше платят?', 'What’s the main thing for you in creative work — even if it pays less?', 'Ijodiy ishda siz uchun eng asosiysi nima — hatto kamroq toʻlansa ham?'), options: [
      O('useful', T('Чтобы было и красиво, и понятно', 'That it’s both beautiful and clear', 'Ham chiroyli, ham tushunarli boʻlishi'), { design: 3 }),
      O('free', T('Полная свобода делать по-своему', 'Total freedom to do things one’s own way', 'Oʻzicha qilish uchun toʻliq erkinlik'), { fineart: 3 }),
      O('live', T('Эмоции зала вживую', 'The crowd’s emotions, live', 'Zalning jonli hissiyotlari'), { music: 3 }),
      O('story', T('Рассказать историю, которую запомнят', 'Telling a story people remember', 'Esda qoladigan hikoya aytish'), { film: 3 }),
      O('trend', T('Задавать стиль, а не повторять', 'Setting the style, not copying it', 'Uslubni takrorlash emas, yaratish'), { fashion: 3 }),
      O('audience', T('Верная аудитория, которая ждёт новое', 'A loyal audience waiting for what’s next', 'Yangisini kutib turadigan sodiq auditoriya'), { creator: 3 }),
      O('easy', T('Чтобы людям стало проще жить', 'Making people’s lives easier', 'Odamlarning hayoti osonlashishi'), { ux: 3 }),
      O('real', T('Вещь, которую можно взять в руки и пользоваться годами', 'An object people can hold and use for years', 'Qoʻlga olib, yillab foydalansa boʻladigan buyum'), { indesign: 3 }),
      O('feel', T('Звук, от которого бегут мурашки', 'Sound that gives people goosebumps', 'Badanni jimirlatadigan ovoz'), { sound: 3 }),
    ] },
    a4: { one: true, q: T('Математика и техника для тебя…', 'For you, math and tech are…', 'Siz uchun matematika va texnika…'), options: [
      O('ok_code', T('Нормально — интересно, как устроены приложения', 'Fine — it’s interesting how apps work', 'Yaxshi — ilovalar qanday tuzilgani qiziq'), { ux: 3, design: 1 }),
      O('pure_art', T('Лучше чистое творчество', 'Pure creative work is better', 'Sof ijod yaxshiroq'), { fineart: 2, music: 2 }),
      O('gear', T('Нравится техника: камеры, свет', 'Gear is fun: cameras, lighting', 'Texnika yoqadi: kamera, yorugʻlik'), { film: 3 }),
      O('audio', T('Интересно разбираться в звуке: частоты, пульты, программы', 'Sound is fascinating: frequencies, mixers, software', 'Ovozni tushunish qiziq: chastotalar, pultlar, dasturlar'), { sound: 3, music: 1 }),
      O('ok_3d', T('Нормально, если нужно для чертежей и 3D-моделей', 'Fine if it’s for drawings and 3D models', 'Chizmalar va 3D modellar uchun kerak boʻlsa, mayli'), { indesign: 3 }),
      O('little', T('Немного — посчитать размеры и бюджет', 'A little — for sizes and budgets', 'Ozgina — oʻlcham va byudjetni hisoblash uchun'), { fashion: 2, design: 1 }),
      O('stats', T('Нормально: интересно смотреть статистику просмотров', 'Fine: view stats are interesting', 'Yaxshi: koʻrishlar statistikasi qiziq'), { creator: 3 }),
    ] },
    a5: { one: true, q: T('Учиться можно только в одной студии. Какую выбираешь?', 'You can only study at one studio. Which do you choose?', 'Faqat bitta studiyada oʻqish mumkin. Qaysi birini tanlaysiz?'), options: [
      O('studio', T('Студия графического дизайна', 'A graphic design studio', 'Grafik dizayn studiyasi'), { design: 3 }),
      O('gallery', T('Мастерская художника', 'An artist’s workshop', 'Rassom ustaxonasi'), { fineart: 3 }),
      O('stage', T('Музыкальная школа и сцена', 'A music school and stage', 'Musiqa maktabi va sahna'), { music: 3 }),
      O('filmstudio', T('Киностудия', 'A film studio', 'Kinostudiya'), { film: 3 }),
      O('fashionhouse', T('Модный дом', 'A fashion house', 'Moda uyi'), { fashion: 3 }),
      O('blogschool', T('Школа блогеров', 'A blogging school', 'Blogerlar maktabi'), { creator: 3 }),
      O('product', T('Команда дизайна в IT-компании', 'A design team at a tech company', 'IT kompaniyadagi dizayn jamoasi'), { ux: 3 }),
      O('workshop', T('Мастерская, где делают мебель и гаджеты', 'A workshop that makes furniture and gadgets', 'Mebel va gadjetlar yasaladigan ustaxona'), { indesign: 3 }),
      O('recording', T('Студия звукозаписи', 'A recording studio', 'Ovoz yozish studiyasi'), { sound: 3 }),
    ] },

    // Спорт, туризм, гостеприимство, работа с людьми
    v1: { q: T('Что заряжает тебя так, что усталость не чувствуется?', 'What energises you so much you don’t feel tired?', 'Sizni charchoqni sezmaydigan darajada nima quvvatlaydi?'), options: [
      O('sport', T('Тренировка до седьмого пота', 'Training until drenched in sweat', 'Terga botguncha mashq qilish'), { sport: 3 }),
      O('travel', T('Новый город и новые люди', 'A new city and new people', 'Yangi shahar va yangi odamlar'), { tourism: 3 }),
      O('kids', T('Возиться с детьми в лагере', 'Hanging out with kids at a camp', 'Lagerda bolalar bilan ovora boʻlish'), { edu: 2, sport: 1 }),
      O('recover', T('Помогать тем, кому трудно двигаться', 'Helping people who find it hard to move', 'Harakatlanishi qiyin odamlarga yordam berish'), { nurse: 3 }),
      O('fly', T('Взлёт и вид из иллюминатора', 'Take-off and the view from the window', 'Uchish va illyuminatordan manzara'), { aviation: 3 }),
      O('host', T('Суета перед приходом гостей, когда всё должно быть идеально', 'The bustle before guests arrive, when everything must be perfect', 'Mehmonlar kelishidan oldingi ur-yugur, hammasi mukammal boʻlishi kerak'), { horeca: 3 }),
      O('cook', T('Готовить новое блюдо и пробовать специи', 'Cooking a new dish and playing with spices', 'Yangi taom tayyorlab, ziravorlarni sinash'), { culinary: 3 }),
    ] },
    v2: { q: T('На выезде с группой всё пошло не по плану: дождь, автобус сломался. Что ты делаешь?', 'On a group trip everything goes wrong: rain, the bus breaks down. What do you do?', 'Guruh bilan safarda hammasi rejadan chiqdi: yomgʻir, avtobus buzildi. Nima qilasiz?'), options: [
      O('game', T('Устроить игру, чтобы все согрелись и не скисли', 'Start a game so everyone warms up and stays upbeat', 'Hamma isinib, ruhi tushmasligi uchun oʻyin uyushtirish'), { sport: 3 }),
      O('route', T('Найти новый маршрут и интересное место рядом', 'Find a new route and something interesting nearby', 'Yangi yoʻnalish va yaqin atrofda qiziq joy topish'), { tourism: 3 }),
      O('calm', T('Успокоить младших и превратить всё в урок', 'Calm the younger ones and turn it into a lesson', 'Kichiklarni tinchlantirib, buni darsga aylantirish'), { edu: 3 }),
      O('check', T('Проверить, все ли целы и у кого что болит', 'Check everyone’s OK and who’s hurting', 'Hamma omonmi, kimning qayeri ogʻriyapti, tekshirish'), { nurse: 3 }),
      O('decide', T('Спокойно оценить риски и принять решение за всех', 'Calmly weigh the risks and make the call for everyone', 'Xavflarni xotirjam baholab, hamma uchun qaror qabul qilish'), { aviation: 3 }),
      O('cafe', T('Найти кафе, где примут всю группу', 'Find a café that can take the whole group', 'Butun guruhni qabul qiladigan kafe topish'), { horeca: 3 }),
      O('fire', T('Приготовить на костре что-то вкусное из того, что есть', 'Cook something tasty over a fire from whatever there is', 'Bor narsadan gulxanda mazali narsa pishirish'), { culinary: 3 }),
    ] },
    v3: { q: T('Что для тебя самое ценное в работе?', 'What’s most valuable to you in work?', 'Ishda siz uchun eng qadrli narsa nima?'), options: [
      O('score', T('Результат, который видно на табло', 'Results you can see on the scoreboard', 'Tabloda koʻrinadigan natija'), { sport: 3 }),
      O('places', T('Каждый день новые люди и места', 'New people and places every day', 'Har kuni yangi odamlar va joylar'), { tourism: 3 }),
      O('growth', T('Видеть, как кто-то растёт благодаря уроку', 'Seeing someone grow thanks to a lesson', 'Kimdir dars tufayli oʻsayotganini koʻrish'), { edu: 3 }),
      O('care', T('Забота: кому-то стало легче', 'Care: someone feels better', 'Gʻamxoʻrlik: kimgadir yengil boʻldi'), { nurse: 3 }),
      O('duty', T('Работа, где ошибиться нельзя, и это ценят', 'Work where mistakes aren’t an option — and that’s valued', 'Xato qilish mumkin boʻlmagan va bu qadrlanadigan ish'), { aviation: 3 }),
      O('mood', T('Атмосфера, в которую хочется возвращаться', 'An atmosphere people want to come back to', 'Qaytib kelgisi keladigan muhit'), { horeca: 3 }),
      O('taste', T('Творчество, которое можно попробовать на вкус', 'Creativity you can taste', 'Taʼmini totib koʻrsa boʻladigan ijod'), { culinary: 3 }),
    ] },
    v4: { one: true, q: T('Летняя подработка — только одна. Какую берёшь?', 'Only one summer job. Which do you take?', 'Faqat bitta yozgi ish. Qaysi birini olasiz?'), options: [
      O('coach', T('Помощник тренера в футбольной школе', 'Assistant coach at a football school', 'Futbol maktabida murabbiy yordamchisi'), { sport: 3 }),
      O('guide', T('Гид для иностранцев в Бухаре', 'A guide for foreign tourists in Bukhara', 'Buxoroda xorijliklar uchun gid'), { tourism: 3 }),
      O('tutor', T('Репетитор для младших школьников', 'A tutor for younger pupils', 'Kichik sinf oʻquvchilari uchun repetitor'), { edu: 3 }),
      O('rehab', T('Помощник в реабилитационном центре', 'A helper at a rehab centre', 'Reabilitatsiya markazida yordamchi'), { nurse: 3 }),
      O('airport', T('Стойка регистрации в аэропорту', 'The check-in desk at the airport', 'Aeroportda roʻyxatga olish peshtaxtasi'), { aviation: 3 }),
      O('hotel', T('Администратор в отеле', 'Front desk at a hotel', 'Mehmonxonada administrator'), { horeca: 3 }),
      O('kitchen', T('Помощник повара в ресторане', 'Kitchen assistant at a restaurant', 'Restoranda oshpaz yordamchisi'), { culinary: 3 }),
    ] },
    v5: { q: T('Какой момент в работе ты запомнишь надолго?', 'Which work moment would you remember for a long time?', 'Ishdagi qaysi lahzani uzoq eslab qolasiz?'), options: [
      O('won', T('Команда победила, выполнив план до мелочей', 'The team won by following the plan to the letter', 'Jamoa rejani mayda-chuydasigacha bajarib, gʻalaba qozondi'), { sport: 3 }),
      O('reviews', T('Туристы написали: «Лучшая поездка в жизни»', 'Tourists wrote: ‘The best trip of our lives’', 'Sayyohlar «Hayotimizdagi eng yaxshi safar» deb yozishdi'), { tourism: 3 }),
      O('understood', T('Ученик, у которого не получалось, решил задачу без помощи', 'A struggling student solved the problem without help', 'Qiynalayotgan oʻquvchi masalani yordamsiz yechdi'), { edu: 3 }),
      O('walked', T('Человек снова пошёл после травмы', 'Someone walked again after an injury', 'Inson jarohatdan keyin yana yurib ketdi'), { nurse: 3 }),
      O('landed', T('Мягкая посадка в шторм', 'A smooth landing in a storm', 'Boʻronda yumshoq qoʻnish'), { aviation: 3 }),
      O('booked', T('Гости снова забронировали на следующий год', 'Guests booked again for next year', 'Mehmonlar keyingi yilga yana bron qilishdi'), { horeca: 3 }),
      O('chef', T('Шеф попробовал блюдо и молча кивнул', 'The head chef tasted the dish and silently nodded', 'Bosh oshpaz taomni totib, indamay bosh irgʻadi'), { culinary: 3 }),
    ] },
  };

  // Группы для правила '@lead': после широких вопросов идём в группу с самым сильным направлением
  const GROUPS = {
    it:     { t: T('IT и данные', 'IT and data', 'IT va maʼlumotlar'), fields: ['it', 'data', 'cyber', 'gamedev', 'ux', 'telecom'], nodes: ['it1', 'it2', 'it3', 'it4', 'it5'] },
    eng:    { t: T('Техника и энергия', 'Machines and energy', 'Texnika va energiya'), fields: ['eng', 'elec', 'energy', 'aero', 'auto', 'biomed'], nodes: ['e1', 'e2', 'e3', 'e4', 'e5'] },
    build:  { t: T('Стройка, города и производство', 'Construction, cities and industry', 'Qurilish, shaharlar va ishlab chiqarish'), fields: ['arch', 'civil', 'urban', 'petro', 'chemeng', 'materials', 'food'], nodes: ['c1', 'c2', 'c3', 'c4', 'c5'] },
    sci:    { t: T('Наука', 'Science', 'Fan'), fields: ['math', 'phys', 'bio', 'eco', 'data', 'neuro', 'bioinf'], nodes: ['s1', 's2', 's3', 's4', 's5'] },
    health: { t: T('Медицина и здоровье', 'Medicine and health', 'Tibbiyot va sogʻliq'), fields: ['med', 'dent', 'pharm', 'nurse', 'vet', 'psy', 'pubhealth'], nodes: ['h1', 'h2', 'h3', 'h4', 'h5'] },
    nature: { t: T('Природа', 'Nature', 'Tabiat'), fields: ['agro', 'vet', 'eco', 'food', 'bio'], nodes: ['n1', 'n2', 'n3', 'n4', 'n5'] },
    biz:    { t: T('Бизнес и право', 'Business and law', 'Biznes va huquq'), fields: ['biz', 'fin', 'acc', 'marketing', 'logist', 'law', 'sales', 'hr', 'pm'], nodes: ['z1', 'z2', 'z3', 'z4', 'z5'] },
    money:  { t: T('Деньги и инвестиции', 'Money and investment', 'Pul va investitsiyalar'), fields: ['fin', 'acc', 'trade', 'fintech', 'realestate', 'actuary'], nodes: ['m1', 'm2', 'm3', 'm4', 'm5'] },
    own:    { t: T('Своё дело', 'Your own business', 'Oʻz biznesingiz'), fields: ['startup', 'realestate', 'civil', 'ecommerce', 'horeca', 'intlbiz', 'agribiz'], nodes: ['w1', 'w2', 'w3', 'w4', 'w5'] },
    soc:    { t: T('Общество, право и помощь людям', 'Society, law and helping people', 'Jamiyat, huquq va odamlarga yordam'), fields: ['psy', 'soc', 'ir', 'pubadm', 'law', 'media', 'edu', 'socwork', 'forensic'], nodes: ['o1', 'o2', 'o3', 'o4', 'o5'] },
    hum:    { t: T('Языки и гуманитарные науки', 'Languages and humanities', 'Tillar va gumanitar fanlar'), fields: ['hist', 'philo', 'ling', 'media', 'edu', 'ir'], nodes: ['u1', 'u2', 'u3', 'u4', 'u5'] },
    arts:   { t: T('Искусство и дизайн', 'Art and design', 'Sanʼat va dizayn'), fields: ['design', 'fineart', 'music', 'film', 'fashion', 'creator', 'ux', 'indesign', 'sound'], nodes: ['a1', 'a2', 'a3', 'a4', 'a5'] },
    active: { t: T('Спорт, туризм и гостеприимство', 'Sport, tourism and hospitality', 'Sport, turizm va mehmondoʻstlik'), fields: ['sport', 'tourism', 'edu', 'nurse', 'aviation', 'horeca', 'culinary'], nodes: ['v1', 'v2', 'v3', 'v4', 'v5'] },
  };
  for (const g of Object.values(GROUPS)) g.nodes.forEach((id, i) => { NODES[id].next = g.nodes[i + 1] || '@final'; });

  // ---------- 3. Финал: 1 вопрос между лидерами ----------
  // «Рабочий день» по каждому направлению — из этих фраз собираются вопросы-дуэли
  const DAY = {
    it: T('Пишешь код нового приложения с командой', 'Writing code for a new app with your team', 'Jamoa bilan yangi ilova kodini yozasiz'),
    data: T('Учишь модель ИИ предсказывать спрос', 'Training an AI model to predict demand', 'Sunʼiy intellekt modelini talabni bashorat qilishga oʻrgatasiz'),
    cyber: T('Ищешь дыру в защите банка раньше хакеров', 'Finding a hole in a bank’s security before hackers do', 'Xakerlardan oldin bank himoyasidagi teshikni topasiz'),
    gamedev: T('Собираешь новый уровень своей игры', 'Building a new level of your game', 'Oʻyiningizning yangi bosqichini yaratasiz'),
    eng: T('Собираешь и испытываешь робота', 'Assembling and testing a robot', 'Robotni yigʻib, sinovdan oʻtkazasiz'),
    elec: T('Паяешь плату для нового гаджета', 'Soldering a circuit board for a new gadget', 'Yangi gadjet uchun plata kavsharlaysiz'),
    energy: T('Запускаешь солнечную электростанцию', 'Launching a solar power plant', 'Quyosh elektr stansiyasini ishga tushirasiz'),
    petro: T('Ищешь газ на месторождении в пустыне', 'Searching for gas at a desert field', 'Choʻldagi konda gaz qidirasiz'),
    aero: T('Проверяешь двигатель самолёта перед полётом', 'Checking a plane’s engine before a flight', 'Parvoz oldidan samolyot dvigatelini tekshirasiz'),
    food: T('Придумываешь новый продукт на пищевом заводе', 'Creating a new product at a food factory', 'Oziq-ovqat zavodida yangi mahsulot ishlab chiqasiz'),
    arch: T('Рисуешь проект нового здания', 'Designing a new building', 'Yangi bino loyihasini chizasiz'),
    math: T('Решаешь задачу, которую ещё никто не решил', 'Solving a problem no one has solved yet', 'Hali hech kim yecha olmagan masalani yechasiz'),
    phys: T('Ставишь опыт в лаборатории физики', 'Running an experiment in a physics lab', 'Fizika laboratoriyasida tajriba oʻtkazasiz'),
    bio: T('Изучаешь клетки и ДНК под микроскопом', 'Studying cells and DNA under a microscope', 'Mikroskop ostida hujayra va DNKni oʻrganasiz'),
    eco: T('Берёшь пробы воды на Арале', 'Taking water samples at the Aral Sea', 'Orolda suv namunalarini olasiz'),
    med: T('Ставишь диагноз и лечишь пациента', 'Diagnosing and treating a patient', 'Bemorga tashxis qoʻyib, davolaysiz'),
    dent: T('Возвращаешь человеку здоровую улыбку', 'Giving someone back a healthy smile', 'Insonga sogʻlom tabassumini qaytarasiz'),
    pharm: T('Создаёшь и проверяешь новое лекарство', 'Creating and testing a new medicine', 'Yangi dori yaratib, sinab koʻrasiz'),
    nurse: T('Помогаешь человеку снова ходить после травмы', 'Helping someone walk again after an injury', 'Jarohatdan keyin insonga yana yurishga yordam berasiz'),
    agro: T('Выращиваешь урожай с дронами и датчиками', 'Growing crops with drones and sensors', 'Dron va datchiklar yordamida hosil yetishtirasiz'),
    vet: T('Лечишь собак, кошек и лошадей', 'Treating dogs, cats and horses', 'Itlar, mushuklar va otlarni davolaysiz'),
    biz: T('Запускаешь свой стартап и ведёшь команду', 'Launching your startup and leading a team', 'Oʻz startapingizni ochib, jamoani boshqarasiz'),
    fin: T('Решаешь, куда вложить миллион долларов', 'Deciding where to invest a million dollars', 'Million dollarni qayerga sarmoya qilishni hal qilasiz'),
    acc: T('Проверяешь отчёт компании до последней цифры', 'Checking a company report down to the last digit', 'Kompaniya hisobotini oxirgi raqamigacha tekshirasiz'),
    marketing: T('Придумываешь рекламу, о которой все говорят', 'Creating an ad everyone talks about', 'Hamma gapiradigan reklama oʻylab topasiz'),
    logist: T('Ведёшь груз из Китая в Ташкент без задержек', 'Moving cargo from China to Tashkent with no delays', 'Yukni Xitoydan Toshkentga kechikishsiz olib kelasiz'),
    law: T('Защищаешь клиента в суде', 'Defending a client in court', 'Sudda mijozni himoya qilasiz'),
    psy: T('Помогаешь человеку пережить трудный период', 'Helping someone get through a hard time', 'Insonga qiyin davrni yengishga yordam berasiz'),
    soc: T('Проводишь опрос и узнаёшь, что волнует молодёжь', 'Running a survey to learn what young people care about', 'Soʻrovnoma oʻtkazib, yoshlarni nima qiziqtirishini bilasiz'),
    ir: T('Ведёшь переговоры с делегацией другой страны', 'Negotiating with a delegation from another country', 'Boshqa davlat delegatsiyasi bilan muzokara olib borasiz'),
    media: T('Готовишь репортаж для миллиона зрителей', 'Making a report for a million viewers', 'Million tomoshabin uchun reportaj tayyorlaysiz'),
    pubadm: T('Готовишь проект, который улучшит жизнь в городе', 'Preparing a project to improve life in your city', 'Shahardagi hayotni yaxshilaydigan loyiha tayyorlaysiz'),
    design: T('Рисуешь дизайн приложения в Figma', 'Designing an app in Figma', 'Figmada ilova dizaynini chizasiz'),
    fineart: T('Пишешь картину для своей выставки', 'Painting a picture for your exhibition', 'Koʻrgazmangiz uchun rasm chizasiz'),
    music: T('Репетируешь перед концертом', 'Rehearsing before a concert', 'Konsert oldidan mashq qilasiz'),
    film: T('Снимаешь и монтируешь фильм', 'Shooting and editing a film', 'Film suratga olib, montaj qilasiz'),
    fashion: T('Шьёшь коллекцию для показа', 'Sewing a collection for a fashion show', 'Moda namoyishi uchun kolleksiya tikasiz'),
    hist: T('Раскапываешь древний город у Самарканда', 'Excavating an ancient city near Samarkand', 'Samarqand yaqinidagi qadimiy shaharni qazib oʻrganasiz'),
    philo: T('Споришь о том, что такое справедливость', 'Debating what justice really is', 'Adolat nima ekanligi haqida bahslashasiz'),
    ling: T('Переводишь книгу или переговоры', 'Translating a book or a negotiation', 'Kitob yoki muzokarani tarjima qilasiz'),
    edu: T('Ведёшь урок, после которого всё понятно', 'Teaching a lesson that makes everything clear', 'Hamma narsa tushunarli boʻladigan dars oʻtasiz'),
    tourism: T('Принимаешь туристов в своём отеле в Бухаре', 'Welcoming tourists to your hotel in Bukhara', 'Buxorodagi mehmonxonangizda sayyohlarni kutib olasiz'),
    sport: T('Готовишь команду к чемпионату', 'Preparing a team for a championship', 'Jamoani chempionatga tayyorlaysiz'),
    startup: T('Показываешь инвесторам своё приложение и просишь деньги на запуск', 'Pitching your app to investors and asking for launch money', 'Investorlarga ilovangizni koʻrsatib, ishga tushirish uchun pul soʻraysiz'),
    realestate: T('Показываешь квартиру покупателю и закрываешь сделку', 'Showing a flat to a buyer and closing the deal', 'Xaridorga kvartirani koʻrsatib, bitimni yopasiz'),
    civil: T('Ведёшь стройку жилого дома: бригада, сроки, качество', 'Running the construction of a housing block: crew, deadlines, quality', 'Turar-joy binosi qurilishini boshqarasiz: brigada, muddatlar, sifat'),
    trade: T('Следишь за графиками и делаешь сделку на бирже', 'Watching charts and making a trade on the exchange', 'Grafiklarni kuzatib, birjada bitim tuzasiz'),
    ecommerce: T('Запускаешь новый товар в своём онлайн-магазине', 'Launching a new product in your online shop', 'Onlayn doʻkoningizda yangi tovarni sotuvga chiqarasiz'),
    horeca: T('Открываешь новое меню в своём ресторане', 'Launching a new menu at your restaurant', 'Restoraningizda yangi menyuni taqdim etasiz'),
    fintech: T('Добавляешь новую функцию в платёжное приложение', 'Adding a new feature to a payments app', 'Toʻlov ilovasiga yangi funksiya qoʻshasiz'),
    hr: T('Проводишь собеседование и находишь человека в команду', 'Interviewing and finding the right person for the team', 'Suhbat oʻtkazib, jamoaga kerakli odamni topasiz'),
    sales: T('Договариваешься с крупным клиентом о большой покупке', 'Negotiating a big purchase with a major client', 'Yirik mijoz bilan katta xarid boʻyicha kelishasiz'),
    intlbiz: T('Подписываешь контракт с партнёром из другой страны', 'Signing a contract with a partner from another country', 'Boshqa davlatdagi hamkor bilan shartnoma imzolaysiz'),
    agribiz: T('Продаёшь урожай своей фермы за границу', 'Selling your farm’s harvest abroad', 'Fermangiz hosilini chet elga sotasiz'),
    creator: T('Снимаешь ролик для своего канала с сотнями тысяч подписчиков', 'Filming a video for your channel with hundreds of thousands of followers', 'Yuz minglab obunachisi bor kanalingiz uchun video olasiz'),
    pm: T('Ведёшь проект и следишь, чтобы команда успела к сроку', 'Leading a project and making sure the team meets the deadline', 'Loyihani boshqarib, jamoa muddatga ulgurishini kuzatasiz'),
    aviation: T('Ведёшь самолёт из Ташкента в Стамбул', 'Flying a plane from Tashkent to Istanbul', 'Samolyotni Toshkentdan Istanbulga uchirasiz'),
    ux: T('Смотришь, как люди пользуются приложением, и переделываешь экран, где они путаются', 'Watching people use an app and redesigning the screen where they get lost', 'Odamlar ilovadan qanday foydalanishini kuzatib, chalkashadigan ekranni qayta chizasiz'),
    indesign: T('Рисуешь и печатаешь на 3D-принтере новую модель наушников', 'Sketching and 3D-printing a new headphone design', 'Yangi quloqchin modelini chizib, 3D printerda chop etasiz'),
    neuro: T('Изучаешь на томографе, как мозг запоминает новые слова', 'Using a brain scanner to study how the brain remembers new words', 'Tomografda miya yangi soʻzlarni qanday eslab qolishini oʻrganasiz'),
    bioinf: T('Пишешь программу, которая ищет в ДНК ген болезни', 'Writing a program that searches DNA for a disease gene', 'DNKdan kasallik genini izlaydigan dastur yozasiz'),
    biomed: T('Настраиваешь бионический протез руки для пациента', 'Fitting a bionic prosthetic hand for a patient', 'Bemor uchun bionik qoʻl protezini sozlaysiz'),
    pubhealth: T('По данным больниц находишь, откуда пошла вспышка, и останавливаешь её', 'Using hospital data to trace an outbreak and stop it', 'Kasalxona maʼlumotlari orqali kasallik qayerdan tarqalganini topib, uni toʻxtatasiz'),
    chemeng: T('Запускаешь установку, которая делает удобрения из природного газа', 'Starting up a unit that makes fertiliser from natural gas', 'Tabiiy gazdan oʻgʻit ishlab chiqaradigan qurilmani ishga tushirasiz'),
    materials: T('Испытываешь новый сплав — лёгкий, но прочный, как сталь', 'Testing a new alloy that’s light yet as strong as steel', 'Yengil, lekin poʻlatdek mustahkam yangi qotishmani sinovdan oʻtkazasiz'),
    auto: T('Испытываешь на треке новый электромобиль', 'Testing a new electric car on the track', 'Trekda yangi elektromobilni sinovdan oʻtkazasiz'),
    telecom: T('Запускаешь вышку 5G, чтобы связь появилась в горном районе', 'Launching a 5G tower to bring signal to a mountain area', 'Togʻli hududda aloqa paydo boʻlishi uchun 5G minorasini ishga tushirasiz'),
    urban: T('Рисуешь новую схему автобусов, чтобы в городе стало меньше пробок', 'Drawing a new bus network to cut the city’s traffic jams', 'Shahardagi tirbandliklar kamayishi uchun avtobuslarning yangi sxemasini chizasiz'),
    socwork: T('Помогаешь семье в беде получить жильё и поддержку', 'Helping a family in crisis get housing and support', 'Qiyin ahvoldagi oilaga uy-joy va yordam olishga koʻmaklashasiz'),
    forensic: T('Исследуешь улики в лаборатории и находишь след, который раскрывает дело', 'Examining evidence in a lab and finding the trace that cracks the case', 'Laboratoriyada ashyoviy dalillarni tekshirib, ishni ochadigan izni topasiz'),
    actuary: T('Считаешь, сколько должна стоить страховка, чтобы компания не прогорела', 'Calculating what insurance should cost so the company doesn’t go bust', 'Kompaniya kasodga uchramasligi uchun sugʻurta qancha turishi kerakligini hisoblaysiz'),
    culinary: T('Придумываешь новое блюдо для меню и ведёшь кухню в час пик', 'Creating a new dish for the menu and running the kitchen at rush hour', 'Menyu uchun yangi taom oʻylab topib, eng qizgʻin paytda oshxonani boshqarasiz'),
    sound: T('Сводишь звук для фильма в студии', 'Mixing the sound for a film in a studio', 'Studiyada film uchun ovozni miks qilasiz'),
  };
  // Дуэли: какой набор направлений различает вопрос. Выбирается та, что покрывает больше всего из топ-3 (минимум 2).
  const DUELS = {
    d_it: ['it', 'data', 'cyber', 'gamedev', 'ux', 'telecom'],
    d_eng: ['eng', 'elec', 'energy', 'aero', 'auto', 'biomed'],
    d_build: ['arch', 'civil', 'urban', 'petro', 'chemeng', 'materials', 'food'],
    d_sci: ['math', 'phys', 'bio', 'eco', 'data', 'neuro', 'bioinf'],
    d_med: ['med', 'dent', 'pharm', 'nurse', 'vet', 'psy', 'pubhealth'],
    d_nat: ['agro', 'vet', 'eco', 'food', 'bio', 'agribiz'],
    d_biz: ['biz', 'fin', 'acc', 'marketing', 'logist', 'law', 'sales', 'hr', 'pm'],
    d_money: ['fin', 'acc', 'trade', 'fintech', 'realestate', 'actuary'],
    d_own: ['startup', 'realestate', 'civil', 'ecommerce', 'horeca', 'intlbiz', 'agribiz'],
    d_soc: ['psy', 'soc', 'ir', 'pubadm', 'law', 'media', 'edu', 'socwork', 'forensic'],
    d_hum: ['hist', 'philo', 'ling', 'media', 'edu', 'ir'],
    d_art: ['design', 'fineart', 'music', 'film', 'fashion', 'creator', 'ux', 'indesign', 'sound'],
    d_act: ['sport', 'tourism', 'edu', 'nurse', 'aviation', 'horeca', 'culinary'],
    d_x_trade: ['intlbiz', 'logist', 'ecommerce', 'marketing', 'sales'],
    d_x_web: ['it', 'fintech', 'startup', 'ecommerce', 'creator'],
    d_x_sky: ['aviation', 'aero', 'tourism', 'eng'],
    d_x_create: ['it', 'design', 'gamedev', 'marketing', 'film', 'ux'],
    d_x_life: ['med', 'bio', 'pharm', 'psy', 'vet', 'neuro'],
    d_x_numbers: ['fin', 'data', 'math', 'acc', 'phys', 'actuary'],
    d_x_power: ['law', 'ir', 'pubadm', 'biz', 'soc'],
    d_x_lab: ['forensic', 'chemeng', 'pharm', 'bio', 'materials', 'bioinf'],
    d_x_city: ['urban', 'arch', 'civil', 'pubadm', 'realestate'],
    d_x_kitchen: ['culinary', 'horeca', 'food', 'tourism'],
    d_x_sound: ['sound', 'music', 'film', 'gamedev', 'creator'],
    d_x_product: ['ux', 'indesign', 'design', 'eng', 'arch'],
    d_x_care: ['socwork', 'psy', 'nurse', 'edu', 'pubhealth'],
    d_x_machine: ['auto', 'eng', 'elec', 'energy', 'biomed', 'telecom', 'materials'],
  };
  for (const [id, fs] of Object.entries(DUELS)) {
    NODES[id] = { duel: fs, next: 'd_pick',
      q: T('Какой рабочий день тебе нравится больше?', 'Which workday do you like more?', 'Qaysi ish kuni sizga koʻproq yoqadi?'),
      hint: T('Почти готово: выбираем между твоими лидерами', 'Almost done: choosing between your top matches', 'Oz qoldi: yetakchi yoʻnalishlaringiz orasidan tanlaymiz'),
      options: fs.map(f => O(f, DAY[f], { [f]: 3 })) };
  }
  // Последний вопрос-уточнение: варианты = топ-3 направления на этот момент (названия из FIELDS)
  NODES.d_pick = { dynamic: 'top3', next: 'q_eng',
    q: T('Какое из этих направлений больше всего похоже на тебя?', 'Which of these fields sounds most like you?', 'Bu yoʻnalishlardan qaysi biri sizga koʻproq mos?'),
    hint: T('Это последний вопрос про направление', 'This is the last question about your field', 'Bu yoʻnalish haqidagi oxirgi savol'),
    options: [], extra: O('all', T('Не могу выбрать — все интересны', 'Can’t choose — they all sound good', 'Tanlay olmayman — hammasi qiziq'), {}) };

  // ---------- 4. Для подбора вузов (на направление не влияют) ----------
  NODES.q_eng = { save: 'eng', next: 'q_budget',
    q: T('Какой у тебя сейчас уровень английского?', 'What’s your English level right now?', 'Hozir ingliz tilingiz qaysi darajada?'),
    hint: T('Нужно для подбора вузов, на направление не влияет', 'Used to match universities, doesn’t affect your field', 'Oliygohlarni tanlash uchun kerak, yoʻnalishga taʼsir qilmaydi'),
    options: [ // v = p_eng из data.js
      O('a', T('Начальный (A1–A2)', 'Beginner (A1–A2)', 'Boshlangʻich (A1–A2)'), {}),
      O('b1', T('Средний (B1)', 'Intermediate (B1)', 'Oʻrta (B1)'), {}),
      O('b2', T('Выше среднего (B2)', 'Upper-intermediate (B2)', 'Oʻrtadan yuqori (B2)'), {}),
      O('c1', T('Продвинутый (C1+)', 'Advanced (C1+)', 'Yuqori (C1+)'), {}),
      O('ielts', T('Есть сертификат IELTS 6.5+', 'I have IELTS 6.5+', 'IELTS 6.5+ sertifikatim bor'), {}),
    ] };
  NODES.q_budget = { save: 'budget', next: 'q_lang',
    q: T('Сколько семья готова тратить на учёбу в год?', 'How much can your family spend on study per year?', 'Oilangiz oʻqish uchun yiliga qancha sarflashga tayyor?'),
    hint: T('Примерно. Гранты тоже подберём', 'Roughly. We’ll find grants too', 'Taxminan. Grantlarni ham topamiz'),
    options: [ // v = u_budget из data.js
      O('grant', T('Только грант / бесплатно', 'Grant / free only', 'Faqat grant / bepul'), {}),
      O('low', T('До $3 000', 'Up to $3,000', '$3 000 gacha'), {}),
      O('mid', T('$3 000 – $10 000', '$3,000 – $10,000', '$3 000 – $10 000'), {}),
      O('high', T('$10 000 – $30 000', '$10,000 – $30,000', '$10 000 – $30 000'), {}),
      O('top', T('Больше $30 000', 'Over $30,000', '$30 000 dan koʻp'), {}),
    ] };
  NODES.q_lang = { save: 'studyLangs', type: 'multi', next: '@end',
    q: T('На каких языках тебе удобно учиться?', 'Which languages are you comfortable studying in?', 'Qaysi tillarda oʻqish sizga qulay?'),
    hint: T('Можно несколько', 'Pick several', 'Bir nechtasini tanlash mumkin'),
    options: [
      O('en', T('Английский', 'English', 'Ingliz tili'), {}),
      O('ru', T('Русский', 'Russian', 'Rus tili'), {}),
      O('uz', T('Узбекский', 'Uzbek', 'Oʻzbek tili'), {}),
      O('ko', T('Корейский', 'Korean', 'Koreys tili'), {}),
      O('tr', T('Турецкий', 'Turkish', 'Turk tili'), {}),
      O('de', T('Немецкий', 'German', 'Nemis tili'), {}),
      O('zh', T('Китайский', 'Chinese', 'Xitoy tili'), {}),
    ] };

  // Вопросы про интересы — несколько ответов (до MULTI_MAX). Один выбором остаются: дуэли, d_pick, вопросы для вузов (save)
  // и вопросы с взаимоисключающими вариантами (one: true — шкалы, «что делаешь первым», «можно выбрать только одно»).
  // Вес вопроса делится между выбранными вариантами (2 ответа — по 1/2 веса), поэтому несколько ответов не перевешивают остальные вопросы.
  // Переход: next первого выбранного варианта, у которого он есть (поэтому порядок выбора важен).
  const MULTI_MAX = 3;
  for (const [id, n] of Object.entries(NODES)) {
    n.id = id;
    if (!n.type && !n.duel && !n.dynamic && !n.save && !n.one) { n.type = 'multi'; n.max = MULTI_MAX; }
    n.type = n.type || 'single';
  }

  // ---------- Функции (чистые, без DOM) ----------
  // FIELDS из data.js — глобальная const (в браузере не лежит в window), поэтому берём её напрямую
  const allFields = () => (typeof FIELDS !== 'undefined' ? FIELDS : root.FIELDS) || {};
  const fieldIds = () => Object.keys(allFields());
  const SKIP = '@skip'; // v пропущенного вопроса («Не знаю, пропустить»): без весов, только для перехода
  const isSkip = a => !!a && a.v === SKIP;
  const vals = a => (isSkip(a) ? [] : Array.isArray(a.v) ? a.v : [a.v]);

  // Веса выбранного варианта (для d_pick — +4 выбранному направлению)
  function weightsOf(node, v) {
    if (!node || v === SKIP) return {};
    if (node.dynamic) return v !== 'all' && fieldIds().includes(v) ? { [v]: 4 } : {};
    const o = node.options.find(o => o.v === v);
    return (o && o.w) || {};
  }

  // Доля веса одного варианта: у вопроса с выбором до max вес делится между выбранными, иначе 1
  const share = (node, a) => (node && node.max ? 1 / Math.max(1, vals(a).length) : 1);

  // Сырые баллы по всем направлениям
  function scores(answers) {
    const s = Object.fromEntries(fieldIds().map(k => [k, 0]));
    for (const a of answers || []) {
      const node = NODES[a.id], k = share(node, a);
      for (const v of vals(a)) for (const [f, w] of Object.entries(weightsOf(node, v))) if (f in s) s[f] += w * k;
    }
    return s;
  }
  // Сортировка: по баллам, при равенстве — по порядку FIELDS (стабильно)
  const ranked = s => { const order = fieldIds(); return Object.keys(s).sort((a, b) => s[b] - s[a] || order.indexOf(a) - order.indexOf(b)); };

  function resolve(next, answers) {
    if (!next || next === '@end') return null;
    if (next === '@resume') {
      // продолжаем так, как продолжили бы после последнего пропущенного вопроса
      const list = answers || [];
      let sk = null;
      for (let i = list.length - 1; i >= 0; i--) if (isSkip(list[i])) { sk = list[i]; break; }
      const n = sk && NODES[sk.id];
      return resolve((n && n.next) || '@lead', answers);
    }
    if (next === '@lead') {
      const s = scores(answers);
      // сила группы = лучшее направление, при равенстве — сумма трёх лучших направлений группы
      let best = null, bestV = -1;
      for (const [k, g] of Object.entries(GROUPS)) {
        const fs = g.fields.map(f => s[f] || 0).sort((a, b) => b - a);
        const v = fs[0] * 1000 + fs[0] + (fs[1] || 0) + (fs[2] || 0);
        if (v > bestV) { best = k; bestV = v; }
      }
      return GROUPS[best].nodes[0];
    }
    if (next === '@final') {
      const top = ranked(scores(answers)).slice(0, 3);
      const asked = new Set((answers || []).map(a => a.id));
      let best = null, bestHit = 1;
      for (const [id, fs] of Object.entries(DUELS)) {
        if (asked.has(id)) continue;
        const hit = top.filter(f => fs.includes(f)).length;
        if (hit > bestHit || (hit === bestHit && best && fs.length < DUELS[best].length)) { best = id; bestHit = hit; }
      }
      return best || 'd_pick';
    }
    return next;
  }

  // Узел, готовый к показу. Для d_pick варианты собираются из текущего топ-3.
  function materialize(id, answers) {
    const n = NODES[id];
    if (!n || !n.dynamic) return n || null;
    const top = ranked(scores(answers)).slice(0, 3);
    const F = allFields();
    // «Не могу выбрать» (n.extra) в options не кладём: test.js, parent.js и pair.js добавляют extra сами — иначе вариант двоится
    return { ...n, options: top.map(f => O(f, F[f] ? F[f].name : T(f, f, f), { [f]: 4 })) };
  }

  // Следующий вопрос. answers — массив [{ id, v }] по порядку (v — строка, у multi — массив строк).
  // Возвращает узел { id, type, q, hint?, options[], ... } или null, если тест закончен.
  function nextQuestion(answers) {
    answers = answers || [];
    if (!answers.length) return materialize('start', answers);
    const last = answers[answers.length - 1];
    const node = NODES[last.id];
    if (!node) return null;
    if (isSkip(last)) return node.skip ? materialize(node.skip, answers) : materialize(resolve(node.next || '@lead', answers), answers);
    // ветка — по первому выбранному варианту, у которого есть свой next
    const opt = node.dynamic ? null : vals(last).map(v => node.options.find(o => o.v === v)).find(o => o && o.next) || null;
    const id = resolve((opt && opt.next) || node.next, answers);
    return id ? materialize(id, answers) : null;
  }

  // Итог в формате, совместимом с summary теста «Университет» (test.js buildSummary/scoreFields)
  function result(answers) {
    answers = answers || [];
    const real = answers.filter(a => !isSkip(a)); // пропущенные вопросы в итог не идут
    const s = scores(real);
    const max = Math.max(1, ...Object.values(s));
    const fields = ranked(s).map(id => ({ id, pct: Math.max(8, Math.round((s[id] / (max * 1.04)) * 100)) }));
    const saved = {};
    for (const a of real) { const n = NODES[a.id]; if (n && n.save) saved[n.save] = a.v; }
    const subj = real.find(a => a.id === 'q_subject');
    return {
      top: fields.slice(0, 3), // [главное, запасное, запасное]
      fields,                  // все направления из FIELDS по убыванию
      eng: saved.eng, budget: saved.budget, studyLangs: [].concat(saved.studyLangs || []),
      subjects: subj ? [].concat(subj.v) : [], langs: [], regions: [],
      answers: Object.fromEntries(real.map(a => [a.id, a.v])),
      path: answers.map(a => a.id), // все показанные вопросы, включая пропущенные
    };
  }

  // Какие ответы сильнее всего подняли направление — для блока «Почему тебе подходит». Возвращает [{ t: {ru,en,uz}, w }]
  function why(fid, answers) {
    const items = [];
    for (const a of answers || []) {
      if (isSkip(a)) continue;
      const n = materialize(a.id, answers.slice(0, answers.indexOf(a)));
      if (!n || n.dynamic || n.duel) continue;
      const k = share(n, a);
      for (const v of vals(a)) {
        const o = n.options.find(o => o.v === v);
        if (o && o.w && o.w[fid] > 0) items.push({ t: o.t, w: Math.round(o.w[fid] * k * 10) / 10 });
      }
    }
    return items.sort((x, y) => y.w - x.w).slice(0, 5);
  }

  const API = { NODES, GROUPS, DUELS, DAY, SKIP, START: 'start', MAX_LEN: 18, nextQuestion, result, scores, why };
  root.ADAPTIVE = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);

/* ======================== ФОРМАТ ДЛЯ FRONTEND ========================
Подключение: <script src="/js/adaptive-tree.js"></script> ПОСЛЕ data.js (нужен FIELDS). Всё лежит в window.ADAPTIVE.

Узел (вопрос): { id, type: 'single' | 'multi', q: {ru,en,uz}, hint?: {ru,en,uz}, options: [{ v, t: {ru,en,uz}, w: {fieldId: число}, next? }], next,
                 skippable?: true, skip?: '<id замещающего вопроса>' }
  - Тексты — объекты {ru, en, uz}: показывать через tx() из common.js (он берёт .uz напрямую).
  - next у варианта важнее next у узла. Значения next: id узла | '@lead' (группа с самым сильным направлением)
    | '@final' (дуэль между лидерами или d_pick) | '@resume' (продолжить как после последнего пропущенного вопроса) | '@end' (конец).
  - skippable: true → показать кнопку «Не знаю, пропустить». Нажатие: answers.push({ id: node.id, v: ADAPTIVE.SKIP }) (SKIP = '@skip'),
    затем как обычно nextQuestion(answers) → вернёт замещающий вопрос node.skip (sk_start / sk_habit / sk_ability / sk_style).
    Ответы '@skip' не дают весов, не попадают в result().answers/subjects; в result().path остаются.
  - type 'multi' — v массив строк. У вопросов про интересы (все, кроме дуэлей, d_pick, q_eng, q_budget и вопросов с one: true) max = 3: вес делится
    между выбранными, ветка — по первому выбранному варианту с next. У q_lang (языки обучения) max нет — сколько угодно, без весов.
    Старые сохранённые ответы со строкой вместо массива читаются так же.
  - d_pick строится на лету: options = топ-3 направления (t = FIELDS[id].name); «Не могу выбрать» (v 'all') лежит отдельно в extra — страницы дописывают его сами.

Как пройти:
  const answers = [];                          // [{ id, v }] по порядку
  let node = ADAPTIVE.nextQuestion(answers);   // первый вопрос ('start')
  // показать node; пользователь выбрал v →
  answers.push({ id: node.id, v });
  node = ADAPTIVE.nextQuestion(answers);       // следующий; null = тест закончен
  // «Назад»: answers.pop(); node = ADAPTIVE.nextQuestion(answers) (для первого — answers пуст → 'start').
  // Прогресс: ADAPTIVE.MAX_LEN = 18 (реально путь 13–15 вопросов; пропуск заменяет вопрос замещающим).

Итог: ADAPTIVE.result(answers) →
  { top: [{id, pct}, {id, pct}, {id, pct}],   // главное направление + 2 запасных, pct как в test.js scoreFields
    fields: [{id, pct}, ...],                 // все направления из FIELDS по убыванию (то же, что summary.fields у теста «Университет»)
    eng: 'a'|'b1'|'b2'|'c1'|'ielts',          // = значения p_eng
    budget: 'grant'|'low'|'mid'|'high'|'top', // = значения u_budget
    studyLangs: ['en','ru','uz','ko','tr','de','zh'],  // языки, на которых готов учиться (не путать с langs = «какие знаю»)
    subjects: ['math'|...],                   // любимый предмет, значения = p_subjects
    langs: [], regions: [],                   // страны выбирает клиент позже, на шаге подбора вузов
    answers: { nodeId: v }, path: [nodeId, ...] }
  Для сохранения как сейчас: summary = { ...ADAPTIVE.result(answers) } (поля fields/budget/eng/subjects/langs/regions совпадают
  с buildSummary для category 'university'); answers в POST /api/results — result.answers.

«Почему подходит»: ADAPTIVE.why(fieldId, answers) → [{ t: {ru,en,uz}, w }] (до 5 ответов, давших больше всего баллов).
Проверка дерева: node scripts/check-tree.js
====================================================================== */

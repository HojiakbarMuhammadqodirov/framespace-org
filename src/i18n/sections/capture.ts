/**
 * Capture + result copy, brief §6 and §8.
 *
 * Uzbek (Latin) is the source language and the product default; Russian and
 * English follow it. The angle labels shadow the English strings in
 * `server/angles.js` — the ids stay untranslated because the server matches on
 * them, only what a person reads is localised.
 */
import type { Bundle } from './index'

const bundle: Bundle = {
  uz: {
    capture: {
      stepOf: '{{step}} / {{total}}',
      ux: {
        openBuilder: "3D quruvchida ochish",
        fromBuilder: "3D quruvchidan",
        fallbackNote: "Ayrim rakurslar namunaviy chizma bilan almashtirildi — AI render bu safar chiqmadi.",
        warningsTitle: "Server ayrim qadamlarni chetlab oʻtdi",
        resultTitle: "{{name}} — natija · FrameSpace",
        resultDesc: "Yangi dizayn: renderlar, mebel roʻyxati, narxlar va 360° koʻrinish.",
        "open360": "360° koʻrinishni shu yerda ochish"
      },

      room: {
        types: {
          living: 'Mehmonxona',
          bedroom: 'Yotoqxona',
          kitchen: 'Oshxona',
          bathroom: 'Hammom',
          office: 'Ish xonasi',
          kids: 'Bolalar xonasi',
          terrace: 'Terrassa',
        },
      },

      angles: {
        front: { label: 'Old devor' },
        right: { label: "Oʻng devor" },
        back: { label: 'Orqa devor' },
        left: { label: 'Chap devor' },
        corner: { label: 'Keng burchak' },
        window: { label: "Deraza / yorugʻlik" },
        floor: { label: 'Pol' },
        ceiling: { label: 'Shift' },
      },

      errors: {
        storageFull: {
          title: 'Qurilmada joy yoʻq',
          body: "Natija ekranda ochiq, lekin xotiraga sigʻmadi. Eski loyihalarni oʻchiring yoki rasmlarni yuklab oling.",
        },
      },
    },

    furnish: {
      "brandLine": "FrameSpace — bitta surat, haqiqiy mebel",
      "meta": {
        "title": "Xonangizni jihozlang — FrameSpace",
        "description": "Xonangizning bitta suratini yuklang: FrameSpace katalogdan sigʻadigan haqiqiy mebelni tanlab, aynan oʻsha suratga joylashtiradi."
      },
      "rail": {
        "photo": "Surat",
        "settings": "Uslub va yorugʻlik",
        "generating": "Natija"
      },
      "photo": {
        "eyebrow": "01 — Surat",
        "title": "Xonangizning bitta surati",
        "lead": "Bitta yaxshi surat yetarli. FrameSpace xonani oʻqiydi, katalogdan sigʻadigan mebelni tanlaydi va uni aynan shu suratga joylashtiradi.",
        "previewAlt": "Siz yuklagan xona surati",
        "dropTitle": "Suratni shu yerga tashlang",
        "dropBody": "Yoki suratga oling, yoki galereyadan tanlang · JPG, PNG, WebP",
        "continue": "Davom etish",
        "replace": "Boshqa surat",
        "reading": "Surat tayyorlanmoqda…",
        "camera": "Suratga olish",
        "upload": "Galereyadan yuklash",
        "tipsTitle": "Yaxshi natija uchun",
        "tips": {
          "corner": "Xona burchagida turib, qarama-qarshi tomonga qarab oling.",
          "landscape": "Telefonni yotiq ushlang — kadrga koʻproq devor sigʻadi.",
          "floor": "Pol koʻrinib tursin: mebel shu yerga qoʻyiladi.",
          "light": "Kunduzgi yorugʻlikda, chiroqlarni yoqmasdan oling."
        }
      },
      "settings": {
        "eyebrow": "02 — Uslub va yorugʻlik",
        "title": "Qanday xona boʻlsin?",
        "lead": "Uslub va byudjetni tanlang, keyin yorugʻlikni sozlang: kun vaqti, derazadagi ob-havo va yorugʻlik kayfiyati.",
        "changePhoto": "Suratni almashtirish",
        "style": "Uslub",
        "budget": "Byudjet (ixtiyoriy)",
        "upTo": "{{amount}} gacha",
        "noLimit": "Cheklovsiz",
        "customBudget": "Oʻz summangiz",
        "notes": "Istaklaringiz (ixtiyoriy)",
        "notesPlaceholder": "Masalan: oʻqish burchagi kerak, divan deraza tomonga qarasin",
        "featured": "Siz tanlagan buyum ham qoʻyiladi",
        "cta": "Xonamni jihozlash",
        "ctaGuest": "Bepul renderni olish uchun bepul hisob oching",
        "guestNote": "Hisob ochish bir daqiqa oladi. Birinchi render bepul.",
        "freeLeft": "Bepul renderlar: {{count}}",
        "monthLeft": "Bu oy qolgan renderlar: {{count}}"
      },
      "light": {
        "title": "Yorugʻlik",
        "lead": "Natija aynan shu yorugʻlikda chiziladi.",
        "time": "Kun vaqti",
        "weather": "Derazadagi ob-havo",
        "mood": "Yorugʻlik kayfiyati",
        "times": {
          "morning": "Tong",
          "noon": "Peshin",
          "golden": "Oltin soat",
          "evening": "Kechqurun",
          "night": "Tun"
        },
        "weathers": {
          "clear": "Ochiq",
          "overcast": "Bulutli",
          "rain": "Yomgʻir",
          "snow": "Qor"
        },
        "moods": {
          "warm": "Iliq",
          "neutral": "Neytral",
          "cool": "Salqin"
        }
      },
      "generating": {
        "eyebrow": "03 — Natija",
        "title": "Xonangiz jihozlanmoqda",
        "lead": "Odatda 30–60 soniya. Sahifani yopmang.",
        "phases": {
          "read": "Xona oʻqilmoqda: devorlar, derazalar, boʻsh joy",
          "choose": "Katalogdan sigʻadigan mebel tanlanmoqda",
          "place": "Mebel suratga joylashtirilmoqda",
          "light": "Yorugʻlik va soyalar moslanmoqda"
        },
        "elapsed": "{{s}} soniya",
        "cancel": "Bekor qilish"
      },
      "failed": {
        "eyebrow": "Xatolik",
        "failed": "Bu safar natija chiqmadi",
        "offline": "Internet aloqasi yoʻq",
        "timeout": "Server juda uzoq javob berdi",
        "retry": "Qayta urinish",
        "back": "Sozlamalarga qaytish"
      },
      "errors": {
        "failed": "Natija chiqmadi. Qayta urinib koʻring.",
        "photo": "Bu faylni ochib boʻlmadi. JPG, PNG yoki WebP surat tanlang."
      },
      "result": {
        "eyebrow": "Jihozlangan xona",
        "pieces": "Buyumlar: {{count}}",
        "demo": "Namunaviy koʻrinish",
        "afterAlt": "{{style}} uslubida jihozlangan xona",
        "versions": "Yorugʻlik variantlari",
        "total": "Jami",
        "totalSub": "Buyumlar: {{count}} · Doʻkonlar: {{stores}}",
        "withinBudget": "{{amount}} byudjetga sigʻdi",
        "overBudget": "{{amount}} byudjetdan oshdi",
        "orderAll": "Hammasiga buyurtma berish",
        "orderedAll": "Buyurtma berildi",
        "ordering": "Yuborilmoqda…",
        "ordered": "Buyurtma berildi",
        "order": "Buyurtma",
        "orderPlaced": "Buyurtmangiz qabul qilindi",
        "orderPlacedBody": "Raqami: {{id}}. Doʻkon siz bilan bogʻlanadi.",
        "orderFailed": "Buyurtma yuborilmadi",
        "see3d": "3D va VR da koʻrish",
        "builder": "3D quruvchida tahrirlash",
        "download": "Rasmni yuklab olish",
        "another": "Boshqa xona",
        "productsEyebrow": "Katalogdan",
        "productsTitle": "Suratga qoʻyilgan buyumlar",
        "toOrder": "buyurtma asosida",
        "relightEyebrow": "Pro",
        "relightTitle": "Yorugʻlikni oʻzgartirish",
        "relightLead": "Xuddi shu xona va mebel — boshqa kun vaqtida, boshqa ob-havoda yoki boshqa yorugʻlik kayfiyatida.",
        "relight": "Qayta yoritish",
        "relightLocked": "Qayta yoritish — Pro",
        "relighting": "Qayta yoritilmoqda…",
        "relightNote": "Har bir qayta yoritish bitta render hisoblanadi.",
        "relightFailed": "Qayta yoritib boʻlmadi",
        "relightExpired": "Asl surat endi saqlanmagan. Yangi render uchun suratni qayta yuklang.",
        "roomRead": "Xonadan oʻqilganlar"
      }
    },
    result: {
      eyebrow: 'Natija',
      storageFull: 'Qurilmada joy qolmadi — loyiha saqlanmadi. Rasmlarni yuklab oling yoki eski loyihalarni oʻchiring.',
      evicted: 'Joy ochish uchun eski loyihalar oʻchirildi: {{count}}.',
      shareLocalOnly: 'Havola faqat shu qurilmada ochiladi. Boshqalarga rasmlarni yuboring.',
      shareAccountOnly: 'Havola nusxalandi. U faqat hisobingizga kirganingizda ochiladi — boshqalarga rasmlarni yuboring.',
      storageFullAccount: 'Qurilmada joy qolmadi, shuning uchun loyiha faqat hisobingizda saqlandi. Uni “Loyihalarim”dan ochasiz.',
      evictedAccount: 'Joy ochish uchun eski loyihalar shu qurilmadan olib tashlandi: {{count}}. Ular hisobingizda turibdi.',
      rename: { action: 'Nomini oʻzgartirish', label: 'Loyiha nomi' },
      downloadAll: 'Hammasini yuklab olish',
      meta: {
        elapsed: '{{s}} soniyada',
        demo: 'Demo rejim',
        shots: '{{count}} kadr',
      },
      stage: { before: 'Oldin', after: 'Keyin' },
      gallery: { prev: 'Oldingi rakurs', next: 'Keyingi rakurs' },
      variants: {
        label: 'Variantlar',
        item: 'Variant {{n}}',
        another: 'Yangi variant',
      },
      actions: {
        seeByYourself: "Oʻz koʻzingiz bilan koʻring",
        seeByYourselfDesktop: 'Telefonda ochish',
        qrHint:
          "QR kodni telefon kamerasi bilan skanerlang — FrameSpace telefonda ochiladi. Loyiha shu qurilmada saqlangani uchun natijaning oʻzi telefonga oʻtmaydi.",
        save: 'Saqlash',
        saved: 'Saqlandi',
        duplicate: 'Nusxa olish',
        share: 'Havolani ulashish',
        shareDone: 'Havola nusxalandi',
        shareFailed: 'Havolani nusxalab boʻlmadi',
        download: 'Rasmlarni yuklab olish ({{count}})',
        editor: '3D muharrirda ochish',
        localNote:
          "Loyiha faqat shu brauzerda saqlanadi. Hisob ochsangiz, u hisobingizda turadi va istalgan qurilmada ochiladi.",
        accountNote:
          "Loyiha hisobingizga saqlandi. Hisobingizga kirgan istalgan qurilmada ochiladi.",
      },
      design: { eyebrow: 'Dizayn' },
      furniture: {
        eyebrow: 'Mebel',
        title: 'Roʻyxat va narxlar',
        lead: "Har bir qator uchun oʻrtacha narx va odatiy oraliq koʻrsatilgan.",
        empty: 'Mebel roʻyxati boʻsh.',
        placement: 'Joylashuvi',
        qty: '{{count}} dona',
      },
      categories: {
        seating: "Oʻtirgʻich",
        table: 'Stol',
        storage: 'Saqlash',
        bed: 'Karavot',
        lighting: "Yoritish",
        rug: 'Gilam',
        textiles: 'Toʻqimachilik',
        'wall-decor': 'Devor bezagi',
        plants: "Oʻsimlik",
        'paint-and-finishes': 'Boʻyoq va pardoz',
        other: 'Boshqa',
      },
      budget: {
        total: 'Taxminiy umumiy summa',
        within: 'Byudjetga sigʻdi',
        over: 'Byudjetdan oshdi',
        noLimit: 'Chegarasiz',
        against: 'Chegara: {{limit}}',
        noLimitBody: 'Byudjet chegarasi berilmagan.',
        serverNote: 'Umumiy summa serverda qatorlar boʻyicha qayta hisoblanadi.',
        converted: 'Qayta hisoblangan narxlar taxminiy: 1 $ = {{rate}}.',
      },
      palette: { eyebrow: 'Palitra', title: 'Ranglar va kodlar' },
      light: {
        eyebrow: 'Yoritish',
        title: 'Yorugʻlik rejasi',
        empty: 'Yoritish boʻyicha izoh berilmagan.',
      },
      electrics: {
        eyebrow: 'Elektr',
        title: 'Elektr nuqtalari',
        lead: "Bu roʻyxat yoritish qismidan olingan: quyidagi chiroqlar uchun rozetka yoki chiqish kerak boʻladi.",
        empty: "Jihozlar roʻyxatida chiroq yoʻq — qoʻshimcha elektr nuqtasi kerak emas.",
      },
      room: {
        eyebrow: 'Xona',
        title: 'Oʻlchamlar',
        width: 'Eni',
        depth: 'Uzunligi',
        height: 'Balandligi',
        confidenceLabel: 'Aniqlik',
        confidence: { low: 'Past', medium: "Oʻrtacha", high: 'Yuqori' },
      },
      failures: {
        title: 'Baʼzi rakurslar chizilmadi',
        body: '{{angles}} — bu kadrlar uchun rasm qaytmadi. Qolgani joyida.',
      },
      empty: {
        title: 'Bu yerda hali natija yoʻq',
        body: "Xonani suratga olsangiz, natija shu sahifada ochiladi.",
        cta: 'Suratga olishni boshlash',
      },
    },
  },

  ru: {
    capture: {
      stepOf: '{{step}} / {{total}}',
      ux: {
        openBuilder: "Открыть в 3D-конструкторе",
        fromBuilder: "Из 3D-конструктора",
        fallbackNote: "Некоторые ракурсы заменены иллюстрацией — ИИ-рендер в этот раз не получился.",
        warningsTitle: "Сервер обошёл некоторые шаги",
        resultTitle: "{{name}} — результат · FrameSpace",
        resultDesc: "Новый дизайн: рендеры, список мебели, цены и обзор 360°.",
        "open360": "Открыть обзор 360° здесь"
      },

      room: {
        types: {
          living: 'Гостиная',
          bedroom: 'Спальня',
          kitchen: 'Кухня',
          bathroom: 'Ванная',
          office: 'Кабинет',
          kids: 'Детская',
          terrace: 'Терраса',
        },
      },

      angles: {
        front: { label: 'Передняя стена' },
        right: { label: 'Правая стена' },
        back: { label: 'Задняя стена' },
        left: { label: 'Левая стена' },
        corner: { label: 'Широкий угол' },
        window: { label: 'Окно / свет' },
        floor: { label: 'Пол' },
        ceiling: { label: 'Потолок' },
      },

      errors: {
        storageFull: {
          title: 'На устройстве нет места',
          body: 'Результат открыт на экране, но в память не поместился. Удалите старые проекты или скачайте изображения.',
        },
      },
    },

    furnish: {
      "brandLine": "FrameSpace — одно фото, настоящая мебель",
      "meta": {
        "title": "Обставьте комнату — FrameSpace",
        "description": "Загрузите одно фото комнаты: FrameSpace подберёт из каталога настоящую мебель, которая поместится, и поставит её прямо в ваше фото."
      },
      "rail": {
        "photo": "Фото",
        "settings": "Стиль и свет",
        "generating": "Результат"
      },
      "photo": {
        "eyebrow": "01 — Фото",
        "title": "Одно фото вашей комнаты",
        "lead": "Достаточно одного хорошего кадра. FrameSpace изучит комнату, подберёт мебель из каталога по размеру и поставит её прямо в это фото.",
        "previewAlt": "Загруженное фото комнаты",
        "dropTitle": "Перетащите фото сюда",
        "dropBody": "Или сделайте снимок, или выберите из галереи · JPG, PNG, WebP",
        "continue": "Продолжить",
        "replace": "Другое фото",
        "reading": "Готовим фото…",
        "camera": "Сделать фото",
        "upload": "Загрузить из галереи",
        "tipsTitle": "Для лучшего результата",
        "tips": {
          "corner": "Встаньте в углу и снимайте в сторону противоположной стены.",
          "landscape": "Держите телефон горизонтально — в кадр войдёт больше стен.",
          "floor": "Пусть будет виден пол: мебель встанет именно туда.",
          "light": "Снимайте при дневном свете, без включённых ламп."
        }
      },
      "settings": {
        "eyebrow": "02 — Стиль и свет",
        "title": "Какой будет комната?",
        "lead": "Выберите стиль и бюджет, затем настройте свет: время суток, погоду за окном и настроение света.",
        "changePhoto": "Сменить фото",
        "style": "Стиль",
        "budget": "Бюджет (необязательно)",
        "upTo": "до {{amount}}",
        "noLimit": "Без ограничений",
        "customBudget": "Своя сумма",
        "notes": "Пожелания (необязательно)",
        "notesPlaceholder": "Например: нужен уголок для чтения, диван лицом к окну",
        "featured": "Выбранный вами предмет тоже будет поставлен",
        "cta": "Обставить мою комнату",
        "ctaGuest": "Создайте бесплатный аккаунт, чтобы получить бесплатный рендер",
        "guestNote": "Регистрация занимает минуту. Первый рендер — бесплатно.",
        "freeLeft": "Бесплатных рендеров: {{count}}",
        "monthLeft": "Осталось рендеров в этом месяце: {{count}}"
      },
      "light": {
        "title": "Свет",
        "lead": "Результат будет нарисован именно при таком свете.",
        "time": "Время суток",
        "weather": "Погода за окном",
        "mood": "Настроение света",
        "times": {
          "morning": "Утро",
          "noon": "Полдень",
          "golden": "Золотой час",
          "evening": "Вечер",
          "night": "Ночь"
        },
        "weathers": {
          "clear": "Ясно",
          "overcast": "Пасмурно",
          "rain": "Дождь",
          "snow": "Снег"
        },
        "moods": {
          "warm": "Тёплый",
          "neutral": "Нейтральный",
          "cool": "Холодный"
        }
      },
      "generating": {
        "eyebrow": "03 — Результат",
        "title": "Обставляем вашу комнату",
        "lead": "Обычно 30–60 секунд. Не закрывайте страницу.",
        "phases": {
          "read": "Изучаем комнату: стены, окна, свободное место",
          "choose": "Подбираем мебель из каталога по размеру",
          "place": "Ставим мебель в фото",
          "light": "Подстраиваем свет и тени"
        },
        "elapsed": "{{s}} с",
        "cancel": "Отменить"
      },
      "failed": {
        "eyebrow": "Ошибка",
        "failed": "В этот раз результат не получился",
        "offline": "Нет подключения к интернету",
        "timeout": "Сервер слишком долго отвечал",
        "retry": "Попробовать снова",
        "back": "Вернуться к настройкам"
      },
      "errors": {
        "failed": "Результат не получился. Попробуйте ещё раз.",
        "photo": "Не удалось открыть файл. Выберите фото JPG, PNG или WebP."
      },
      "result": {
        "eyebrow": "Обставленная комната",
        "pieces": "Предметов: {{count}}",
        "demo": "Демо-превью",
        "afterAlt": "Комната, обставленная в стиле «{{style}}»",
        "versions": "Варианты света",
        "total": "Итого",
        "totalSub": "Предметов: {{count}} · Магазинов: {{stores}}",
        "withinBudget": "в рамках бюджета {{amount}}",
        "overBudget": "больше бюджета {{amount}}",
        "orderAll": "Заказать всё",
        "orderedAll": "Заказ оформлен",
        "ordering": "Отправляем…",
        "ordered": "Заказано",
        "order": "Заказать",
        "orderPlaced": "Заказ принят",
        "orderPlacedBody": "Номер: {{id}}. Магазин свяжется с вами.",
        "orderFailed": "Заказ не отправлен",
        "see3d": "Смотреть в 3D и VR",
        "builder": "Редактировать в 3D-конструкторе",
        "download": "Скачать изображение",
        "another": "Другая комната",
        "productsEyebrow": "Из каталога",
        "productsTitle": "Что поставлено в фото",
        "toOrder": "под заказ",
        "relightEyebrow": "Pro",
        "relightTitle": "Изменить свет",
        "relightLead": "Та же комната и та же мебель — в другое время суток, в другую погоду или при другом свете.",
        "relight": "Пересветить",
        "relightLocked": "Пересветить — Pro",
        "relighting": "Пересвечиваем…",
        "relightNote": "Каждое пересвечивание считается одним рендером.",
        "relightFailed": "Не удалось пересветить",
        "relightExpired": "Исходное фото больше не хранится. Загрузите фото заново для нового рендера.",
        "roomRead": "Что мы увидели в комнате"
      }
    },
    result: {
      eyebrow: 'Результат',
      storageFull: 'На устройстве нет места — проект не сохранён. Скачайте изображения или удалите старые проекты.',
      evicted: 'Чтобы освободить место, удалены старые проекты: {{count}}.',
      shareLocalOnly: 'Ссылка откроется только на этом устройстве. Другим отправьте изображения.',
      shareAccountOnly: 'Ссылка скопирована. Она откроется только у вас, после входа в аккаунт, — другим отправьте изображения.',
      storageFullAccount: 'На устройстве нет места, поэтому проект сохранён только в аккаунте. Он откроется из «Моих проектов».',
      evictedAccount: 'Чтобы освободить место, с этого устройства убраны старые проекты: {{count}}. В аккаунте они остались.',
      rename: { action: 'Переименовать', label: 'Название проекта' },
      downloadAll: 'Скачать всё',
      meta: { elapsed: 'за {{s}} с', demo: 'Демо-режим', shots: '{{count}} кадров' },
      stage: { before: 'До', after: 'После' },
      gallery: { prev: 'Предыдущий ракурс', next: 'Следующий ракурс' },
      variants: { label: 'Варианты', item: 'Вариант {{n}}', another: 'Новый вариант' },
      actions: {
        seeByYourself: 'Посмотреть своими глазами',
        seeByYourselfDesktop: 'Открыть на телефоне',
        qrHint:
          'Отсканируйте QR камерой телефона — FrameSpace откроется на нём. Проект хранится на этом устройстве, поэтому сам результат на телефон не переедет.',
        save: 'Сохранить',
        saved: 'Сохранено',
        duplicate: 'Дублировать',
        share: 'Поделиться ссылкой',
        shareDone: 'Ссылка скопирована',
        shareFailed: 'Не удалось скопировать ссылку',
        download: 'Скачать изображения ({{count}})',
        editor: 'Открыть в 3D-редакторе',
        localNote:
          'Проект хранится только в этом браузере. Создайте аккаунт — и он будет храниться в нём и открываться на любом устройстве.',
        accountNote:
          'Проект сохранён в вашем аккаунте. Он откроется на любом устройстве, где вы вошли.',
      },
      design: { eyebrow: 'Дизайн' },
      furniture: {
        eyebrow: 'Мебель',
        title: 'Список и цены',
        lead: 'Для каждой строки показана средняя цена и типичный диапазон.',
        empty: 'Список мебели пуст.',
        placement: 'Размещение',
        qty: '{{count}} шт.',
      },
      categories: {
        seating: 'Сидения',
        table: 'Столы',
        storage: 'Хранение',
        bed: 'Кровать',
        lighting: 'Освещение',
        rug: 'Ковёр',
        textiles: 'Текстиль',
        'wall-decor': 'Декор стен',
        plants: 'Растения',
        'paint-and-finishes': 'Краска и отделка',
        other: 'Прочее',
      },
      budget: {
        total: 'Оценочная сумма',
        within: 'В бюджет уложились',
        over: 'Бюджет превышен',
        noLimit: 'Без лимита',
        against: 'Лимит: {{limit}}',
        noLimitBody: 'Лимит бюджета не задан.',
        serverNote: 'Итоговая сумма пересчитывается на сервере по строкам сметы.',
        converted: 'Цены в другой валюте приблизительны: 1 $ = {{rate}}.',
      },
      palette: { eyebrow: 'Палитра', title: 'Цвета и коды' },
      light: { eyebrow: 'Свет', title: 'Схема освещения', empty: 'Комментариев по свету нет.' },
      electrics: {
        eyebrow: 'Электрика',
        title: 'Точки подключения',
        lead: 'Список выведен из раздела освещения: для этих светильников понадобится вывод или розетка.',
        empty: 'В списке мебели нет светильников — дополнительные точки подключения не нужны.',
      },
      room: {
        eyebrow: 'Комната',
        title: 'Размеры',
        width: 'Ширина',
        depth: 'Глубина',
        height: 'Высота',
        confidenceLabel: 'Точность',
        confidence: { low: 'Низкая', medium: 'Средняя', high: 'Высокая' },
      },
      failures: {
        title: 'Часть ракурсов не отрисовалась',
        body: '{{angles}} — для этих кадров изображение не вернулось. Остальные на месте.',
      },
      empty: {
        title: 'Здесь пока нет результата',
        body: 'Снимите комнату — и результат откроется на этой странице.',
        cta: 'Начать съёмку',
      },
    },
  },

  en: {
    capture: {
      stepOf: '{{step}} / {{total}}',
      ux: {
        openBuilder: "Open in 3D builder",
        fromBuilder: "From the 3D builder",
        fallbackNote: "Some angles are illustrated stand-ins — the AI render did not come through this time.",
        warningsTitle: "The server worked around a few steps",
        resultTitle: "{{name}} — result · FrameSpace",
        resultDesc: "Your new design: renders, furniture list, costs and a 360° view.",
        "open360": "Open the 360° view here"
      },

      room: {
        types: {
          living: 'Living room',
          bedroom: 'Bedroom',
          kitchen: 'Kitchen',
          bathroom: 'Bathroom',
          office: 'Office',
          kids: 'Kids room',
          terrace: 'Terrace',
        },
      },

      angles: {
        front: { label: 'Front wall' },
        right: { label: 'Right wall' },
        back: { label: 'Back wall' },
        left: { label: 'Left wall' },
        corner: { label: 'Wide corner' },
        window: { label: 'Window / light' },
        floor: { label: 'Floor' },
        ceiling: { label: 'Ceiling' },
      },

      errors: {
        storageFull: {
          title: 'No room left on the device',
          body: 'The result is open on screen but would not fit in storage. Delete old projects or download the images.',
        },
      },
    },

    furnish: {
      "brandLine": "FrameSpace — one photo, real furniture",
      "meta": {
        "title": "Furnish your room — FrameSpace",
        "description": "Upload one photo of your room: FrameSpace picks real catalog furniture that fits and places it into that very photo."
      },
      "rail": {
        "photo": "Photo",
        "settings": "Style and light",
        "generating": "Result"
      },
      "photo": {
        "eyebrow": "01 — Photo",
        "title": "One photo of your room",
        "lead": "One good photo is enough. FrameSpace reads the room, picks catalog furniture that fits, and places it into this very photo.",
        "previewAlt": "The room photo you added",
        "dropTitle": "Drop the photo here",
        "dropBody": "Or take one, or choose from your gallery · JPG, PNG, WebP",
        "continue": "Continue",
        "replace": "Another photo",
        "reading": "Preparing the photo…",
        "camera": "Take a photo",
        "upload": "Upload from gallery",
        "tipsTitle": "For the best result",
        "tips": {
          "corner": "Stand in a corner and shoot towards the opposite wall.",
          "landscape": "Hold the phone sideways — more of the room fits.",
          "floor": "Keep the floor in view: that is where the furniture goes.",
          "light": "Shoot in daylight, with the lamps off."
        }
      },
      "settings": {
        "eyebrow": "02 — Style and light",
        "title": "What should the room become?",
        "lead": "Choose a style and a budget, then set the light: time of day, the weather outside and the mood of the light.",
        "changePhoto": "Change photo",
        "style": "Style",
        "budget": "Budget (optional)",
        "upTo": "Up to {{amount}}",
        "noLimit": "No limit",
        "customBudget": "Your amount",
        "notes": "Wishes (optional)",
        "notesPlaceholder": "For example: I need a reading corner, the sofa should face the window",
        "featured": "The piece you chose will be placed too",
        "cta": "Furnish my room",
        "ctaGuest": "Create a free account to get your free render",
        "guestNote": "Signing up takes a minute. Your first render is free.",
        "freeLeft": "Free renders left: {{count}}",
        "monthLeft": "Renders left this month: {{count}}"
      },
      "light": {
        "title": "Light",
        "lead": "The result is drawn in exactly this light.",
        "time": "Time of day",
        "weather": "Weather outside",
        "mood": "Light mood",
        "times": {
          "morning": "Morning",
          "noon": "Noon",
          "golden": "Golden hour",
          "evening": "Evening",
          "night": "Night"
        },
        "weathers": {
          "clear": "Clear",
          "overcast": "Overcast",
          "rain": "Rain",
          "snow": "Snow"
        },
        "moods": {
          "warm": "Warm",
          "neutral": "Neutral",
          "cool": "Cool"
        }
      },
      "generating": {
        "eyebrow": "03 — Result",
        "title": "Furnishing your room",
        "lead": "Usually 30–60 seconds. Keep this page open.",
        "phases": {
          "read": "Reading the room: walls, windows, free space",
          "choose": "Choosing catalog furniture that fits",
          "place": "Placing the furniture into your photo",
          "light": "Matching the light and the shadows"
        },
        "elapsed": "{{s}} s",
        "cancel": "Cancel"
      },
      "failed": {
        "eyebrow": "Something went wrong",
        "failed": "No result this time",
        "offline": "You are offline",
        "timeout": "The server took too long",
        "retry": "Try again",
        "back": "Back to settings"
      },
      "errors": {
        "failed": "No result came back. Try again.",
        "photo": "That file could not be opened. Choose a JPG, PNG or WebP photo."
      },
      "result": {
        "eyebrow": "Your room, furnished",
        "pieces": "Pieces: {{count}}",
        "demo": "Demo preview",
        "afterAlt": "The room furnished in a {{style}} style",
        "versions": "Light versions",
        "total": "Total",
        "totalSub": "Pieces: {{count}} · Stores: {{stores}}",
        "withinBudget": "within the {{amount}} budget",
        "overBudget": "over the {{amount}} budget",
        "orderAll": "Order everything",
        "orderedAll": "Order placed",
        "ordering": "Sending…",
        "ordered": "Ordered",
        "order": "Order",
        "orderPlaced": "Your order is in",
        "orderPlacedBody": "Number: {{id}}. The store will contact you.",
        "orderFailed": "The order did not go through",
        "see3d": "See it in 3D and VR",
        "builder": "Edit in the 3D builder",
        "download": "Download the image",
        "another": "Another room",
        "productsEyebrow": "From the catalog",
        "productsTitle": "Placed in your photo",
        "toOrder": "made to order",
        "relightEyebrow": "Pro",
        "relightTitle": "Change the light",
        "relightLead": "The same room and the same furniture — at another time of day, in other weather or another light.",
        "relight": "Relight",
        "relightLocked": "Relight — Pro",
        "relighting": "Relighting…",
        "relightNote": "Each relight counts as one render.",
        "relightFailed": "Could not relight",
        "relightExpired": "The original photo is no longer stored. Upload the photo again for a new render.",
        "roomRead": "What we read in the room"
      }
    },
    result: {
      eyebrow: 'Result',
      storageFull: 'This device is out of space — the project was not saved. Download the images or delete old projects.',
      evicted: 'Older projects removed to free up space: {{count}}.',
      shareLocalOnly: 'The link only opens on this device. Send the images to others instead.',
      shareAccountOnly: 'Link copied. It opens only for you, signed in — send the images to others instead.',
      storageFullAccount: 'This device is out of space, so the project is kept in your account only. It opens from “My projects”.',
      evictedAccount: 'Older projects were taken off this device to free up space: {{count}}. They are still in your account.',
      rename: { action: 'Rename', label: 'Project name' },
      downloadAll: 'Download all',
      meta: { elapsed: 'in {{s}}s', demo: 'Demo mode', shots: '{{count}} frames' },
      stage: { before: 'Before', after: 'After' },
      gallery: { prev: 'Previous angle', next: 'Next angle' },
      variants: { label: 'Variants', item: 'Variant {{n}}', another: 'New variant' },
      actions: {
        seeByYourself: 'See by yourself',
        seeByYourselfDesktop: 'Open on your phone',
        qrHint:
          'Scan the QR with your phone camera and FrameSpace opens there. The project lives on this device, so the result itself does not travel with the link.',
        save: 'Save',
        saved: 'Saved',
        duplicate: 'Duplicate',
        share: 'Share link',
        shareDone: 'Link copied',
        shareFailed: 'Could not copy the link',
        download: 'Download images ({{count}})',
        editor: 'Open in the 3D editor',
        localNote:
          'This project is kept in this browser only. Create an account and it is kept there, and opens on any device.',
        accountNote:
          'Saved to your account. It opens on any device you sign in on.',
      },
      design: { eyebrow: 'Design' },
      furniture: {
        eyebrow: 'Furniture',
        title: 'The list, with prices',
        lead: 'Each row shows the average price and the usual range.',
        empty: 'The furniture list is empty.',
        placement: 'Placement',
        qty: '{{count}} pcs',
      },
      categories: {
        seating: 'Seating',
        table: 'Tables',
        storage: 'Storage',
        bed: 'Bed',
        lighting: 'Lighting',
        rug: 'Rug',
        textiles: 'Textiles',
        'wall-decor': 'Wall decor',
        plants: 'Plants',
        'paint-and-finishes': 'Paint and finishes',
        other: 'Other',
      },
      budget: {
        total: 'Estimated total',
        within: 'Within budget',
        over: 'Over budget',
        noLimit: 'No limit',
        against: 'Limit: {{limit}}',
        noLimitBody: 'No budget limit was set.',
        serverNote: 'The total is recalculated on the server from the line items.',
        converted: 'Converted prices are approximate: $1 = {{rate}}.',
      },
      palette: { eyebrow: 'Palette', title: 'Colours and codes' },
      light: { eyebrow: 'Light', title: 'Lighting plan', empty: 'No lighting notes were given.' },
      electrics: {
        eyebrow: 'Electrics',
        title: 'Points to wire',
        lead: 'Drawn from the lighting section: these fittings need an outlet or a ceiling point.',
        empty: 'There are no light fittings in the furniture list, so there are no extra points to wire.',
      },
      room: {
        eyebrow: 'Room',
        title: 'Dimensions',
        width: 'Width',
        depth: 'Depth',
        height: 'Height',
        confidenceLabel: 'Confidence',
        confidence: { low: 'Low', medium: 'Medium', high: 'High' },
      },
      failures: {
        title: 'Some angles did not render',
        body: '{{angles}} — no image came back for these. The rest are here.',
      },
      empty: {
        title: 'Nothing to show yet',
        body: 'Shoot a room and the result opens on this page.',
        cta: 'Start shooting',
      },
    },
  },
}

export default bundle

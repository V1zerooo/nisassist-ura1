import type { RequestCategory, RequestStatus } from '../shared/types.ts';

export type Language = 'en' | 'kk' | 'ru';

export interface Translations {
  nav: {
    submit: string;
    track: string;
    moderator: string;
    menuOpen: string;
    menuClose: string;
  };
  home: {
    identity: string;
    headline: string;
    supporting: string;
    guideTitle: string;
    step1Title: string;
    step1Desc: string;
    step2Title: string;
    step2Desc: string;
    step3Title: string;
    step3Desc: string;
    haveCodePrompt: string;
    goToTrack: string;
    formTitle: string;
    formSubtitle: string;
    categoryLabel: string;
    roomLabel: string;
    roomOptional: string;
    roomPlaceholder: string;
    descriptionLabel: string;
    descriptionPlaceholder: string;
    charactersRemaining: string;
    anonymousNote: string;
    submitButton: string;
    submitting: string;
    successTitle: string;
    successSubtitle: string;
    trackingCodeLabel: string;
    copyCode: string;
    copied: string;
    saveNotice: string;
    trackNowButton: string;
    submitAnother: string;
    errorRequiredDescription: string;
    errorTooLong: string;
  };
  categories: Record<RequestCategory, string>;
  statuses: Record<RequestStatus, string>;
  track: {
    eyebrow: string;
    title: string;
    subtitle: string;
    inputLabel: string;
    inputPlaceholder: string;
    searchButton: string;
    searching: string;
    idleHint: string;
    copyCode: string;
    submittedOn: string;
    updatedOn: string;
    roomPrefix: string;
    noRoom: string;
    descriptionHeading: string;
    moderatorReplyHeading: string;
    noReplyYet: string;
    rejectionReasonHeading: string;
    timelineHeading: string;
    invalidCodeError: string;
    notFoundTitle: string;
    notFoundBody: string;
    serverUnavailableTitle: string;
    serverUnavailableBody: string;
  };
  admin: {
    eyebrow: string;
    title: string;
    subtitle: string;
    loginTitle: string;
    loginSubtitle: string;
    setupTitle: string;
    setupSubtitle: string;
    passwordLabel: string;
    confirmPasswordLabel: string;
    setupHint: string;
    signInButton: string;
    signingIn: string;
    createPasswordButton: string;
    creatingPassword: string;
    passwordMismatch: string;
    passwordMinLength: string;
    logout: string;
    refresh: string;
    kpiTotal: string;
    kpiNew: string;
    kpiInProgress: string;
    kpiResolved: string;
    kpiRejected: string;
    filterAll: string;
    searchPlaceholder: string;
    emptyTitle: string;
    emptyBody: string;
    clearFilters: string;
    colCode: string;
    colCategory: string;
    colSummary: string;
    colStatus: string;
    colDate: string;
    colAction: string;
    reviewButton: string;
    drawerTitle: string;
    closeDrawer: string;
    replyLabel: string;
    replyPlaceholder: string;
    rejectionReasonLabel: string;
    rejectionReasonPlaceholder: string;
    rejectionRequiredError: string;
    saveReplyOnly: string;
    moveToInProgress: string;
    markResolved: string;
    rejectRequest: string;
    terminalLockedNote: string;
    confirmTitle: string;
    confirmCancel: string;
    confirmProceed: string;
    confirmInProgressBody: string;
    confirmResolveBody: string;
    confirmRejectBody: string;
    updatedSuccess: string;
    loggedOutToast: string;
  };
  footer: {
    schoolName: string;
    tagline: string;
  };
  common: {
    loading: string;
    unexpectedError: string;
  };
}

export const TRANSLATIONS: Record<Language, Translations> = {
  en: {
    nav: {
      submit: 'Submit Request',
      track: 'Track Request',
      moderator: 'Moderator',
      menuOpen: 'Open menu',
      menuClose: 'Close menu',
    },
    home: {
      identity: 'NISAssist.URA · NIS Uralsk · Student Support',
      headline: 'Make our school better, one request at a time.',
      supporting: 'Share an idea, report an issue, and follow its progress.',
      guideTitle: 'How NISAssist.URA works',
      step1Title: '01. Submit without registration',
      step1Desc:
        'Describe a classroom issue, equipment need, cafeteria suggestion, or campus idea. No name or account is required.',
      step2Title: '02. Keep your tracking code',
      step2Desc:
        'After the database confirms your submission, you receive a private random code such as URA-4K8M-9P2X.',
      step3Title: '03. Follow moderator progress',
      step3Desc:
        'Use your tracking code anytime to inspect status updates, school staff replies, and resolution history.',
      haveCodePrompt: 'Already submitted a request?',
      goToTrack: 'Track existing request',
      formTitle: 'New student request',
      formSubtitle: 'Choose a category and describe what needs attention at NIS Uralsk.',
      categoryLabel: 'Category',
      roomLabel: 'Room or location',
      roomOptional: 'Optional',
      roomPlaceholder: 'e.g. Room 204, Library, Cafeteria',
      descriptionLabel: 'Description',
      descriptionPlaceholder:
        'Clearly explain the issue or idea, where it is located, and how it affects students...',
      charactersRemaining: 'characters',
      anonymousNote:
        'Anonymous submission · Limited to 3 requests per device within 60 minutes.',
      submitButton: 'Submit request',
      submitting: 'Submitting...',
      successTitle: 'Request saved',
      successSubtitle:
        'Your submission has been recorded. Save your tracking code now—it is the only way to check progress later.',
      trackingCodeLabel: 'Your tracking code',
      copyCode: 'Copy code',
      copied: 'Copied to clipboard',
      saveNotice:
        'Because NISAssist.URA does not collect student names or emails, lost tracking codes cannot be recovered.',
      trackNowButton: 'Track this request',
      submitAnother: 'Submit another request',
      errorRequiredDescription: 'Please enter a description of your request.',
      errorTooLong: 'Description cannot exceed 1000 characters.',
    },
    categories: {
      Equipment: 'Equipment',
      Classroom: 'Classroom',
      Cafeteria: 'Cafeteria',
      Idea: 'Idea',
      Other: 'Other',
    },
    statuses: {
      NEW: 'New',
      IN_PROGRESS: 'In progress',
      RESOLVED: 'Resolved',
      REJECTED: 'Rejected',
    },
    track: {
      eyebrow: 'NIS Uralsk · Request Lookup',
      title: 'Track your request',
      subtitle:
        'Enter the tracking code you received after submitting to view its current status and moderator response.',
      inputLabel: 'Tracking code',
      inputPlaceholder: 'URA-4K8M-9P2X',
      searchButton: 'Check status',
      searching: 'Checking...',
      idleHint: 'Tracking codes follow the format URA-XXXX-XXXX and are case-insensitive.',
      copyCode: 'Copy code',
      submittedOn: 'Submitted',
      updatedOn: 'Last updated',
      roomPrefix: 'Location',
      noRoom: 'Not specified',
      descriptionHeading: 'Submitted description',
      moderatorReplyHeading: 'Moderator response',
      noReplyYet: 'No moderator response has been posted yet.',
      rejectionReasonHeading: 'Rejection reason',
      timelineHeading: 'Status history',
      invalidCodeError: 'Please enter a valid tracking code (for example, URA-4K8M-9P2X).',
      notFoundTitle: 'Tracking code not found',
      notFoundBody:
        'No request matches that code. Double-check each character and ensure you entered the full code.',
      serverUnavailableTitle: 'Service temporarily unavailable',
      serverUnavailableBody:
        'We could not reach the request database right now. Please try again in a moment.',
    },
    admin: {
      eyebrow: 'NIS Uralsk · Moderation Console',
      title: 'Moderator Dashboard',
      subtitle: 'Review incoming student requests, write responses, and manage status workflow.',
      loginTitle: 'Moderator sign-in',
      loginSubtitle: 'Enter the server-configured moderator password to access campus requests.',
      setupTitle: 'First-run moderator setup',
      setupSubtitle:
        'No MODERATOR_PASSWORD environment secret is active yet. Set an initial moderator password to secure /admin.',
      passwordLabel: 'Moderator password',
      confirmPasswordLabel: 'Confirm password',
      setupHint:
        'Minimum 8 characters. If you later configure MODERATOR_PASSWORD in server secrets, it will take precedence.',
      signInButton: 'Sign in',
      signingIn: 'Signing in...',
      createPasswordButton: 'Set moderator password',
      creatingPassword: 'Saving...',
      passwordMismatch: 'Passwords do not match.',
      passwordMinLength: 'Password must be at least 8 characters.',
      logout: 'Log out',
      refresh: 'Refresh',
      kpiTotal: 'Total',
      kpiNew: 'New',
      kpiInProgress: 'In progress',
      kpiResolved: 'Resolved',
      kpiRejected: 'Rejected',
      filterAll: 'All',
      searchPlaceholder: 'Search by tracking code...',
      emptyTitle: 'No matching requests',
      emptyBody: 'No requests match the selected status filter or tracking code search.',
      clearFilters: 'Clear filters',
      colCode: 'Code',
      colCategory: 'Category',
      colSummary: 'Description',
      colStatus: 'Status',
      colDate: 'Submitted',
      colAction: 'Action',
      reviewButton: 'Open',
      drawerTitle: 'Request details',
      closeDrawer: 'Close panel',
      replyLabel: 'Moderator reply (visible to student)',
      replyPlaceholder: 'Write a clear, helpful update for the student...',
      rejectionReasonLabel: 'Rejection reason (required when rejecting)',
      rejectionReasonPlaceholder: 'Explain why this request cannot be fulfilled...',
      rejectionRequiredError: 'Please provide a rejection reason before rejecting this request.',
      saveReplyOnly: 'Save reply',
      moveToInProgress: 'Move to In progress',
      markResolved: 'Mark Resolved',
      rejectRequest: 'Reject Request',
      terminalLockedNote:
        'This request has reached a final workflow state and can no longer change status.',
      confirmTitle: 'Confirm status update',
      confirmCancel: 'Cancel',
      confirmProceed: 'Confirm update',
      confirmInProgressBody: 'Move this request from New to In progress?',
      confirmResolveBody: 'Mark this request as Resolved? Final statuses cannot be reversed.',
      confirmRejectBody:
        'Reject this request with the provided reason? Final statuses cannot be reversed.',
      updatedSuccess: 'Request updated successfully.',
      loggedOutToast: 'Signed out of moderator console.',
    },
    footer: {
      schoolName: 'NISAssist.URA · Nazarbayev Intellectual School, Uralsk',
      tagline: 'Student feedback & campus request portal',
    },
    common: {
      loading: 'Loading...',
      unexpectedError: 'Something went wrong. Please try again.',
    },
  },

  kk: {
    nav: {
      submit: 'Өтінім жіберу',
      track: 'Күйін тексеру',
      moderator: 'Модератор',
      menuOpen: 'Мәзірді ашу',
      menuClose: 'Мәзірді жабу',
    },
    home: {
      identity: 'NISAssist.URA · Орал НЗМ · Оқушыларды қолдау',
      headline: 'Мектебімізді бірге жақсартайық — әр өтінім маңызды.',
      supporting: 'Идеяңызбен бөлісіңіз, мәселе туралы хабарлаңыз және оның орындалуын бақылаңыз.',
      guideTitle: 'NISAssist.URA қалай жұмыс істейді',
      step1Title: '01. Тіркелусіз жіберу',
      step1Desc:
        'Сыныптағы мәселе, жабдық қажеттілігі, асхана ұсынысы немесе идея туралы жазыңыз. Аты-жөні немесе аккаунт қажет емес.',
      step2Title: '02. Бақылау кодын сақтаңыз',
      step2Desc:
        'Дерекқор өтінімді растағаннан кейін сізге URA-4K8M-9P2X сияқты жеке кездейсоқ код беріледі.',
      step3Title: '03. Орындалуын бақылаңыз',
      step3Desc:
        'Кез келген уақытта код арқылы мәртебені, мектеп қызметкерінің жауабын және өзгерістер тарихын көре аласыз.',
      haveCodePrompt: 'Бұрын өтінім жібердіңіз бе?',
      goToTrack: 'Өтінімді тексеру',
      formTitle: 'Жаңа оқушы өтінімі',
      formSubtitle: 'Санатты таңдап, Орал НЗМ мектебіне қатысты өтініміңізді сипаттаңыз.',
      categoryLabel: 'Санат',
      roomLabel: 'Кабинет немесе орын',
      roomOptional: 'Міндетті емес',
      roomPlaceholder: 'Мысалы: 204-кабинет, Кітапхана, Асхана',
      descriptionLabel: 'Сипаттама',
      descriptionPlaceholder:
        'Мәселені немесе идеяны нақты түсіндіріңіз, орнын және оқушыларға әсерін жазыңыз...',
      charactersRemaining: 'таңба',
      anonymousNote:
        'Анонимді өтінім · Бір құрылғыдан 60 минутта ең көбі 3 өтінім жіберуге болады.',
      submitButton: 'Өтінім жіберу',
      submitting: 'Жіберілуде...',
      successTitle: 'Өтінім сақталды',
      successSubtitle:
        'Өтініміңіз тіркелді. Төмендегі бақылау кодын сақтап алыңыз — ол кейін күйін тексерудің жалғыз жолы.',
      trackingCodeLabel: 'Сіздің бақылау кодыңыз',
      copyCode: 'Кодты көшіру',
      copied: 'Буферге көшірілді',
      saveNotice:
        'NISAssist.URA оқушылардың аты-жөнін немесе поштасын жинамайтындықтан, жоғалған кодты қалпына келтіру мүмкін емес.',
      trackNowButton: 'Осы өтінімді бақылау',
      submitAnother: 'Тағы бір өтінім жіберу',
      errorRequiredDescription: 'Өтінім сипаттамасын енгізіңіз.',
      errorTooLong: 'Сипаттама 1000 таңбадан аспауы тиіс.',
    },
    categories: {
      Equipment: 'Жабдық',
      Classroom: 'Сынып',
      Cafeteria: 'Асхана',
      Idea: 'Идея',
      Other: 'Басқа',
    },
    statuses: {
      NEW: 'Жаңа',
      IN_PROGRESS: 'Қаралуда',
      RESOLVED: 'Шешілді',
      REJECTED: 'Қабылданбады',
    },
    track: {
      eyebrow: 'Орал НЗМ · Өтінімді іздеу',
      title: 'Өтінім күйін бақылау',
      subtitle:
        'Өтінім жібергеннен кейін алған бақылау кодын енгізіп, ағымдағы мәртебесі мен жауапты көріңіз.',
      inputLabel: 'Бақылау коды',
      inputPlaceholder: 'URA-4K8M-9P2X',
      searchButton: 'Күйін тексеру',
      searching: 'Тексерілуде...',
      idleHint: 'Бақылау коды URA-XXXX-XXXX пішімінде болады.',
      copyCode: 'Кодты көшіру',
      submittedOn: 'Жіберілген уақыты',
      updatedOn: 'Соңғы жаңарту',
      roomPrefix: 'Орын',
      noRoom: 'Көрсетілмеген',
      descriptionHeading: 'Өтінім мәтіні',
      moderatorReplyHeading: 'Модератор жауабы',
      noReplyYet: 'Модератор жауабы әлі жарияланбады.',
      rejectionReasonHeading: 'Бас тарту себебі',
      timelineHeading: 'Мәртебе тарихы',
      invalidCodeError: 'Дұрыс бақылау кодын енгізіңіз (мысалы: URA-4K8M-9P2X).',
      notFoundTitle: 'Бақылау коды табылмады',
      notFoundBody:
        'Бұл кодқа сәйкес өтінім табылмады. Әр таңбаны тексеріп, толық кодты енгізіңіз.',
      serverUnavailableTitle: 'Қызмет уақытша қолжетімсіз',
      serverUnavailableBody:
        'Қазір дерекқормен байланысу мүмкін болмады. Біраздан кейін қайталап көріңіз.',
    },
    admin: {
      eyebrow: 'Орал НЗМ · Модерация панелі',
      title: 'Модератор кабинеті',
      subtitle: 'Түскен өтінімдерді қарау, жауап жазу және орындалу мәртебесін басқару.',
      loginTitle: 'Модератор кіруі',
      loginSubtitle: 'Өтінімдерді басқару үшін сервердегі модератор құпиясөзін енгізіңіз.',
      setupTitle: 'Бастапқы модератор баптауы',
      setupSubtitle:
        'MODERATOR_PASSWORD орта айнымалысы әлі орнатылмаған. /admin қорғау үшін бастапқы құпиясөз орнатыңыз.',
      passwordLabel: 'Модератор құпиясөзі',
      confirmPasswordLabel: 'Құпиясөзді растау',
      setupHint:
        'Кемінде 8 таңба. Кейін сервер құпияларында MODERATOR_PASSWORD орнатылса, сол басымдыққа ие болады.',
      signInButton: 'Кіру',
      signingIn: 'Кіруде...',
      createPasswordButton: 'Құпиясөз орнату',
      creatingPassword: 'Сақталуда...',
      passwordMismatch: 'Құпиясөздер сәйкес келмейді.',
      passwordMinLength: 'Құпиясөз кемінде 8 таңбадан тұруы керек.',
      logout: 'Шығу',
      refresh: 'Жаңарту',
      kpiTotal: 'Барлығы',
      kpiNew: 'Жаңа',
      kpiInProgress: 'Қаралуда',
      kpiResolved: 'Шешілді',
      kpiRejected: 'Қабылданбады',
      filterAll: 'Барлығы',
      searchPlaceholder: 'Бақылау коды бойынша іздеу...',
      emptyTitle: 'Өтінімдер табылмады',
      emptyBody: 'Таңдалған сүзгіге немесе іздеуге сәйкес өтінім жоқ.',
      clearFilters: 'Сүзгіні тазалау',
      colCode: 'Код',
      colCategory: 'Санат',
      colSummary: 'Сипаттама',
      colStatus: 'Мәртебе',
      colDate: 'Күні',
      colAction: 'Әрекет',
      reviewButton: 'Ашу',
      drawerTitle: 'Өтінім мәліметтері',
      closeDrawer: 'Жабу',
      replyLabel: 'Модератор жауабы (оқушыға көрінеді)',
      replyPlaceholder: 'Оқушыға түсінікті жауап жазыңыз...',
      rejectionReasonLabel: 'Бас тарту себебі (қабылдамау кезінде міндетті)',
      rejectionReasonPlaceholder: 'Неліктен орындау мүмкін емес екенін түсіндіріңіз...',
      rejectionRequiredError: 'Өтінімді қабылдамау үшін себебін міндетті түрде жазыңыз.',
      saveReplyOnly: 'Жауапты сақтау',
      moveToInProgress: 'Қаралуға ауыстыру',
      markResolved: 'Шешілді деп белгілеу',
      rejectRequest: 'Қабылдамау',
      terminalLockedNote:
        'Бұл өтінім соңғы мәртебеге жетті, оның күйін енді өзгертуге болмайды.',
      confirmTitle: 'Мәртебені өзгертуді растау',
      confirmCancel: 'Болдырмау',
      confirmProceed: 'Растау',
      confirmInProgressBody: 'Өтінімді «Жаңа» күйінен «Қаралуда» күйіне ауыстыру керек пе?',
      confirmResolveBody: 'Өтінімді «Шешілді» деп белгілеу керек пе? Соңғы күйді кері қайтару мүмкін емес.',
      confirmRejectBody: 'Көрсетілген себеппен өтінімнен бас тарту керек пе? Соңғы күйді кері қайтару мүмкін емес.',
      updatedSuccess: 'Өтінім сәтті жаңартылды.',
      loggedOutToast: 'Модератор панелінен шықтыңыз.',
    },
    footer: {
      schoolName: 'NISAssist.URA · Орал қаласындағы Назарбаев Зияткерлік мектебі',
      tagline: 'Оқушылардың өтінімдері мен ұсыныстары порталы',
    },
    common: {
      loading: 'Жүктелуде...',
      unexpectedError: 'Қате орын алды. Қайталап көріңіз.',
    },
  },

  ru: {
    nav: {
      submit: 'Подать обращение',
      track: 'Отследить статус',
      moderator: 'Модератор',
      menuOpen: 'Открыть меню',
      menuClose: 'Закрыть меню',
    },
    home: {
      identity: 'NISAssist.URA · НИШ Уральск · Поддержка учеников',
      headline: 'Делаем школу лучше — одно обращение за другим.',
      supporting: 'Поделитесь идеей, сообщите о проблеме и отслеживайте статус решения.',
      guideTitle: 'Как работает NISAssist.URA',
      step1Title: '01. Отправка без регистрации',
      step1Desc:
        'Опишите проблему в классе, поломку оборудования, предложение по столовой или школьную идею. Имя и аккаунт не требуются.',
      step2Title: '02. Сохраните код отслеживания',
      step2Desc:
        'После подтверждения записи в базе данных вы получите случайный код, например URA-4K8M-9P2X.',
      step3Title: '03. Следите за решением',
      step3Desc:
        'В любой момент проверьте текущий статус, ответ модератора и историю изменений по своему коду.',
      haveCodePrompt: 'Уже отправляли обращение?',
      goToTrack: 'Проверить статус',
      formTitle: 'Новое обращение ученика',
      formSubtitle: 'Выберите категорию и опишите, что требует внимания в НИШ Уральск.',
      categoryLabel: 'Категория',
      roomLabel: 'Кабинет или место',
      roomOptional: 'Необязательно',
      roomPlaceholder: 'Например: Кабинет 204, Библиотека, Столовая',
      descriptionLabel: 'Описание',
      descriptionPlaceholder:
        'Подробно опишите проблему или идею, точное место и как это влияет на учеников...',
      charactersRemaining: 'символов',
      anonymousNote:
        'Анонимная отправка · Не более 3 обращений с одного устройства за 60 минут.',
      submitButton: 'Отправить обращение',
      submitting: 'Отправка...',
      successTitle: 'Обращение сохранено',
      successSubtitle:
        'Ваше обращение записано. Сохраните код отслеживания — это единственный способ проверить статус позже.',
      trackingCodeLabel: 'Ваш код отслеживания',
      copyCode: 'Скопировать код',
      copied: 'Скопировано',
      saveNotice:
        'Поскольку NISAssist.URA не собирает имена или почту учеников, утерянный код восстановить невозможно.',
      trackNowButton: 'Отследить обращение',
      submitAnother: 'Отправить ещё одно',
      errorRequiredDescription: 'Пожалуйста, введите описание обращения.',
      errorTooLong: 'Описание не должно превышать 1000 символов.',
    },
    categories: {
      Equipment: 'Оборудование',
      Classroom: 'Кабинет',
      Cafeteria: 'Столовая',
      Idea: 'Идея',
      Other: 'Другое',
    },
    statuses: {
      NEW: 'Новое',
      IN_PROGRESS: 'В работе',
      RESOLVED: 'Решено',
      REJECTED: 'Отклонено',
    },
    track: {
      eyebrow: 'НИШ Уральск · Поиск обращения',
      title: 'Отслеживание обращения',
      subtitle:
        'Введите код отслеживания, полученный после отправки, чтобы увидеть статус и ответ модератора.',
      inputLabel: 'Код отслеживания',
      inputPlaceholder: 'URA-4K8M-9P2X',
      searchButton: 'Проверить',
      searching: 'Поиск...',
      idleHint: 'Код имеет формат URA-XXXX-XXXX и не зависит от регистра.',
      copyCode: 'Скопировать код',
      submittedOn: 'Отправлено',
      updatedOn: 'Обновлено',
      roomPrefix: 'Место',
      noRoom: 'Не указано',
      descriptionHeading: 'Текст обращения',
      moderatorReplyHeading: 'Ответ модератора',
      noReplyYet: 'Ответ модератора ещё не добавлен.',
      rejectionReasonHeading: 'Причина отклонения',
      timelineHeading: 'История статусов',
      invalidCodeError: 'Введите корректный код отслеживания (например, URA-4K8M-9P2X).',
      notFoundTitle: 'Код не найден',
      notFoundBody:
        'Обращение с таким кодом не найдено. Проверьте правильность всех символов.',
      serverUnavailableTitle: 'Сервис временно недоступен',
      serverUnavailableBody:
        'Не удалось связаться с базой данных. Пожалуйста, повторите попытку позже.',
    },
    admin: {
      eyebrow: 'НИШ Уральск · Панель модерации',
      title: 'Панель модератора',
      subtitle: 'Просмотр обращений учеников, ответы и управление этапами обработки.',
      loginTitle: 'Вход для модератора',
      loginSubtitle: 'Введите пароль модератора из серверных настроек для доступа к обращениям.',
      setupTitle: 'Первичная настройка пароля',
      setupSubtitle:
        'Переменная окружения MODERATOR_PASSWORD ещё не задана. Задайте начальный пароль для защиты /admin.',
      passwordLabel: 'Пароль модератора',
      confirmPasswordLabel: 'Подтвердите пароль',
      setupHint:
        'Минимум 8 символов. Если позже задать MODERATOR_PASSWORD в секретах сервера, он будет иметь приоритет.',
      signInButton: 'Войти',
      signingIn: 'Вход...',
      createPasswordButton: 'Сохранить пароль',
      creatingPassword: 'Сохранение...',
      passwordMismatch: 'Пароли не совпадают.',
      passwordMinLength: 'Пароль должен содержать минимум 8 символов.',
      logout: 'Выйти',
      refresh: 'Обновить',
      kpiTotal: 'Всего',
      kpiNew: 'Новые',
      kpiInProgress: 'В работе',
      kpiResolved: 'Решено',
      kpiRejected: 'Отклонено',
      filterAll: 'Все',
      searchPlaceholder: 'Поиск по коду отслеживания...',
      emptyTitle: 'Обращения не найдены',
      emptyBody: 'Нет обращений, соответствующих выбранному фильтру или коду.',
      clearFilters: 'Сбросить фильтры',
      colCode: 'Код',
      colCategory: 'Категория',
      colSummary: 'Описание',
      colStatus: 'Статус',
      colDate: 'Дата',
      colAction: 'Действие',
      reviewButton: 'Открыть',
      drawerTitle: 'Детали обращения',
      closeDrawer: 'Закрыть панель',
      replyLabel: 'Ответ модератора (виден ученику)',
      replyPlaceholder: 'Напишите понятный ответ или комментарий для ученика...',
      rejectionReasonLabel: 'Причина отклонения (обязательно при отклонении)',
      rejectionReasonPlaceholder: 'Укажите причину, по которой обращение не может быть выполнено...',
      rejectionRequiredError: 'Укажите непустую причину отклонения перед изменением статуса.',
      saveReplyOnly: 'Сохранить ответ',
      moveToInProgress: 'Взять в работу',
      markResolved: 'Отметить как решённое',
      rejectRequest: 'Отклонить',
      terminalLockedNote:
        'Обращение находится в финальном статусе и больше не может быть изменено.',
      confirmTitle: 'Подтверждение смены статуса',
      confirmCancel: 'Отмена',
      confirmProceed: 'Подтвердить',
      confirmInProgressBody: 'Перевести обращение из «Новое» в «В работе»?',
      confirmResolveBody: 'Отметить обращение как «Решено»? Финальный статус нельзя отменить.',
      confirmRejectBody: 'Отклонить обращение с указанной причиной? Финальный статус нельзя отменить.',
      updatedSuccess: 'Обращение успешно обновлено.',
      loggedOutToast: 'Вы вышли из панели модератора.',
    },
    footer: {
      schoolName: 'NISAssist.URA · Назарбаев Интеллектуальная школа, г. Уральск',
      tagline: 'Портал обращений и предложений учеников',
    },
    common: {
      loading: 'Загрузка...',
      unexpectedError: 'Произошла ошибка. Попробуйте ещё раз.',
    },
  },
};

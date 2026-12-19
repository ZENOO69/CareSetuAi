export type AppLanguage = 'en' | 'hi' | 'mr';

export const LANGUAGE_LABELS: Record<AppLanguage, string> = {
  en: 'English',
  hi: 'हिन्दी',
  mr: 'मराठी',
};

export const LANGUAGE_LOCALES: Record<AppLanguage, string> = {
  en: 'en-IN',
  hi: 'hi-IN',
  mr: 'mr-IN',
};

export interface Translations {
  brandName: string;
  brandTagline: string;
  skipToContent: string;
  nav: {
    home: string;
    dashboard: string;
    myDay: string;
    today: string;
    schedule: string;
    handovers: string;
    wellness: string;
    family: string;
    recordBook: string;
    settings: string;
    signIn: string;
    signOut: string;
    caregiverView: string;
  };
  landing: {
    eyebrow: string;
    title: string;
    subtitle: string;
    openElderBtn: string;
    openTodayBtn: string;
    openHandoversBtn: string;
    elderFirstTitle: string;
    elderFirstDesc: string;
    pillarsHeading: string;
    pillar1Title: string;
    pillar1Desc: string;
    pillar2Title: string;
    pillar2Desc: string;
    pillar3Title: string;
    pillar3Desc: string;
    pillar4Title: string;
    pillar4Desc: string;
    toolsHeading: string;
    toolsDesc: string;
  };
  elder: {
    eyebrow: string;
    greeting: string;
    standardText: string;
    largerText: string;
    updateSchedule: string;
    updating: string;
    now: string;
    next: string;
    helpingYou: string;
    fullSchedule: string;
    allDone: string;
    timeLabel: string;
    withLabel: string;
    statusCompleted: string;
    statusDueNow: string;
    statusUpcoming: string;
    needHelpBtn: string;
    helpDialogTitle: string;
    helpDialogDesc: string;
    confirmHelpBtn: string;
    cancelBtn: string;
    loadErrorTitle: string;
    tryAgain: string;
  };
  today: {
    eyebrow: string;
    fallbackTitle: string;
    signedInAs: string;
    timeZone: string;
    handoversBtn: string;
    nextUp: string;
    duePrefix: string;
    responsiblePrefix: string;
    manageTask: string;
    allTasksTitle: string;
    emptyTitle: string;
    emptyDesc: string;
    openAndHandover: string;
    viewDetails: string;
    whenLabel: string;
    completedAt: string;
    loadError: string;
    retry: string;
  };
  handovers: {
    eyebrow: string;
    title: string;
    subtitle: string;
    backToToday: string;
    incomingTitle: string;
    noIncoming: string;
    outgoingTitle: string;
    noOutgoing: string;
    accept: string;
    decline: string;
    saving: string;
    fromPrefix: string;
    waitingForPrefix: string;
    ownerStaysNote: string;
    recentLogTitle: string;
  };
  status: {
    done: string;
    pendingHandover: string;
    overdue: string;
    open: string;
    connected: string;
    offline: string;
    lastUpdated: string;
    notSynced: string;
    refresh: string;
    refreshing: string;
  };
  settings: {
    eyebrow: string;
    title: string;
    languageTitle: string;
    languageDesc: string;
    appearanceTitle: string;
    appearanceDesc: string;
    themeLight: string;
    themeDark: string;
    themeSystem: string;
    elderAccessTitle: string;
    elderAccessDesc: string;
    elderLargeOn: string;
    elderLargeOff: string;
    privacyTitle: string;
    privacyDesc: string;
  };
  common: {
    footerLeft: string;
    footerRight: string;
    notFoundTitle: string;
    notFoundDesc: string;
    goHome: string;
    openToday: string;
  };
  assistant: {
    triggerLabel: string;
    title: string;
    subtitle: string;
    voiceLabel: string;
    listeningLabel: string;
    stopVoiceLabel: string;
    autoSendVoice: string;
    unsupportedVoice: string;
    placeholder: string;
    sendLabel: string;
    sendingLabel: string;
    closeLabel: string;
    welcomeReply: string;
    urgentActionLabel: string;
    disclaimer: string;
  };
}

export const TRANSLATIONS: Record<AppLanguage, Translations> = {
  en: {
    brandName: 'Elder Care AI',
    brandTagline: 'Home Elder Care',
    skipToContent: 'Skip to main content',
    nav: {
      home: 'Home',
      dashboard: 'Dashboard',
      myDay: 'My Day',
      today: 'Today',
      schedule: 'Schedule',
      handovers: 'Handovers',
      wellness: 'Wellness',
      family: 'Family',
      recordBook: 'Record Book',
      settings: 'Settings',
      signIn: 'Sign in',
      signOut: 'Sign out',
      caregiverView: 'Caregiver View',
    },
    landing: {
      eyebrow: 'Home Elder Care Coordination',
      title: 'A calm daily plan for older adults and their family.',
      subtitle:
        'Keep routines, meals, clinic visits, and caregiver handovers in one clear place so everyone knows what is next and who is helping.',
      openElderBtn: 'Open My Day (For Older Adult)',
      openTodayBtn: 'Open Caregiver Today',
      openHandoversBtn: 'Review Handovers',
      elderFirstTitle: 'Designed for comfort and clarity',
      elderFirstDesc:
        'Large readable print (19–20 px), 48 px touch buttons, high contrast, and full support for English, Hindi, and Marathi.',
      pillarsHeading: 'Built for everyday family care',
      pillar1Title: 'One clear owner',
      pillar1Desc: 'Every task shows a single responsible caregiver and its local due time.',
      pillar2Title: 'Safe handovers',
      pillar2Desc:
        'Responsibility stays with the current caregiver until the next family member accepts.',
      pillar3Title: 'Calm older-adult view',
      pillar3Desc: 'Shows Now, Next, and who is helping—without cluttered caregiver controls.',
      pillar4Title: 'Protected records & SOS',
      pillar4Desc: 'Encrypted wellness notes, SHA-256 history ledger, and quick family SOS alerts.',
      toolsHeading: 'Household tools',
      toolsDesc:
        'Manage daily schedules, log wellness observations, invite family members, or check the tamper-evident record book.',
    },
    elder: {
      eyebrow: 'My Day',
      greeting: 'Hello, Family Elder',
      standardText: 'Standard text (19px)',
      largerText: 'Larger text (20px)',
      updateSchedule: 'Update schedule',
      updating: 'Updating...',
      now: 'Now',
      next: 'Next',
      helpingYou: 'Helping you',
      fullSchedule: "Today's full schedule",
      allDone: "All of today's care tasks are complete.",
      timeLabel: 'Time',
      withLabel: 'With',
      statusCompleted: 'Completed',
      statusDueNow: 'Due now',
      statusUpcoming: 'Upcoming',
      needHelpBtn: 'I need family help (SOS)',
      helpDialogTitle: 'Send a help alert to your family?',
      helpDialogDesc:
        'This immediately alerts your family caregivers and logs an urgent help request.',
      confirmHelpBtn: 'Yes, alert my family now',
      cancelBtn: 'Cancel',
      loadErrorTitle: 'Could not load your schedule',
      tryAgain: 'Try again',
    },
    today: {
      eyebrow: 'Caregiver Workspace · Today',
      fallbackTitle: 'Daily Care Schedule',
      signedInAs: 'Signed in as',
      timeZone: 'Time zone',
      handoversBtn: 'Handovers',
      nextUp: 'Next up',
      duePrefix: 'Due',
      responsiblePrefix: 'Responsible',
      manageTask: 'Manage task',
      allTasksTitle: 'All tasks today',
      emptyTitle: 'No tasks scheduled for today',
      emptyDesc:
        'When routines, household chores, or appointments are scheduled, they will appear here.',
      openAndHandover: 'Open & handover',
      viewDetails: 'View details',
      whenLabel: 'When',
      completedAt: 'Completed at',
      loadError: "Unable to load today's schedule",
      retry: 'Retry',
    },
    handovers: {
      eyebrow: 'Caregiver Coordination',
      title: 'Handovers',
      subtitle:
        'Accept or decline handover requests sent to you. The original owner stays responsible until you accept.',
      backToToday: 'Back to Today',
      incomingTitle: 'Incoming for',
      noIncoming: 'No incoming handover requests right now.',
      outgoingTitle: 'Outgoing from',
      noOutgoing: 'No outgoing handover requests pending.',
      accept: 'Accept',
      decline: 'Decline',
      saving: 'Saving...',
      fromPrefix: 'From',
      waitingForPrefix: 'Waiting for',
      ownerStaysNote: 'You remain responsible until accepted.',
      recentLogTitle: 'Recent Handover & Task Log',
    },
    status: {
      done: 'Done',
      pendingHandover: 'Handover pending',
      overdue: 'Overdue',
      open: 'Open',
      connected: 'Connected',
      offline: 'Offline — showing last loaded view',
      lastUpdated: 'Last updated',
      notSynced: 'Not synced yet',
      refresh: 'Refresh',
      refreshing: 'Refreshing',
    },
    settings: {
      eyebrow: 'Preferences',
      title: 'Settings',
      languageTitle: 'Language (English / हिन्दी / मराठी)',
      languageDesc: 'Choose the display language for older adults and family caregivers.',
      appearanceTitle: 'Appearance & Theme',
      appearanceDesc: 'High-contrast themes designed for clear readability.',
      themeLight: 'Light (Warm Paper)',
      themeDark: 'Dark (Low Glare)',
      themeSystem: 'Match System',
      elderAccessTitle: 'Older Adult Reading Size',
      elderAccessDesc: 'Adjust text size on the My Day view between 19 px and 20 px.',
      elderLargeOn: 'Large text enabled (20 px)',
      elderLargeOff: 'Enable extra-large text (20 px)',
      privacyTitle: 'Privacy & Data Handling',
      privacyDesc:
        'Care notes are encrypted on the server and cleared from memory on sign-out.',
    },
    common: {
      footerLeft: 'Elder Care AI · Simple, privacy-conscious home elder care',
      footerRight: 'Accessible in English, हिन्दी, and मराठी',
      notFoundTitle: '404 — Page not found',
      notFoundDesc: 'The Elder Care AI page you requested does not exist or has moved.',
      goHome: 'Go to Home',
      openToday: 'Open Dashboard',
    },
    assistant: {
      triggerLabel: 'Health AI',
      title: 'Elder Care AI Health',
      subtitle: 'Routine guidance, wellness notes, and voice help',
      voiceLabel: 'Voice input',
      listeningLabel: 'Listening...',
      stopVoiceLabel: 'Stop listening',
      autoSendVoice: 'Auto-send speech',
      unsupportedVoice: 'Voice speech-to-text is not supported in this browser. You can type or tap a quick prompt.',
      placeholder: 'Ask about medicines, hydration, wellness notes, or symptoms...',
      sendLabel: 'Send',
      sendingLabel: 'Thinking...',
      closeLabel: 'Close assistant',
      welcomeReply:
        'Hello! I am Elder Care AI Health Assistant. Ask about today’s medicines, routines, wellness notes, or tap the top-right microphone to speak.',
      urgentActionLabel: 'Trigger One-Tap SOS Now',
      disclaimer:
        'General wellness & care coordination guidance — not a medical diagnosis. In an emergency, use SOS or call 108/112.',
    },
  },
  hi: {
    brandName: 'एल्डर केयर AI',
    brandTagline: 'घरेलू वरिष्ठ देखभाल',
    skipToContent: 'मुख्य सामग्री पर जाएँ',
    nav: {
      home: 'होम',
      dashboard: 'डैशबोर्ड',
      myDay: 'मेरा दिन',
      today: 'आज',
      schedule: 'समय-सारणी',
      handovers: 'हैंडओवर',
      wellness: 'स्वास्थ्य डायरी',
      family: 'परिवार',
      recordBook: 'रिकॉर्ड बुक',
      settings: 'सेटिंग्स',
      signIn: 'साइन इन',
      signOut: 'साइन आउट',
      caregiverView: 'देखभालकर्ता दृश्य',
    },
    landing: {
      eyebrow: 'घरेलू वरिष्ठ देखभाल समन्वय',
      title: 'बुजुर्गों और परिवार के लिए एक सरल दैनिक योजना।',
      subtitle:
        'रोज़मर्रा की दिनचर्या, दवाइयाँ, डॉक्टर की विज़िट और देखभाल की ज़िम्मेदारी एक स्पष्ट स्थान पर रखें ताकि सभी को पता रहे कि आगे क्या है और कौन मदद कर रहा है।',
      openElderBtn: 'मेरा दिन खोलें (वरिष्ठ जन के लिए)',
      openTodayBtn: 'आज की देखभाल खोलें',
      openHandoversBtn: 'हैंडओवर देखें',
      elderFirstTitle: 'आराम और स्पष्टता के लिए बनाया गया',
      elderFirstDesc:
        'बड़े पढ़ने योग्य अक्षर (19–20 px), 48 px बड़े बटन, उच्च कंट्रास्ट और हिंदी, मराठी व अंग्रेज़ी भाषा का समर्थन।',
      pillarsHeading: 'दैनिक पारिवारिक देखभाल के लिए',
      pillar1Title: 'एक स्पष्ट ज़िम्मेदार व्यक्ति',
      pillar1Desc: 'हर कार्य पर एक देखभालकर्ता का नाम और समय स्पष्ट दिखता है।',
      pillar2Title: 'सुरक्षित हैंडओवर',
      pillar2Desc: 'जब तक दूसरा सदस्य स्वीकार न करे, ज़िम्मेदारी वर्तमान सदस्य के पास रहती है।',
      pillar3Title: 'सरल वरिष्ठ दृश्य',
      pillar3Desc: 'अभी, अगला और मदद करने वाले व्यक्ति को बिना किसी जटिलता के दिखाता है।',
      pillar4Title: 'सुरक्षित रिकॉर्ड व SOS',
      pillar4Desc: 'एन्क्रिप्टेड स्वास्थ्य नोट्स, SHA-256 रिकॉर्ड बुक और त्वरित पारिवारिक SOS अलर्ट।',
      toolsHeading: 'परिवार के उपकरण',
      toolsDesc: 'समय-सारणी जोड़ें, स्वास्थ्य नोट्स लिखें, परिवार जोड़ें या रिकॉर्ड बुक देखें।',
    },
    elder: {
      eyebrow: 'मेरा दिन',
      greeting: 'नमस्ते, वरिष्ठ सदस्य',
      standardText: 'सामान्य अक्षर (19px)',
      largerText: 'बड़े अक्षर (20px)',
      updateSchedule: 'समय-सारणी अपडेट करें',
      updating: 'अपडेट हो रहा है...',
      now: 'अभी',
      next: 'अगला',
      helpingYou: 'आपकी मदद के लिए',
      fullSchedule: 'आज का पूरा कार्यक्रम',
      allDone: 'आज के सभी कार्य पूरे हो चुके हैं।',
      timeLabel: 'समय',
      withLabel: 'सहायक',
      statusCompleted: 'पूरा हुआ',
      statusDueNow: 'अभी बाकी है',
      statusUpcoming: 'आने वाला',
      needHelpBtn: 'परिवार की मदद चाहिए (SOS)',
      helpDialogTitle: 'क्या परिवार को तुरंत सहायता संदेश भेजें?',
      helpDialogDesc: 'यह आपके परिवार के देखभालकर्ताओं को तुरंत सूचना भेजेगा।',
      confirmHelpBtn: 'हाँ, परिवार को तुरंत सूचित करें',
      cancelBtn: 'रद्द करें',
      loadErrorTitle: 'कार्यक्रम लोड नहीं हो सका',
      tryAgain: 'पुनः प्रयास करें',
    },
    today: {
      eyebrow: 'देखभाल कार्यक्षेत्र · आज',
      fallbackTitle: 'दैनिक देखभाल योजना',
      signedInAs: 'लॉगिन उपयोगकर्ता',
      timeZone: 'समय क्षेत्र',
      handoversBtn: 'हैंडओवर',
      nextUp: 'अगला कार्य',
      duePrefix: 'समय',
      responsiblePrefix: 'ज़िम्मेदार',
      manageTask: 'कार्य संभालें',
      allTasksTitle: 'आज के सभी कार्य',
      emptyTitle: 'आज के लिए कोई कार्य नहीं है',
      emptyDesc: 'दिनचर्या या अपॉइंटमेंट जोड़ने पर वे यहाँ दिखाई देंगे।',
      openAndHandover: 'खोलें व हैंडओवर',
      viewDetails: 'विवरण देखें',
      whenLabel: 'कब',
      completedAt: 'पूर्ण समय',
      loadError: 'आज का कार्यक्रम लोड नहीं हो सका',
      retry: 'पुनः प्रयास करें',
    },
    handovers: {
      eyebrow: 'देखभाल समन्वय',
      title: 'हैंडओवर अनुरोध',
      subtitle:
        'आपको भेजे गए कार्य अनुरोध स्वीकार या अस्वीकार करें। स्वीकार करने तक मूल सदस्य ज़िम्मेदार रहता है।',
      backToToday: 'आज पर वापस जाएँ',
      incomingTitle: 'आए हुए अनुरोध',
      noIncoming: 'अभी कोई नया हैंडओवर अनुरोध नहीं है।',
      outgoingTitle: 'भेजे गए अनुरोध',
      noOutgoing: 'कोई लंबित भेजा गया अनुरोध नहीं है।',
      accept: 'स्वीकार करें',
      decline: 'अस्वीकार करें',
      saving: 'सहेजा जा रहा है...',
      fromPrefix: 'प्रेषक',
      waitingForPrefix: 'प्रतीक्षा है',
      ownerStaysNote: 'स्वीकार होने तक आप ही ज़िम्मेदार रहेंगे।',
      recentLogTitle: 'हालिया हैंडओवर व कार्य लॉग',
    },
    status: {
      done: 'पूर्ण',
      pendingHandover: 'हैंडओवर लंबित',
      overdue: 'समय बीत गया',
      open: 'बाकी',
      connected: 'जुड़ा हुआ',
      offline: 'ऑफ़लाइन — पिछला लोड किया दृश्य',
      lastUpdated: 'अंतिम अपडेट',
      notSynced: 'अभी सिंक नहीं हुआ',
      refresh: 'रिफ्रेश',
      refreshing: 'रिफ्रेश हो रहा है',
    },
    settings: {
      eyebrow: 'प्राथमिकताएँ',
      title: 'सेटिंग्स',
      languageTitle: 'भाषा (English / हिन्दी / मराठी)',
      languageDesc: 'बुजुर्गों और परिवार के लिए स्क्रीन की भाषा चुनें।',
      appearanceTitle: 'थीम और दिखावट',
      appearanceDesc: 'स्पष्ट पढ़ने के लिए उच्च-कंट्रास्ट थीम।',
      themeLight: 'हल्का (वॉर्म पेपर)',
      themeDark: 'गहरा (कम चमक)',
      themeSystem: 'सिस्टम के अनुसार',
      elderAccessTitle: 'वरिष्ठ पठन आकार',
      elderAccessDesc: 'मेरा दिन पृष्ठ पर अक्षरों का आकार 19 px से 20 px चुनें।',
      elderLargeOn: 'बड़े अक्षर चालू (20 px)',
      elderLargeOff: 'अतिरिक्त बड़े अक्षर चालू करें (20 px)',
      privacyTitle: 'गोपनीयता व डेटा सुरक्षा',
      privacyDesc: 'सभी स्वास्थ्य नोट्स सर्वर पर एन्क्रिप्ट किए जाते हैं।',
    },
    common: {
      footerLeft: 'एल्डर केयर AI · सरल और सुरक्षित घरेलू वरिष्ठ देखभाल',
      footerRight: 'English, हिन्दी और मराठी में उपलब्ध',
      notFoundTitle: '404 — पृष्ठ नहीं मिला',
      notFoundDesc: 'आप जो पृष्ठ खोज रहे हैं वह उपलब्ध नहीं है।',
      goHome: 'होम पर जाएँ',
      openToday: 'डैशबोर्ड खोलें',
    },
    assistant: {
      triggerLabel: 'स्वास्थ्य AI',
      title: 'एल्डर केयर स्वास्थ्य AI',
      subtitle: 'दैनिक देखभाल सलाह व आवाज़ (Speech-to-Text) सहायता',
      voiceLabel: 'आवाज़ से लिखें',
      listeningLabel: 'सुन रहा है...',
      stopVoiceLabel: 'बोलना रोकें',
      autoSendVoice: 'बोलने पर स्वतः भेजें',
      unsupportedVoice: 'इस ब्राउज़र में स्पीच-टू-टेक्स्ट समर्थित नहीं है। कृपया टाइप करें या सुझाव चुनें।',
      placeholder: 'दवाइयों, पानी पीने, स्वास्थ्य डायरी या लक्षणों के बारे में पूछें...',
      sendLabel: 'भेजें',
      sendingLabel: 'उत्तर तैयार हो रहा है...',
      closeLabel: 'सहायक बंद करें',
      welcomeReply:
        'नमस्ते! मैं एल्डर केयर AI स्वास्थ्य सहायक हूँ। आज की दवाइयों, दिनचर्या या स्वास्थ्य नोट्स के बारे में पूछें, या ऊपर दाईं ओर माइक दबाकर बोलें।',
      urgentActionLabel: 'तुरंत One-Tap SOS भेजें',
      disclaimer:
        'यह केवल सामान्य देखभाल मार्गदर्शन है — चिकित्सकीय निदान नहीं। आपात स्थिति में SOS या 108/112 उपयोग करें।',
    },
  },
  mr: {
    brandName: 'एल्डर केअर AI',
    brandTagline: 'घरगुती ज्येष्ठ काळजी',
    skipToContent: 'मुख्य मजकुरावर जा',
    nav: {
      home: 'मुख्यपृष्ठ',
      dashboard: 'डॅशबोर्ड',
      myDay: 'माझा दिवस',
      today: 'आज',
      schedule: 'वेळापत्रक',
      handovers: 'हँडओव्हर',
      wellness: 'आरोग्य डायरी',
      family: 'कुटुंब',
      recordBook: 'नोंदवही',
      settings: 'सेटिंग्ज',
      signIn: 'साइन इन',
      signOut: 'साइन आऊट',
      caregiverView: 'काळजीवाहक दृश्य',
    },
    landing: {
      eyebrow: 'घरगुती ज्येष्ठ काळजी समन्वय',
      title: 'ज्येष्ठ नागरिक आणि कुटुंबासाठी शांत व सोपे दैनंदिन नियोजन.',
      subtitle:
        'रोजची कामे, औषधे, डॉक्टरांच्या भेटी आणि जबाबदारीचे हँडओव्हर एका ठिकाणी ठेवा—पुढे काय आहे आणि कोण मदत करत आहे हे सर्वांना स्पष्ट दिसते.',
      openElderBtn: 'माझा दिवस उघडा (ज्येष्ठांसाठी)',
      openTodayBtn: 'काळजीवाहक आज उघडा',
      openHandoversBtn: 'हँडओव्हर पहा',
      elderFirstTitle: 'आराम आणि स्पष्टतेसाठी रचना',
      elderFirstDesc:
        'मोठा वाचनीय मजकूर (19–20 px), 48 px मोठी बटणे, उच्च कॉन्ट्रास्ट आणि मराठी, हिंदी व इंग्रजी भाषा सुविधा.',
      pillarsHeading: 'रोजच्या कौटुंबिक काळजीसाठी',
      pillar1Title: 'एक स्पष्ट जबाबदार व्यक्ती',
      pillar1Desc: 'प्रत्येक कामावर एका काळजीवाहकाचे नाव आणि वेळ स्पष्ट दिसते.',
      pillar2Title: 'सुरक्षित हँडओव्हर',
      pillar2Desc: 'पुढील सदस्य स्वीकारेपर्यंत मूळ सदस्याकडेच जबाबदारी राहते.',
      pillar3Title: 'सोपे ज्येष्ठ दृश्य',
      pillar3Desc: 'आता, पुढे आणि कोण मदत करत आहे हे गोंधळाशिवाय दाखवते.',
      pillar4Title: 'सुरक्षित नोंदी आणि SOS',
      pillar4Desc: 'एनक्रिप्टेड आरोग्य नोंदी, SHA-256 नोंदवही आणि तात्काळ कौटुंबिक SOS.',
      toolsHeading: 'कौटुंबिक साधने',
      toolsDesc: 'वेळापत्रक तयार करा, आरोग्य नोंदी ठेवा, कुटुंबीय जोडा किंवा नोंदवही पहा.',
    },
    elder: {
      eyebrow: 'माझा दिवस',
      greeting: 'नमस्कार, ज्येष्ठ सदस्य',
      standardText: 'सामान्य अक्षरे (19px)',
      largerText: 'मोठी अक्षरे (20px)',
      updateSchedule: 'वेळापत्रक अद्यतनित करा',
      updating: 'अद्यतनित होत आहे...',
      now: 'आता',
      next: 'पुढे',
      helpingYou: 'तुमच्या मदतीसाठी',
      fullSchedule: 'आजचे संपूर्ण वेळापत्रक',
      allDone: 'आजची सर्व कामे पूर्ण झाली आहेत.',
      timeLabel: 'वेळ',
      withLabel: 'सोबत',
      statusCompleted: 'पूर्ण झाले',
      statusDueNow: 'आता वेळ झाली आहे',
      statusUpcoming: 'येणारे',
      needHelpBtn: 'कुटुंबाची मदत हवी आहे (SOS)',
      helpDialogTitle: 'कुटुंबाला तातडीचा संदेश पाठवायचा का?',
      helpDialogDesc: 'यामुळे तुमच्या कुटुंबातील काळजीवाहकांना तात्काळ सूचना मिळेल.',
      confirmHelpBtn: 'होय, कुटुंबाला कळवा',
      cancelBtn: 'रद्द करा',
      loadErrorTitle: 'वेळापत्रक लोड होऊ शकले नाही',
      tryAgain: 'पुन्हा प्रयत्न करा',
    },
    today: {
      eyebrow: 'काळजीवाहक विभाग · आज',
      fallbackTitle: 'दैनिक काळजी वेळापत्रक',
      signedInAs: 'सध्याचे खाते',
      timeZone: 'वेळ क्षेत्र',
      handoversBtn: 'हँडओव्हर',
      nextUp: 'पुढील काम',
      duePrefix: 'वेळ',
      responsiblePrefix: 'जबाबदार',
      manageTask: 'काम पहा',
      allTasksTitle: 'आजची सर्व कामे',
      emptyTitle: 'आजसाठी कोणतेही काम नाही',
      emptyDesc: 'नवीन कामे किंवा भेटी जोडल्यावर त्या येथे दिसतील.',
      openAndHandover: 'उघडा व हँडओव्हर',
      viewDetails: 'तपशील पहा',
      whenLabel: 'कधी',
      completedAt: 'पूर्ण वेळ',
      loadError: 'आजचे वेळापत्रक लोड होऊ शकले नाही',
      retry: 'पुन्हा प्रयत्न करा',
    },
    handovers: {
      eyebrow: 'काळजी समन्वय',
      title: 'हँडओव्हर विनंत्या',
      subtitle:
        'तुम्हाला आलेल्या कामाच्या विनंत्या स्वीकारा किंवा नाकारा. स्वीकार होईपर्यंत मूळ व्यक्ती जबाबदार राहते.',
      backToToday: 'आजवर परत जा',
      incomingTitle: 'आलेल्या विनंत्या',
      noIncoming: 'सध्या कोणतीही नवीन विनंती नाही.',
      outgoingTitle: 'पाठवलेल्या विनंत्या',
      noOutgoing: 'कोणतीही प्रलंबित विनंती नाही.',
      accept: 'स्वीकारा',
      decline: 'नाकारा',
      saving: 'जतन होत आहे...',
      fromPrefix: 'कडून',
      waitingForPrefix: 'प्रतीक्षा',
      ownerStaysNote: 'स्वीकार होईपर्यंत तुम्हीच जबाबदार आहात.',
      recentLogTitle: 'अलीकडील हँडओव्हर व काम नोंद',
    },
    status: {
      done: 'पूर्ण',
      pendingHandover: 'हँडओव्हर प्रलंबित',
      overdue: 'वेळ उलटली',
      open: 'बाकी',
      connected: 'जोडलेले',
      offline: 'ऑफलाइन — मागील माहिती दिसत आहे',
      lastUpdated: 'शेवटचे अद्यतन',
      notSynced: 'अद्याप सिंक नाही',
      refresh: 'रिफ्रेश',
      refreshing: 'रिफ्रेश होत आहे',
    },
    settings: {
      eyebrow: 'प्राधान्ये',
      title: 'सेटिंग्ज',
      languageTitle: 'भाषा (English / हिन्दी / मराठी)',
      languageDesc: 'ज्येष्ठ आणि कुटुंबीयांसाठी प्रदर्शनाची भाषा निवडा.',
      appearanceTitle: 'थीम आणि रंगसंगती',
      appearanceDesc: 'स्पष्ट वाचनासाठी उच्च-कॉन्ट्रास्ट थीम.',
      themeLight: 'फिकट (वॉर्म पेपर)',
      themeDark: 'गडद (कमी प्रकाश)',
      themeSystem: 'सिस्टमप्रमाणे',
      elderAccessTitle: 'ज्येष्ठांसाठी अक्षर आकार',
      elderAccessDesc: 'माझा दिवस दृश्यासाठी 19 px किंवा 20 px आकार निवडा.',
      elderLargeOn: 'मोठे अक्षर सुरू (20 px)',
      elderLargeOff: 'अतिरिक्त मोठे अक्षर सुरू करा (20 px)',
      privacyTitle: 'गोपनीयता आणि डेटा सुरक्षा',
      privacyDesc: 'सर्व आरोग्य नोंदी सर्व्हरवर एनक्रिप्टेड ठेवल्या जातात.',
    },
    common: {
      footerLeft: 'एल्डर केअर AI · सोपी, गोपनीय घरगुती ज्येष्ठ काळजी',
      footerRight: 'English, हिन्दी आणि मराठी भाषेत उपलब्ध',
      notFoundTitle: '404 — पृष्ठ सापडले नाही',
      notFoundDesc: 'तुम्ही शोधत असलेले पृष्ठ उपलब्ध नाही.',
      goHome: 'मुख्यपृष्ठावर जा',
      openToday: 'डॅशबोर्ड उघडा',
    },
    assistant: {
      triggerLabel: 'आरोग्य AI',
      title: 'एल्डर केअर आरोग्य AI',
      subtitle: 'दैनंदिन काळजी माहिती व आवाज (Speech-to-Text) मदत',
      voiceLabel: 'आवाजाने बोला',
      listeningLabel: 'ऐकत आहे...',
      stopVoiceLabel: 'बोलणे थांबवा',
      autoSendVoice: 'बोलल्यावर लगेच पाठवा',
      unsupportedVoice: 'या ब्राउझरमध्ये स्पीच-टू-टेक्स्ट उपलब्ध नाही. कृपया टाइप करा किंवा सूचना निवडा.',
      placeholder: 'औषधे, पाणी, आरोग्य डायरी किंवा लक्षणांबद्दल विचारा...',
      sendLabel: 'पाठवा',
      sendingLabel: 'उत्तर तयार होत आहे...',
      closeLabel: 'सहाय्यक बंद करा',
      welcomeReply:
        'नमस्कार! मी एल्डर केअर AI आरोग्य सहाय्यक आहे. आजची औषधे, दिनचर्या किंवा आरोग्य नोंदींबद्दल विचारा, किंवा वर उजव्या कोपऱ्यातील माइक दाबून बोला.',
      urgentActionLabel: 'तातडीचा One-Tap SOS पाठवा',
      disclaimer:
        'ही केवळ सामान्य काळजी माहिती आहे — वैद्यकीय निदान नाही. आणीबाणीत SOS किंवा 108/112 वापरा.',
    },
  },
};

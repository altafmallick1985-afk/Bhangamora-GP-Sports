import type { Language } from '../types/sports';

export interface TranslationDictionary {
  brandName: string;
  brandSubtitle: string;
  nav: {
    home: string;
    events: string;
    entryLogin: string;
    adminLogin: string;
    menu: string;
    closeMenu: string;
  };
  home: {
    kicker: string;
    heroTitle: string;
    heroDescription: string;
    primaryCta: string;
    secondaryCta: string;
    levelSectionTitle: string;
    levelSectionSubtitle: string;
    circleCardTitle: string;
    circleCardMeta: string;
    circleCardDesc: string;
    circleCardBtn: string;
    gpCardTitle: string;
    gpCardMeta: string;
    gpCardDesc: string;
    gpCardBtn: string;
    eventsSectionTitle: string;
    eventsSectionSubtitle: string;
    categoriesLabel: string;
    boysAndGirls: string;
    ruleLabel: string;
    workflowSectionTitle: string;
    workflowSectionSubtitle: string;
    workflowSteps: {
      index: string;
      title: string;
      desc: string;
    }[];
    footerTagline: string;
    footerCopyright: string;
  };
  entryLogin: {
    backHome: string;
    kicker: string;
    title: string;
    subtitle: string;
    stepPrompt: string;
    circleTitle: string;
    circleSubtitle: string;
    circlePoints: string[];
    circleAction: string;
    gpTitle: string;
    gpSubtitle: string;
    gpPoints: string[];
    gpAction: string;
    separationNoticeTitle: string;
    separationNoticeDesc: string;
    accountNoteTitle: string;
    accountNoteSignedOut: string;
    accountNoteSignedIn: string;
    signInGoogle: string;
    signOut: string;
  };
  entryDashboard: {
    circleBadge: string;
    gpBadge: string;
    circleTitle: string;
    gpTitle: string;
    circleSubtitle: string;
    gpSubtitle: string;
    switchToGp: string;
    switchToCircle: string;
    backToLevelSelect: string;
    isolationNoteCircle: string;
    isolationNoteGp: string;
    excelFormatTitle: string;
    excelFormatDesc: string;
    downloadTemplateBtn: string;
    uploadExcelBtn: string;
    editSubmissionBtn: string;
    phase1ActionHint: string;
    columnsTitle: string;
    columnsSubtitle: string;
    colSl: string;
    colSchool: string;
    colCircleUnit: string;
    colStudent: string;
    colGroup: string;
    colGender: string;
    colEvents: string;
    sampleSchoolGp: string;
    sampleUnitCircle: string;
    sampleStudent1: string;
    sampleStudent2: string;
    yogaRuleShort: string;
    duplicateGuardShort: string;
    accountSyncLabel: string;
    signInGoogle: string;
    signOut: string;
  };
  adminLogin: {
    backHome: string;
    kicker: string;
    title: string;
    subtitle: string;
    signInBtn: string;
    signingIn: string;
    verifying: string;
    authorizedTitle: string;
    authorizedDesc: string;
    openDashboardBtn: string;
    unauthorizedTitle: string;
    unauthorizedDesc: string;
    signedInAs: string;
    switchAccountBtn: string;
    signOutBtn: string;
    securityPointsTitle: string;
    securityPoints: string[];
    errorGeneric: string;
  };
  adminDashboard: {
    title: string;
    signedInLabel: string;
    signOut: string;
    returnHome: string;
    levelSwitcherLabel: string;
    circleManagement: string;
    gpManagement: string;
    circleWorkspaceDesc: string;
    gpWorkspaceDesc: string;
    navOverview: string;
    navParticipants: string;
    navEvents: string;
    navExcel: string;
    navResults: string;
    navCertificates: string;
    kpiTotalParticipants: string;
    kpiTotalBoys: string;
    kpiTotalGirls: string;
    kpiTotalSubmissions: string;
    groupBreakdownTitle: string;
    eventBreakdownTitle: string;
    schoolBreakdownTitle: string;
    noSchoolsYet: string;
    participantsTitle: string;
    participantsDesc: string;
    searchPlaceholder: string;
    filterAllGroups: string;
    filterAllGenders: string;
    filterAllEvents: string;
    filterSchoolPlaceholder: string;
    resetFilters: string;
    colStudent: string;
    colSchool: string;
    colGroup: string;
    colCategory: string;
    colEvents: string;
    emptyParticipantsTitle: string;
    emptyParticipantsDesc: string;
    boys: string;
    girls: string;
    eventsCountSuffix: string;
    phase2ModuleTitle: string;
    excelAdminTitle: string;
    excelAdminDesc: string;
    resultsAdminTitle: string;
    resultsAdminDesc: string;
    resultsSelectGroup: string;
    resultsSelectCategory: string;
    resultsSelectEvent: string;
    resultsFirst: string;
    resultsSecond: string;
    resultsThird: string;
    resultsDuplicateGuard: string;
    certificatesAdminTitle: string;
    certificatesAdminDesc: string;
    certificatesEligibleNote: string;
    certificatesActionsPreview: string;
    loadingData: string;
  };
  common: {
    boys: string;
    girls: string;
    events: string;
    phase1Label: string;
    phase2Scheduled: string;
  };
}

export const TRANSLATIONS: Record<Language, TranslationDictionary> = {
  en: {
    brandName: 'BHANGAMORA GP SPORTS',
    brandSubtitle: 'Sports Competition Manager',
    nav: {
      home: 'Home',
      events: 'Events',
      entryLogin: 'School Login',
      adminLogin: 'Admin Login',
      menu: 'Menu',
      closeMenu: 'Close',
    },
    home: {
      kicker: 'Primary School Sports Competition Manager · 17 Primary Schools',
      heroTitle: 'BHANGAMORA GP SPORTS',
      heroDescription:
        'A unified competition management platform for Primary School Sports under Bhangamora GP. Manage school entries, track events, publish results, and issue merit certificates cleanly.',
      primaryCta: 'School Login',
      secondaryCta: 'Authorized Admin Login',
      levelSectionTitle: 'School Entry & Competition Administration',
      levelSectionSubtitle:
        'Schools submit entries directly using the official Primary School Sports Entry format, while authorized admins oversee all 17 schools, official results, and merit certificates.',
      circleCardTitle: 'Authorized Admin Management',
      circleCardMeta: '17 Primary Schools · Results & Certificates',
      circleCardDesc:
        'Secure Firebase-authenticated admin console to review school submissions, filter participants, enter official 1st/2nd/3rd results, and generate merit certificates.',
      circleCardBtn: 'Authorized Admin Login',
      gpCardTitle: 'Primary School Sports – School Entry',
      gpCardMeta: 'Official 10-Column Entry Format · Auto School & U-DISE Fill',
      gpCardDesc:
        'Select your school from the dropdown to auto-fill U-DISE Code, save drafts anytime, and submit participant entries cleanly.',
      gpCardBtn: 'Open School Entry Format',
      eventsSectionTitle: 'Official Primary School Sports Events',
      eventsSectionSubtitle:
        'Standardized track, field, yoga, and gymnastics events for Boys and Girls across Groups A through E, with automatic participation rule enforcement.',
      categoriesLabel: 'Categories',
      boysAndGirls: 'Boys & Girls',
      ruleLabel: 'Participation Rule',
      workflowSectionTitle: 'Built for Ground-Day Reliability',
      workflowSectionSubtitle:
        'Designed mobile-first for teachers, coordinators, and sports committee administrators working from classrooms or the athletics field.',
      workflowSteps: [
        {
          index: '01.',
          title: 'Select School & Fill Sheet',
          desc: 'Choose your school from the 17-school dropdown so School Name and U-DISE Code populate automatically in every row.',
        },
        {
          index: '02.',
          title: 'Save as Draft or Final Submit',
          desc: 'Save progress as a draft while preparing participant lists, then complete Final Submit with duplicate protection.',
        },
        {
          index: '03.',
          title: 'Official Results & Merit Certificates',
          desc: 'Assign verified 1st, 2nd, and 3rd positions per event and generate print-ready PDF certificates using official templates.',
        },
      ],
      footerTagline: 'Primary School Sports Competition Management System — Bhangamora GP',
      footerCopyright: 'BHANGAMORA GP SPORTS · Primary School Sports Competition Manager.',
    },
    entryLogin: {
      backHome: 'Back to Home',
      kicker: 'Step 1 of 1 · Select Competition Level',
      title: 'School Login',
      subtitle:
        'Select your competition level below to open the dedicated Entry Dashboard. No school selection is required at login.',
      stepPrompt: 'Choose Competition Level',
      circleTitle: 'Circle Level',
      circleSubtitle: 'Circle Level Entry Dashboard',
      circlePoints: [
        'Opens the Circle Level School Excel Entry format directly',
        'No school selection required at login',
        'Circle Level Excel entries remain completely separate from GP Level',
      ],
      circleAction: 'Continue to Circle Level',
      gpTitle: 'GP Level',
      gpSubtitle: 'Gram Panchayat Level School Excel Entry',
      gpPoints: [
        'Opens the GP Level School Excel Entry format directly',
        'No school selection required at login',
        'GP Level Excel entries remain completely separate from Circle Level',
      ],
      gpAction: 'Continue to GP Level',
      separationNoticeTitle: 'Strict Data Separation Guarantee',
      separationNoticeDesc:
        'Circle Level and GP Level use independent database collections. Switching levels will never mix participant records, submissions, or results.',
      accountNoteTitle: 'Optional Operator Sign-In',
      accountNoteSignedOut:
        'You can open either dashboard immediately.',
      accountNoteSignedIn: 'Signed in as',
      signInGoogle: 'Sign in with Google',
      signOut: 'Sign Out',
    },
    entryDashboard: {
      circleBadge: 'Circle Level · School Excel Entry',
      gpBadge: 'GP Level · School Excel Entry',
      circleTitle: 'Circle Level School Excel Entry',
      gpTitle: 'GP Level School Excel Entry',
      circleSubtitle: 'Download template, upload Excel file, and update Circle Level school entries',
      gpSubtitle: 'Download template, upload Excel file, and update GP Level school entries',
      switchToGp: 'Switch to GP Level',
      switchToCircle: 'Switch to Circle Level',
      backToLevelSelect: 'Change Level',
      isolationNoteCircle: 'Active Scope: Circle Level Only',
      isolationNoteGp: 'Active Scope: Gram Panchayat (GP) Level Only',
      excelFormatTitle: 'School Excel Entry Format',
      excelFormatDesc:
        'Use the official Excel format below to submit primary school participant entries. After submission, corrections are handled via Edit / Update without creating duplicates.',
      downloadTemplateBtn: 'Download Excel Template',
      uploadExcelBtn: 'Upload Excel File',
      editSubmissionBtn: 'Edit / Update Entry',
      phase1ActionHint:
        'Phase 1 preview active: Excel template download, .xlsx upload validation, submission, and edit/update processing will be activated in Phase 2 once you approve Phase 1.',
      columnsTitle: 'Official School Excel Sheet Format',
      columnsSubtitle: 'Required column structure for Circle Level and GP Level Excel entry files',
      colSl: 'SL No.',
      colSchool: 'School Name',
      colCircleUnit: 'School / GP Name',
      colStudent: 'Student Name',
      colGroup: 'Group (A–E)',
      colGender: 'Boys / Girls',
      colEvents: 'Events',
      sampleSchoolGp: 'Bhangamora Primary School',
      sampleUnitCircle: 'Bhangamora GP / Primary School',
      sampleStudent1: 'Arijit Mondal',
      sampleStudent2: 'Ananya Das',
      yogaRuleShort:
        'Participation Rules: Maximum 2 Track/Field events per participant. A student in Yoga or Gymnastics cannot participate in any other event.',
      duplicateGuardShort: 'Duplicate submissions are prevented automatically.',
      accountSyncLabel: 'Signed in as',
      signInGoogle: 'Sign in with Google',
      signOut: 'Sign Out',
    },
    adminLogin: {
      backHome: 'Back to Home',
      kicker: 'Restricted Access · Firebase Authentication',
      title: 'Authorized Admin Login',
      subtitle:
        'Sign in with an authorized administrator Google account to manage BHANGAMORA GP SPORTS entries, results, and certificates.',
      signInBtn: 'Sign in with Google as Admin',
      signingIn: 'Opening Google Sign-In...',
      verifying: 'Verifying administrator permissions...',
      authorizedTitle: 'Administrator Access Verified',
      authorizedDesc: 'Your account is authorized to access the BHANGAMORA GP SPORTS Admin Console.',
      openDashboardBtn: 'Open Admin Dashboard',
      unauthorizedTitle: 'Account Not Authorized for Admin Access',
      unauthorizedDesc:
        'This Google account is not registered as an authorized administrator for BHANGAMORA GP SPORTS. Please sign out and log in with an authorized admin account.',
      signedInAs: 'Signed in as',
      switchAccountBtn: 'Try Another Google Account',
      signOutBtn: 'Sign Out',
      securityPointsTitle: 'Admin Console Security Controls',
      securityPoints: [
        'Verified Google Authentication with server-enforced Firestore security rules',
        'Complete oversight across all 17 primary schools, groups A–E, and events',
        'Protected result assignment and merit certificate eligibility enforcement',
      ],
      errorGeneric: 'Sign-in could not be completed. Please allow popups and try again.',
    },
    adminDashboard: {
      title: 'Admin Management Console',
      signedInLabel: 'Admin',
      signOut: 'Sign Out',
      returnHome: 'Home',
      levelSwitcherLabel: 'Management Console',
      circleManagement: 'Admin Console',
      gpManagement: 'Admin Console',
      circleWorkspaceDesc:
        'Complete administrative control over participants, school submissions, results, and certificates.',
      gpWorkspaceDesc:
        'Complete administrative control over participants, school submissions, results, and certificates.',
      navOverview: 'Dashboard Overview',
      navParticipants: 'Participants',
      navEvents: 'Event Rules',
      navExcel: 'School Entries',
      navResults: 'Results',
      navCertificates: 'Certificates',
      kpiTotalParticipants: 'Total Participants',
      kpiTotalBoys: 'Total Boys',
      kpiTotalGirls: 'Total Girls',
      kpiTotalSubmissions: 'Total Submissions',
      groupBreakdownTitle: 'Group-wise Participants',
      eventBreakdownTitle: 'Event-wise Participants',
      schoolBreakdownTitle: 'School-wise Participants',
      noSchoolsYet: 'School-wise counts will appear here once entries are submitted.',
      participantsTitle: 'Participant Directory & Filters',
      participantsDesc: 'Search and filter registered athletes by group, category, event, school, or name.',
      searchPlaceholder: 'Search student name...',
      filterAllGroups: 'All Groups',
      filterAllGenders: 'Boys & Girls',
      filterAllEvents: 'All Events',
      filterSchoolPlaceholder: 'Filter by school name...',
      resetFilters: 'Reset',
      colStudent: 'Student Name',
      colSchool: 'School Name',
      colGroup: 'Group',
      colCategory: 'Category',
      colEvents: 'Selected Events',
      emptyParticipantsTitle: 'No Participants Recorded Yet',
      emptyParticipantsDesc:
        'The database is connected and ready. Participants submitted through the School Entry sheet in Phase 2 will appear here with instant search and filtering.',
      boys: 'Boys',
      girls: 'Girls',
      eventsCountSuffix: 'participants',
      phase2ModuleTitle: 'Phase 1 Layout Preview · Full Workflow Activates in Phase 2',
      excelAdminTitle: 'School Submissions Control',
      excelAdminDesc:
        'Review submitted school entries, inspect draft/final statuses, allow corrections, and prevent duplicate records.',
      resultsAdminTitle: 'Result Management',
      resultsAdminDesc:
        'Select Group, Boys/Girls category, and Event to view participants and assign 1st, 2nd, and 3rd positions.',
      resultsSelectGroup: 'Select Group',
      resultsSelectCategory: 'Select Category',
      resultsSelectEvent: 'Select Event',
      resultsFirst: 'First Position (1st)',
      resultsSecond: 'Second Position (2nd)',
      resultsThird: 'Third Position (3rd)',
      resultsDuplicateGuard:
        'Duplicate position assignments within the same event and category are automatically prevented by both UI and database rules.',
      certificatesAdminTitle: 'Certificate Management',
      certificatesAdminDesc:
        'Generate official merit certificates using the provided PDF templates for verified 1st, 2nd, and 3rd position holders.',
      certificatesEligibleNote:
        'Eligibility Rule: Only First, Second, and Third position holders from official results can receive certificates.',
      certificatesActionsPreview:
        'Phase 2 will enable live Certificate Preview, PDF Generation, Download PDF, and Direct Print with exact template formatting.',
      loadingData: 'Loading live Firestore statistics...',
    },
    common: {
      boys: 'Boys',
      girls: 'Girls',
      events: 'Events',
      phase1Label: 'Phase 1 Preview',
      phase2Scheduled: 'Scheduled for Phase 2',
    },
  },
  bn: {
    brandName: 'ভাঙ্গামোড়া জিপি স্পোর্টস',
    brandSubtitle: 'ক্রীড়া প্রতিযোগিতা ব্যবস্থাপনা',
    nav: {
      home: 'হোম',
      events: 'ইভেন্টসমূহ',
      entryLogin: 'এন্ট্রি লগইন',
      adminLogin: 'অ্যাডমিন লগইন',
      menu: 'মেনু',
      closeMenu: 'বন্ধ',
    },
    home: {
      kicker: 'প্রাথমিক বিদ্যালয় ক্রীড়া প্রতিযোগিতা ব্যবস্থাপনা · সার্কেল ও জিপি স্তর',
      heroTitle: 'ভাঙ্গামোড়া জিপি স্পোর্টস',
      heroDescription:
        'সার্কেল স্তর এবং গ্রাম পঞ্চায়েত (জিপি) স্তরের প্রাথমিক বিদ্যালয় বার্ষিক ক্রীড়া প্রতিযোগিতা পরিচালনার সম্পূর্ণ আধুনিক ওয়েবসাইট। এন্ট্রি, ইভেন্ট, ফলাফল ও সার্টিফিকেট সহজে পরিচালনা করুন।',
      primaryCta: 'এন্ট্রি লগইন করুন',
      secondaryCta: 'অ্যাডমিন লগইন',
      levelSectionTitle: 'স্কুল এন্ট্রি ও প্রতিযোগিতা পরিচালনা',
      levelSectionSubtitle:
        'বিদ্যালয়সমূহ সরাসরি নির্ধারিত স্কুল এক্সেল ফরম্যাটে এন্ট্রি জমা দেবে এবং অনুমোদিত অ্যাডমিন সার্কেল ও জিপি স্তরের সমস্ত তথ্য, ফলাফল ও সার্টিফিকেট পরিচালনা করবেন।',
      circleCardTitle: 'অ্যাডমিন ব্যবস্থাপনা প্যানেল',
      circleCardMeta: 'সার্কেল ও জিপি স্তর নিয়ন্ত্রণ · ফলাফল ও সার্টিফিকেট',
      circleCardDesc:
        'জমা দেওয়া এন্ট্রি যাচাই, প্রতিযোগী তালিকা ফিল্টার, ১ম/২য়/৩য় ফলাফল প্রকাশ এবং সার্টিফিকেট তৈরির জন্য সুরক্ষিত অ্যাডমিন প্যানেল।',
      circleCardBtn: 'অ্যাডমিন লগইন',
      gpCardTitle: 'প্রাথমিক বিদ্যালয় ক্রীড়া – স্কুল এন্ট্রি',
      gpCardMeta: 'নির্ধারিত ১০-কলাম এক্সেল ফরম্যাট · স্বয়ংক্রিয় স্কুল ও U-DISE পূরণ',
      gpCardDesc:
        'বিদ্যালয়ের নাম ও U-DISE কোড একবার লিখেই সকল শিক্ষার্থীর এন্ট্রি ফরম্যাট পূরণ অথবা এক্সেল ফাইল আপলোড করুন।',
      gpCardBtn: 'স্কুল এন্ট্রি ফরম্যাট খুলুন',
      eventsSectionTitle: 'প্রাথমিক বিদ্যালয় ক্রীড়া ইভেন্ট তালিকা',
      eventsSectionSubtitle:
        'গ্রুপ A থেকে গ্রুপ E পর্যন্ত বালক ও বালিকা বিভাগের সমস্ত দৌড়, মাঠ ইভেন্ট এবং যোগাসনের নির্ধারিত নিয়মাবলী।',
      categoriesLabel: 'বিভাগ',
      boysAndGirls: 'বালক ও বালিকা',
      ruleLabel: 'অংশগ্রহণের নিয়ম',
      workflowSectionTitle: 'মাঠ পর্যায়ের কাজের জন্য তৈরি',
      workflowSectionSubtitle:
        'মোবাইল, ট্যাবলেট এবং কম্পিউটার থেকে শিক্ষক-শিক্ষিকা ও ক্রীড়া কমিটির সদস্যদের সহজ ব্যবহারের জন্য প্রস্তুত।',
      workflowSteps: [
        {
          index: '০১.',
          title: 'স্কুল এন্ট্রি ফরম্যাট খুলুন',
          desc: 'স্কুলের নাম ও U-DISE কোড একবার লিখুন; প্রতিটি ছাত্রের সারিতে তা স্বয়ংক্রিয়ভাবে বসে যাবে।',
        },
        {
          index: '০২.',
          title: 'যাচাইকৃত এক্সেল এন্ট্রি',
          desc: 'নির্ধারিত এক্সেল টেমপ্লেট ডাউনলোড করে আপলোড করুন; যোগাসন ও গ্রুপের নিয়ম স্বয়ংক্রিয়ভাবে যাচাই হবে।',
        },
        {
          index: '০৩.',
          title: 'ফলাফল ও সার্টিফিকেট তৈরি',
          desc: 'প্রতিটি ইভেন্টে প্রথম, দ্বিতীয় ও তৃতীয় স্থান নির্ধারণ করুন এবং নির্ধারিত পিডিএফ টেমপ্লেটে সার্টিফিকেট প্রিন্ট করুন।',
        },
      ],
      footerTagline: 'প্রাথমিক বিদ্যালয় ক্রীড়া প্রতিযোগিতা ব্যবস্থাপনা — সার্কেল স্তর ও গ্রাম পঞ্চায়েত স্তর',
      footerCopyright: 'ভাঙ্গামোড়া জিপি স্পোর্টস · সার্কেল ও জিপি স্তরের সমস্ত তথ্য পৃথকভাবে সংরক্ষিত।',
    },
    entryLogin: {
      backHome: 'হোম পেজে ফিরুন',
      kicker: 'ধাপ ১ / ১ · প্রতিযোগিতার স্তর নির্বাচন করুন',
      title: 'এন্ট্রি লগইন',
      subtitle:
        'নির্দিষ্ট এন্ট্রি ড্যাশবোর্ডে প্রবেশ করতে নিচের থেকে আপনার প্রতিযোগিতার স্তর নির্বাচন করুন। লগইনে স্কুল নির্বাচনের প্রয়োজন নেই।',
      stepPrompt: 'প্রতিযোগিতার স্তর বেছে নিন',
      circleTitle: 'সার্কেল স্তর',
      circleSubtitle: 'সার্কেল স্তর এন্ট্রি ড্যাশবোর্ড',
      circlePoints: [
        'সরাসরি সার্কেল স্তরের স্কুল এক্সেল এন্ট্রি ফরম্যাট খুলবে',
        'লগইনের সময় কোনো স্কুল নির্বাচনের প্রয়োজন নেই',
        'সার্কেল স্তরের এক্সেল তথ্য জিপি স্তর থেকে সম্পূর্ণ আলাদা থাকবে',
      ],
      circleAction: 'সার্কেল স্তরে প্রবেশ করুন',
      gpTitle: 'জিপি স্তর',
      gpSubtitle: 'গ্রাম পঞ্চায়েত স্তর স্কুল এক্সেল এন্ট্রি',
      gpPoints: [
        'সরাসরি জিপি স্তরের স্কুল এক্সেল এন্ট্রি ফরম্যাট খুলবে',
        'লগইনের সময় কোনো স্কুল নির্বাচনের প্রয়োজন নেই',
        'জিপি স্তরের এক্সেল তথ্য সার্কেল স্তর থেকে সম্পূর্ণ আলাদা থাকবে',
      ],
      gpAction: 'জিপি স্তরে প্রবেশ করুন',
      separationNoticeTitle: 'পৃথক ডেটা সুরক্ষা ব্যবস্থা',
      separationNoticeDesc:
        'সার্কেল স্তর এবং জিপি স্তরের জন্য ডেটাবেসে সম্পূর্ণ আলাদা সংগ্রহ রয়েছে। এক স্তরের তথ্য অন্য স্তরের সাথে কখনোই মিশবে না।',
      accountNoteTitle: 'ঐচ্ছিক গুগল অ্যাকাউন্ট লগইন',
      accountNoteSignedOut: 'আপনি এখনই যেকোনো ড্যাশবোর্ড খুলতে পারেন।',
      accountNoteSignedIn: 'লগইন করা অ্যাকাউন্ট',
      signInGoogle: 'গুগল দিয়ে সাইন ইন করুন',
      signOut: 'সাইন আউট',
    },
    entryDashboard: {
      circleBadge: 'সার্কেল স্তর · স্কুল এক্সেল এন্ট্রি',
      gpBadge: 'জিপি স্তর · স্কুল এক্সেল এন্ট্রি',
      circleTitle: 'সার্কেল স্তর স্কুল এক্সেল এন্ট্রি',
      gpTitle: 'জিপি স্তর স্কুল এক্সেল এন্ট্রি',
      circleSubtitle: 'সার্কেল স্তরের স্কুল এক্সেল টেমপ্লেট ডাউনলোড, আপলোড ও সংশোধন করুন',
      gpSubtitle: 'জিপি স্তরের স্কুল এক্সেল টেমপ্লেট ডাউনলোড, আপলোড ও সংশোধন করুন',
      switchToGp: 'জিপি স্তরে যান',
      switchToCircle: 'সার্কেল স্তরে যান',
      backToLevelSelect: 'স্তর পরিবর্তন',
      isolationNoteCircle: 'সক্রিয় স্তর: শুধুমাত্র সার্কেল স্তর',
      isolationNoteGp: 'সক্রিয় স্তর: শুধুমাত্র গ্রাম পঞ্চায়েত (জিপি) স্তর',
      excelFormatTitle: 'স্কুল এক্সেল এন্ট্রি ফরম্যাট',
      excelFormatDesc:
        'প্রাথমিক বিদ্যালয়ের প্রতিযোগীদের তালিকা জমা দিতে নিচের নির্ধারিত এক্সেল ফরম্যাট ব্যবহার করুন। জমা দেওয়ার পর ডুপ্লিকেট ছাড়াই এডিট/আপডেট করা যাবে।',
      downloadTemplateBtn: 'এক্সেল টেমপ্লেট ডাউনলোড',
      uploadExcelBtn: 'এক্সেল ফাইল আপলোড',
      editSubmissionBtn: 'এন্ট্রি এডিট / আপডেট',
      phase1ActionHint:
        'প্রথম পর্যায়ের (Phase 1) প্রিভিউ চালু আছে: আপনার অনুমোদনের পর দ্বিতীয় পর্যায়ে (Phase 2) এক্সেল টেমপ্লেট ডাউনলোড, আপলোড যাচাই, সাবমিট ও এডিট/আপডেট সক্রিয় করা হবে।',
      columnsTitle: 'নির্ধারিত স্কুল এক্সেল শিট ফরম্যাট',
      columnsSubtitle: 'এক্সেল ফাইলের প্রয়োজনীয় কলামের তালিকা ও নমুনা',
      colSl: 'ক্রমিক নং',
      colSchool: 'বিদ্যালয়ের নাম',
      colCircleUnit: 'বিদ্যালয় / জিপি-র নাম',
      colStudent: 'শিক্ষার্থীর নাম',
      colGroup: 'গ্রুপ (A–E)',
      colGender: 'বালক / বালিকা',
      colEvents: 'ইভেন্টসমূহ',
      sampleSchoolGp: 'ভাঙ্গামোড়া প্রাথমিক বিদ্যালয়',
      sampleUnitCircle: 'ভাঙ্গামোড়া জিপি / প্রাথমিক বিদ্যালয়',
      sampleStudent1: 'অরিজিৎ মণ্ডল',
      sampleStudent2: 'অনন্যা দাস',
      yogaRuleShort:
        'গ্রুপ A নিয়ম: যোগাসনে অংশগ্রহণকারী শিক্ষার্থী অন্য কোনো ইভেন্টে অংশগ্রহণ করতে পারবে না।',
      duplicateGuardShort: 'ডুপ্লিকেট এন্ট্রি স্বয়ংক্রিয়ভাবে বন্ধ থাকবে।',
      accountSyncLabel: 'লগইন করা অ্যাকাউন্ট',
      signInGoogle: 'গুগল দিয়ে সাইন ইন করুন',
      signOut: 'সাইন আউট',
    },
    adminLogin: {
      backHome: 'হোম পেজে ফিরুন',
      kicker: 'সংরক্ষিত প্রবেশাধিকার · ফায়ারবেস অথেনটিকেশন',
      title: 'অ্যাডমিন লগইন',
      subtitle:
        'সার্কেল স্তর এবং জিপি স্তরের প্রতিযোগিতা পরিচালনার জন্য অনুমোদিত অ্যাডমিন গুগল অ্যাকাউন্ট দিয়ে সাইন ইন করুন।',
      signInBtn: 'অ্যাডমিন গুগল অ্যাকাউন্ট দিয়ে সাইন ইন করুন',
      signingIn: 'গুগল সাইন-ইন খোলা হচ্ছে...',
      verifying: 'অ্যাডমিন অনুমতি যাচাই করা হচ্ছে...',
      authorizedTitle: 'অ্যাডমিন পরিচয় যাচাই সফল হয়েছে',
      authorizedDesc: 'আপনি সার্কেল স্তর ও জিপি স্তর — উভয় ব্যবস্থাপনা প্যানেল পরিচালনার জন্য অনুমোদিত।',
      openDashboardBtn: 'অ্যাডমিন ড্যাশবোর্ড খুলুন',
      unauthorizedTitle: 'এই অ্যাকাউন্টের অ্যাডমিন অনুমতি নেই',
      unauthorizedDesc:
        'এই গুগল অ্যাকাউন্টটি ভাঙ্গামোড়া জিপি স্পোর্টস-এর অনুমোদিত অ্যাডমিন তালিকায় নেই। অনুগ্রহ করে সাইন আউট করে অনুমোদিত অ্যাডমিন অ্যাকাউন্ট দিয়ে লগইন করুন।',
      signedInAs: 'লগইন করা অ্যাকাউন্ট',
      switchAccountBtn: 'অন্য গুগল অ্যাকাউন্ট ব্যবহার করুন',
      signOutBtn: 'সাইন আউট',
      securityPointsTitle: 'অ্যাডমিন প্যানেলের নিরাপত্তা ব্যবস্থা',
      securityPoints: [
        'ফায়ারবেস ডেটাবেস সিকিউরিটি রুলস দ্বারা সুরক্ষিত গুগল অথেনটিকেশন',
        'সার্কেল স্তর এবং জিপি স্তরের সম্পূর্ণ পৃথক ব্যবস্থাপনা প্যানেল',
        'নিরাপদ ফলাফল নির্ধারণ এবং যোগ্য সার্টিফিকেট নিয়ন্ত্রণ',
      ],
      errorGeneric: 'সাইন-ইন সম্পন্ন করা যায়নি। অনুগ্রহ করে পপআপ অনুমতি দিয়ে আবার চেষ্টা করুন।',
    },
    adminDashboard: {
      title: 'অ্যাডমিন ব্যবস্থাপনা প্যানেল',
      signedInLabel: 'অ্যাডমিন',
      signOut: 'সাইন আউট',
      returnHome: 'হোম',
      levelSwitcherLabel: 'সক্রিয় ব্যবস্থাপনা বিভাগ',
      circleManagement: 'সার্কেল স্তর পরিচালনা',
      gpManagement: 'জিপি স্তর পরিচালনা',
      circleWorkspaceDesc:
        'সার্কেল স্তরের সমস্ত প্রতিযোগী, এক্সেল সাবমিশন, ফলাফল এবং সার্টিফিকেটের সম্পূর্ণ নিয়ন্ত্রণ।',
      gpWorkspaceDesc:
        'গ্রাম পঞ্চায়েত (জিপি) স্তরের সমস্ত বিদ্যালয়, প্রতিযোগী, সাবমিশন, ফলাফল এবং সার্টিফিকেটের সম্পূর্ণ নিয়ন্ত্রণ।',
      navOverview: 'ড্যাশবোর্ড পরিসংখ্যান',
      navParticipants: 'প্রতিযোগী তালিকা',
      navEvents: 'ইভেন্ট নিয়মাবলী',
      navExcel: 'এক্সেল এন্ট্রি',
      navResults: 'ফলাফল পরিচালনা',
      navCertificates: 'সার্টিফিকেট',
      kpiTotalParticipants: 'মোট প্রতিযোগী',
      kpiTotalBoys: 'মোট বালক',
      kpiTotalGirls: 'মোট বালিকা',
      kpiTotalSubmissions: 'মোট সাবমিশন',
      groupBreakdownTitle: 'গ্রুপ-ভিত্তিক প্রতিযোগী',
      eventBreakdownTitle: 'ইভেন্ট-ভিত্তিক প্রতিযোগী',
      schoolBreakdownTitle: 'বিদ্যালয়-ভিত্তিক প্রতিযোগী (জিপি স্তর)',
      noSchoolsYet: 'জিপি স্তরে এন্ট্রি জমা হলে বিদ্যালয়-ভিত্তিক পরিসংখ্যান এখানে দেখা যাবে।',
      participantsTitle: 'প্রতিযোগী তালিকা ও ফিল্টার',
      participantsDesc: 'গ্রুপ, বালক/বালিকা, ইভেন্ট, বিদ্যালয় বা শিক্ষার্থীর নাম দিয়ে খুঁজুন।',
      searchPlaceholder: 'শিক্ষার্থীর নাম লিখুন...',
      filterAllGroups: 'সকল গ্রুপ',
      filterAllGenders: 'বালক ও বালিকা',
      filterAllEvents: 'সকল ইভেন্ট',
      filterSchoolPlaceholder: 'বিদ্যালয়ের নাম লিখুন...',
      resetFilters: 'রিসেট',
      colStudent: 'শিক্ষার্থীর নাম',
      colSchool: 'বিদ্যালয়ের নাম',
      colGroup: 'গ্রুপ',
      colCategory: 'বিভাগ',
      colEvents: 'নির্বাচিত ইভেন্ট',
      emptyParticipantsTitle: 'এখনো কোনো প্রতিযোগী যুক্ত হয়নি',
      emptyParticipantsDesc:
        'এই স্তরের ডেটাবেস সংযুক্ত ও প্রস্তুত রয়েছে। দ্বিতীয় পর্যায়ে এক্সেল এন্ট্রি জমা দেওয়ার সাথে সাথে সমস্ত প্রতিযোগী ও পরিসংখ্যান এখানে স্বয়ংক্রিয়ভাবে দেখা যাবে।',
      boys: 'বালক',
      girls: 'বালিকা',
      eventsCountSuffix: 'জন',
      phase2ModuleTitle: 'প্রথম পর্যায়ের লেআউট · দ্বিতীয় পর্যায়ে সম্পূর্ণ সক্রিয় হবে',
      excelAdminTitle: 'এক্সেল সাবমিশন নিয়ন্ত্রণ',
      excelAdminDesc:
        'এই স্তরের সমস্ত জমা দেওয়া এক্সেল তালিকা পর্যালোচনা, সংশোধন ও ডুপ্লিকেট নিয়ন্ত্রণ করুন।',
      resultsAdminTitle: 'ফলাফল পরিচালনা',
      resultsAdminDesc:
        'গ্রুপ, বালক/বালিকা এবং ইভেন্ট নির্বাচন করে প্রতিযোগীদের তালিকা দেখুন ও ১ম, ২য় ও ৩য় স্থান নির্ধারণ করুন।',
      resultsSelectGroup: 'গ্রুপ নির্বাচন',
      resultsSelectCategory: 'বিভাগ নির্বাচন',
      resultsSelectEvent: 'ইভেন্ট নির্বাচন',
      resultsFirst: 'প্রথম স্থান (১ম)',
      resultsSecond: 'দ্বিতীয় স্থান (২য়)',
      resultsThird: 'তৃতীয় স্থান (৩য়)',
      resultsDuplicateGuard:
        'একই ইভেন্ট ও বিভাগে একই প্রতিযোগীকে একাধিক স্থানে যুক্ত করা স্বয়ংক্রিয়ভাবে প্রতিরোধ করা হয়।',
      certificatesAdminTitle: 'সার্টিফিকেট পরিচালনা',
      certificatesAdminDesc:
        'নির্ধারিত পিডিএফ টেমপ্লেট ব্যবহার করে ১ম, ২য় ও ৩য় স্থান অধিকারীদের সার্টিফিকেট তৈরি ও প্রিন্ট করুন।',
      certificatesEligibleNote:
        'যোগ্যতার নিয়ম: শুধুমাত্র প্রথম, দ্বিতীয় ও তৃতীয় স্থান অধিকারী শিক্ষার্থীরাই সার্টিফিকেট পাওয়ার যোগ্য।',
      certificatesActionsPreview:
        'দ্বিতীয় পর্যায়ে সার্টিফিকেট প্রিভিউ, পিডিএফ তৈরি, ডাউনলোড এবং সরাসরি প্রিন্ট করার সুবিধা যুক্ত হবে।',
      loadingData: 'ফায়ারবেস থেকে লাইভ তথ্য লোড হচ্ছে...',
    },
    common: {
      boys: 'বালক',
      girls: 'বালিকা',
      events: 'ইভেন্ট',
      phase1Label: 'প্রথম পর্যায় প্রিভিউ',
      phase2Scheduled: 'দ্বিতীয় পর্যায়ের জন্য নির্ধারিত',
    },
  },
};

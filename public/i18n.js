// Multilingual UI shell (AR / EN / FR) — keeps all Arabic book texts & titles untouched,
// translates interface buttons, navigation, search, reader controls, and /print/ & /support/ pages.
(function () {
  var LANGS = ['ar', 'en', 'fr'];
  var BADGE = { ar: 'ع', en: 'EN', fr: 'FR' };
  var NEXT_LABEL = {
    ar: 'تغيير لغة الواجهة (AR / EN / FR)',
    en: 'Switch UI language (AR / EN / FR)',
    fr: 'Changer la langue de l’interface (AR / EN / FR)'
  };

  var STR = {
    ar: {
      start_pill: 'بماذا يبدأ طالب العلم؟',
      print_pill: 'الطَّبْعَةُ الْوَرَقِيَّةُ',
      support_pill: 'دَعْمُ الْمَشْرُوعِ',
      dev_pill: 'لَوْحَةُ التَّطْوِيرِ',
      back_home: 'الْعَوْدَةُ إِلَى الْمَكْتَبَةِ',
      by_author: 'حسب المؤلف',
      by_kind: 'حسب النوع',
      by_science: 'حسب العلم',
      h_all: 'الكل',
      h_yes: 'مشكولة',
      h_no: 'غير مشكولة',
      search_home: 'ابحث عن كتاب أو مؤلف',
      search_author: 'ابحث عن كتاب',
      no_results: 'لا توجد نتائج',
      dl_pdf: 'تحميل PDF',
      open_pdf: 'فتح PDF',
      orig_pdf: 'PDF الأصلي',
      source: 'المصدر',
      print_btn: 'الطَّبْعَةُ الْوَرَقِيَّةُ',
      sponsor_btn: 'اكْفُلْ تَشْكِيلَ هَذَا الْكِتَابِ',
      harakat_on: 'إخفاء التشكيل (تدريب)',
      harakat_off: 'إظهار التشكيل الكامل',
      harakat_short_on: 'تشكيل',
      harakat_short_off: 'تدريب',
      dict_btn: 'معجم',
      dict_title: 'انقر على أي كلمة للبحث في المعجم وحفظ المفردات',
      vocab_btn: 'مفرداتي',
      quote_btn: 'بطاقة اقتباس',
      tr_btn: 'تَرْجَمَةٌ',
      tr_fail: 'تَعَذَّرَ تَحْمِيلُ الْمُعْجَمِ',
      copy_link: 'نسخ رابط الفقرة',
      copied: 'نُسِخَ ✓',
      report_open: 'إبلاغ عن خطأ',
      toc: 'الفهرس',
      find_book: 'بحث في الكتاب',
      to_top: 'أعلى الصفحة',
      to_prev: 'الْعَوْدَةُ إِلَى مَوْضِعِكَ',
      bm_title: 'الْفَاصِلُ (مَوْضِعُ التَّوَقُّفِ)',
      bm_short: 'فَاصِلٌ',
      bm_tag: 'فَاصِلُ التَّوَقُّفِ',
      bm_set_here: 'ضَعِ الْفَاصِلَ هُنَا',
      bm_move_here: 'انْقُلِ الْفَاصِلَ إِلَى هُنَا',
      bm_pick: 'اخْتَرْ فَقْرَةً مُحَدَّدَةً',
      bm_pick_other: 'اخْتَرْ فَقْرَةً أُخْرَى',
      bm_pick_hint: 'انْقُرْ عَلَى الْفَقْرَةِ الَّتِي تَوَقَّفْتَ عِنْدَهَا',
      bm_go: 'الذَّهَابُ إِلَى الْفَاصِلِ',
      bm_go_short: 'الذَّهَابُ',
      bm_remove: 'إِزَالَةُ الْفَاصِلِ',
      bm_cancel: 'إِلْغَاءٌ',
      bm_saved_toast: 'وُضِعَ الْفَاصِلُ هُنَا ✓',
      bm_removed_toast: 'أُزِيلَ الْفَاصِلُ',
      bm_sel_btn: 'فَاصِلٌ هُنَا',
      bm_at_mark: 'أَنْتَ عِنْدَ الْفَاصِلِ',
      font_prefix: 'الْخَطُّ',
      font_menu: 'اخْتَرْ خَطَّ الْقِرَاءَةِ',
      font_amiri: 'الْخَطُّ الْأَمِيرِيُّ',
      font_amiri_sub: 'طِرَازُ مَطْبَعَةِ بُولَاقَ',
      font_lotus: 'لُوتُس لَايْنُوتَايْب',
      font_lotus_sub: 'خَطُّ الْمَطْبُوعَاتِ الْعِلْمِيَّةِ',
      font_zar: 'طِرَازُ لُوتُس (زَرّ)',
      font_zar_sub: 'طَبَعَاتُ الْكُتُبِ الْعِلْمِيَّةِ',
      font_uthman: 'نَسْخُ عُثْمَانَ طَهَ',
      font_uthman_sub: 'مَجْمَعُ الْمَلِكِ فَهْدٍ',
      font_kitab: 'خَطُّ كِتَاب',
      font_kitab_sub: 'نَسْخُ الْكُتُبِ الشَّرْعِيَّةِ',
      font_scheherazade: 'النَّسْخُ التَّقْلِيدِيُّ',
      font_scheherazade_sub: 'طِرَازُ شَهْرَزَادَ التُّرَاثِيُّ',
      font_sfarabic: 'خَطُّ SF Arabic',
      font_sfarabic_sub: 'عَصْرِيٌّ عَلَى أَجْهِزَةِ Apple',
      fsize_badge: 'أ±',
      fsize_prefix: 'حَجْمُ الْخَطِّ',
      fsize_menu: 'حَجْمُ الْخَطِّ',
      fsize_dec: 'تَصْغِيرُ الْخَطِّ',
      fsize_inc: 'تَكْبِيرُ الْخَطِّ',
      fsize_dec_btn: 'أ−',
      fsize_inc_btn: 'أ+',
      fsize_reset: 'إِعَادَةُ الْحَجْمِ الِافْتِرَاضِيِّ',
      fsize_sm: 'صَغِيرٌ',
      fsize_md: 'عَادِيٌّ',
      fsize_lg: 'كَبِيرٌ',
      fsize_xl: 'كَبِيرٌ جِدًّا',
      theme_light: 'الْوَضْعُ النَّهَارِيُّ',
      theme_dark: 'الْوَضْعُ اللَّيْلِيُّ',
      off_btn_title: 'الْمَكْتَبَةُ دُونَ إِنْتَرْنِت',
      off_modal_title: 'الْمَكْتَبَةُ دُونَ إِنْتَرْنِت',
      off_save_book: 'حِفْظٌ دُونَ إِنْتَرْنِت',
      off_saving: 'جَارِي الْحِفْظُ…',
      off_saved_book: 'مَحْفُوظٌ دُونَ إِنْتَرْنِت',
      off_remove_book: 'حَذْفُ النُّسْخَةِ الْمَحْفُوظَةِ',
      off_save_author: 'حِفْظُ كُتُبِ الْمُؤَلِّفِ',
      off_author_saved: 'كُتُبُ الْمُؤَلِّفِ مَحْفُوظَةٌ',
      off_remove_author: 'حَذْفُ كُتُبِ الْمُؤَلِّفِ',
      off_tab_saved: 'الْمَحْفُوظَةُ',
      off_tab_authors: 'الْمُؤَلِّفُونَ',
      off_tab_sciences: 'الْعُلُومُ',
      off_tab_all: 'الْكُلُّ',
      off_search_saved: 'ابْحَثْ فِي الْمَحْفُوظَاتِ…',
      off_search_authors: 'ابْحَثْ عَنْ مُؤَلِّفٍ…',
      off_empty: 'لَمْ تَحْفَظْ أَيَّ كِتَابٍ بَعْدُ. افْتَحْ أَيَّ كِتَابٍ وَاضْغَطْ «حِفْظٌ دُونَ إِنْتَرْنِت» أَوْ حَمِّلْ حَسَبَ الْمُؤَلِّفِ أَوِ الْعِلْمِ.',
      off_download: 'تَحْمِيلٌ',
      off_saved_badge: 'مَحْفُوظٌ ✓',
      off_delete: 'حَذْفٌ',
      off_stop: 'إِيقَافٌ',
      off_clear_all: 'حَذْفُ جَمِيعِ الْمَحْفُوظَاتِ',
      off_clear_confirm: 'هَلْ تُرِيدُ حَذْفَ جَمِيعِ الْكُتُبِ الْمَحْفُوظَةِ دُونَ إِنْتَرْنِت؟',
      off_all_title: 'تَحْمِيلُ الْمَكْتَبَةِ كَامِلَةً',
      off_all_desc_web: 'يَحْفَظُ جَمِيعَ نُصُوصِ الْكُتُبِ وَالْخُطُوطِ لِلْقِرَاءَةِ دُونَ إِنْتَرْنِت (دُونَ مَلَفَّاتِ PDF). يُمْكِنُكَ الْإِيقَافُ وَالِاسْتِئْنَافُ فِي أَيِّ وَقْتٍ.',
      off_all_desc_app: 'يَحْفَظُ جَمِيعَ نُصُوصِ الْكُتُبِ مَضْغُوطَةً بِشَكْلٍ دَائِمٍ عَلَى جِهَازِكَ (دُونَ مَلَفَّاتِ PDF)، وَيَسْتَمِرُّ التَّحْمِيلُ فِي الْخَلْفِيَّةِ مَعَ إِمْكَانِيَّةِ الْإِيقَافِ وَالِاسْتِئْنَافِ.',
      off_all_start: 'تَحْمِيلُ الْكُتُبِ الْمُتَبَقِّيَةِ',
      off_all_done: 'الْمَكْتَبَةُ كَامِلَةً مَحْفُوظَةٌ دُونَ إِنْتَرْنِت ✓',
      off_install_app: 'تَثْبِيتُ التَّطْبِيقِ',
      off_offline_banner: 'أَنْتَ تَتَصَفَّحُ دُونَ إِنْتَرْنِت',
      off_show_saved_only: 'عَرْضُ الْمَحْفُوظَاتِ فَقَطْ',
      off_show_all: 'عَرْضُ الْكُلِّ',
      off_saved_count: 'مَحْفُوظٌ',
      off_native_storage: 'تَخْزِينٌ دَائِمٌ عَلَى الْجِهَازِ',
      off_persist_storage: 'تَخْزِينٌ ثَابِتٌ',
      off_err_offline: 'تَعَذَّرَ التَّحْمِيلُ — تَحَقَّقْ مِنَ الِاتِّصَالِ بِالْإِنْتَرْنِت',
      search_clear: 'مَسْحٌ',
      continue_reading: 'مُتَابَعَةُ الْقِرَاءَةِ',
      done_remove: 'إِزَالَةُ عَلَامَةِ الْإِتْمَامِ',
      recently_added: 'أُضِيفَتْ حَدِيثًا',
      recently_vowelled: 'شُكِّلَتْ حَدِيثًا',
      coming_soon: 'قَرِيبًا',
      sign_in: 'تَسْجِيلُ الدُّخُولِ',
      sign_out: 'تَسْجِيلُ الْخُرُوجِ',
      account_label: 'الْحِسَابُ',
      account_sync_hint: 'سَجِّلْ دُخُولَكَ لِمُزَامَنَةِ مَوَاضِعِ الْقِرَاءَةِ وَالْفَوَاصِلِ بَيْنَ أَجْهِزَتِكَ.',
      close_label: 'إِغْلَاقٌ',
      copy_cite: 'نَسْخٌ بِالْمَصْدَرِ',
      copy_cite_plain: 'نَسْخٌ بِدُونِ تَشْكِيلٍ',
      report_ph: 'مَا الْخَطَأُ؟',
      report_send: 'إِرْسَالٌ',
      report_cancel: 'إِلْغَاءٌ',
      report_ok: 'تَمَّ الْإِرْسَالُ',
      report_fail: 'تَعَذَّرَ الْإِرْسَالُ',
      footer_note: 'كُتُبٌ مَشْكُولَةٌ — مَكْتَبَةٌ مَجَّانِيَّةٌ لِكُتُبِ السَّلَفِ الصَّالِحِ وَعُلَمَاءِ أَهْلِ السُّنَّةِ بِالشَّكْلِ الْكَامِلِ'
    },
    en: {
      start_pill: 'Where to Start?',
      print_pill: 'Print Editions',
      support_pill: 'Support Mashkula',
      dev_pill: 'Dev Hub',
      back_home: 'Back to Library',
      by_author: 'By Author',
      by_kind: 'By Type',
      by_science: 'By Science',
      h_all: 'All',
      h_yes: 'Vocalized',
      h_no: 'Unvocalized',
      search_home: 'Search book or author (Arabic)…',
      search_author: 'Search book (Arabic)…',
      no_results: 'No results found',
      dl_pdf: 'PDF',
      open_pdf: 'PDF',
      orig_pdf: 'Original PDF',
      source: 'Source',
      print_btn: 'Print Edition',
      sponsor_btn: 'Sponsor Harakat',
      harakat_on: 'Hide Harakat (Practice Mode — tap any word to peek)',
      harakat_off: 'Show Full Harakat',
      harakat_short_on: 'Harakat',
      harakat_short_off: 'Practice',
      dict_btn: 'Dict',
      dict_title: 'Tap any Arabic word for dictionary lookup & vocab list',
      vocab_btn: 'My Vocab',
      quote_btn: 'Quote Card',
      tr_btn: 'Translate',
      tr_fail: 'Could not load dictionary',
      copy_link: 'Copy Passage Link',
      copied: 'Copied ✓',
      report_open: 'Report a Typo / Harakah',
      toc: 'Contents',
      find_book: 'Search in book',
      to_top: 'Back to top',
      to_prev: 'Return to previous place',
      bm_title: 'Bookmark',
      bm_short: 'Bookmark',
      bm_tag: 'Bookmark',
      bm_set_here: 'Place bookmark here',
      bm_move_here: 'Move bookmark here',
      bm_pick: 'Pick a specific paragraph',
      bm_pick_other: 'Pick another paragraph',
      bm_pick_hint: 'Tap the paragraph where you stopped',
      bm_go: 'Go to bookmark',
      bm_go_short: 'Jump',
      bm_remove: 'Remove bookmark',
      bm_cancel: 'Cancel',
      bm_saved_toast: 'Bookmark saved ✓',
      bm_removed_toast: 'Bookmark removed',
      bm_sel_btn: 'Bookmark',
      bm_at_mark: 'At bookmark',
      font_prefix: 'Font',
      font_menu: 'Reading Font',
      font_amiri: 'Amiri',
      font_amiri_sub: 'Bulaq Classical Print',
      font_lotus: 'Lotus Linotype',
      font_lotus_sub: 'Authentic Print Naskh',
      font_zar: 'Zar (Lotus Style)',
      font_zar_sub: 'Classic Salafi Print',
      font_uthman: 'Uthman Taha Naskh',
      font_uthman_sub: 'King Fahd Complex',
      font_kitab: 'Kitab',
      font_kitab_sub: 'Scholarly Book Naskh',
      font_scheherazade: 'Scheherazade',
      font_scheherazade_sub: 'Traditional Print Naskh',
      font_sfarabic: 'SF Arabic',
      font_sfarabic_sub: 'Apple system font',
      fsize_badge: 'Aa',
      fsize_prefix: 'Font Size',
      fsize_menu: 'Font Size',
      fsize_dec: 'Decrease font size',
      fsize_inc: 'Increase font size',
      fsize_dec_btn: 'A−',
      fsize_inc_btn: 'A+',
      fsize_reset: 'Reset to default size',
      fsize_sm: 'Small',
      fsize_md: 'Default',
      fsize_lg: 'Large',
      fsize_xl: 'Extra Large',
      theme_light: 'Light mode',
      theme_dark: 'Dark mode',
      off_btn_title: 'Offline Library',
      off_modal_title: 'Offline Library',
      off_save_book: 'Save offline',
      off_saving: 'Saving…',
      off_saved_book: 'Saved offline',
      off_remove_book: 'Remove offline copy',
      off_save_author: 'Save author books',
      off_author_saved: 'All author books saved',
      off_remove_author: 'Remove author books',
      off_tab_saved: 'Saved',
      off_tab_authors: 'Authors',
      off_tab_sciences: 'Subjects',
      off_tab_all: 'All',
      off_search_saved: 'Search saved books…',
      off_search_authors: 'Search author…',
      off_empty: 'No books saved yet. Open any book and tap "Save offline", or download by author or subject.',
      off_download: 'Download',
      off_saved_badge: 'Saved ✓',
      off_delete: 'Remove',
      off_stop: 'Stop',
      off_clear_all: 'Clear all saved books',
      off_clear_confirm: 'Remove all offline saved books?',
      off_all_title: 'Download Full Library',
      off_all_desc_web: 'Saves all book texts and Arabic fonts for offline reading (excludes legacy PDFs). You can pause and resume anytime.',
      off_all_desc_app: 'Saves all book texts compressed permanently on your device (excludes legacy PDFs). Downloads continue in the background and can be paused/resumed.',
      off_all_start: 'Download remaining books',
      off_all_done: 'Full library saved offline ✓',
      off_install_app: 'Install App',
      off_offline_banner: 'You are offline',
      off_show_saved_only: 'Saved books only',
      off_show_all: 'Show all',
      off_saved_count: 'saved',
      off_native_storage: 'Permanent device storage',
      off_persist_storage: 'Persistent storage',
      off_err_offline: 'Download failed — check your internet connection',
      search_clear: 'Clear',
      continue_reading: 'Continue Reading',
      done_remove: 'Remove completed mark',
      recently_added: 'Recently Added',
      recently_vowelled: 'Recently Vocalized',
      coming_soon: 'Coming Soon',
      sign_in: 'Sign in',
      sign_out: 'Sign out',
      account_label: 'Account',
      account_sync_hint: 'Sign in to sync reading progress and bookmarks across devices.',
      close_label: 'Close',
      copy_cite: 'Copy + Citation',
      copy_cite_plain: 'No Harakat',
      report_ph: 'Describe the typo or harakah issue…',
      report_send: 'Send',
      report_cancel: 'Cancel',
      report_ok: 'Sent ✓',
      report_fail: 'Could not send',
      footer_note: 'Mashkula — Free classical Arabic library with full harakat for students of knowledge.'
    },
    fr: {
      start_pill: 'Par où commencer ?',
      print_pill: 'Éditions imprimées',
      support_pill: 'Soutenir le projet',
      dev_pill: 'Espace Dev',
      back_home: 'Retour à la bibliothèque',
      by_author: 'Par auteur',
      by_kind: 'Par type',
      by_science: 'Par science',
      h_all: 'Tous',
      h_yes: 'Vocalisés',
      h_no: 'Sans harakat',
      search_home: 'Rechercher un livre ou un auteur (arabe)…',
      search_author: 'Rechercher un livre (arabe)…',
      no_results: 'Aucun résultat',
      dl_pdf: 'PDF',
      open_pdf: 'PDF',
      orig_pdf: 'PDF original',
      source: 'Source',
      print_btn: 'Édition imprimée',
      sponsor_btn: 'Parrainer les harakat',
      harakat_on: 'Masquer les harakat (Entraînement — toucher un mot)',
      harakat_off: 'Afficher toutes les harakat',
      harakat_short_on: 'Harakat',
      harakat_short_off: 'Pratique',
      dict_btn: 'Dico',
      dict_title: 'Toucher un mot arabe pour le dictionnaire et vos fiches',
      vocab_btn: 'Vocabulaire',
      quote_btn: 'Image citation',
      tr_btn: 'Traduire',
      tr_fail: 'Dictionnaire indisponible',
      copy_link: 'Copier le lien',
      copied: 'Copié ✓',
      report_open: 'Signaler une erreur',
      toc: 'Sommaire',
      find_book: 'Rechercher dans le livre',
      to_top: 'Haut de page',
      to_prev: 'Revenir à votre position',
      bm_title: 'Marque-page',
      bm_short: 'Marque-page',
      bm_tag: 'Marque-page',
      bm_set_here: 'Poser le marque-page ici',
      bm_move_here: 'Déplacer le marque-page ici',
      bm_pick: 'Choisir un paragraphe',
      bm_pick_other: 'Choisir un autre paragraphe',
      bm_pick_hint: 'Touchez le paragraphe où vous vous êtes arrêté',
      bm_go: 'Aller au marque-page',
      bm_go_short: 'Aller',
      bm_remove: 'Retirer le marque-page',
      bm_cancel: 'Annuler',
      bm_saved_toast: 'Marque-page posé ✓',
      bm_removed_toast: 'Marque-page retiré',
      bm_sel_btn: 'Marque-page',
      bm_at_mark: 'Au marque-page',
      font_prefix: 'Police',
      font_menu: 'Police de lecture',
      font_amiri: 'Amiri',
      font_amiri_sub: 'Imprimerie classique (Boulaq)',
      font_lotus: 'Lotus Linotype',
      font_lotus_sub: 'Naskh d’imprimerie original',
      font_zar: 'Zar (Style Lotus)',
      font_zar_sub: 'Éditions classiques',
      font_uthman: 'Uthman Taha Naskh',
      font_uthman_sub: 'Complexe du Roi Fahd',
      font_kitab: 'Kitab',
      font_kitab_sub: 'Naskh de livres savants',
      font_scheherazade: 'Scheherazade',
      font_scheherazade_sub: 'Naskh traditionnel',
      font_sfarabic: 'SF Arabic',
      font_sfarabic_sub: 'Police système Apple',
      fsize_badge: 'Aa',
      fsize_prefix: 'Taille du texte',
      fsize_menu: 'Taille du texte',
      fsize_dec: 'Réduire la taille',
      fsize_inc: 'Agrandir la taille',
      fsize_dec_btn: 'A−',
      fsize_inc_btn: 'A+',
      fsize_reset: 'Réinitialiser la taille',
      fsize_sm: 'Petit',
      fsize_md: 'Normal',
      fsize_lg: 'Grand',
      fsize_xl: 'Très grand',
      theme_light: 'Mode clair',
      theme_dark: 'Mode sombre',
      off_btn_title: 'Bibliothèque hors ligne',
      off_modal_title: 'Bibliothèque hors ligne',
      off_save_book: 'Hors ligne',
      off_saving: 'Enregistrement…',
      off_saved_book: 'Enregistré',
      off_remove_book: 'Supprimer hors ligne',
      off_save_author: 'Enregistrer l’auteur',
      off_author_saved: 'Auteur enregistré',
      off_remove_author: 'Supprimer l’auteur',
      off_tab_saved: 'Enregistrés',
      off_tab_authors: 'Auteurs',
      off_tab_sciences: 'Sciences',
      off_tab_all: 'Tout',
      off_search_saved: 'Rechercher dans vos livres…',
      off_search_authors: 'Rechercher un auteur…',
      off_empty: 'Aucun livre enregistré. Ouvrez un livre et touchez « Hors ligne », ou téléchargez par auteur ou par science.',
      off_download: 'Télécharger',
      off_saved_badge: 'Enregistré ✓',
      off_delete: 'Supprimer',
      off_stop: 'Arrêter',
      off_clear_all: 'Tout supprimer',
      off_clear_confirm: 'Supprimer tous les livres enregistrés hors ligne ?',
      off_all_title: 'Télécharger toute la bibliothèque',
      off_all_desc_web: 'Enregistre tous les textes et polices arabes pour la lecture hors ligne (sans les PDF). Pause et reprise possibles à tout moment.',
      off_all_desc_app: 'Enregistre tous les textes compressés durablement sur l’appareil (sans les PDF). Le téléchargement continue en arrière-plan.',
      off_all_start: 'Télécharger les livres restants',
      off_all_done: 'Toute la bibliothèque est enregistrée ✓',
      off_install_app: 'Installer l’application',
      off_offline_banner: 'Vous êtes hors ligne',
      off_show_saved_only: 'Enregistrés uniquement',
      off_show_all: 'Tout afficher',
      off_saved_count: 'enregistrés',
      off_native_storage: 'Stockage permanent',
      off_persist_storage: 'Stockage persistant',
      off_err_offline: 'Échec du téléchargement — vérifiez votre connexion',
      search_clear: 'Effacer',
      continue_reading: 'Continuer la lecture',
      done_remove: 'Retirer la marque « terminé »',
      recently_added: 'Ajoutés récemment',
      recently_vowelled: 'Vocalisés récemment',
      coming_soon: 'Bientôt',
      sign_in: 'Connexion',
      sign_out: 'Déconnexion',
      account_label: 'Compte',
      account_sync_hint: 'Connectez-vous pour synchroniser votre progression et vos marque-pages.',
      close_label: 'Fermer',
      copy_cite: 'Copier + source',
      copy_cite_plain: 'Sans harakat',
      report_ph: 'Décrivez l’erreur ou la harakah…',
      report_send: 'Envoyer',
      report_cancel: 'Annuler',
      report_ok: 'Envoyé ✓',
      report_fail: 'Échec de l’envoi',
      footer_note: 'Mashkula — Bibliothèque arabe gratuite avec harakat complètes pour les étudiants en science.'
    }
  };

  function getLang() {
    try {
      var u = new URLSearchParams(location.search).get('lang');
      if (u && STR[u]) { localStorage.setItem('lang', u); return u; }
      var s = localStorage.getItem('lang');
      if (s && STR[s]) return s;
    } catch (e) {}
    return 'ar';
  }

  var cur = getLang();
  function t(key) { return (STR[cur] && STR[cur][key]) || STR.ar[key] || key; }

  function applyLang(lang) {
    if (!STR[lang]) lang = 'ar';
    cur = lang;
    var root = document.documentElement;
    root.dataset.uiLang = lang;
    root.lang = lang;
    root.dir = lang === 'ar' ? 'rtl' : 'ltr';
    try {
      if (lang === 'ar') localStorage.removeItem('lang');
      else localStorage.setItem('lang', lang);
    } catch (e) {}

    var btn = document.getElementById('lang');
    if (btn) {
      btn.textContent = BADGE[lang];
      btn.title = NEXT_LABEL[lang];
      btn.setAttribute('aria-label', NEXT_LABEL[lang]);
      btn.setAttribute('aria-pressed', String(lang !== 'ar'));
    }

    // Toggle language-specific content blocks (.lang-ar / .lang-en / .lang-fr)
    var blocks = document.querySelectorAll('.lang-ar, .lang-en, .lang-fr');
    for (var i = 0; i < blocks.length; i++) {
      var el = blocks[i];
      el.hidden = !el.classList.contains('lang-' + lang);
    }

    // Translate explicit [data-i18n] nodes
    var nodes = document.querySelectorAll('[data-i18n]');
    for (var j = 0; j < nodes.length; j++) {
      var key = nodes[j].getAttribute('data-i18n');
      if (STR[lang][key] !== undefined) nodes[j].textContent = STR[lang][key];
    }

    // Translate standard controls across home, author, and book pages
    var mapSel = [
      ['.views button[data-view="author"]', 'by_author'],
      ['.views button[data-view="science"]', 'by_science'],
      ['.views button[data-aview="kind"]', 'by_kind'],
      ['.views button[data-aview="science"]', 'by_science'],
      ['.harakat button[data-h="all"]', 'h_all'],
      ['.harakat button[data-h="1"]', 'h_yes'],
      ['.harakat button[data-h="0"]', 'h_no'],
      ['#none', 'no_results'],
      ['#report-open', 'report_open'],
      ['#report-form button[type="submit"]', 'report_send'],
      ['#report-cancel', 'report_cancel'],
      ['.report .msg.ok', 'report_ok'],
      ['.report .msg.fail', 'report_fail'],
      ['section#soon > h2', 'coming_soon']
    ];
    for (var k = 0; k < mapSel.length; k++) {
      var el2 = document.querySelector(mapSel[k][0]);
      if (el2) el2.textContent = t(mapSel[k][1]);
    }

    // Translate headings with preserved count <span> children
    var headingMap = [
      ['section#new h2', 'recently_added'],
      ['section#vowelled h2', 'recently_vowelled'],
      ['section#reading h2', 'continue_reading']
    ];
    for (var hm = 0; hm < headingMap.length; hm++) {
      var hEl = document.querySelector(headingMap[hm][0]);
      if (hEl) {
        var sp = hEl.querySelector(':scope > span');
        var spClone = sp ? sp.cloneNode(true) : null;
        hEl.textContent = t(headingMap[hm][1]) + (spClone ? ' ' : '');
        if (spClone) hEl.appendChild(spClone);
      }
    }

    var repTa = document.querySelector('#report-form textarea');
    if (repTa) repTa.placeholder = t('report_ph');

    var sfCnt = document.querySelector('.sf-counts');
    if (sfCnt) {
      var nb = parseInt(sfCnt.dataset.books || '0', 10);
      var na = parseInt(sfCnt.dataset.authors || '0', 10);
      if (lang === 'en') sfCnt.textContent = nb.toLocaleString('en-US') + ' books · ' + na.toLocaleString('en-US') + ' authors';
      else if (lang === 'fr') sfCnt.textContent = nb.toLocaleString('fr-FR') + ' livres · ' + na.toLocaleString('fr-FR') + ' auteurs';
      else {
        var arD = function (n) { return String(n).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[d]; }); };
        sfCnt.textContent = arD(nb) + ' كِتَابًا · ' + arD(na) + ' مُؤَلِّفًا';
      }
    }

    var q = document.getElementById('q');
    if (q) {
      var isHome = !!document.querySelector('main.home-page');
      var ph = t(isHome ? 'search_home' : 'search_author');
      q.placeholder = ph;
      q.setAttribute('aria-label', ph);
    }
    var qClr = document.getElementById('q-clear');
    if (qClr) {
      var cLbl = t('search_clear');
      qClr.setAttribute('aria-label', cLbl);
      qClr.title = cLbl;
    }

    // Book & list PDF button labels and book source buttons (all PDFs open inline)
    var pdfBtns = document.querySelectorAll('.actions a.btn[href$=".pdf"], .book a.btn[href$=".pdf"]');
    for (var p = 0; p < pdfBtns.length; p++) {
      pdfBtns[p].removeAttribute('download');
      pdfBtns[p].target = '_blank';
      pdfBtns[p].rel = 'noopener';
      pdfBtns[p].textContent = pdfBtns[p].hasAttribute('data-orig-pdf') ? t('orig_pdf') : t('open_pdf');
    }
    var srcBtns = document.querySelectorAll('.actions a.btn.light[target="_blank"]:not([data-orig-pdf]), .book .meta a.src[target="_blank"]');
    for (var s = 0; s < srcBtns.length; s++) {
      var sb = srcBtns[s];
      if (!sb.dataset.arOrig) sb.dataset.arOrig = sb.textContent.trim();
      if (lang === 'ar') {
        sb.textContent = sb.dataset.arOrig;
      } else {
        var m = sb.dataset.arOrig.match(/[\u0660-\u06690-9]+$/);
        sb.textContent = t('source') + (m ? ' ' + m[0].replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); }) : '');
      }
    }

    document.dispatchEvent(new CustomEvent('km:lang', { detail: lang }));
  }

  window.KM_I18N = {
    lang: function () { return cur; },
    t: t,
    set: applyLang
  };

  function initDevUI() {
    if (document.documentElement.dataset.dev !== '1') return;
    var ql = document.querySelector('.home-page .quick-links');
    if (ql && !ql.querySelector('[data-i18n="print_pill"]')) {
      [
        ['/dev/print/', 'print_pill'],
        ['/dev/support/', 'support_pill'],
        ['/dev/', 'dev_pill']
      ].forEach(function (item) {
        var a = document.createElement('a');
        a.className = 'pill-sub';
        a.href = item[0];
        a.setAttribute('data-i18n', item[1]);
        a.textContent = t(item[1]);
        ql.appendChild(a);
      });
    }
    var pdfBtn = document.querySelector('main.read .actions a.btn[href$=".pdf"], main.read .actions a.btn[download]');
    var actionsEl = document.querySelector('main.read .actions');  // books without a PDF have no pdfBtn
    if (actionsEl && !document.querySelector('main.read .actions [data-dev-act]')) {
      var slug = location.pathname.replace(/^\/|\/$/g, '');
      if (!slug || slug.indexOf('/') !== -1) return;
      fetch('/dev/meta.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (meta) {
        if (!meta) return;
        var a = document.createElement('a');
        a.className = 'btn light';
        a.setAttribute('data-dev-act', '1');
        if (meta.print && Object.prototype.hasOwnProperty.call(meta.print, slug)) {
          var kdp = meta.print[slug];
          a.href = kdp || ('/dev/print/#' + slug);
          if (kdp) { a.target = '_blank'; a.rel = 'noopener'; }
          a.setAttribute('data-i18n', 'print_btn');
          a.textContent = t('print_btn');
        } else if (meta.unv && meta.unv.indexOf(slug) !== -1) {
          a.href = '/dev/support/?sponsor=' + encodeURIComponent(slug);
          a.setAttribute('data-i18n', 'sponsor_btn');
          a.textContent = t('sponsor_btn');
        } else {
          return;
        }
        if (pdfBtn) pdfBtn.insertAdjacentElement('afterend', a);
        else {
          var first = actionsEl.querySelector('a.btn');
          if (first) first.insertAdjacentElement('beforebegin', a); else actionsEl.insertBefore(a, actionsEl.firstChild);
        }
      }).catch(function () {});
    }
  }

  function init() {
    var btn = document.getElementById('lang');
    if (btn) {
      btn.addEventListener('click', function () {
        var idx = (LANGS.indexOf(cur) + 1) % LANGS.length;
        applyLang(LANGS[idx]);
      });
    }
    initDevUI();
    applyLang(cur);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

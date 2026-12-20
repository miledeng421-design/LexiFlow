import { useCallback, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { I18nContext } from './appContexts.ts'
import type { Locale } from './appContexts.ts'

const STORAGE_KEY = 'lexiflow_locale'

function getInitialLocale(): Locale {
  if (typeof window === 'undefined') {
    return 'en'
  }
  const saved = window.localStorage.getItem(STORAGE_KEY)
  if (saved === 'en' || saved === 'zh') {
    return saved
  }
  const navLang = (window.navigator.language || '').toLowerCase()
  return navLang.startsWith('zh') ? 'zh' : 'en'
}

const messages = {
  en: {
    // Nav
    navTranslate: 'Translate',
    navNotebook: 'Notebook',
    navReview: 'Review',
    navStats: 'Stats',
    apiOnline: 'API Online',
    dbError: 'DB Error',
    apiOffline: 'Offline',
    switchToDark: 'Switch to dark mode',
    switchToLight: 'Switch to light mode',
    // Translate
    translateTitle: 'Translate & Capture',
    translateSubtitle: 'Enter English or Chinese words, phrases, or short sentences.',
    translateShortcutHint: 'Press Ctrl + Enter to translate quickly.',
    inputText: 'Input Text',
    translateExamples: 'Translate example sentences',
    inputPlaceholder:
      'Type an English or Chinese word, phrase, or sentence (e.g. resilient, good morning, 苹果)...',
    clear: 'Clear',
    translate: 'Translate',
    translating: 'Translating...',
    recent: 'Recent:',
    chineseMeaning: 'Chinese Meaning',
    englishDefinitions: 'English Definitions',
    synonyms: 'Synonyms:',
    exampleSentence: 'Example Sentence',
    tagsOptional: 'Tags (optional, comma-separated)',
    tagsPlaceholder: 'e.g. ielts, work, daily',
    addToNotebook: '+ Add to Notebook',
    saving: 'Saving...',
    savedToNotebook: '✓ Saved to Notebook',
    alreadyInNotebook: '✓ Already in Notebook',
    cannotSaveTooLong:
      'This text exceeds notebook length limits (100 chars English / 255 chars meaning) and cannot be saved as a flashcard.',
    phraseOrSentence: 'Phrase / Sentence',
    // Notebook
    notebookTitle: 'My Vocabulary',
    notebookSubtitle: 'Search, tag, batch-manage, export, and track mastery across your saved words.',
    addWord: '+ Add Word',
    reviewDue: 'Review Due',
    totalWords: 'Total Words',
    unfamiliar: 'Unfamiliar',
    mastered: 'Mastered',
    dueToday: 'Due Today',
    searchPlaceholder: 'Search word, meaning, example, notes, or tags...',
    filterAll: 'All',
    filterUnfamiliar: 'Unfamiliar',
    filterMastered: 'Mastered',
    filterDue: 'Due Review',
    allTags: 'All Tags',
    sortNewest: 'Sort: Newest',
    sortOldest: 'Sort: Oldest',
    sortAZ: 'Sort: A → Z',
    sortZA: 'Sort: Z → A',
    sortDue: 'Sort: Due Soonest',
    loadingVocabulary: 'Loading vocabulary...',
    emptyNotebook: 'Your notebook is empty. Translate or add your first word!',
    noSearchMatches: 'No vocabulary entries match your filters.',
    selectAllPage: 'Select page',
    selectedCount: 'selected',
    markMastered: 'Mark Mastered',
    markUnfamiliar: 'Mark Unfamiliar',
    addTagAction: 'Add Tag',
    deleteSelected: 'Delete',
    clearSelection: 'Cancel',
    edit: 'Edit',
    delete: 'Delete',
    previous: 'Previous',
    next: 'Next',
    // Modals
    editWordTitle: 'Edit Vocabulary',
    addWordTitle: 'Add Vocabulary Manually',
    wordLabel: 'Word / Phrase *',
    translationLabel: 'Meaning / Translation *',
    languageLabel: 'Language',
    posLabel: 'Part of Speech',
    phoneticLabel: 'Phonetic',
    exampleLabel: 'Example Sentence',
    exampleTranslationLabel: 'Example Translation',
    notesLabel: 'Personal Notes',
    tagsLabel: 'Tags (comma-separated)',
    cancel: 'Cancel',
    saveChanges: 'Save Changes',
    createWord: 'Create Word',
    confirmDeleteTitle: 'Delete Vocabulary',
    confirmDeleteOne: 'Are you sure you want to delete this word? This cannot be undone.',
    confirmDeleteBatch: 'Are you sure you want to delete the selected words? This cannot be undone.',
    confirm: 'Confirm',
    // Review
    reviewTitle: 'Review & Practice',
    reviewSubtitle: 'Reinforce memory with SM-2 flashcards, multiple-choice quiz, or spelling dictation.',
    modeFlashcards: 'SM-2 Flashcards',
    modeQuiz: 'Quick Quiz',
    modeDictation: 'Dictation',
    showChineseFirst: 'Show Chinese first',
    syncSm2: 'Sync to SM-2 schedule',
    allCaughtUp: 'All caught up! 🎉',
    noVocabYet: 'No vocabulary saved yet',
    practiceRandom: 'Practice Random Words',
    showAnswer: 'Show Answer',
    clickOrSpace: 'Click card or press Space to reveal answer',
    againLabel: 'Again (1)',
    againSub: 'Re-queue · 1d',
    hardLabel: 'Hard (2)',
    hardSub: 'Short step',
    goodLabel: 'Good (3)',
    goodSub: 'Standard SM-2',
    easyLabel: 'Easy (4)',
    easySub: 'Longer gap',
    quizNeed4: 'Save at least 4 words to start a quiz',
    quizComplete: 'Quiz Complete!',
    dictationComplete: 'Dictation Complete!',
    startAnother: 'Start Another Round',
    retryWrong: 'Retry Wrong Words',
    wrongWordsTitle: 'Missed Words',
    checkAnswer: 'Check Answer',
    nextQuestion: 'Next',
    viewResults: 'View Results',
    typeEnglishWord: 'Type the English word or phrase...',
    showHint: 'Hint',
    correctFeedback: 'Correct!',
    incorrectFeedback: 'Expected:',
    // Stats
    statsTitle: 'Learning Analytics',
    statsSubtitle: 'Track your daily study streak, review accuracy, and mastery progress.',
    currentStreak: 'Current Streak',
    longestStreak: 'Longest Streak',
    todayReviews: "Today's Reviews",
    accuracyRate: 'Accuracy Rate',
    daysUnit: 'days',
    activityChartTitle: 'Daily Review Activity',
    masteryProgress: 'Mastery Progress',
    topTags: 'Top Tags',
    noActivityYet: 'Complete a flashcard, quiz, or dictation session to start tracking your activity.',
    noTagsYet: 'Add tags to your words to see category breakdown here.',
    totalReviewsLabel: 'Total Reviews',
  },
  zh: {
    // Nav
    navTranslate: '翻译查词',
    navNotebook: '生词本',
    navReview: '复习练习',
    navStats: '学习统计',
    apiOnline: '服务正常',
    dbError: '数据库异常',
    apiOffline: '服务离线',
    switchToDark: '切换深色模式',
    switchToLight: '切换浅色模式',
    // Translate
    translateTitle: '翻译与收藏',
    translateSubtitle: '输入中英文单词、短语或短句，自动识别语言并获取词典释义。',
    translateShortcutHint: '按 Ctrl + Enter 快速翻译。',
    inputText: '输入文本',
    translateExamples: '同时翻译例句',
    inputPlaceholder: '输入英文或中文单词、短语或句子（例如 resilient、good morning、苹果）...',
    clear: '清空',
    translate: '翻译',
    translating: '翻译中...',
    recent: '最近查询：',
    chineseMeaning: '中文释义',
    englishDefinitions: '英文释义',
    synonyms: '近义词：',
    exampleSentence: '例句',
    tagsOptional: '标签（可选，逗号分隔）',
    tagsPlaceholder: '例如：ielts, 工作, 日常',
    addToNotebook: '+ 加入生词本',
    saving: '保存中...',
    savedToNotebook: '✓ 已加入生词本',
    alreadyInNotebook: '✓ 已在生词本中',
    cannotSaveTooLong: '文本超出词卡长度限制（英文 100 字符 / 释义 255 字符），无法保存为生词卡片。',
    phraseOrSentence: '短语 / 句子',
    // Notebook
    notebookTitle: '我的生词本',
    notebookSubtitle: '搜索、标签分类、批量管理、导入导出并跟踪词汇掌握进度。',
    addWord: '+ 手动录入',
    reviewDue: '开始复习',
    totalWords: '总词汇数',
    unfamiliar: '未掌握',
    mastered: '已掌握',
    dueToday: '今日待复习',
    searchPlaceholder: '搜索单词、释义、例句、笔记或标签...',
    filterAll: '全部',
    filterUnfamiliar: '未掌握',
    filterMastered: '已掌握',
    filterDue: '待复习',
    allTags: '全部标签',
    sortNewest: '排序：最新添加',
    sortOldest: '排序：最早添加',
    sortAZ: '排序：A → Z',
    sortZA: '排序：Z → A',
    sortDue: '排序：最先到期',
    loadingVocabulary: '正在加载生词本...',
    emptyNotebook: '生词本还是空的，快去翻译或手动添加第一个单词吧！',
    noSearchMatches: '没有符合当前筛选条件的词汇。',
    selectAllPage: '全选本页',
    selectedCount: '项已选',
    markMastered: '标为已掌握',
    markUnfamiliar: '标为未掌握',
    addTagAction: '添加标签',
    deleteSelected: '批量删除',
    clearSelection: '取消选择',
    edit: '编辑',
    delete: '删除',
    previous: '上一页',
    next: '下一页',
    // Modals
    editWordTitle: '编辑词汇',
    addWordTitle: '手动录入词汇',
    wordLabel: '单词 / 短语 *',
    translationLabel: '释义 / 翻译 *',
    languageLabel: '语言',
    posLabel: '词性',
    phoneticLabel: '音标',
    exampleLabel: '例句',
    exampleTranslationLabel: '例句翻译',
    notesLabel: '学习笔记',
    tagsLabel: '标签（逗号分隔）',
    cancel: '取消',
    saveChanges: '保存修改',
    createWord: '添加词汇',
    confirmDeleteTitle: '删除词汇',
    confirmDeleteOne: '确定要删除这个词汇吗？删除后无法恢复。',
    confirmDeleteBatch: '确定要批量删除所选词汇吗？删除后无法恢复。',
    confirm: '确认删除',
    // Review
    reviewTitle: '复习与练习',
    reviewSubtitle: '通过 SM-2 记忆闪卡、快速选择题或拼写听写巩固词汇。',
    modeFlashcards: 'SM-2 闪卡',
    modeQuiz: '快速测验',
    modeDictation: '拼写听写',
    showChineseFirst: '中文题面优先',
    syncSm2: '计入 SM-2 复习计划',
    allCaughtUp: '今日待复习已全部完成！🎉',
    noVocabYet: '还没有保存任何词汇',
    practiceRandom: '随机抽词练习',
    showAnswer: '显示答案',
    clickOrSpace: '点击卡片或按空格键翻转查看答案',
    againLabel: '忘记 (1)',
    againSub: '本轮重排 · 1天',
    hardLabel: '困难 (2)',
    hardSub: '较短间隔',
    goodLabel: '良好 (3)',
    goodSub: '标准 SM-2',
    easyLabel: '简单 (4)',
    easySub: '更长间隔',
    quizNeed4: '至少保存 4 个词汇才能开始选择题测验',
    quizComplete: '测验完成！',
    dictationComplete: '听写完成！',
    startAnother: '再来一轮',
    retryWrong: '重练错题',
    wrongWordsTitle: '本轮错题回顾',
    checkAnswer: '检查答案',
    nextQuestion: '下一题',
    viewResults: '查看成绩',
    typeEnglishWord: '输入对应的英文单词或短语...',
    showHint: '提示首字母',
    correctFeedback: '拼写正确！',
    incorrectFeedback: '正确答案：',
    // Stats
    statsTitle: '学习数据统计',
    statsSubtitle: '查看连续学习打卡天数、复习正确率与词汇掌握进度。',
    currentStreak: '当前连续打卡',
    longestStreak: '最长连续记录',
    todayReviews: '今日复习次数',
    accuracyRate: '总体正确率',
    daysUnit: '天',
    activityChartTitle: '近期每日复习趋势',
    masteryProgress: '词汇掌握进度',
    topTags: '高频标签分布',
    noActivityYet: '完成任意一次闪卡、测验或听写后，这里将展示你的学习曲线。',
    noTagsYet: '给单词添加标签后，这里将展示各分类的词量分布。',
    totalReviewsLabel: '累计复习次数',
  },
} as const

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState<Locale>(getInitialLocale)

  useEffect(() => {
    document.documentElement.lang = locale === 'zh' ? 'zh-CN' : 'en'
    try {
      window.localStorage.setItem(STORAGE_KEY, locale)
    } catch {
      // Ignore storage errors
    }
  }, [locale])

  const toggleLocale = useCallback(() => {
    setLocale((prev) => (prev === 'en' ? 'zh' : 'en'))
  }, [])

  const t = useCallback(
    (key: string) =>
      (messages[locale] as Record<string, string>)[key] ?? key,
    [locale],
  )

  return (
    <I18nContext.Provider value={{ locale, setLocale, toggleLocale, t }}>
      {children}
    </I18nContext.Provider>
  )
}

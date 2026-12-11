import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import './i18n.css';

/* Interface language (English / বাংলা). Book titles, sample questions and answers are content, not interface, and are not translated here. */
export type Lang = 'en' | 'bn';
const STORAGE_KEY = 'ui-language';

const en = {
  skip: 'Skip to content', 'lang.label': 'Interface language',
  // landing: navigation and hero
  'nav.aria': 'Landing navigation', 'nav.howto': 'How to', 'nav.ask': 'Ask', 'nav.read': 'Read', 'nav.check': 'Check', 'nav.books': 'Books', 'nav.subjects': 'Subjects',
  'cta.start': 'Start studying', menu: 'Menu', home: 'Pathshala home',
  'hero.pre': 'Pathshala lets you study', 'hero.post': 'with AI', 'hero.aria': 'Pathshala lets you study an entire syllabus with AI',
  'hero.flip': 'an entire syllabus|every chapter|SSC & HSC Bangla|any topic, in Banglish',
  'hero.lede': 'Pick your SSC or HSC Bangla textbook, ask in Bangla, English or Banglish, and get answers that point back to the exact page.',
  'hero.how': 'See how it works',
  'task.ready': 'Answer ready', 'task.readyText': 'অধ্যায় ৩ — সারসংক্ষেপ', 'task.cite': 'Citation found', 'task.citeText': 'PDF page 42', 'task.reading': 'Reading', 'task.readingText': 'Banglish question',
  'trust.line': 'Four textbooks, one grounded study companion', 'marquee.aria': 'Examples of questions students ask',
  // landing: sections
  'platform.h2': 'Pathshala is a study platform|designed to help you master a whole textbook',
  'tri1.h': 'Grounded in your book', 'tri1.p': "Every answer cites evidence units from the textbook you selected. If the book doesn't say, Pathshala says so.",
  'tri2.h': 'Bangla, English, Banglish', 'tri2.p': 'Type the way you really type. Answers follow the language of your question.',
  'tri3.h': 'Always checkable', 'tri3.p': 'Open a citation to read the passage in context, with printed and PDF page numbers.',
  'platform.cta': 'Open the study space',
  'books.h2': 'Learn how to study every book', 'books.sub': 'Choose the paper you are preparing, and Pathshala keeps every answer inside it.',
  chapter: 'Chapter {n}', 'book.read': 'Read this book', paper1: 'First paper', paper2: 'Second paper', paperN: 'Paper {n}',
  'feat.h2': 'Study like you have a|tutor who read the book', 'feat.sub': 'Ask, check, revise. Pathshala handles the reading so you can handle the thinking.', 'feat.cta': 'Start your first question',
  'f1.h': 'A study path for your syllabus', 'f1.p': 'Chapters, themes and key passages stay organised, so you always know what to read next.', 'f1.s': 'Learn how to read',
  'f2.h': 'Ask naturally, get a cited answer', 'f2.p': 'Write a question in Bangla, English or Banglish. Answers come with page citations you can trust.', 'f2.s': 'Learn how to ask',
  'f3.h': 'Check the source, instantly', 'f3.p': 'Jump to the page behind every claim and read the passage in its original context.', 'f3.s': 'Learn how to check',
  'f4.h': 'Track what you have covered', 'f4.p': 'Keep saved answers and see how much of each book you have worked through.', 'f4.s': 'Learn how to revise',
  'sky.h2': 'Everything your textbook|needs, in one place', 'sky.sub': 'Give Pathshala your book, your question, and your language. It does the reading.',
  'sky1.b': 'You stay in control', 'sky1.s': 'Nothing is answered without evidence from your book.',
  'sky2.b': 'Many questions at once', 'sky2.s': 'Move across chapters without losing your place.',
  'sky3.b': 'Made for Bangla', 'sky3.s': 'Bangla script, Banglish and English, all understood.',
  'grid.h2': 'Study across every topic', 'grid.sub': 'From grammar rules to poetry and essays, find the idea and the page that explains it.',
  'grid.aria': 'A letter grid where words like grammar, poetry and citation are highlighted one after another',
  'final.h2': 'Study an entire|syllabus with AI', 'final.aria': 'Footer how-to', 'final.ask': 'How to ask', 'final.read': 'How to read', 'final.check': 'How to check',
  'final.home': 'Homepage', 'final.study': 'Study space', 'final.only': 'Textbook content only', 'final.langs': 'Bangla · English · Banglish',
  'final.card': 'Pathshala is a study companion designed to help you master an entire textbook.', 'foot.tag': 'Made for learning, one page at a time.',
  // landing: illustrations
  'mock.grounded': 'Grounded', 'mock.page': 'p. {n}',
  'rm.today': 'Today', 'rm.read': 'Read · {n} min', 'rm.revise': 'Revise', 'rm.week': 'This week', 'rm.practice': 'Practice questions', 'rm.cited': '{n} cited answers',
  'rm.drill': 'Grammar drill', 'rm.exam': 'Exam', 'rm.full': 'Full revision', 'rm.all': 'All chapters',
  'src.unit': 'Evidence unit E-0142', 'src.pages': 'Printed page ৪২ · PDF page 46',
  'stat.q': 'Questions', 'stat.c': 'Cited', 'stat.p': 'Pages',
  // study workspace
  'brand.sub': 'Study workspace', 'nav.new': 'New conversation', 'nav.study': 'Study companion', 'nav.library': 'Textbook library', 'nav.saved': 'Saved answers',
  'nav.main': 'Main navigation', 'nav.recent': 'Recent conversations', 'nav.none': 'No conversations yet', 'nav.delete': 'Delete {title}',
  'nav.help': 'How to study', 'nav.prefs': 'Preferences', 'nav.close': 'Close navigation', 'nav.open': 'Open navigation', 'top.workspace': 'Workspace', 'top.help': 'Help',
  'study.label': 'SSC & HSC Bangla', 'study.sub': 'Ask in Bangla, English, or Banglish. Follow the answer back to the textbook page.',
  'pick.h': 'Choose a textbook', 'pick.group': 'Textbooks',
  'conv.back': 'Back to new conversation', 'conv.line': '{level} {year} · {ord} paper', first: 'First', second: 'Second', 'conv.details': 'Book details',
  'studio.name': 'Study Studio', 'studio.new': 'New study guide', pending: 'Reading your textbook and finding the right passages…',
  'composer.ph': 'What do you want to know from this book?', 'composer.q': 'Your question', 'composer.chip1': '{level} · Bangla 1st', 'composer.chip2': '{level} · Bangla 2nd',
  'composer.answerIn': 'Answer in', 'composer.langAria': 'Answer language', auto: 'Auto', 'composer.send': 'Send question', 'composer.dismiss': 'Dismiss error',
  'composer.note': 'Answers use your selected textbook.', 'composer.hint': 'Enter to send', 'composer.section': 'Ask your textbook',
  'ideas.h': 'Try a question', connecting: 'Connecting to the study service…', offline: 'Study service offline', 'avail.pages': '{n} pages available', 'avail.pending': 'Textbook indexing pending', 'avail.details': 'Source details',
  'err.offline': 'The study service is offline. Start the backend, then reconnect.', 'err.preparing': 'This book is being prepared. You can browse your library while its index is set up.',
  'err.connect': 'Could not connect. Please try again.', 'srv.busy': 'The study assistant is busy. Please try again shortly.', 'srv.daily': 'Daily study limit reached. Please come back tomorrow.', 'srv.studioBusy': 'The study service is busy. Please try again in a moment.', 'srv.verify': 'The answer could not be verified. Please rephrase and try again.', 'srv.svcErr': 'The answer service returned an error. Please try again.', 'srv.svcSlow': 'The answer service took too long. Please try again.', 'srv.svcDown': 'The answer service could not be reached.', 'srv.quota': 'Gemini quota or rate limit reached. Check your API plan or try later.', 'srv.audioErr': 'The audio service returned an error. Please try again.', 'srv.audioSlow': 'The audio service took too long. Please try again.', 'srv.audioFail': 'The audio could not be produced. Please try again.', 'srv.unreliable': 'Could not make reliable study material from this lesson. Please try again.', 'srv.noText': 'This lesson has no readable text yet.', 'srv.gone': 'Conversation not found or expired', 'srv.already': 'An answer is already being prepared in this conversation.', 'srv.limit': 'Conversation limit reached. Delete an old conversation first.', 'srv.notIndexed': 'This book is not indexed yet. Run the ingestion command first.', 'srv.rate': 'Please wait a moment before asking another question.', 'err.input': 'Please check your input.',
  'toast.saved': 'Answer saved to your collection', 'toast.unsaved': 'Answer removed from saved', 'toast.feedback': 'Feedback recorded. Thank you.', 'toast.copied': 'Answer copied',
  'toast.clip': 'Clipboard unavailable in this browser', 'toast.deleted': 'Conversation deleted', 'toast.refreshed': 'Connection refreshed', 'toast.source': 'Opening source…', 'toast.convo': 'Opening conversation…',
  you: 'You', 'turn.answered': 'From your textbook', 'turn.clarify': 'A little more context', 'turn.none': 'Evidence not found', 'turn.source': 'Read the source', pdfPage: 'PDF page {n}',
  'act.copy': 'Copy answer', 'act.save': 'Save answer', 'act.unsave': 'Unsave answer', 'act.helpful': 'Helpful answer', 'act.report': 'Report incorrect answer', 'act.saved': 'Saved answer',
  'act.tools': 'Study Studio tools', 'act.audio': 'Audio overview', 'act.slides': 'Slide overview',
  'lib.p': 'Browse your 2026 SSC and HSC Bangla textbooks.', 'lib.filter': 'Filter textbooks', 'lib.all': 'All books', 'lib.find': 'Find a textbook', 'lib.cover': 'Study {level} {paper}: {title}',
  'lib.ready': '{n} pages · Ready to study', 'lib.preparing': 'Preparing textbook', 'lib.study': 'Study this book', 'lib.noneH': 'No matching books', 'lib.noneP': 'Try SSC, HSC, or a Bengali book title.',
  'lib.foot': 'Each conversation stays within one book. Source editions and syllabus coverage are shown in book details.',
  'saved.p': 'Your saved explanations, with their original sources.', 'saved.noneH': 'No saved answers yet', 'saved.noneP': 'Save an answer while studying and find it here when you need it again.', 'saved.first': 'Ask your first question',
  'ev.aria': 'Textbook evidence', 'ev.h': 'From the textbook', 'ev.close': 'Close evidence', 'ev.pdf': 'Open original PDF', 'ev.note': 'Original extracted text. Page numbers refer to the PDF file and may differ from printed numbers.',
  'dlg.close': 'Close dialog',
  'help.s1h': 'Choose your textbook', 'help.s1p': 'Every conversation uses one selected book. SSC and HSC sources stay separate.',
  'help.s2h': 'Ask in your own words', 'help.s2p': 'Use Bangla, English, or Banglish. Ask a follow-up when something still feels unclear.',
  'help.s3h': 'See where the answer comes from', 'help.s3p': 'Open a source citation to read the original passage and its PDF page.',
  'help.note': 'Pathshala can make mistakes. It should say when evidence is missing. Use the original textbook to verify important answers.',
  'book.h': 'Your selected textbook', 'book.levelLine': '{level} {year} · {paper}', 'book.counts': '{n} PDF pages · {m} searchable passages', 'book.indexing': 'Textbook index is being prepared.',
  'book.noSource': 'Source information will be available when the backend connects.', 'book.quality': '{a} of {b} pages passed the initial text check. Other pages require review and are excluded from retrieval.', 'book.other': 'Choose another book',
  'set.answerLang': 'Answer language', 'set.answerHint': 'Auto follows the language of your question.', 'set.answerAria': 'Preferred answer language',
  'set.uiHint': 'Choose the language of menus and labels.',
  'set.privacy': 'Conversation privacy', 'set.privacyP': 'Conversations are stored locally for up to 24 hours. Questions and retrieved passages are sent to Gemini to prepare answers.',
  'set.details': 'Service details', 'set.model': 'Answer model', 'set.search': 'Search model', 'set.retrieval': 'Retrieval', 'set.key': 'Gemini key', 'set.rerank': 'Reranker',
  'set.configured': 'Configured', 'set.notConfigured': 'Not configured', 'set.enabled': 'Enabled', 'set.notEnabled': 'Not enabled', 'set.unavailable': 'Unavailable', 'set.refresh': 'Refresh connection',
  // study studio
  'guide.p': 'Make a short revision guide for a topic in your selected textbook.', 'guide.label': 'Topic or chapter', 'guide.ph': 'সমাস / A chapter or grammar rule',
  'guide.unavailable': 'The selected textbook needs a ready index and an online study service.', 'guide.create': 'Create study guide',
  'ov.slide': 'Slide {i} of {n}', 'ov.stop': 'Stop audio', 'ov.listenSlide': 'Listen to slide', 'ov.play': 'Play audio', 'ov.prev': 'Previous', 'ov.next': 'Next',
  'ov.noVoice': 'No on-device {lang} voice is available in this browser. You can still read the transcript.', 'ov.audioFail': 'Audio could not play. You can still read the transcript.',
  'ov.noAudio': 'Audio playback is unavailable in this browser.', 'ov.sources': 'Sources for the original answer', langBn: 'Bangla', langEn: 'English',
  // practice (quiz and flashcards)
  'practice.title': 'Practice', 'practice.open': 'Quiz & flashcards', 'practice.lesson': 'Lesson', 'practice.kind': 'Type', 'practice.quiz': 'Quiz', 'practice.cards': 'Flashcards', 'practice.slides': 'Slide deck', 'practice.report': 'Study report', 'practice.mindmap': 'Mind map', 'practice.examMcq': 'Exam MCQs (board style)', 'practice.examCreative': 'Creative questions (ক খ গ ঘ)', 'exam.of': 'Question {i} of {n}', 'exam.stimulus': 'উদ্দীপক', 'exam.aiStimulus': 'Written by AI for practice; answers come from your textbook.', 'exam.marks': '({n} marks)', 'exam.mark1': '(1 mark)', 'exam.show': 'Show model answer', 'exam.hide': 'Hide answer', 'exam.prev': 'Previous', 'exam.next': 'Next', 'practice.audio': 'Audio overview', 'practice.makingAudio': 'Writing the script and recording it… this can take a minute or two the first time.', 'audio.length': 'About {n} min', 'audio.transcript': 'Read the transcript', 'practice.lang': 'Language',
  'practice.make': 'Start', 'practice.making': 'Preparing from the textbook… the first time can take up to a minute.', 'practice.nolessons': 'No lesson list for this book yet.', 'practice.pages': 'pp. {a}–{b}',
  'practice.back': 'Choose another lesson', 'practice.ai': 'Made by AI from the textbook, with each item checked against the book’s text. Verify important answers in the book.',
  'quiz.q': 'Question {i} of {n}', 'quiz.correct': 'Correct!', 'quiz.wrong': 'Not quite. The right answer is marked.', 'quiz.next': 'Next question', 'quiz.finish': 'See result', 'quiz.score': 'You got {a} of {n} right.',
  'quiz.retryMissed': 'Retry missed questions', 'quiz.again': 'Start again',
  'cards.progress': 'Card {i} of {n}', 'cards.flip': 'Tap the card to flip', 'cards.knew': 'I knew it', 'cards.again': 'Review again', 'cards.done': 'Deck finished. You knew {a} of {n}.', 'cards.retry': 'Review missed cards', 'cards.front': 'Question', 'cards.back': 'Answer',
  // 404
  'nf.title': '404 — Pathshala', 'nf.back': '← back to home', 'nf.copy': 'This page wandered off. Let’s get you back to your textbook.', 'nf.open': 'Open study space →',
} as const;
export type Key = keyof typeof en;

const bn: Record<Key, string> = {
  skip: 'মূল অংশে যাও', 'lang.label': 'ইন্টারফেসের ভাষা',
  'nav.aria': 'মূল নেভিগেশন', 'nav.howto': 'কীভাবে', 'nav.ask': 'প্রশ্ন', 'nav.read': 'পড়া', 'nav.check': 'যাচাই', 'nav.books': 'বই', 'nav.subjects': 'বিষয়',
  'cta.start': 'পড়া শুরু করো', menu: 'মেনু', home: 'পাঠশালা হোম',
  'hero.pre': 'পাঠশালায় পড়ো', 'hero.post': 'এআই-এর সাথে', 'hero.aria': 'পাঠশালায় এআই-এর সাথে পুরো সিলেবাস পড়ো',
  'hero.flip': 'পুরো সিলেবাস|প্রতিটি অধ্যায়|এসএসসি ও এইচএসসি বাংলা|যেকোনো বিষয়, বাংলিশেও',
  'hero.lede': 'তোমার এসএসসি বা এইচএসসি বাংলা বই বেছে নাও, বাংলা, ইংরেজি বা বাংলিশে প্রশ্ন করো, আর উত্তর পাও ঠিক কোন পৃষ্ঠা থেকে এসেছে তার সূত্রসহ।',
  'hero.how': 'কীভাবে কাজ করে দেখো',
  'task.ready': 'উত্তর তৈরি', 'task.readyText': 'অধ্যায় ৩ — সারসংক্ষেপ', 'task.cite': 'সূত্র পাওয়া গেছে', 'task.citeText': 'পিডিএফ পৃষ্ঠা ৪২', 'task.reading': 'পড়ছে', 'task.readingText': 'বাংলিশ প্রশ্ন',
  'trust.line': 'চারটি পাঠ্যবই, একটি নির্ভরযোগ্য পড়ার সঙ্গী', 'marquee.aria': 'শিক্ষার্থীদের করা প্রশ্নের উদাহরণ',
  'platform.h2': 'পাঠশালা একটি পড়ার প্ল্যাটফর্ম|যা পুরো পাঠ্যবই আয়ত্ত করতে সাহায্য করে',
  'tri1.h': 'তোমার বইয়ের ভিত্তিতে', 'tri1.p': 'প্রতিটি উত্তরে তোমার বেছে নেওয়া বই থেকে প্রমাণ উদ্ধৃত থাকে। বইয়ে না থাকলে পাঠশালা সেটাই জানিয়ে দেয়।',
  'tri2.h': 'বাংলা, ইংরেজি, বাংলিশ', 'tri2.p': 'যেভাবে অভ্যস্ত সেভাবেই লেখো। উত্তর তোমার প্রশ্নের ভাষায় আসে।',
  'tri3.h': 'সবসময় যাচাইযোগ্য', 'tri3.p': 'সূত্র খুলে অনুচ্ছেদটি প্রসঙ্গসহ পড়ো, ছাপা ও পিডিএফ দুই ধরনের পৃষ্ঠা নম্বরসহ।',
  'platform.cta': 'স্টাডি স্পেস খোলো',
  'books.h2': 'প্রতিটি বই পড়ার পথ জানো', 'books.sub': 'যে পত্রের প্রস্তুতি নিচ্ছ সেটি বেছে নাও, পাঠশালা প্রতিটি উত্তর সেই বইয়ের মধ্যেই রাখবে।',
  chapter: 'অধ্যায় {n}', 'book.read': 'এই বই পড়ো', paper1: 'প্রথম পত্র', paper2: 'দ্বিতীয় পত্র', paperN: 'পত্র {n}',
  'feat.h2': 'এমনভাবে পড়ো যেন সঙ্গে আছেন|বইটি পড়া একজন শিক্ষক', 'feat.sub': 'প্রশ্ন করো, যাচাই করো, ঝালিয়ে নাও। পড়ার কাজটা পাঠশালা করবে, ভাবার কাজটা তোমার।', 'feat.cta': 'প্রথম প্রশ্নটি করো',
  'f1.h': 'তোমার সিলেবাসের পড়ার পথ', 'f1.p': 'অধ্যায়, বিষয় ও গুরুত্বপূর্ণ অংশ গোছানো থাকে, তাই পরের পাঠ কোনটা সেটা সবসময় জানা থাকে।', 'f1.s': 'কীভাবে পড়বে জানো',
  'f2.h': 'সহজভাবে প্রশ্ন করো, সূত্রসহ উত্তর পাও', 'f2.p': 'বাংলা, ইংরেজি বা বাংলিশে প্রশ্ন লেখো। উত্তরের সঙ্গে থাকে ভরসাযোগ্য পৃষ্ঠার সূত্র।', 'f2.s': 'কীভাবে প্রশ্ন করবে জানো',
  'f3.h': 'সূত্র যাচাই করো, সঙ্গে সঙ্গে', 'f3.p': 'প্রতিটি দাবির পেছনের পৃষ্ঠায় যাও আর অনুচ্ছেদটি মূল প্রসঙ্গে পড়ো।', 'f3.s': 'কীভাবে যাচাই করবে জানো',
  'f4.h': 'কতটা পড়লে তার হিসাব রাখো', 'f4.p': 'সংরক্ষিত উত্তর রাখো আর দেখো প্রতিটি বইয়ের কতটা শেষ করেছ।', 'f4.s': 'কীভাবে ঝালাই করবে জানো',
  'sky.h2': 'তোমার পাঠ্যবইয়ের যা কিছু দরকার|সব এক জায়গায়', 'sky.sub': 'পাঠশালাকে দাও তোমার বই, তোমার প্রশ্ন আর তোমার ভাষা। পড়ার কাজটা সে করে দেবে।',
  'sky1.b': 'নিয়ন্ত্রণ তোমার হাতে', 'sky1.s': 'বইয়ের প্রমাণ ছাড়া কোনো উত্তর দেওয়া হয় না।',
  'sky2.b': 'একসাথে অনেক প্রশ্ন', 'sky2.s': 'জায়গা না হারিয়ে এক অধ্যায় থেকে আরেক অধ্যায়ে যাও।',
  'sky3.b': 'বাংলার জন্য তৈরি', 'sky3.s': 'বাংলা হরফ, বাংলিশ আর ইংরেজি, সবই বোঝা যায়।',
  'grid.h2': 'প্রতিটি বিষয়ে পড়ো', 'grid.sub': 'ব্যাকরণের নিয়ম থেকে কবিতা ও রচনা, ধারণাটি আর যে পৃষ্ঠায় তা বোঝানো আছে সেটি খুঁজে নাও।',
  'grid.aria': 'একটি অক্ষরের ছক, যেখানে ব্যাকরণ, কবিতা ও সূত্রের মতো শব্দ একে একে হাইলাইট হয়',
  'final.h2': 'পুরো সিলেবাস|এআই-এর সাথে পড়ো', 'final.aria': 'ফুটার নির্দেশিকা', 'final.ask': 'কীভাবে প্রশ্ন করবে', 'final.read': 'কীভাবে পড়বে', 'final.check': 'কীভাবে যাচাই করবে',
  'final.home': 'হোমপেজ', 'final.study': 'স্টাডি স্পেস', 'final.only': 'শুধু পাঠ্যবইয়ের বিষয়', 'final.langs': 'বাংলা · ইংরেজি · বাংলিশ',
  'final.card': 'পাঠশালা এমন একটি পড়ার সঙ্গী, যা পুরো পাঠ্যবই আয়ত্ত করতে সাহায্য করে।', 'foot.tag': 'শেখার জন্য তৈরি, একটি করে পৃষ্ঠায়।',
  'mock.grounded': 'সূত্রভিত্তিক', 'mock.page': 'পৃ. {n}',
  'rm.today': 'আজ', 'rm.read': 'পড়া · {n} মিনিট', 'rm.revise': 'ঝালাই', 'rm.week': 'এই সপ্তাহ', 'rm.practice': 'অনুশীলনী প্রশ্ন', 'rm.cited': '{n}টি সূত্রসহ উত্তর',
  'rm.drill': 'ব্যাকরণ অনুশীলন', 'rm.exam': 'পরীক্ষা', 'rm.full': 'পূর্ণ ঝালাই', 'rm.all': 'সব অধ্যায়',
  'src.unit': 'প্রমাণ অংশ E-0142', 'src.pages': 'ছাপা পৃষ্ঠা ৪২ · পিডিএফ পৃষ্ঠা ৪৬',
  'stat.q': 'প্রশ্ন', 'stat.c': 'সূত্রসহ', 'stat.p': 'পৃষ্ঠা',
  'brand.sub': 'পড়ার ওয়ার্কস্পেস', 'nav.new': 'নতুন কথোপকথন', 'nav.study': 'পড়ার সঙ্গী', 'nav.library': 'পাঠ্যবই লাইব্রেরি', 'nav.saved': 'সংরক্ষিত উত্তর',
  'nav.main': 'মূল নেভিগেশন', 'nav.recent': 'সাম্প্রতিক কথোপকথন', 'nav.none': 'এখনো কোনো কথোপকথন নেই', 'nav.delete': '{title} মুছে ফেলো',
  'nav.help': 'কীভাবে পড়বে', 'nav.prefs': 'পছন্দ', 'nav.close': 'নেভিগেশন বন্ধ করো', 'nav.open': 'নেভিগেশন খোলো', 'top.workspace': 'ওয়ার্কস্পেস', 'top.help': 'সহায়তা',
  'study.label': 'এসএসসি ও এইচএসসি বাংলা', 'study.sub': 'বাংলা, ইংরেজি বা বাংলিশে প্রশ্ন করো। উত্তর থেকে সোজা পাঠ্যবইয়ের পৃষ্ঠায় পৌঁছে যাও।',
  'pick.h': 'একটি পাঠ্যবই বেছে নাও', 'pick.group': 'পাঠ্যবই',
  'conv.back': 'নতুন কথোপকথনে ফিরে যাও', 'conv.line': '{level} {year} · {ord} পত্র', first: 'প্রথম', second: 'দ্বিতীয়', 'conv.details': 'বইয়ের তথ্য',
  'studio.name': 'স্টাডি স্টুডিও', 'studio.new': 'নতুন স্টাডি গাইড', pending: 'তোমার পাঠ্যবই পড়ে সঠিক অংশগুলো খুঁজছি…',
  'composer.ph': 'এই বই থেকে কী জানতে চাও?', 'composer.q': 'তোমার প্রশ্ন', 'composer.chip1': '{level} · বাংলা ১ম', 'composer.chip2': '{level} · বাংলা ২য়',
  'composer.answerIn': 'উত্তরের ভাষা', 'composer.langAria': 'উত্তরের ভাষা', auto: 'স্বয়ংক্রিয়', 'composer.send': 'প্রশ্ন পাঠাও', 'composer.dismiss': 'বার্তা বন্ধ করো',
  'composer.note': 'উত্তর তোমার বেছে নেওয়া বই থেকেই আসে।', 'composer.hint': 'পাঠাতে Enter চাপো', 'composer.section': 'তোমার বইকে প্রশ্ন করো',
  'ideas.h': 'একটি প্রশ্ন করে দেখো', connecting: 'পড়ার সার্ভিসের সাথে সংযোগ হচ্ছে…', offline: 'পড়ার সার্ভিস বন্ধ আছে', 'avail.pages': '{n} পৃষ্ঠা পাওয়া যাচ্ছে', 'avail.pending': 'পাঠ্যবইয়ের ইনডেক্সিং বাকি', 'avail.details': 'উৎসের তথ্য',
  'err.offline': 'পড়ার সার্ভিস বন্ধ আছে। ব্যাকএন্ড চালু করে আবার সংযোগ করো।', 'err.preparing': 'এই বইটি প্রস্তুত হচ্ছে। ইনডেক্স তৈরি হওয়ার সময় তুমি লাইব্রেরি ঘুরে দেখতে পারো।',
  'err.connect': 'সংযোগ করা যায়নি। আবার চেষ্টা করো।', 'srv.busy': 'পড়ার সহায়ক এখন ব্যস্ত। একটু পরে আবার চেষ্টা করো।', 'srv.daily': 'আজকের পড়ার সীমা শেষ। কাল আবার এসো।', 'srv.studioBusy': 'পড়ার সার্ভিস এখন ব্যস্ত। একটু পরে আবার চেষ্টা করো।', 'srv.verify': 'উত্তরটি বইয়ের সাথে মেলানো যায়নি। প্রশ্নটি একটু অন্যভাবে লিখে আবার চেষ্টা করো।', 'srv.svcErr': 'উত্তর সার্ভিসে সমস্যা হয়েছে। আবার চেষ্টা করো।', 'srv.svcSlow': 'উত্তর দিতে অনেক সময় লাগছে। আবার চেষ্টা করো।', 'srv.svcDown': 'উত্তর সার্ভিসের সাথে যোগাযোগ করা যাচ্ছে না।', 'srv.quota': 'এআই সার্ভিসের সীমা শেষ হয়েছে। একটু পরে আবার চেষ্টা করো।', 'srv.audioErr': 'অডিও তৈরিতে সমস্যা হয়েছে। আবার চেষ্টা করো।', 'srv.audioSlow': 'অডিও তৈরিতে অনেক সময় লাগছে। আবার চেষ্টা করো।', 'srv.audioFail': 'অডিও তৈরি করা যায়নি। আবার চেষ্টা করো।', 'srv.unreliable': 'এই পাঠ থেকে নির্ভরযোগ্য অনুশীলন তৈরি করা যায়নি। আবার চেষ্টা করো।', 'srv.noText': 'এই পাঠের পড়ার মতো লেখা এখনো নেই।', 'srv.gone': 'কথোপকথনটি পাওয়া যায়নি বা মেয়াদ শেষ।', 'srv.already': 'এই কথোপকথনে একটি উত্তর তৈরি হচ্ছে। একটু অপেক্ষা করো।', 'srv.limit': 'কথোপকথনের সীমা শেষ। আগে একটি পুরনো কথোপকথন মুছে ফেলো।', 'srv.notIndexed': 'এই বইটি এখনো প্রস্তুত হয়নি।', 'srv.rate': 'অনেক বেশি অনুরোধ। একটু অপেক্ষা করো।', 'err.input': 'তোমার লেখাটি একবার দেখে নাও।',
  'toast.saved': 'উত্তরটি তোমার সংগ্রহে সংরক্ষিত হয়েছে', 'toast.unsaved': 'উত্তরটি সংরক্ষণ থেকে সরানো হয়েছে', 'toast.feedback': 'মতামত নেওয়া হয়েছে। ধন্যবাদ।', 'toast.copied': 'উত্তর কপি হয়েছে',
  'toast.clip': 'এই ব্রাউজারে ক্লিপবোর্ড পাওয়া যাচ্ছে না', 'toast.deleted': 'কথোপকথন মুছে ফেলা হয়েছে', 'toast.refreshed': 'সংযোগ নতুন করা হয়েছে', 'toast.source': 'উৎস খোলা হচ্ছে…', 'toast.convo': 'কথোপকথন খোলা হচ্ছে…',
  you: 'তুমি', 'turn.answered': 'তোমার পাঠ্যবই থেকে', 'turn.clarify': 'আরেকটু প্রসঙ্গ দরকার', 'turn.none': 'প্রমাণ পাওয়া যায়নি', 'turn.source': 'উৎস পড়ো', pdfPage: 'পিডিএফ পৃষ্ঠা {n}',
  'act.copy': 'উত্তর কপি করো', 'act.save': 'উত্তর সংরক্ষণ করো', 'act.unsave': 'সংরক্ষণ সরাও', 'act.helpful': 'উত্তরটি কাজের', 'act.report': 'ভুল উত্তরের অভিযোগ করো', 'act.saved': 'সংরক্ষিত উত্তর',
  'act.tools': 'স্টাডি স্টুডিও টুল', 'act.audio': 'অডিও সারসংক্ষেপ', 'act.slides': 'স্লাইড সারসংক্ষেপ',
  'lib.p': 'তোমার ২০২৬ সালের এসএসসি ও এইচএসসি বাংলা পাঠ্যবই ঘুরে দেখো।', 'lib.filter': 'পাঠ্যবই ছাঁকো', 'lib.all': 'সব বই', 'lib.find': 'পাঠ্যবই খোঁজো', 'lib.cover': '{level} {paper}: {title} পড়ো',
  'lib.ready': '{n} পৃষ্ঠা · পড়ার জন্য প্রস্তুত', 'lib.preparing': 'পাঠ্যবই প্রস্তুত হচ্ছে', 'lib.study': 'এই বই পড়ো', 'lib.noneH': 'কোনো বই মেলেনি', 'lib.noneP': 'SSC, HSC বা বাংলা কোনো বইয়ের নাম লিখে দেখো।',
  'lib.foot': 'প্রতিটি কথোপকথন একটি বইয়ের মধ্যেই থাকে। উৎসের সংস্করণ ও সিলেবাসের পরিধি বইয়ের তথ্যে দেখানো আছে।',
  'saved.p': 'তোমার সংরক্ষিত ব্যাখ্যাগুলো, মূল উৎসসহ।', 'saved.noneH': 'এখনো কোনো উত্তর সংরক্ষিত নেই', 'saved.noneP': 'পড়ার সময় উত্তর সংরক্ষণ করো, দরকার হলে এখানেই পাবে।', 'saved.first': 'প্রথম প্রশ্নটি করো',
  'ev.aria': 'পাঠ্যবইয়ের প্রমাণ', 'ev.h': 'পাঠ্যবই থেকে', 'ev.close': 'প্রমাণ বন্ধ করো', 'ev.pdf': 'মূল পিডিএফ খোলো', 'ev.note': 'মূল নিষ্কাশিত লেখা। পৃষ্ঠা নম্বর পিডিএফ ফাইলের, ছাপা নম্বর থেকে আলাদা হতে পারে।',
  'dlg.close': 'ডায়ালগ বন্ধ করো',
  'help.s1h': 'তোমার পাঠ্যবই বেছে নাও', 'help.s1p': 'প্রতিটি কথোপকথনে একটি বই ব্যবহার হয়। এসএসসি ও এইচএসসির উৎস আলাদা থাকে।',
  'help.s2h': 'নিজের ভাষায় প্রশ্ন করো', 'help.s2p': 'বাংলা, ইংরেজি বা বাংলিশ ব্যবহার করো। কিছু অস্পষ্ট লাগলে আবার প্রশ্ন করো।',
  'help.s3h': 'উত্তরটি কোথা থেকে এসেছে দেখো', 'help.s3p': 'সূত্র খুলে মূল অনুচ্ছেদ ও তার পিডিএফ পৃষ্ঠা পড়ো।',
  'help.note': 'পাঠশালা ভুল করতে পারে। প্রমাণ না থাকলে সেটা জানানোর কথা। গুরুত্বপূর্ণ উত্তর মূল পাঠ্যবই দেখে যাচাই করো।',
  'book.h': 'তোমার বেছে নেওয়া পাঠ্যবই', 'book.levelLine': '{level} {year} · {paper}', 'book.counts': '{n} পিডিএফ পৃষ্ঠা · {m}টি খোঁজযোগ্য অনুচ্ছেদ', 'book.indexing': 'পাঠ্যবইয়ের ইনডেক্স তৈরি হচ্ছে।',
  'book.noSource': 'ব্যাকএন্ড সংযুক্ত হলে উৎসের তথ্য দেখা যাবে।', 'book.quality': '{b}টির মধ্যে {a}টি পৃষ্ঠা প্রাথমিক লেখা-যাচাই পেরিয়েছে। বাকি পৃষ্ঠা পর্যালোচনা দরকার এবং খোঁজার বাইরে রাখা হয়েছে।', 'book.other': 'অন্য বই বেছে নাও',
  'set.answerLang': 'উত্তরের ভাষা', 'set.answerHint': 'স্বয়ংক্রিয় মানে তোমার প্রশ্নের ভাষাই অনুসরণ করা হবে।', 'set.answerAria': 'পছন্দের উত্তরের ভাষা',
  'set.uiHint': 'মেনু ও লেবেলের ভাষা বেছে নাও।',
  'set.privacy': 'কথোপকথনের গোপনীয়তা', 'set.privacyP': 'কথোপকথন সর্বোচ্চ ২৪ ঘণ্টা স্থানীয়ভাবে জমা থাকে। উত্তর তৈরির জন্য প্রশ্ন ও খুঁজে পাওয়া অনুচ্ছেদ Gemini-তে পাঠানো হয়।',
  'set.details': 'সার্ভিসের বিবরণ', 'set.model': 'উত্তরের মডেল', 'set.search': 'খোঁজার মডেল', 'set.retrieval': 'তথ্য খোঁজা', 'set.key': 'Gemini কী', 'set.rerank': 'রিরযাঙ্কার',
  'set.configured': 'কনফিগার করা আছে', 'set.notConfigured': 'কনফিগার করা নেই', 'set.enabled': 'চালু', 'set.notEnabled': 'চালু নেই', 'set.unavailable': 'পাওয়া যাচ্ছে না', 'set.refresh': 'সংযোগ নতুন করো',
  'guide.p': 'তোমার বেছে নেওয়া পাঠ্যবইয়ের কোনো বিষয়ের জন্য ছোট একটি ঝালাই-গাইড বানাও।', 'guide.label': 'বিষয় বা অধ্যায়', 'guide.ph': 'সমাস / একটি অধ্যায় বা ব্যাকরণের নিয়ম',
  'guide.unavailable': 'বেছে নেওয়া বইয়ের জন্য প্রস্তুত ইনডেক্স ও চালু পড়ার সার্ভিস দরকার।', 'guide.create': 'স্টাডি গাইড বানাও',
  'ov.slide': 'স্লাইড {i} / {n}', 'ov.stop': 'অডিও থামাও', 'ov.listenSlide': 'স্লাইড শোনো', 'ov.play': 'অডিও চালাও', 'ov.prev': 'আগের', 'ov.next': 'পরের',
  'ov.noVoice': 'এই ব্রাউজারে ডিভাইসে {lang} কণ্ঠ নেই। তুমি লেখাটি পড়তে পারো।', 'ov.audioFail': 'অডিও চালানো যায়নি। তুমি লেখাটি পড়তে পারো।',
  'ov.noAudio': 'এই ব্রাউজারে অডিও চালানো যাচ্ছে না।', 'ov.sources': 'মূল উত্তরের উৎস', langBn: 'বাংলা', langEn: 'ইংরেজি',
  'practice.title': 'অনুশীলন', 'practice.open': 'কুইজ ও ফ্ল্যাশকার্ড', 'practice.lesson': 'পাঠ', 'practice.kind': 'ধরন', 'practice.quiz': 'কুইজ', 'practice.cards': 'ফ্ল্যাশকার্ড', 'practice.slides': 'স্লাইড ডেক', 'practice.report': 'পড়ার রিপোর্ট', 'practice.mindmap': 'মাইন্ড ম্যাপ', 'practice.examMcq': 'পরীক্ষার MCQ (বোর্ড ধাঁচে)', 'practice.examCreative': 'সৃজনশীল প্রশ্ন (ক খ গ ঘ)', 'exam.of': 'প্রশ্ন {i} / {n}', 'exam.stimulus': 'উদ্দীপক', 'exam.aiStimulus': 'অনুশীলনের জন্য এআই-লেখা; উত্তর তোমার পাঠ্যবই থেকে।', 'exam.marks': '({n} নম্বর)', 'exam.mark1': '(১ নম্বর)', 'exam.show': 'আদর্শ উত্তর দেখো', 'exam.hide': 'উত্তর লুকাও', 'exam.prev': 'আগের', 'exam.next': 'পরের', 'practice.audio': 'অডিও সারসংক্ষেপ', 'practice.makingAudio': 'স্ক্রিপ্ট লিখে রেকর্ড করা হচ্ছে… প্রথমবার এক-দুই মিনিট লাগতে পারে।', 'audio.length': 'প্রায় {n} মিনিট', 'audio.transcript': 'লেখা পড়ো', 'practice.lang': 'ভাষা',
  'practice.make': 'শুরু করো', 'practice.making': 'পাঠ্যবই থেকে তৈরি হচ্ছে… প্রথমবার এক মিনিট পর্যন্ত লাগতে পারে।', 'practice.nolessons': 'এই বইয়ের জন্য এখনো পাঠের তালিকা নেই।', 'practice.pages': 'পৃ. {a}–{b}',
  'practice.back': 'অন্য পাঠ বেছে নাও', 'practice.ai': 'বই থেকে এআই দিয়ে তৈরি, প্রতিটি অংশ বইয়ের লেখার সাথে মিলিয়ে দেখা হয়েছে। গুরুত্বপূর্ণ উত্তর বইয়ে যাচাই করো।',
  'quiz.q': 'প্রশ্ন {i} / {n}', 'quiz.correct': 'সঠিক!', 'quiz.wrong': 'ঠিক হয়নি। সঠিক উত্তরটি চিহ্নিত করা আছে।', 'quiz.next': 'পরের প্রশ্ন', 'quiz.finish': 'ফল দেখো', 'quiz.score': 'তুমি {n}টির মধ্যে {a}টি ঠিক করেছ।',
  'quiz.retryMissed': 'ভুল প্রশ্নগুলো আবার করো', 'quiz.again': 'আবার শুরু করো',
  'cards.progress': 'কার্ড {i} / {n}', 'cards.flip': 'উল্টাতে কার্ডে চাপ দাও', 'cards.knew': 'জানতাম', 'cards.again': 'আবার দেখব', 'cards.done': 'ডেক শেষ। {n}টির মধ্যে {a}টি জানা ছিল।', 'cards.retry': 'বাকিগুলো আবার দেখো', 'cards.front': 'প্রশ্ন', 'cards.back': 'উত্তর',
  'nf.title': '৪০৪ — পাঠশালা', 'nf.back': '← হোমে ফিরে যাও', 'nf.copy': 'পাতাটি ঘুরতে ঘুরতে হারিয়ে গেছে। চলো তোমাকে পাঠ্যবইয়ে ফিরিয়ে নিই।', 'nf.open': 'স্টাডি স্পেস খোলো →',
};

const DICT: Record<Lang, Record<Key, string>> = { en, bn };
const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
const toBnDigits = (n: number) => String(n).replace(/\d/g, d => BN_DIGITS[+d]);

export type Vars = Record<string, string | number>;
export function translate(lang: Lang, key: Key, vars?: Vars): string {
  const text = DICT[lang][key] ?? en[key];
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (_, name: string) => {
    const v = vars[name];
    if (v === undefined) return `{${name}}`;
    return typeof v === 'number' && lang === 'bn' ? toBnDigits(v) : String(v);
  });
}

function initialLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'bn') return saved;
  } catch { /* storage blocked */ }
  return (navigator.language || '').toLowerCase().startsWith('bn') ? 'bn' : 'en';
}

let current: Lang = initialLang();
/** Translate outside React (for example in the API helper). Follows the language the provider last applied. */
const SERVER_TEXT: Record<string, Key> = {
  'The study assistant is busy. Please try again shortly.': 'srv.busy',
  'Daily study limit reached. Please come back tomorrow.': 'srv.daily',
  'The study service is busy. Please try again in a moment.': 'srv.studioBusy',
  'The answer could not be verified. Please rephrase and try again.': 'srv.verify',
  'The answer service returned an error. Please try again.': 'srv.svcErr',
  'The answer service took too long. Please try again.': 'srv.svcSlow',
  'The answer service could not be reached.': 'srv.svcDown',
  'Gemini quota or rate limit reached. Check your API plan or try later.': 'srv.quota',
  'The audio service returned an error. Please try again.': 'srv.audioErr',
  'The audio service took too long. Please try again.': 'srv.audioSlow',
  'The audio could not be produced. Please try again.': 'srv.audioFail',
  'Could not make reliable study material from this lesson. Please try again.': 'srv.unreliable',
  'This lesson has no readable text yet.': 'srv.noText',
  'Conversation not found or expired': 'srv.gone',
  'An answer is already being prepared in this conversation.': 'srv.already',
  'Conversation limit reached. Delete an old conversation first.': 'srv.limit',
  'This book is not indexed yet. Run the ingestion command first.': 'srv.notIndexed',
  'Please wait a moment before asking another question.': 'srv.rate',
};
/** Server error text is English; show the student's language when we know the message. */
export const serverText = (detail: string) => (SERVER_TEXT[detail] ? tx(SERVER_TEXT[detail]) : detail);
export const tx = (key: Key, vars?: Vars) => translate(current, key, vars);

type Ctx = { lang: Lang; setLang: (lang: Lang) => void; t: (key: Key, vars?: Vars) => string };
const I18nContext = createContext<Ctx>({ lang: 'en', setLang: () => { }, t: (key, vars) => translate('en', key, vars) });
export const useI18n = () => useContext(I18nContext);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(current);
  current = lang;
  useEffect(() => {
    document.documentElement.lang = lang;
    try { localStorage.setItem(STORAGE_KEY, lang); } catch { /* storage blocked */ }
  }, [lang]);
  const value = useMemo<Ctx>(() => ({ lang, setLang: setLangState, t: (key, vars) => translate(lang, key, vars) }), [lang]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/** Two-button EN / বাংলা switch. */
export function LangToggle({ className = '' }: { className?: string }) {
  const { lang, setLang, t } = useI18n();
  return <div className={`lang-toggle ${className}`} role="group" aria-label={t('lang.label')}>
    <button type="button" lang="en" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>EN</button>
    <button type="button" lang="bn" aria-pressed={lang === 'bn'} onClick={() => setLang('bn')}>বাংলা</button>
  </div>;
}

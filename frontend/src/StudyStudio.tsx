import { useEffect, useId, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { BookOpenText, FileText, VolumeHigh } from './icons';
import { useI18n } from './i18n';

export function StudyGuideForm({ available, onGenerate }: {
  available: boolean;
  onGenerate: (question: string) => void;
}) {
  const { t } = useI18n();
  const [topic, setTopic] = useState('');
  const topicId = useId();
  return <form className="studio-form" onSubmit={event => {
    event.preventDefault();
    if (!available || !topic.trim()) return;
    onGenerate(`Create a concise study guide for this topic: ${topic.trim()}. Use the selected textbook. Include the key ideas and two self-check questions with brief answers supported by the retrieved passages.`);
  }}>
    <p>{t('guide.p')}</p>
    <label htmlFor={topicId}>{t('guide.label')}</label>
    <input id={topicId} className="bn" value={topic} onChange={event => setTopic(event.target.value)}
      maxLength={300} required placeholder={t('guide.ph')}/>
    {!available && <p role="status">{t('guide.unavailable')}</p>}
    <button className="primary-button" disabled={!available || !topic.trim()} type="submit">
      <BookOpenText size={15}/> {t('guide.create')}
    </button>
  </form>;
}

export function AnswerOverview({ answer, language, slides, sources, onSource }: {
  answer: string;
  language: string;
  slides: boolean;
  sources: { evidence_id: string; page: number }[];
  onSource: (id: string) => void;
}) {
  const { t } = useI18n();
  const pages = slides ? answer.split(/\n\s*\n/).map(part => part.trim()).filter(Boolean) : [answer];
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState<'forward' | 'back'>();
  const [speaking, setSpeaking] = useState(false);
  const [speechError, setSpeechError] = useState('');
  const speech = useRef<SpeechSynthesisUtterance | null>(null);
  const transcript = useRef<HTMLDivElement>(null);
  const speechAvailable = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

  useEffect(() => () => {
    if (speech.current) {
      speech.current.onend = null;
      speech.current.onerror = null;
      window.speechSynthesis.cancel();
    }
  }, []);

  function stop() {
    if (!speech.current) return;
    speech.current.onend = null;
    speech.current.onerror = null;
    speech.current = null;
    window.speechSynthesis.cancel();
    setSpeaking(false);
  }

  function listen() {
    if (speaking) {
      stop();
      return;
    }
    const text = transcript.current?.innerText.trim();
    if (!speechAvailable || !text) return;
    const lang = language === 'bn' ? 'bn' : 'en';
    const voices = window.speechSynthesis.getVoices().filter(voice =>
      voice.localService && voice.lang.toLowerCase().split(/[-_]/)[0] === lang,
    );
    const voice = voices.find(option => option.default) ?? voices[0];
    if (!voice) {
      setSpeechError(t('ov.noVoice', { lang: t(lang === 'bn' ? 'langBn' : 'langEn') }));
      return;
    }
    setSpeechError('');
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    speech.current = utterance;
    utterance.onend = () => {
      speech.current = null;
      setSpeaking(false);
    };
    utterance.onerror = () => {
      speech.current = null;
      setSpeaking(false);
      setSpeechError(t('ov.audioFail'));
    };
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  }

  function move(offset: number) {
    stop();
    setSpeechError('');
    setDirection(offset > 0 ? 'forward' : 'back');
    setIndex(current => current + offset);
  }

  return <div className="studio-overview">
    {slides && <p className="studio-position" aria-live="polite">{t('ov.slide', { i: index + 1, n: pages.length })}</p>}
    <div key={index} ref={transcript} className="studio-transcript bn" lang={language}
      data-direction={slides ? direction : undefined}>
      <ReactMarkdown>{pages[index]}</ReactMarkdown>
    </div>
    <div className="studio-controls">
      {speechAvailable && <button className="primary-button" onClick={listen}>
        <VolumeHigh size={15}/> {speaking ? t('ov.stop') : slides ? t('ov.listenSlide') : t('ov.play')}
      </button>}
      {slides && <>
        <button className="secondary-button" disabled={index === 0} onClick={() => move(-1)}>{t('ov.prev')}</button>
        <button className="secondary-button" disabled={index + 1 === pages.length} onClick={() => move(1)}>{t('ov.next')}</button>
      </>}
    </div>
    {speechError && <p role="status">{speechError}</p>}
    {!speechAvailable && <p>{t('ov.noAudio')}</p>}
    <p className="studio-position">{t('ov.sources')}</p>
    <div className="citations">{sources.map(source => <button key={source.evidence_id}
      onClick={() => onSource(source.evidence_id)}><FileText size={14}/> {t('pdfPage', { n: source.page })}</button>)}</div>
  </div>;
}

import { useEffect, useId, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { BookOpenText, FileText, VolumeHigh } from './icons';

export function StudyGuideForm({ available, onGenerate }: {
  available: boolean;
  onGenerate: (question: string) => void;
}) {
  const [topic, setTopic] = useState('');
  const topicId = useId();
  return <form className="studio-form" onSubmit={event => {
    event.preventDefault();
    if (!available || !topic.trim()) return;
    onGenerate(`Create a concise study guide for this topic: ${topic.trim()}. Use the selected textbook. Include the key ideas and two self-check questions with brief answers supported by the retrieved passages.`);
  }}>
    <p>Make a short revision guide for a topic in your selected textbook.</p>
    <label htmlFor={topicId}>Topic or chapter</label>
    <input id={topicId} className="bn" value={topic} onChange={event => setTopic(event.target.value)}
      maxLength={300} required placeholder="সমাস / A chapter or grammar rule"/>
    {!available && <p role="status">The selected textbook needs a ready index and an online study service.</p>}
    <button className="primary-button" disabled={!available || !topic.trim()} type="submit">
      <BookOpenText size={15}/> Create study guide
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
      setSpeechError(`No on-device ${lang === 'bn' ? 'Bangla' : 'English'} voice is available in this browser. You can still read the transcript.`);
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
      setSpeechError('Audio could not play. You can still read the transcript.');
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
    {slides && <p className="studio-position" aria-live="polite">Slide {index + 1} of {pages.length}</p>}
    <div key={index} ref={transcript} className="studio-transcript bn" lang={language}
      data-direction={slides ? direction : undefined}>
      <ReactMarkdown>{pages[index]}</ReactMarkdown>
    </div>
    <div className="studio-controls">
      {speechAvailable && <button className="primary-button" onClick={listen}>
        <VolumeHigh size={15}/> {speaking ? 'Stop audio' : slides ? 'Listen to slide' : 'Play audio'}
      </button>}
      {slides && <>
        <button className="secondary-button" disabled={index === 0} onClick={() => move(-1)}>Previous</button>
        <button className="secondary-button" disabled={index + 1 === pages.length} onClick={() => move(1)}>Next</button>
      </>}
    </div>
    {speechError && <p role="status">{speechError}</p>}
    {!speechAvailable && <p>Audio playback is unavailable in this browser.</p>}
    <p className="studio-position">Sources for the original answer</p>
    <div className="citations">{sources.map(source => <button key={source.evidence_id}
      onClick={() => onSource(source.evidence_id)}><FileText size={14}/> PDF page {source.page}</button>)}</div>
  </div>;
}

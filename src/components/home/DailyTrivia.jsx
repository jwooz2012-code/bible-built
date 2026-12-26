import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Lightbulb, Check, X, ChevronRight } from 'lucide-react';
import { triggerHaptic } from '@/components/utils/haptics';
import { getDateKey } from '@/components/bible/utils/dateUtils';
import { BIBLE_BOOKS } from '@/components/bible/bibleData';
import { CHALLENGES, isBookComplete } from '@/data/challenges';
import { rememberTriviaSeen } from './triviaSeen';

// One Bible question a day on Home, drawn from the KJV-checked challenge questions.
// Everyone gets the same question on the same day; the answer is remembered for the day.
// The link to a book's full challenge only shows once the reader has finished that book,
// so challenges still unlock the way they always have. Once answered, the card can be closed
// with its X, and it's gone the next time Home opens that day; tomorrow brings a new one.
// From January 1, 2027 the questions come in a shared shuffled order, so none repeats
// until every question has had its day (see triviaFor).

const STORAGE_PREFIX = 'bb_trivia_';
const ANSWER_KEY = /^bb_trivia_\d{4}-\d{2}-\d{2}$/;
// "<dateKey>|<questionId>" for the last answer, so an answer is only shown on the
// question it was given for (e.g. if a phone saved it under the earlier picking rule).
const ANSWER_QID_KEY = 'bb_trivia_qid';

// Saves today's answer (clearing earlier days', which are never shown again) and notes the
// question as seen, so that book's challenge saves it for last.
function rememberAnswer(dateKey, questionId, index) {
  try {
    Object.keys(localStorage)
      .filter((key) => ANSWER_KEY.test(key) && key !== STORAGE_PREFIX + dateKey)
      .forEach((key) => localStorage.removeItem(key));
    localStorage.setItem(STORAGE_PREFIX + dateKey, String(index));
    localStorage.setItem(ANSWER_QID_KEY, `${dateKey}|${questionId}`);
  } catch {
    // Private mode etc.: the answer still shows for this visit.
  }
  rememberTriviaSeen(questionId);
}

const POOL = CHALLENGES.flatMap((c) =>
  c.questions
    .filter((q) => q.type !== 'order' && Array.isArray(q.choices))
    .map((q) => ({ ...q, challenge: c })),
);

function hashString(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Small seeded random generator, so the day's choice order is the same on every visit.
function seededRandom(seed) {
  let s = seed || 1;
  return () => {
    s = Math.imul(s ^ (s >>> 15), 1 | s);
    s ^= s + Math.imul(s ^ (s >>> 7), 61 | s);
    return ((s ^ (s >>> 14)) >>> 0) / 4294967296;
  };
}

// No-repeat order, from ROTATION_START: every question once, in a shuffled order everyone
// shares, before any repeats. Each new round reshuffles, and the last RECENT_GAP questions
// of one round are kept out of the first RECENT_GAP days of the next.
const ROTATION_START = '2027-01-01';
const RECENT_GAP = 30;
const roundCache = new Map();

function daysSince(startKey, dateKey) {
  const utc = (k) => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((utc(dateKey) - utc(startKey)) / 86400000);
}

function roundOrder(round) {
  if (roundCache.has(round)) return roundCache.get(round);
  const rand = seededRandom(hashString(`trivia-round-${round}`));
  const order = POOL.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  if (round > 0 && order.length > RECENT_GAP * 2) {
    const recent = new Set(roundOrder(round - 1).slice(-RECENT_GAP));
    let j = RECENT_GAP;
    for (let i = 0; i < RECENT_GAP; i++) {
      if (!recent.has(order[i])) continue;
      while (j < order.length && recent.has(order[j])) j++;
      if (j >= order.length) break;
      [order[i], order[j]] = [order[j], order[i]];
      j++;
    }
  }
  roundCache.set(round, order);
  return order;
}

function questionIndexFor(dateKey) {
  const n = daysSince(ROTATION_START, dateKey);
  if (n < 0) return hashString(`trivia-${dateKey}`) % POOL.length; // the earlier rule, before 2027
  return roundOrder(Math.floor(n / POOL.length))[n % POOL.length];
}

export function triviaFor(dateKey) {
  if (!POOL.length) return null;
  const seed = hashString(`trivia-${dateKey}`);
  const question = POOL[questionIndexFor(dateKey)];
  const rand = seededRandom(seed);
  const order = question.choices.map((text, index) => ({ text, index }));
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return { question, order };
}

function refLabel(question) {
  const { chapter, verse, to } = question.ref || {};
  const book = question.challenge.book;
  if (!chapter) return book;
  return `${book} ${chapter}:${verse}${to ? `-${to}` : ''}`;
}

function loadAnswer(dateKey, questionId) {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + dateKey);
    if (raw === null) return null;
    const [savedDate, savedId] = (localStorage.getItem(ANSWER_QID_KEY) || '').split('|');
    if (savedDate === dateKey && savedId && savedId !== questionId) return null; // saved for another question
    return Number(raw);
  } catch {
    return null;
  }
}

export default function DailyTrivia({ logs = [] }) {
  const navigate = useNavigate();
  const dateKey = getDateKey();
  const trivia = useMemo(() => triviaFor(dateKey), [dateKey]);
  const [picked, setPicked] = useState(() => loadAnswer(dateKey, trivia?.question.id));
  // Already answered on an earlier visit today: nothing to show until tomorrow's question.
  const [closed, setClosed] = useState(() => loadAnswer(dateKey, trivia?.question.id) !== null);
  if (!trivia) return null;

  const { question, order } = trivia;
  const answered = picked !== null;
  const correct = answered && picked === question.answer;
  const challenge = question.challenge;
  const bookDone = isBookComplete(logs, challenge, BIBLE_BOOKS[challenge.bookIndex].chapters).complete;

  const choose = (index) => {
    if (answered) return;
    triggerHaptic();
    setPicked(index);
    rememberAnswer(dateKey, question.id, index);
  };

  return (
    <AnimatePresence initial={false}>
      {!closed && (
        <motion.div
          key="daily-trivia"
          exit={{ opacity: 0, height: 0, marginBottom: 0 }}
          transition={{ duration: 0.25 }}
          style={{ overflow: 'hidden' }}
          className="mb-5"
        >
          <div className="bg-card border border-border rounded-2xl p-4" data-daily-trivia>
            <div className="flex items-center gap-2 mb-2">
              <Lightbulb className="w-4 h-4 text-amber-500" />
              <span className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Daily Bible trivia</span>
              <span className="ml-auto text-[11px] text-muted-foreground">{question.kind}</span>
              {answered && (
                <button
                  type="button"
                  onClick={() => setClosed(true)}
                  aria-label="Close today's trivia"
                  className="-my-1 -mr-1 w-8 h-8 flex items-center justify-center text-muted-foreground hover:text-foreground"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <p className="text-[15px] font-medium text-foreground leading-snug">{question.prompt}</p>

            <div className="grid grid-cols-2 gap-2 mt-3">
              {order.map(({ text, index }) => {
                const isAnswer = index === question.answer;
                const isPicked = index === picked;
                let state = 'idle';
                if (answered && isAnswer) state = 'right';
                else if (answered && isPicked) state = 'wrong';
                return (
                  <button
                    key={index}
                    type="button"
                    onClick={() => choose(index)}
                    disabled={answered}
                    data-choice-state={state}
                    style={
                      state === 'right'
                        ? { borderColor: '#10B981', background: 'rgba(16,185,129,0.14)' }
                        : state === 'wrong'
                          ? { borderColor: '#EF4444', background: 'rgba(239,68,68,0.12)' }
                          : undefined
                    }
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-sm font-medium text-left flex items-center gap-2 transition-colors ${
                      state !== 'idle'
                        ? 'text-foreground'
                        : answered
                            ? 'border-border text-muted-foreground'
                            : 'border-border text-foreground hover:bg-muted active:bg-muted'
                    }`}
                  >
                    <span className="flex-1">{text}</span>
                    {state === 'right' && <Check className="w-4 h-4 text-emerald-500 shrink-0" />}
                    {state === 'wrong' && <X className="w-4 h-4 text-red-500 shrink-0" />}
                  </button>
                );
              })}
            </div>

            <AnimatePresence>
              {answered && (
                <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="mt-3">
                  <p className="text-sm font-semibold text-foreground">
                    {correct ? 'Correct! 🎉' : 'Not quite.'}
                  </p>
                  {question.explain && <p className="text-[13px] text-muted-foreground mt-1 leading-snug">{question.explain}</p>}
                  <p className="text-xs text-muted-foreground mt-1.5">{refLabel(question)} · A new question tomorrow</p>
                  {bookDone && (
                    <button
                      type="button"
                      onClick={() => navigate(`/challenge?id=${challenge.id}`, { state: { returnTo: '/home' } })}
                      className="mt-3 text-sm font-semibold text-primary flex items-center gap-1"
                    >
                      Take the {challenge.book} Challenge <ChevronRight className="w-4 h-4" />
                    </button>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/*
 * Purpose: Responsive Speech-to-Text dictation and Tamil-to-Tanglish translation view powered by Faster-Whisper Small.
 * Current Status: Complete and verified with Vitest & Vite build.
 * Updated: 2026-12-14
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { transcribeSpeechChunk } from "../api/client";
import MobileNav from "../components/MobileNav";
import { startMicRecorder } from "../utils/audioRecorder";

const DAY_NAMES = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

const LANGUAGE_OPTIONS = [
  { key: "ta-tanglish", label: "Tamil -> Tanglish" },
  { key: "tanglish-en", label: "Tamil / Tanglish -> English" },
  { key: "en-IN", label: "English (India)" },
  { key: "en-US", label: "English (US)" },
  { key: "ta", label: "Tamil (தமிழ்)" },
  { key: "hi", label: "Hindi" },
];

function todayISO() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function isoToDisplayAndDay(isoStr) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((isoStr || "").trim());
  if (!match) return { date: "", day: null, weekdayLabel: "" };
  const yyyy = Number(match[1]);
  const mm = Number(match[2]);
  const dd = Number(match[3]);
  const dt = new Date(yyyy, mm - 1, dd);
  if (Number.isNaN(dt.getTime())) return { date: "", day: null, weekdayLabel: "" };
  const day = (dt.getDay() + 6) % 7;
  return {
    date: `${String(dd).padStart(2, "0")}/${String(mm).padStart(2, "0")}/${yyyy}`,
    day,
    weekdayLabel: DAY_NAMES[day] || "",
  };
}

function formatTimer(totalSec) {
  const mins = String(Math.floor(totalSec / 60)).padStart(2, "0");
  const secs = String(totalSec % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

export default function SpeechToTextPage({ sharedMode = false } = {}) {
  const { bookId, token } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const navState = location.state || {};

  const bookTitle = navState.bookTitle || "Flipbook Diary";
  const pageId = navState.pageId || null;
  const entryDraft = navState.entryDraft || {};
  const returnPath = sharedMode && token ? `/view/${token}` : `/books/${bookId}`;

  // Always default Entry date to today (present), allowing past, present, and future dates
  const [entryDateIso, setEntryDateIso] = useState(todayISO);
  const [language, setLanguage] = useState("ta-tanglish");
  const [autoPunctuate, setAutoPunctuate] = useState(true);
  const [micState, setMicState] = useState("idle"); // "idle" | "listening" | "paused"
  const [transcribingCount, setTranscribingCount] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [levels, setLevels] = useState(() => [0.35, 0.6, 0.8, 0.45, 0.75, 0.9, 0.55, 0.7, 0.35, 0.6, 0.45]);
  const [transcript, setTranscript] = useState("");
  const [error, setError] = useState("");

  const recorderRef = useRef(null);
  const queueRef = useRef(Promise.resolve());
  const mountedRef = useRef(true);
  const langRef = useRef(language);
  const punctRef = useRef(autoPunctuate);
  const transcriptRef = useRef(transcript);

  useEffect(() => {
    langRef.current = language;
  }, [language]);

  useEffect(() => {
    punctRef.current = autoPunctuate;
  }, [autoPunctuate]);

  useEffect(() => {
    transcriptRef.current = transcript;
  }, [transcript]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      recorderRef.current?.stop();
      recorderRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (micState !== "listening") return undefined;
    const id = window.setInterval(() => {
      setSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [micState]);

  const enqueueChunk = useCallback((wavBlob) => {
    queueRef.current = queueRef.current.then(async () => {
      if (!mountedRef.current) return;
      setTranscribingCount((c) => c + 1);
      try {
        const res = await transcribeSpeechChunk(wavBlob, {
          language: langRef.current,
          autoPunctuate: punctRef.current,
          context: transcriptRef.current,
          sharedToken: sharedMode && token ? token : "",
        });
        const piece = (res?.text || "").trim();
        if (piece && mountedRef.current) {
          setTranscript((prev) => (prev.trim() ? `${prev.trimEnd()} ${piece}` : piece));
          setError("");
        }
      } catch (err) {
        if (mountedRef.current) setError(err.message);
      } finally {
        if (mountedRef.current) setTranscribingCount((c) => Math.max(0, c - 1));
      }
    });
  }, []);

  const handleToggleMic = async () => {
    setError("");
    if (micState === "idle") {
      try {
        const rec = await startMicRecorder({
          onChunk: enqueueChunk,
          onLevels: (bars) => {
            if (mountedRef.current) setLevels(bars);
          },
          barCount: 11,
        });
        if (!mountedRef.current) {
          rec.stop();
          return;
        }
        recorderRef.current = rec;
        setMicState("listening");
      } catch (err) {
        setError(err.message || "Could not start microphone.");
      }
      return;
    }

    if (micState === "listening") {
      recorderRef.current?.pause();
      setMicState("paused");
      return;
    }

    recorderRef.current?.resume();
    setMicState("listening");
  };

  const stopRecording = () => {
    recorderRef.current?.stop();
    recorderRef.current = null;
  };

  const parsedEntryDate = useMemo(() => isoToDisplayAndDay(entryDateIso), [entryDateIso]);

  const handleCancel = () => {
    stopRecording();
    navigate(returnPath, {
      state: {
        targetPageId: pageId,
        entryDraft,
      },
    });
  };

  const handleInsert = () => {
    stopRecording();
    const updatedDraft = {
      ...entryDraft,
      date: parsedEntryDate.date || entryDraft.date,
      day: parsedEntryDate.day !== null ? parsedEntryDate.day : entryDraft.day,
    };
    navigate(returnPath, {
      state: {
        targetPageId: pageId,
        entryDraft: updatedDraft,
        insertedTranscript: transcript.trim(),
      },
    });
  };

  const stats = useMemo(() => {
    const trimmed = transcript.trim();
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    return `${words} ${words === 1 ? "word" : "words"} • ${transcript.length} chars`;
  }, [transcript]);

  const isListening = micState === "listening";
  const statusText =
    transcribingCount > 0
      ? "Transcribing…"
      : isListening
      ? "Listening"
      : micState === "paused"
      ? "Paused"
      : "Ready";

  return (
    <div className="bg-light-surface text-light-on-surface font-body min-h-screen flex flex-col">
      {/* Desktop Contextual Header */}
      <header className="hidden md:block w-full border-b border-light-outline-variant bg-light-surface-container-low">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={handleCancel}
            className="inline-flex items-center gap-2 text-light-on-surface-variant hover:text-light-primary font-label text-label-lg"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              arrow_back
            </span>
            <span>Back to {bookTitle}</span>
          </button>
          <span className="font-headline text-title-lg text-light-primary">
            Flipbook Diary
          </span>
        </div>
      </header>

      {/* Sticky Mobile Header */}
      <header className="md:hidden sticky top-0 z-20 w-full bg-light-surface-container-low border-b border-light-outline-variant px-4 py-2.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCancel}
            aria-label="Back to Edit entry"
            className="inline-flex items-center justify-center w-11 h-11 rounded-full text-light-on-surface-variant"
          >
            <span className="material-symbols-outlined text-title-lg">arrow_back</span>
          </button>
          <h1 className="font-title text-title-lg text-light-on-surface">Speech to text</h1>
        </div>
        <button
          type="button"
          onClick={handleInsert}
          className="min-h-[44px] px-5 rounded-md bg-light-primary text-light-on-primary font-label text-label-lg shadow-sm inline-flex items-center justify-center"
        >
          Insert
        </button>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-4 sm:py-10 pb-24 md:pb-10 flex items-center justify-center">
        <section className="w-full bg-light-surface-container-low border border-light-outline-variant rounded p-5 sm:p-8 shadow-md flex flex-col gap-5">
          <header className="hidden md:flex items-start justify-between gap-4 pb-4 border-b border-light-outline-variant">
            <div>
              <h1 className="font-headline text-headline-lg text-light-primary">
                Speech to text
              </h1>
              <p className="font-body text-body-md text-light-on-surface-variant text-balance">
                Speak in Tamil or English and convert it naturally onto your ruled page (Faster-Whisper Small).
              </p>
            </div>
            <button
              type="button"
              onClick={handleCancel}
              aria-label="Close"
              className="inline-flex items-center justify-center w-10 h-10 rounded-full text-light-on-surface-variant hover:bg-light-surface-container shrink-0"
            >
              <span className="material-symbols-outlined text-title-lg">close</span>
            </button>
          </header>

          <p className="md:hidden font-body text-body-md text-light-on-surface-variant">
            Speak in Tamil or English and insert it onto your ruled page.
          </p>

          {/* Entry Date & Language Settings */}
          <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4 bg-light-surface-container rounded-md px-3.5 sm:px-4 py-3 border border-light-outline-variant">
            <label className="flex items-center gap-2.5 flex-wrap">
              <span className="material-symbols-outlined text-title-md text-light-primary" aria-hidden="true">
                calendar_today
              </span>
              <span className="font-label text-label-lg text-light-on-surface">
                Entry date:
              </span>
              <input
                type="date"
                aria-label="Entry date"
                value={entryDateIso}
                onChange={(e) => setEntryDateIso(e.target.value)}
                className="min-h-[38px] px-2.5 py-1 rounded-md bg-light-surface-container-lowest border border-light-outline-variant font-body text-body-md text-light-on-surface"
              />
              {parsedEntryDate.weekdayLabel && (
                <span className="font-handwriting text-handwriting-md text-light-primary">
                  ({parsedEntryDate.weekdayLabel})
                </span>
              )}
            </label>

            <div className="flex flex-wrap items-center gap-3 sm:gap-4">
              <label className="flex items-center gap-2">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Language
                </span>
                <select
                  aria-label="Spoken language"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="min-h-[40px] px-3 py-1.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-sm text-light-on-surface"
                >
                  {LANGUAGE_OPTIONS.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer min-h-[40px]">
                <input
                  type="checkbox"
                  checked={autoPunctuate}
                  onChange={(e) => setAutoPunctuate(e.target.checked)}
                  className="w-4 h-4 rounded border-light-outline-variant accent-light-primary"
                />
                <span className="font-label text-label-sm text-light-on-surface">
                  Auto-punctuate
                </span>
              </label>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-md bg-light-error-container text-light-on-error-container px-4 py-2.5 font-body text-body-md"
            >
              {error}
            </div>
          )}

          {/* Microphone & Waveform Stage */}
          <div className="bg-light-surface-container rounded p-4 sm:p-6 border border-light-outline-variant flex flex-col sm:flex-row items-center justify-between gap-4 sm:gap-6">
            <div className="flex items-center gap-4 w-full sm:w-auto">
              <button
                type="button"
                aria-label="Toggle microphone"
                onClick={handleToggleMic}
                className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full shadow-md inline-flex items-center justify-center shrink-0 transition-colors duration-150 ${
                  isListening
                    ? "bg-light-primary text-light-on-primary hover:opacity-90"
                    : "bg-light-surface-container-low text-light-primary border border-light-outline-variant hover:bg-light-surface-container-high"
                }`}
              >
                <span
                  className="material-symbols-outlined text-headline-md"
                  style={{ fontVariationSettings: "'FILL' 1" }}
                  aria-hidden="true"
                >
                  {isListening ? "mic" : "mic_off"}
                </span>
              </button>
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <span
                    data-testid="mic-status-badge"
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                      isListening
                        ? "bg-blush text-light-on-surface"
                        : "bg-light-surface-container-high text-light-on-surface-variant"
                    }`}
                  >
                    {statusText}
                  </span>
                  <span className="font-label text-label-lg text-light-on-surface tabular-nums">
                    {formatTimer(seconds)}
                  </span>
                </div>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  {isListening
                    ? "Speak naturally — pauses automatically convert each sentence."
                    : "Click the microphone to start or resume dictation."}
                </p>
              </div>
            </div>

            {/* Waveform Bars */}
            <div
              className="flex items-center justify-center gap-1.5 h-10 px-3 w-full sm:w-auto pt-2 sm:pt-0 border-t sm:border-t-0 border-light-outline-variant"
              aria-hidden="true"
            >
              {levels.map((lv, idx) => (
                <span
                  key={idx}
                  className={`w-1.5 rounded-full transition-all duration-100 ${
                    idx % 2 === 0 ? "bg-sage" : "bg-light-primary"
                  }`}
                  style={{ height: `${Math.round(lv * 36)}px` }}
                />
              ))}
            </div>
          </div>

          {/* Live Transcript on Ruled Paper */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="font-title text-title-md text-light-on-surface">
                Transcript preview
              </span>
              <div className="flex items-center gap-3">
                <span
                  data-testid="transcript-stats"
                  className="font-label text-label-sm text-light-on-surface-variant tabular-nums"
                >
                  {stats}
                </span>
                <button
                  type="button"
                  onClick={() => setTranscript("")}
                  className="font-label text-label-sm text-light-on-surface-variant hover:text-light-error"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 sm:p-5">
              <textarea
                rows={6}
                aria-label="Transcribed diary text"
                value={transcript}
                onChange={(e) => setTranscript(e.target.value)}
                placeholder="Tap the microphone above and start speaking, or edit your transcript here..."
                className="ruled-paper w-full border-0 bg-transparent p-0 font-handwriting text-handwriting-lg text-light-on-surface focus:ring-0 resize-none"
              />
            </div>
          </div>

          {/* Footer Actions */}
          <footer className="grid grid-cols-3 md:flex items-center justify-end gap-3 pt-4 border-t border-light-outline-variant">
            <button
              type="button"
              onClick={handleCancel}
              className="min-h-[44px] px-4 py-2.5 rounded-md text-light-primary font-label text-label-lg hover:bg-light-primary-container inline-flex items-center justify-center"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleInsert}
              className="col-span-2 min-h-[44px] inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-md bg-light-primary text-light-on-primary font-label text-label-lg shadow-sm hover:opacity-90"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                check
              </span>
              <span>Insert into entry</span>
            </button>
          </footer>
        </section>
      </main>

      <MobileNav active="write" />
    </div>
  );
}

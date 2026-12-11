/*
 * Purpose: Public landing page featuring the Flipbook Diary hero, interactive 3-entry demo, 3-step cards, and library links.
 * Current Status: Complete and verified with Vitest & Vite build.
 * Updated: 2026-12-11
 */

import React, { useState } from "react";
import { Link } from "react-router-dom";

const DEMO_ENTRIES = [
  {
    date: "23/10/2025",
    day: 3,
    text: "Hi",
  },
  {
    date: "24/10/2025",
    day: 4,
    text: "Hello.",
  },
  {
    date: "25/10/2025",
    day: 5,
    text: "Goodbye.",
  },
];

const DAY_LETTERS = ["M", "T", "W", "T", "F", "S", "S"];

export default function LandingPage() {
  const [idx, setIdx] = useState(0);
  const current = DEMO_ENTRIES[idx];

  return (
    <div className="bg-light-surface text-light-on-surface font-body min-h-screen flex flex-col">
      {/* Top Navigation */}
      <header className="w-full border-b border-light-outline-variant bg-light-surface-container-low">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-6">
          <Link to="/" className="flex items-center gap-2.5 text-light-primary">
            <span className="material-symbols-outlined text-headline-md text-sage" aria-hidden="true">
              eco
            </span>
            <span className="font-headline text-headline-md text-light-primary">
              Flipbook Diary
            </span>
          </Link>

          <nav className="flex items-center gap-3 sm:gap-6" aria-label="Primary">
            <a
              href="#features"
              className="font-label text-label-lg text-light-on-surface-variant hover:text-light-primary transition-colors duration-150 shrink-0"
            >
              Features
            </a>
            <Link
              to="/new"
              className="font-label text-label-lg text-light-on-surface-variant hover:text-light-primary transition-colors duration-150 shrink-0"
            >
              Templates
            </Link>
            <Link
              to="/library"
              className="shrink-0 inline-flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2 rounded-md bg-light-surface-container-low text-light-on-surface border border-light-outline-variant font-label text-label-lg hover:bg-light-surface-container transition-colors duration-150"
            >
              My library
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1">
        <section className="max-w-7xl mx-auto px-6 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-5 flex flex-col items-start gap-6">
            <h1 className="font-display text-display-lg text-light-primary text-balance">
              Turn your daily pages into a book you can flip.
            </h1>
            <p className="font-body text-body-lg text-light-on-surface-variant max-w-prose text-pretty">
              Write or import your diary and watch it land on real, ruled paper in your own handwriting.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Link
                to="/library"
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-md bg-light-primary text-light-on-primary font-label text-label-lg shadow-sm hover:opacity-90 transition-colors duration-150"
              >
                <span>Start my diary — free</span>
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  arrow_forward
                </span>
              </Link>
            </div>
          </div>

          {/* Interactive Flipbook Demo */}
          <div className="lg:col-span-7 flex flex-col items-center gap-4">
            <div className="w-full max-w-2xl bg-light-surface-container rounded-lg p-5 sm:p-7 border border-light-outline-variant shadow-md">
              <div className="grid grid-cols-1 sm:grid-cols-2 rounded bg-light-surface-container-low border border-light-outline-variant shadow-lg overflow-hidden min-h-[380px]">
                {/* Left Page: Cover */}
                <div className="p-6 sm:p-8 flex flex-col items-center justify-between text-center border-b sm:border-b-0 sm:border-r border-light-outline-variant bg-light-surface-container-low">
                  <div className="w-full flex justify-between items-center text-sage opacity-80">
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      eco
                    </span>
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      eco
                    </span>
                  </div>
                  <div className="flex flex-col items-center gap-3 my-auto">
                    <span className="font-display text-headline-lg text-light-primary">
                      Our Memories
                    </span>
                    <div className="w-16 h-px bg-light-outline-variant" />
                    <p className="font-handwriting text-handwriting-md text-light-on-surface-variant">
                      By: Priya
                    </p>
                  </div>
                  <span className="font-label text-label-sm text-light-on-surface-variant">
                    Theme: Cream leaves
                  </span>
                </div>

                {/* Right Page: Ruled Diary Entry */}
                <div className="p-5 sm:p-6 flex flex-col justify-between bg-light-surface-container-lowest">
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-light-outline-variant">
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-label text-label-sm text-light-on-surface-variant">
                        Date:
                      </span>
                      <span className="font-handwriting text-handwriting-md text-light-on-surface">
                        {current.date}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 text-label-sm font-label text-light-on-surface-variant">
                      {DAY_LETTERS.map((l, i) => (
                        <span
                          key={i}
                          className={
                            i === current.day
                              ? "inline-flex items-center justify-center w-5 h-5 rounded-full border-2 border-gold text-light-on-surface font-bold"
                              : ""
                          }
                        >
                          {l}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="ruled-paper flex-1 py-2 my-2">
                    <p className="font-handwriting text-handwriting-md text-light-on-surface">
                      {current.text}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-light-outline-variant flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                    <span className="font-label text-label-sm text-light-on-surface-variant shrink-0">
                      Grateful for:
                    </span>
                    <span className="font-handwriting text-handwriting-md text-light-primary min-w-0">
                      my family &amp; morning tea
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-4">
                <button
                  type="button"
                  onClick={() => setIdx((i) => (i - 1 + DEMO_ENTRIES.length) % DEMO_ENTRIES.length)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-light-on-surface-variant hover:bg-light-surface-container-low font-label text-label-sm"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    chevron_left
                  </span>
                  <span>Prev</span>
                </button>
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Click Next to flip sample entries
                </span>
                <button
                  type="button"
                  onClick={() => setIdx((i) => (i + 1) % DEMO_ENTRIES.length)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-light-primary hover:bg-light-surface-container-low font-label text-label-sm"
                >
                  <span>Next</span>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    chevron_right
                  </span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Three-step strip */}
        <section id="features" className="max-w-7xl mx-auto px-6 py-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
            <article className="bg-light-surface-container-low border border-light-outline-variant rounded p-6 shadow-sm flex flex-col gap-2 h-full">
              <div className="flex items-center gap-2 text-light-primary">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  description
                </span>
                <h2 className="font-title text-title-lg text-light-on-surface">
                  1. Paste a .txt
                </h2>
              </div>
              <p className="font-body text-body-md text-light-on-surface-variant">
                Each date becomes its own ruled page with the weekday circled automatically.
              </p>
            </article>

            <article className="bg-light-surface-container-low border border-light-outline-variant rounded p-6 shadow-sm flex flex-col gap-2 h-full">
              <div className="flex items-center gap-2 text-light-primary">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  palette
                </span>
                <h2 className="font-title text-title-lg text-light-on-surface">
                  2. Pick a template
                </h2>
              </div>
              <p className="font-body text-body-md text-light-on-surface-variant">
                Choose Cream leaves, Hand-made photo, Night sky, Pastel bloom, or upload your own paper.
              </p>
            </article>

            <article className="bg-light-surface-container-low border border-light-outline-variant rounded p-6 shadow-sm flex flex-col gap-2 h-full">
              <div className="flex items-center gap-2 text-light-primary">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  auto_stories
                </span>
                <h2 className="font-title text-title-lg text-light-on-surface">
                  3. Flip and share
                </h2>
              </div>
              <p className="font-body text-body-md text-light-on-surface-variant">
                Read with realistic page turns, export to PDF or ZIP backup, or share a read-only link.
              </p>
            </article>
          </div>
        </section>
      </main>

      <footer className="w-full border-t border-light-outline-variant bg-light-surface-container-low mt-8">
        <div className="max-w-7xl mx-auto px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="font-body text-body-md text-light-on-surface-variant">
            Free tools only: MongoDB Atlas M0 + open source. Private by default.
          </p>
          <span className="font-label text-label-sm text-light-on-surface-variant">
            Flipbook Diary v1.0
          </span>
        </div>
      </footer>
    </div>
  );
}

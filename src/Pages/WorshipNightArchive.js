import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import worshipNightArchive from "../Data/worshipNightArchive";

function WorshipNightArchive() {
  const [darkMode, setDarkMode] = useState(() => {
    try {
      return window.localStorage.getItem("worship-night-theme") === "dark";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem("worship-night-theme", darkMode ? "dark" : "light");
    } catch {
      // Theme still works for this visit if browser storage is unavailable.
    }
  }, [darkMode]);

  return (
    <main
      className={`page page-worship-night worship-night-archive-page${
        darkMode ? " worship-night-dark" : ""
      }`}
    >
      <Link className="worship-night-back-link" to="/worship-night">
        <span aria-hidden="true">←</span> Worship Night
      </Link>
      <button
        aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
        aria-pressed={darkMode}
        className="worship-night-theme-toggle"
        onClick={() => setDarkMode((value) => !value)}
        type="button"
      >
        <span aria-hidden="true">{darkMode ? "☀" : "☾"}</span>
        {darkMode ? "Light mode" : "Dark mode"}
      </button>

      <header className="worship-night-archive-header">
        <h1>Past Worship Nights</h1>
        <p>Browse recaps, lyrics, photos, and moments from past gatherings.</p>
      </header>

      {worshipNightArchive.length ? (
        <div className="worship-night-archive-list">
          {worshipNightArchive.map((night) => (
            <Link
              className="worship-night-past-card"
              key={night.slug}
              to={`/worship-night/${night.slug}`}
            >
              <span className="worship-night-past-date">{night.date}</span>
              <h3>{night.title}</h3>
              <p>{night.recap}</p>
              <span className="worship-night-past-cta">
                View lyrics & recap <span aria-hidden="true">→</span>
              </span>
            </Link>
          ))}
        </div>
      ) : (
        <section className="worship-night-archive-empty">
          <h2>Recaps coming soon</h2>
          <p>Photos, videos, and recaps from past Worship Nights will be posted here soon.</p>
          <Link className="worship-night-archive-link" to="/worship-night">
            Back to Worship Night <span aria-hidden="true">→</span>
          </Link>
        </section>
      )}
    </main>
  );
}

export default WorshipNightArchive;

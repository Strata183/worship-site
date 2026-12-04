import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../AuthContext";
import { supabase } from "../supabaseClient";
import worshipNightArchive from "../Data/worshipNightArchive";

function WorshipNight() {
  const { user } = useAuth();
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState("idle");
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
      // The theme still works for this visit if browser storage is unavailable.
    }
  }, [darkMode]);

  async function handleSubmit(event) {
    event.preventDefault();
    setStatus("submitting");

    const { error } = await supabase
      .from("worship_night_email_signups")
      .insert({ email: (user?.email || email).trim().toLowerCase() });

    if (error && error.code === "23505") {
      setStatus("already-signed-up");
    } else if (error) {
      setStatus("error");
    } else {
      setStatus("success");
      setEmail("");
    }
  }

  return (
    <main
      className={`page page-worship-night worship-night-page${
        darkMode ? " worship-night-dark" : ""
      }`}
      id="worship-night-top"
    >
      <Link className="worship-night-back-link" to="/">
        <span aria-hidden="true">←</span> Worthy for Worship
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

      <section className="worship-night-hero">
        <div className="worship-night-artwork">
          <img
            alt="A campfire at Worship Night"
            onError={(event) => {
              event.currentTarget.style.display = "none";
            }}
            src="/worship-night-campfire.png"
          />
        </div>
        <div className="worship-night-intro">
          <p className="eyebrow">Worthy for Worship</p>
          <h1>Worship Night</h1>
          <p>
            Let’s gather, lift our voices, and worship God together. Subscribe below to be
            notified when the next Worship Night is announced.
          </p>

          <div className="worship-night-signup worship-night-signup-inline">
            <form className="worship-night-form" onSubmit={handleSubmit}>
              {user?.email ? (
                <p className="worship-night-signed-in">
                  Signed in as <strong>{user.email}</strong>
                </p>
              ) : (
                <>
                  <label htmlFor="worship-night-email">Email address</label>
                  <div className="worship-night-input-row">
                    <input
                      autoComplete="email"
                      id="worship-night-email"
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="you@example.com"
                      required
                      type="email"
                      value={email}
                    />
                  </div>
                </>
              )}
              <button disabled={status === "submitting"} type="submit">
                {status === "submitting" ? "Subscribing…" : "Subscribe to email newsletter"}
              </button>
            </form>
            <p aria-live="polite" className="worship-night-message">
              {status === "success" && "You’re on the list! A confirmation email is on its way."}
              {status === "already-signed-up" &&
                "That email is already signed up. Thanks for being here!"}
              {status === "error" &&
                "We couldn’t save your signup right now. Please try again in a moment."}
            </p>
            <small>We’ll email you when the next Worship Night date is announced.</small>
          </div>
        </div>
      </section>

      {worshipNightArchive.length > 0 && (
        <section aria-label="Past Worship Nights" className="worship-night-past-events">
          <div className="worship-night-past-heading">
            <p className="eyebrow">Past events</p>
            <h2>Past Worship Nights</h2>
          </div>
          <div className="worship-night-past-grid">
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
        </section>
      )}
    </main>
  );
}

export default WorshipNight;

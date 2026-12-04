import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "../AuthContext";
import { supabase } from "../supabaseClient";
import worshipNightArchive from "../Data/worshipNightArchive";

function WorshipNightEvent() {
  const { eventSlug } = useParams();
  const { user } = useAuth();
  const event = worshipNightArchive.find((item) => item.slug === eventSlug);

  const [songs, setSongs] = useState([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminMode, setAdminMode] = useState(false);
  const [lyricsStatus, setLyricsStatus] = useState("");
  const [savingSong, setSavingSong] = useState(null);
  const songMenuRef = useRef(null);
  const [darkMode, setDarkMode] = useState(() => {
    try {
      return window.localStorage.getItem("worship-night-theme") === "dark";
    } catch {
      return false;
    }
  });

  const loadLyrics = useCallback(async () => {
    if (!event?.hasLyrics) {
      setSongs([]);
      return;
    }
    const { data } = await supabase
      .from("worship_night_songs")
      .select("id, title, lyrics, position")
      .order("position")
      .order("created_at");
    setSongs(data || []);
  }, [event?.hasLyrics]);

  useEffect(() => {
    loadLyrics();
  }, [loadLyrics]);

  useEffect(() => {
    try {
      window.localStorage.setItem("worship-night-theme", darkMode ? "dark" : "light");
    } catch {
      // Theme still works for this visit if browser storage is unavailable.
    }
  }, [darkMode]);

  useEffect(() => {
    function closeMenuOnOutsideClick(e) {
      if (songMenuRef.current && !songMenuRef.current.contains(e.target)) {
        songMenuRef.current.open = false;
      }
    }
    function closeMenuOnEscape(e) {
      if (e.key === "Escape" && songMenuRef.current) songMenuRef.current.open = false;
    }
    document.addEventListener("pointerdown", closeMenuOnOutsideClick);
    document.addEventListener("keydown", closeMenuOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeMenuOnOutsideClick);
      document.removeEventListener("keydown", closeMenuOnEscape);
    };
  }, []);

  useEffect(() => {
    let active = true;
    async function checkAdmin() {
      if (!user) {
        setIsAdmin(false);
        setAdminMode(false);
        return;
      }
      const { data } = await supabase.rpc("is_worship_night_admin", { user_id: user.id });
      if (active) setIsAdmin(Boolean(data));
    }
    checkAdmin();
    return () => {
      active = false;
    };
  }, [user]);

  async function saveSong(song) {
    setSavingSong(song.id || "new");
    setLyricsStatus("");
    const values = { title: song.title.trim(), lyrics: song.lyrics, position: song.position };
    const result = song.id
      ? await supabase.from("worship_night_songs").update(values).eq("id", song.id)
      : await supabase.from("worship_night_songs").insert(values);
    if (result.error) setLyricsStatus(`Could not save: ${result.error.message}`);
    else {
      setLyricsStatus("Lyrics saved.");
      await loadLyrics();
    }
    setSavingSong(null);
  }

  async function deleteSong(id) {
    if (!window.confirm("Delete this song and its lyrics?")) return;
    const { error } = await supabase.from("worship_night_songs").delete().eq("id", id);
    if (error) setLyricsStatus(`Could not delete: ${error.message}`);
    else {
      setLyricsStatus("Song deleted.");
      await loadLyrics();
    }
  }

  function updateSong(index, field, value) {
    setSongs((current) =>
      current.map((song, songIndex) => (songIndex === index ? { ...song, [field]: value } : song))
    );
  }

  async function moveSongToFirst(index) {
    if (index === 0) return;
    const reordered = [...songs];
    const [song] = reordered.splice(index, 1);
    reordered.unshift(song);
    setSongs(reordered.map((item, position) => ({ ...item, position })));
    setLyricsStatus("Saving song order…");
    for (const [position, item] of reordered.entries()) {
      if (!item.id) continue;
      const { error } = await supabase
        .from("worship_night_songs")
        .update({ position })
        .eq("id", item.id);
      if (error) {
        setLyricsStatus(`Could not save song order: ${error.message}`);
        await loadLyrics();
        return;
      }
    }
    setLyricsStatus("Song moved to first.");
    await loadLyrics();
  }

  function jumpToSong(songKey) {
    if (!songKey) return;
    if (songKey === "top") {
      window.requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "smooth" }));
      return;
    }
    window.requestAnimationFrame(() =>
      window.requestAnimationFrame(() => {
        const song = document.getElementById(`worship-song-${songKey}`);
        const title = song?.querySelector(":scope > h3");
        const target = title || song;
        if (!target) return;
        const menuHeight = songMenuRef.current?.getBoundingClientRect().height || 0;
        const top = window.scrollY + target.getBoundingClientRect().top - menuHeight - 16;
        window.scrollTo({ top, behavior: "smooth" });
      })
    );
  }

  function renderLyrics(lyrics) {
    return lyrics.split(/\r?\n/).map((line, index) => {
      const trimmedLine = line.trim();
      if (!trimmedLine) {
        return <div aria-hidden="true" className="worship-night-lyrics-spacer" key={`line-${index}`} />;
      }
      if (/^\[[^\]]+\]$/.test(trimmedLine)) {
        return (
          <p className="worship-night-lyrics-section-label" key={`line-${index}`}>
            {trimmedLine}
          </p>
        );
      }
      return (
        <p className="worship-night-lyrics-line" key={`line-${index}`}>
          {line}
        </p>
      );
    });
  }

  return (
    <main
      className={`page page-worship-night worship-night-archive-page${
        darkMode ? " worship-night-dark" : ""
      }`}
      id="worship-night-top"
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

      {!event ? (
        <section className="worship-night-archive-empty">
          <h2>Past event not found</h2>
          <p>We couldn’t find that Worship Night recap.</p>
          <Link className="worship-night-archive-link" to="/worship-night">
            Back to Worship Night <span aria-hidden="true">→</span>
          </Link>
        </section>
      ) : (
        <>
          <header className="worship-night-archive-header">
            <p className="eyebrow">Past Worship Night · {event.date}</p>
            <h1>{event.title}</h1>
            <p>{event.recap}</p>
          </header>

          {event.media?.length > 0 && (
            <section className="worship-night-archive-list">
              <div className="worship-night-gallery">
                {event.media.map((media) =>
                  media.type === "video" ? (
                    <video controls key={media.src} preload="metadata" src={media.src} />
                  ) : (
                    <img alt={media.alt} key={media.src} src={media.src} />
                  )
                )}
              </div>
            </section>
          )}

          {event.hasLyrics && (
            <section
              aria-label="Worship Night song lyrics"
              className="worship-night-lyrics"
              id="worship-night-lyrics"
            >
              <div className="worship-night-lyrics-heading">
                <div>
                  <h2>Songs we sang</h2>
                </div>
                {isAdmin && (
                  <button
                    aria-pressed={adminMode}
                    className="worship-night-admin-toggle"
                    onClick={() => setAdminMode((value) => !value)}
                    type="button"
                  >
                    {adminMode ? "Exit admin mode" : "Admin mode"}
                  </button>
                )}
              </div>

              {lyricsStatus && (
                <p className="worship-night-lyrics-status" role="status">
                  {lyricsStatus}
                </p>
              )}

              {songs.length === 0 && !adminMode && (
                <p className="worship-night-lyrics-empty">
                  No song lyrics are posted for this gathering.
                </p>
              )}

              {songs.length > 0 && (
                <details className="worship-night-song-jump" ref={songMenuRef}>
                  <summary aria-label="Open song table of contents">
                    <span aria-hidden="true" className="worship-night-menu-icon">
                      <i />
                      <i />
                      <i />
                    </span>
                    <span>Songs</span>
                  </summary>
                  <ol start={0}>
                    <li>
                      <a
                        href="#worship-night-top"
                        onClick={(e) => {
                          e.preventDefault();
                          e.currentTarget.closest("details").open = false;
                          jumpToSong("top");
                        }}
                      >
                        Top of page
                      </a>
                    </li>
                    {songs.map((song, index) => {
                      const songKey = song.id || `draft-${index}`;
                      return (
                        <li key={songKey}>
                          <a
                            href={`#worship-song-${songKey}`}
                            onClick={(e) => {
                              e.preventDefault();
                              e.currentTarget.closest("details").open = false;
                              jumpToSong(songKey);
                            }}
                          >
                            {song.title.trim() || `Untitled song ${index + 1}`}
                          </a>
                        </li>
                      );
                    })}
                  </ol>
                </details>
              )}

              <div className="worship-night-song-list">
                {songs.map((song, index) => {
                  const songKey = song.id || `draft-${index}`;
                  const afterDoxology = index > 0 && /doxology/i.test(songs[index - 1].title || "");
                  return (
                    <Fragment key={songKey}>
                      {afterDoxology && (
                        <div className="worship-night-song-break">
                          <h2>Road to Emmaus Lyrics</h2>
                        </div>
                      )}
                      <article className="worship-night-song" id={`worship-song-${songKey}`}>
                        {adminMode ? (
                          <>
                            <label>
                              Song title
                              <input
                                onChange={(e) => updateSong(index, "title", e.target.value)}
                                value={song.title}
                              />
                            </label>
                            <label>
                              Lyrics
                              <textarea
                                onChange={(e) => updateSong(index, "lyrics", e.target.value)}
                                rows={14}
                                value={song.lyrics}
                              />
                            </label>
                            <details className="worship-night-live-preview">
                              <summary>Live mobile preview · 360 px</summary>
                              <p className="worship-night-preview-note">
                                Previewing at a narrow phone width. Lines keep a consistent size
                                and wrap when needed.
                              </p>
                              <div className="worship-night-preview-phone">
                                <div className="worship-night-preview-card">
                                  <h3>{song.title.trim() || "Song title"}</h3>
                                  <div className="worship-night-lyrics-text">
                                    {renderLyrics(song.lyrics)}
                                  </div>
                                </div>
                              </div>
                            </details>
                            <div className="worship-night-song-admin-actions">
                              <button
                                disabled={savingSong === (song.id || "new")}
                                onClick={() => saveSong(song)}
                                type="button"
                              >
                                {savingSong === (song.id || "new") ? "Saving…" : "Save lyrics"}
                              </button>
                              {index > 0 && (
                                <button
                                  disabled={!song.id}
                                  onClick={() => moveSongToFirst(index)}
                                  type="button"
                                >
                                  Move to first
                                </button>
                              )}
                              {song.id && (
                                <button
                                  className="worship-night-delete"
                                  onClick={() => deleteSong(song.id)}
                                  type="button"
                                >
                                  Delete song
                                </button>
                              )}
                            </div>
                          </>
                        ) : (
                          <>
                            <h3>{song.title}</h3>
                            <div className="worship-night-lyrics-text">
                              {renderLyrics(song.lyrics)}
                            </div>
                          </>
                        )}
                      </article>
                    </Fragment>
                  );
                })}
                {adminMode && (
                  <button
                    className="worship-night-add-song"
                    onClick={() =>
                      setSongs((current) => [
                        ...current,
                        { title: "", lyrics: "", position: current.length },
                      ])
                    }
                    type="button"
                  >
                    + Add a song
                  </button>
                )}
              </div>
            </section>
          )}
        </>
      )}
    </main>
  );
}

export default WorshipNightEvent;

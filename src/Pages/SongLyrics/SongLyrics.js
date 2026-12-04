import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../../AuthContext";
import { supabase } from "../../supabaseClient";
import QrShareModal from "./QrShareModal";
import {
  buildUniqueSlug,
  formatServiceDate,
  getFolderShareUrl,
  getTodayLocalIsoDate,
  renderFormattedLyrics,
  slugifyFolderName,
} from "./songLyricsUtils";

function sortDatesNewestFirst(dates = []) {
  return [...dates].sort((a, b) => {
    if (a.service_date !== b.service_date) {
      return a.service_date < b.service_date ? 1 : -1;
    }
    if (a.created_at !== b.created_at) {
      return a.created_at < b.created_at ? 1 : -1;
    }
    return 0;
  });
}

function SongLyrics() {
  const { folderSlug, dateId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();

  const isFolderView = Boolean(folderSlug);

  // Separate light/dark preference specifically for /songlyrics.
  const [darkMode, setDarkMode] = useState(() => {
    try {
      return window.localStorage.getItem("song-lyrics-theme") === "dark";
    } catch {
      return false;
    }
  });

  // Admin state.
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminMode, setAdminMode] = useState(false);

  // QR modal state (holds the folder object whose permanent QR is being shown).
  const [qrModalFolder, setQrModalFolder] = useState(null);

  // Hub state (/songlyrics).
  const [folders, setFolders] = useState([]);
  const [loadingFolders, setLoadingFolders] = useState(false);
  const [hubStatus, setHubStatus] = useState("");
  const [newFolderName, setNewFolderName] = useState("");
  const [newFolderDescription, setNewFolderDescription] = useState("");
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [editingFolderId, setEditingFolderId] = useState(null);
  const [editFolderName, setEditFolderName] = useState("");
  const [editFolderDescription, setEditFolderDescription] = useState("");
  const [savingFolder, setSavingFolder] = useState(false);

  // Folder + Date + Songs state (/songlyrics/:folderSlug[/dateId]).
  const [folder, setFolder] = useState(null);
  const [folderNotFound, setFolderNotFound] = useState(false);
  const [loadingFolder, setLoadingFolder] = useState(false);
  const [dates, setDates] = useState([]);
  const [songs, setSongs] = useState([]);
  const [loadingSongs, setLoadingSongs] = useState(false);
  const [lyricsStatus, setLyricsStatus] = useState("");
  const [savingSongKey, setSavingSongKey] = useState(null);

  // New / Edit date forms.
  const [showNewDateForm, setShowNewDateForm] = useState(false);
  const [newDateValue, setNewDateValue] = useState(getTodayLocalIsoDate);
  const [newDateLabel, setNewDateLabel] = useState("");
  const [creatingDate, setCreatingDate] = useState(false);

  const [editingDate, setEditingDate] = useState(false);
  const [editDateValue, setEditDateValue] = useState("");
  const [editDateLabel, setEditDateLabel] = useState("");
  const [savingDate, setSavingDate] = useState(false);

  const songMenuRef = useRef(null);
  const draftCounterRef = useRef(0);

  // Persist light/dark mode choice.
  useEffect(() => {
    try {
      window.localStorage.setItem("song-lyrics-theme", darkMode ? "dark" : "light");
    } catch {
      // Theme still applies for the current session even if storage is unavailable.
    }
  }, [darkMode]);

  // Update browser tab title cleanly for the standalone experience.
  useEffect(() => {
    const previousTitle = document.title;
    document.title = isFolderView && folder?.name ? `${folder.name} · Song Lyrics` : "Song Lyrics";
    return () => {
      document.title = previousTitle;
    };
  }, [isFolderView, folder?.name]);

  // Check whether the signed-in user is an admin for /songlyrics.
  useEffect(() => {
    let active = true;

    async function checkAdmin() {
      if (!user) {
        setIsAdmin(false);
        setAdminMode(false);
        return;
      }

      const { data, error } = await supabase.rpc("is_song_lyrics_admin", { user_id: user.id });
      if (active) setIsAdmin(!error && Boolean(data));
    }

    checkAdmin();
    return () => {
      active = false;
    };
  }, [user]);

  // Close sticky Songs jump menu on outside click or Escape.
  useEffect(() => {
    function closeMenuOnOutsideClick(event) {
      if (songMenuRef.current && !songMenuRef.current.contains(event.target)) {
        songMenuRef.current.open = false;
      }
    }

    function closeMenuOnEscape(event) {
      if (event.key === "Escape" && songMenuRef.current) {
        songMenuRef.current.open = false;
      }
    }

    document.addEventListener("pointerdown", closeMenuOnOutsideClick);
    document.addEventListener("keydown", closeMenuOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeMenuOnOutsideClick);
      document.removeEventListener("keydown", closeMenuOnEscape);
    };
  }, []);

  // Load all folders for the /songlyrics hub.
  const loadFolders = useCallback(async () => {
    setLoadingFolders(true);
    const { data, error } = await supabase
      .from("song_lyrics_folders")
      .select("id, name, slug, description, created_at, song_lyrics_dates(id, service_date, label, created_at)")
      .order("name", { ascending: true });

    if (error) {
      setHubStatus(`Could not load folders: ${error.message}`);
      setFolders([]);
    } else {
      const normalized = (data || []).map((item) => ({
        ...item,
        dates: sortDatesNewestFirst(item.song_lyrics_dates || []),
      }));
      setFolders(normalized);
    }
    setLoadingFolders(false);
  }, []);

  useEffect(() => {
    if (!isFolderView) {
      setFolder(null);
      setFolderNotFound(false);
      setDates([]);
      setSongs([]);
      setLyricsStatus("");
      loadFolders();
    }
  }, [isFolderView, loadFolders]);

  // Load a specific folder and its dates for /songlyrics/:folderSlug.
  const loadFolderAndDates = useCallback(async (slug) => {
    setLoadingFolder(true);
    setFolderNotFound(false);
    setLyricsStatus("");

    const { data: folderData, error: folderError } = await supabase
      .from("song_lyrics_folders")
      .select("id, name, slug, description, created_at")
      .eq("slug", slug)
      .maybeSingle();

    if (folderError) {
      setLyricsStatus(`Could not load folder: ${folderError.message}`);
      setFolder(null);
      setDates([]);
      setLoadingFolder(false);
      return;
    }

    if (!folderData) {
      setFolder(null);
      setDates([]);
      setFolderNotFound(true);
      setLoadingFolder(false);
      return;
    }

    setFolder(folderData);

    const { data: datesData, error: datesError } = await supabase
      .from("song_lyrics_dates")
      .select("id, folder_id, service_date, label, created_at")
      .eq("folder_id", folderData.id)
      .order("service_date", { ascending: false })
      .order("created_at", { ascending: false });

    if (datesError) {
      setLyricsStatus(`Could not load dates: ${datesError.message}`);
      setDates([]);
    } else {
      setDates(sortDatesNewestFirst(datesData || []));
    }

    setLoadingFolder(false);
  }, []);

  useEffect(() => {
    if (isFolderView && folderSlug) {
      setShowNewDateForm(false);
      setEditingDate(false);
      loadFolderAndDates(folderSlug);
    }
  }, [isFolderView, folderSlug, loadFolderAndDates]);

  // Determine the active date:
  // - If no dateId is in the URL (QR code destination!), always pick dates[0] (most recent).
  // - If dateId is in the URL, find that specific date.
  const latestDate = dates[0] || null;
  const activeDate = useMemo(() => {
    if (!dates.length) return null;
    if (!dateId) return dates[0];
    return dates.find((entry) => entry.id === dateId) || null;
  }, [dates, dateId]);

  const isViewingLatest = Boolean(activeDate && latestDate && activeDate.id === latestDate.id);
  const dateNotFound = Boolean(dateId && !loadingFolder && folder && dates.length > 0 && !activeDate);

  // Load songs for the active date.
  const loadSongs = useCallback(async (targetDateId) => {
    if (!targetDateId) {
      setSongs([]);
      return;
    }

    setLoadingSongs(true);
    const { data, error } = await supabase
      .from("song_lyrics_songs")
      .select("id, date_id, title, lyrics, position, created_at")
      .eq("date_id", targetDateId)
      .order("position", { ascending: true })
      .order("created_at", { ascending: true });

    if (error) {
      setLyricsStatus(`Could not load lyrics: ${error.message}`);
      setSongs([]);
    } else {
      setSongs((data || []).map((song) => ({ ...song, _dirty: false })));
    }
    setLoadingSongs(false);
  }, []);

  useEffect(() => {
    if (isFolderView) {
      setEditingDate(false);
      setLyricsStatus("");
      loadSongs(activeDate?.id || null);
    }
  }, [isFolderView, activeDate?.id, loadSongs]);

  // ----------------------
  // Folder Admin Actions
  // ----------------------

  async function handleCreateFolder(event) {
    event.preventDefault();
    const trimmedName = newFolderName.trim();
    if (!trimmedName) return;

    setCreatingFolder(true);
    setHubStatus("");

    const existingSlugs = folders.map((item) => item.slug);
    let candidateSlug = buildUniqueSlug(trimmedName, existingSlugs);

    let insertResult = await supabase
      .from("song_lyrics_folders")
      .insert({
        name: trimmedName,
        slug: candidateSlug,
        description: newFolderDescription.trim(),
      })
      .select("id, name, slug, description, created_at")
      .single();

    // Retry once with a short random suffix if another admin created the same slug concurrently.
    if (insertResult.error?.code === "23505") {
      candidateSlug = `${slugifyFolderName(trimmedName)}-${Math.random().toString(36).slice(2, 6)}`;
      insertResult = await supabase
        .from("song_lyrics_folders")
        .insert({
          name: trimmedName,
          slug: candidateSlug,
          description: newFolderDescription.trim(),
        })
        .select("id, name, slug, description, created_at")
        .single();
    }

    setCreatingFolder(false);

    if (insertResult.error) {
      setHubStatus(`Could not create folder: ${insertResult.error.message}`);
      return;
    }

    setNewFolderName("");
    setNewFolderDescription("");
    setHubStatus(`Created "${insertResult.data.name}" with permanent link /songlyrics/${insertResult.data.slug}.`);
    await loadFolders();
  }

  function startEditingFolder(item) {
    setEditingFolderId(item.id);
    setEditFolderName(item.name);
    setEditFolderDescription(item.description || "");
    setHubStatus("");
  }

  async function handleSaveFolderEdit(event, targetFolder) {
    event.preventDefault();
    const trimmedName = editFolderName.trim();
    if (!trimmedName) return;

    setSavingFolder(true);
    setHubStatus("");

    const { error } = await supabase
      .from("song_lyrics_folders")
      .update({
        name: trimmedName,
        description: editFolderDescription.trim(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", targetFolder.id);

    setSavingFolder(false);

    if (error) {
      setHubStatus(`Could not update folder: ${error.message}`);
      return;
    }

    setEditingFolderId(null);
    setHubStatus("Folder updated. Its permanent QR code stays the same.");
    await loadFolders();
  }

  async function handleDeleteFolder(targetFolder) {
    const confirmed = window.confirm(
      `Delete "${targetFolder.name}" and ALL dates and song lyrics inside it? Its QR code will stop working.`
    );
    if (!confirmed) return;

    setHubStatus("");
    const { error } = await supabase
      .from("song_lyrics_folders")
      .delete()
      .eq("id", targetFolder.id);

    if (error) {
      setHubStatus(`Could not delete folder: ${error.message}`);
      return;
    }

    setHubStatus(`Deleted "${targetFolder.name}".`);
    await loadFolders();
  }

  // ----------------------
  // Date Admin Actions
  // ----------------------

  async function handleCreateDate(event) {
    event.preventDefault();
    if (!folder || !newDateValue) return;

    setCreatingDate(true);
    setLyricsStatus("");

    const { data, error } = await supabase
      .from("song_lyrics_dates")
      .insert({
        folder_id: folder.id,
        service_date: newDateValue,
        label: newDateLabel.trim(),
      })
      .select("id, folder_id, service_date, label, created_at")
      .single();

    setCreatingDate(false);

    if (error) {
      setLyricsStatus(`Could not create date: ${error.message}`);
      return;
    }

    const updatedDates = sortDatesNewestFirst([data, ...dates]);
    setDates(updatedDates);
    setShowNewDateForm(false);
    setNewDateLabel("");
    setNewDateValue(getTodayLocalIsoDate());
    setLyricsStatus(`Created ${formatServiceDate(data.service_date)}. Ready to add song lyrics!`);

    // If the newly created date is now the latest, stay on the clean /songlyrics/:slug URL.
    if (updatedDates[0]?.id === data.id) {
      navigate(`/songlyrics/${folder.slug}`, { replace: true });
    } else {
      navigate(`/songlyrics/${folder.slug}/${data.id}`);
    }
  }

  function startEditingActiveDate() {
    if (!activeDate) return;
    setEditDateValue(activeDate.service_date);
    setEditDateLabel(activeDate.label || "");
    setEditingDate(true);
    setShowNewDateForm(false);
  }

  async function handleSaveDateEdit(event) {
    event.preventDefault();
    if (!activeDate || !editDateValue) return;

    setSavingDate(true);
    setLyricsStatus("");

    const { data, error } = await supabase
      .from("song_lyrics_dates")
      .update({
        service_date: editDateValue,
        label: editDateLabel.trim(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", activeDate.id)
      .select("id, folder_id, service_date, label, created_at")
      .single();

    setSavingDate(false);

    if (error) {
      setLyricsStatus(`Could not update date: ${error.message}`);
      return;
    }

    const updatedDates = sortDatesNewestFirst(
      dates.map((item) => (item.id === data.id ? data : item))
    );
    setDates(updatedDates);
    setEditingDate(false);
    setLyricsStatus("Date updated.");

    if (updatedDates[0]?.id === data.id) {
      navigate(`/songlyrics/${folder.slug}`, { replace: true });
    } else {
      navigate(`/songlyrics/${folder.slug}/${data.id}`, { replace: true });
    }
  }

  async function handleDeleteActiveDate() {
    if (!activeDate || !folder) return;
    const dateName = formatServiceDate(activeDate.service_date);
    const confirmed = window.confirm(
      `Delete ${dateName}${activeDate.label ? ` (${activeDate.label})` : ""} and all of its song lyrics?`
    );
    if (!confirmed) return;

    setLyricsStatus("");
    const { error } = await supabase
      .from("song_lyrics_dates")
      .delete()
      .eq("id", activeDate.id);

    if (error) {
      setLyricsStatus(`Could not delete date: ${error.message}`);
      return;
    }

    const remaining = dates.filter((item) => item.id !== activeDate.id);
    setDates(remaining);
    setEditingDate(false);
    setLyricsStatus(`Deleted ${dateName}.`);
    navigate(`/songlyrics/${folder.slug}`, { replace: true });
  }

  function handleSelectDate(selectedDateId) {
    if (!folder || !selectedDateId) return;
    if (latestDate && selectedDateId === latestDate.id) {
      navigate(`/songlyrics/${folder.slug}`);
    } else {
      navigate(`/songlyrics/${folder.slug}/${selectedDateId}`);
    }
  }

  // ----------------------
  // Song Lyrics Admin Actions
  // ----------------------

  function getSongKey(song, index) {
    return song.id || song._draftKey || `draft-${index}`;
  }

  function updateSongField(index, field, value) {
    setSongs((current) =>
      current.map((song, songIndex) =>
        songIndex === index ? { ...song, [field]: value, _dirty: true } : song
      )
    );
  }

  function addDraftSong() {
    draftCounterRef.current += 1;
    const draftKey = `draft-${Date.now()}-${draftCounterRef.current}`;
    setSongs((current) => [
      ...current,
      {
        _draftKey: draftKey,
        _dirty: true,
        title: "",
        lyrics: "",
        position: current.length,
      },
    ]);
  }

  async function saveSong(song, index) {
    if (!activeDate) return;
    const trimmedTitle = song.title.trim();
    if (!trimmedTitle) {
      setLyricsStatus("Please enter a song title before saving.");
      return;
    }

    const songKey = getSongKey(song, index);
    setSavingSongKey(songKey);
    setLyricsStatus("");

    const payload = {
      title: trimmedTitle,
      lyrics: song.lyrics,
      position: index,
      updated_at: new Date().toISOString(),
    };

    const result = song.id
      ? await supabase
          .from("song_lyrics_songs")
          .update(payload)
          .eq("id", song.id)
          .select("id, date_id, title, lyrics, position, created_at")
          .single()
      : await supabase
          .from("song_lyrics_songs")
          .insert({ ...payload, date_id: activeDate.id })
          .select("id, date_id, title, lyrics, position, created_at")
          .single();

    setSavingSongKey(null);

    if (result.error) {
      setLyricsStatus(`Could not save: ${result.error.message}`);
      return;
    }

    setSongs((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index ? { ...result.data, _dirty: false } : item
      )
    );
    setLyricsStatus(`Saved "${result.data.title}".`);
  }

  async function deleteSong(song, index) {
    if (!song.id) {
      setSongs((current) => current.filter((_, itemIndex) => itemIndex !== index));
      return;
    }

    if (!window.confirm(`Delete "${song.title || "this song"}" and its lyrics?`)) return;

    const { error } = await supabase.from("song_lyrics_songs").delete().eq("id", song.id);
    if (error) {
      setLyricsStatus(`Could not delete: ${error.message}`);
      return;
    }

    setSongs((current) =>
      current
        .filter((_, itemIndex) => itemIndex !== index)
        .map((item, position) => ({ ...item, position }))
    );
    setLyricsStatus("Song deleted.");
  }

  async function persistSongOrder(reorderedSongs, successMessage) {
    const normalized = reorderedSongs.map((item, position) => ({ ...item, position }));
    setSongs(normalized);
    setLyricsStatus("Saving song order…");

    for (const [position, item] of normalized.entries()) {
      if (!item.id) continue;
      const { error } = await supabase
        .from("song_lyrics_songs")
        .update({ position, updated_at: new Date().toISOString() })
        .eq("id", item.id);

      if (error) {
        setLyricsStatus(`Could not save song order: ${error.message}`);
        await loadSongs(activeDate?.id);
        return;
      }
    }

    setLyricsStatus(successMessage);
  }

  async function moveSong(index, targetIndex, label) {
    if (index === targetIndex || targetIndex < 0 || targetIndex >= songs.length) return;
    const reordered = [...songs];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);
    await persistSongOrder(reordered, label);
  }

  // Smooth jump to song (matches Worship Night mobile UX).
  function jumpToSong(songKey) {
    if (!songKey) return;
    if (songKey === "top") {
      window.requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "smooth" }));
      return;
    }

    window.requestAnimationFrame(() =>
      window.requestAnimationFrame(() => {
        const songEl = document.getElementById(`sl-song-${songKey}`);
        const titleEl = songEl?.querySelector(":scope > h3");
        const target = titleEl || songEl;
        if (!target) return;
        const topbarHeight = document.querySelector(".sl-topbar")?.getBoundingClientRect().height || 0;
        const menuHeight = songMenuRef.current?.getBoundingClientRect().height || 0;
        const top = window.scrollY + target.getBoundingClientRect().top - topbarHeight - menuHeight - 24;
        window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
      })
    );
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    setAdminMode(false);
  }

  // Preview slug while typing a new folder name.
  const previewSlug = newFolderName.trim()
    ? buildUniqueSlug(
        newFolderName.trim(),
        folders.map((item) => item.slug)
      )
    : "";

  return (
    <div className={`sl-app${darkMode ? " sl-dark" : ""}`} id="sl-top">
      <header className="sl-topbar">
        <div className="sl-topbar-inner">
          <div className="sl-topbar-left">
            {isFolderView ? (
              <Link className="sl-back-link" to="/songlyrics">
                <span aria-hidden="true">←</span> Folders
              </Link>
            ) : (
              <span className="sl-brand">
                <span aria-hidden="true" className="sl-brand-dot" />
                Song Lyrics
              </span>
            )}
          </div>

          <div className="sl-topbar-actions">
            {isFolderView && folder && (
              <button
                className="sl-pill-btn"
                onClick={() => setQrModalFolder(folder)}
                type="button"
              >
                <span aria-hidden="true">⊞</span> QR Code
              </button>
            )}

            {isAdmin && (
              <button
                aria-pressed={adminMode}
                className={`sl-pill-btn${adminMode ? " sl-pill-btn-active" : ""}`}
                onClick={() => setAdminMode((value) => !value)}
                type="button"
              >
                {adminMode ? "Exit admin" : "Admin mode"}
              </button>
            )}

            <button
              aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
              aria-pressed={darkMode}
              className="sl-pill-btn"
              onClick={() => setDarkMode((value) => !value)}
              type="button"
            >
              <span aria-hidden="true">{darkMode ? "☀" : "☾"}</span>
              <span>{darkMode ? "Light" : "Dark"}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="sl-main">
        {/* ============================================================
            HUB VIEW: /songlyrics (Ministry Folders)
            ============================================================ */}
        {!isFolderView && (
          <div className="sl-container">
            <section className="sl-hub-hero">
              <p className="sl-eyebrow">Ministry Lyrics Library</p>
              <h1>Song Lyrics</h1>
              <p className="sl-hub-subtitle">
                Choose a ministry folder to view the latest song lyrics. Each folder has one
                permanent QR code that always opens its newest date.
              </p>
            </section>

            {hubStatus && (
              <p className="sl-status-banner" role="status">
                {hubStatus}
              </p>
            )}

            {isAdmin && adminMode && (
              <section aria-label="Create a ministry folder" className="sl-admin-card">
                <h2>Create a ministry folder</h2>
                <p className="sl-admin-hint">
                  Each folder gets one unique, permanent QR code. Add dates inside the folder and
                  anyone who scans the code will automatically land on the most recent date.
                </p>
                <form className="sl-folder-form" onSubmit={handleCreateFolder}>
                  <div className="sl-form-grid">
                    <label className="sl-field">
                      <span>Folder / ministry name</span>
                      <input
                        onChange={(event) => setNewFolderName(event.target.value)}
                        placeholder="e.g. Sunday Morning, Youth Group, Bible Study"
                        required
                        type="text"
                        value={newFolderName}
                      />
                    </label>
                    <label className="sl-field">
                      <span>Short note (optional)</span>
                      <input
                        onChange={(event) => setNewFolderDescription(event.target.value)}
                        placeholder="e.g. Wednesday nights at 7 PM"
                        type="text"
                        value={newFolderDescription}
                      />
                    </label>
                  </div>
                  {previewSlug && (
                    <p className="sl-slug-preview">
                      Permanent QR link: <code>/songlyrics/{previewSlug}</code>
                    </p>
                  )}
                  <div className="sl-form-actions">
                    <button
                      className="sl-btn sl-btn-primary"
                      disabled={creatingFolder || !newFolderName.trim()}
                      type="submit"
                    >
                      {creatingFolder ? "Creating…" : "+ Create folder"}
                    </button>
                  </div>
                </form>
              </section>
            )}

            {loadingFolders ? (
              <p className="sl-empty-state">Loading folders…</p>
            ) : folders.length === 0 ? (
              <div className="sl-empty-card">
                <h2>No folders yet</h2>
                <p>
                  {isAdmin
                    ? "Turn on Admin mode to create your first ministry folder and generate its shareable QR code."
                    : "Ministry song lyrics folders will appear here once they are added."}
                </p>
                {isAdmin && !adminMode && (
                  <button
                    className="sl-btn sl-btn-primary"
                    onClick={() => setAdminMode(true)}
                    type="button"
                  >
                    Turn on Admin mode
                  </button>
                )}
              </div>
            ) : (
              <section aria-label="Ministry folders" className="sl-folder-grid">
                {folders.map((item) => {
                  const newestDate = item.dates?.[0] || null;
                  const dateCount = item.dates?.length || 0;
                  const isEditingThis = isAdmin && adminMode && editingFolderId === item.id;

                  return (
                    <article className="sl-folder-card" key={item.id}>
                      {isEditingThis ? (
                        <form
                          className="sl-inline-edit-form"
                          onSubmit={(event) => handleSaveFolderEdit(event, item)}
                        >
                          <label className="sl-field">
                            <span>Folder name</span>
                            <input
                              onChange={(event) => setEditFolderName(event.target.value)}
                              required
                              type="text"
                              value={editFolderName}
                            />
                          </label>
                          <label className="sl-field">
                            <span>Short note (optional)</span>
                            <input
                              onChange={(event) => setEditFolderDescription(event.target.value)}
                              type="text"
                              value={editFolderDescription}
                            />
                          </label>
                          <p className="sl-slug-preview">
                            QR link stays unchanged: <code>/songlyrics/{item.slug}</code>
                          </p>
                          <div className="sl-card-actions">
                            <button
                              className="sl-btn sl-btn-primary"
                              disabled={savingFolder}
                              type="submit"
                            >
                              {savingFolder ? "Saving…" : "Save"}
                            </button>
                            <button
                              className="sl-btn sl-btn-secondary"
                              onClick={() => setEditingFolderId(null)}
                              type="button"
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      ) : (
                        <>
                          <div className="sl-folder-card-top">
                            <div>
                              <h2>
                                <Link className="sl-folder-title-link" to={`/songlyrics/${item.slug}`}>
                                  {item.name}
                                </Link>
                              </h2>
                              {item.description && (
                                <p className="sl-folder-desc">{item.description}</p>
                              )}
                            </div>
                          </div>

                          <div className="sl-folder-meta">
                            <span className="sl-meta-badge">
                              {newestDate
                                ? `Latest: ${formatServiceDate(newestDate.service_date, {
                                    shortMonth: true,
                                  })}`
                                : "No dates yet"}
                            </span>
                            <span className="sl-meta-muted">
                              {dateCount} {dateCount === 1 ? "date" : "dates"}
                            </span>
                          </div>

                          <div className="sl-card-actions">
                            <Link className="sl-btn sl-btn-primary" to={`/songlyrics/${item.slug}`}>
                              Open lyrics →
                            </Link>
                            <button
                              className="sl-btn sl-btn-secondary"
                              onClick={() => setQrModalFolder(item)}
                              type="button"
                            >
                              QR code
                            </button>
                            {isAdmin && adminMode && (
                              <>
                                <button
                                  className="sl-btn sl-btn-ghost"
                                  onClick={() => startEditingFolder(item)}
                                  type="button"
                                >
                                  Edit
                                </button>
                                <button
                                  className="sl-btn sl-btn-danger"
                                  onClick={() => handleDeleteFolder(item)}
                                  type="button"
                                >
                                  Delete
                                </button>
                              </>
                            )}
                          </div>
                        </>
                      )}
                    </article>
                  );
                })}
              </section>
            )}
          </div>
        )}

        {/* ============================================================
            FOLDER + DATE VIEW: /songlyrics/:folderSlug (and /:dateId)
            ============================================================ */}
        {isFolderView && (
          <div className="sl-container sl-lyrics-container">
            {loadingFolder ? (
              <p className="sl-empty-state">Loading lyrics…</p>
            ) : folderNotFound ? (
              <div className="sl-empty-card">
                <h2>Folder not found</h2>
                <p>We couldn’t find a ministry folder at this link.</p>
                <Link className="sl-btn sl-btn-primary" to="/songlyrics">
                  ← View all folders
                </Link>
              </div>
            ) : folder ? (
              <>
                <section className="sl-folder-header">
                  <div className="sl-folder-header-text">
                    <p className="sl-eyebrow">Song Lyrics</p>
                    <h1>{folder.name}</h1>
                    {folder.description && (
                      <p className="sl-folder-header-desc">{folder.description}</p>
                    )}

                    {activeDate && (
                      <div className="sl-active-date-row">
                        <span className="sl-active-date-label">
                          {formatServiceDate(activeDate.service_date, { includeWeekday: true })}
                          {activeDate.label ? ` · ${activeDate.label}` : ""}
                        </span>
                        {isViewingLatest ? (
                          <span className="sl-badge sl-badge-live">
                            {adminMode ? "Latest · Live on QR" : "Latest"}
                          </span>
                        ) : (
                          <>
                            <span className="sl-badge sl-badge-archive">Past date</span>
                            <Link
                              className="sl-latest-link"
                              to={`/songlyrics/${folder.slug}`}
                            >
                              Go to latest →
                            </Link>
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Clean date switcher when multiple dates exist (or in admin mode) */}
                  {(dates.length > 1 || (isAdmin && adminMode && dates.length > 0)) && (
                    <div className="sl-date-switcher">
                      <label htmlFor="sl-date-select">Date</label>
                      <select
                        id="sl-date-select"
                        onChange={(event) => handleSelectDate(event.target.value)}
                        value={activeDate?.id || ""}
                      >
                        {dates.map((entry, idx) => {
                          const dateText = formatServiceDate(entry.service_date, {
                            shortMonth: true,
                          });
                          const suffix = [
                            entry.label || "",
                            idx === 0 ? "Latest" : "",
                          ]
                            .filter(Boolean)
                            .join(" · ");
                          return (
                            <option key={entry.id} value={entry.id}>
                              {dateText}
                              {suffix ? ` (${suffix})` : ""}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  )}
                </section>

                {/* Admin toolbar for managing dates & sharing this folder's single QR code */}
                {isAdmin && adminMode && (
                  <section aria-label="Manage dates" className="sl-admin-toolbar">
                    <div className="sl-admin-toolbar-row">
                      <div className="sl-admin-toolbar-buttons">
                        <button
                          className="sl-btn sl-btn-primary"
                          onClick={() => {
                            setShowNewDateForm((value) => !value);
                            setEditingDate(false);
                          }}
                          type="button"
                        >
                          {showNewDateForm ? "Close new date" : "+ New date"}
                        </button>

                        {activeDate && (
                          <>
                            <button
                              className="sl-btn sl-btn-secondary"
                              onClick={startEditingActiveDate}
                              type="button"
                            >
                              Edit date
                            </button>
                            <button
                              className="sl-btn sl-btn-danger"
                              onClick={handleDeleteActiveDate}
                              type="button"
                            >
                              Delete date
                            </button>
                          </>
                        )}
                      </div>

                      <button
                        className="sl-btn sl-btn-secondary"
                        onClick={() => setQrModalFolder(folder)}
                        type="button"
                      >
                        Share folder QR
                      </button>
                    </div>

                    <p className="sl-admin-qr-note">
                      One permanent QR code for <strong>{folder.name}</strong> (
                      <code>{getFolderShareUrl(folder.slug)}</code>) — always opens{" "}
                      {latestDate
                        ? formatServiceDate(latestDate.service_date, { shortMonth: true })
                        : "the newest date you create"}
                      .
                    </p>

                    {showNewDateForm && (
                      <form className="sl-date-form" onSubmit={handleCreateDate}>
                        <h3>Create a new date</h3>
                        <div className="sl-form-grid">
                          <label className="sl-field">
                            <span>Date</span>
                            <input
                              onChange={(event) => setNewDateValue(event.target.value)}
                              required
                              type="date"
                              value={newDateValue}
                            />
                          </label>
                          <label className="sl-field">
                            <span>Optional label</span>
                            <input
                              onChange={(event) => setNewDateLabel(event.target.value)}
                              placeholder="e.g. Sunday Morning, Good Friday"
                              type="text"
                              value={newDateLabel}
                            />
                          </label>
                        </div>
                        <div className="sl-form-actions">
                          <button
                            className="sl-btn sl-btn-primary"
                            disabled={creatingDate || !newDateValue}
                            type="submit"
                          >
                            {creatingDate ? "Creating…" : "Create date"}
                          </button>
                          <button
                            className="sl-btn sl-btn-secondary"
                            onClick={() => setShowNewDateForm(false)}
                            type="button"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}

                    {editingDate && activeDate && (
                      <form className="sl-date-form" onSubmit={handleSaveDateEdit}>
                        <h3>Edit date</h3>
                        <div className="sl-form-grid">
                          <label className="sl-field">
                            <span>Date</span>
                            <input
                              onChange={(event) => setEditDateValue(event.target.value)}
                              required
                              type="date"
                              value={editDateValue}
                            />
                          </label>
                          <label className="sl-field">
                            <span>Optional label</span>
                            <input
                              onChange={(event) => setEditDateLabel(event.target.value)}
                              placeholder="e.g. Sunday Morning, Good Friday"
                              type="text"
                              value={editDateLabel}
                            />
                          </label>
                        </div>
                        <div className="sl-form-actions">
                          <button
                            className="sl-btn sl-btn-primary"
                            disabled={savingDate || !editDateValue}
                            type="submit"
                          >
                            {savingDate ? "Saving…" : "Save date"}
                          </button>
                          <button
                            className="sl-btn sl-btn-secondary"
                            onClick={() => setEditingDate(false)}
                            type="button"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}
                  </section>
                )}

                {lyricsStatus && (
                  <p className="sl-status-banner" role="status">
                    {lyricsStatus}
                  </p>
                )}

                {dateNotFound ? (
                  <div className="sl-empty-card">
                    <h2>Date not found</h2>
                    <p>That date doesn’t exist in {folder.name}.</p>
                    <Link className="sl-btn sl-btn-primary" to={`/songlyrics/${folder.slug}`}>
                      Open latest lyrics →
                    </Link>
                  </div>
                ) : !activeDate ? (
                  <div className="sl-empty-card">
                    <h2>No dates posted yet</h2>
                    <p>
                      {isAdmin
                        ? `Create the first date in ${folder.name} to start adding song lyrics.`
                        : `Song lyrics for ${folder.name} will be posted here soon.`}
                    </p>
                    {isAdmin && (
                      <button
                        className="sl-btn sl-btn-primary"
                        onClick={() => {
                          setAdminMode(true);
                          setShowNewDateForm(true);
                        }}
                        type="button"
                      >
                        + Create first date
                      </button>
                    )}
                  </div>
                ) : (
                  <section
                    aria-label={`${folder.name} song lyrics`}
                    className="sl-lyrics-surface"
                  >
                    {songs.length > 0 && (
                      <details className="sl-song-jump" ref={songMenuRef}>
                        <summary aria-label="Open song table of contents">
                          <span aria-hidden="true" className="sl-menu-icon">
                            <i />
                            <i />
                            <i />
                          </span>
                          <span>Songs ({songs.length})</span>
                        </summary>
                        <ol start={0}>
                          <li>
                            <a
                              href="#sl-top"
                              onClick={(event) => {
                                event.preventDefault();
                                event.currentTarget.closest("details").open = false;
                                jumpToSong("top");
                              }}
                            >
                              Top of page
                            </a>
                          </li>
                          {songs.map((song, index) => {
                            const songKey = getSongKey(song, index);
                            return (
                              <li key={songKey}>
                                <a
                                  href={`#sl-song-${songKey}`}
                                  onClick={(event) => {
                                    event.preventDefault();
                                    event.currentTarget.closest("details").open = false;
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

                    {loadingSongs ? (
                      <p className="sl-empty-state">Loading song lyrics…</p>
                    ) : songs.length === 0 && !adminMode ? (
                      <p className="sl-empty-state">
                        Song lyrics for this date will be posted here soon.
                      </p>
                    ) : (
                      <div className="sl-song-list">
                        {songs.map((song, index) => {
                          const songKey = getSongKey(song, index);
                          const isSavingThis = savingSongKey === songKey;

                          return (
                            <article
                              className="sl-song-card"
                              id={`sl-song-${songKey}`}
                              key={songKey}
                            >
                              {isAdmin && adminMode ? (
                                <>
                                  <div className="sl-song-editor-header">
                                    <span className="sl-song-number">Song {index + 1}</span>
                                    {(song._dirty || !song.id) && (
                                      <span className="sl-unsaved-badge">Unsaved changes</span>
                                    )}
                                  </div>

                                  <label className="sl-editor-field">
                                    <span>Song title</span>
                                    <input
                                      onChange={(event) =>
                                        updateSongField(index, "title", event.target.value)
                                      }
                                      placeholder="e.g. Amazing Grace"
                                      type="text"
                                      value={song.title}
                                    />
                                  </label>

                                  <label className="sl-editor-field">
                                    <span>Lyrics</span>
                                    <textarea
                                      onChange={(event) =>
                                        updateSongField(index, "lyrics", event.target.value)
                                      }
                                      placeholder={"[Verse 1]\nType lyrics here...\n\n[Chorus]\nLeave a blank line between stanzas."}
                                      rows={14}
                                      value={song.lyrics}
                                    />
                                    <small className="sl-format-tip">
                                      Put section labels in brackets like{" "}
                                      <code>[Verse 1]</code>, <code>[Chorus]</code>, or{" "}
                                      <code>[Bridge]</code>. Leave an empty line for stanza
                                      spacing.
                                    </small>
                                  </label>

                                  <details className="sl-live-preview">
                                    <summary>Live mobile preview · 360 px</summary>
                                    <p className="sl-preview-note">
                                      Previewing at a narrow phone width. Lines keep a consistent
                                      size and wrap cleanly when needed.
                                    </p>
                                    <div className="sl-preview-phone">
                                      <div className="sl-preview-card">
                                        <h3>{song.title.trim() || "Song title"}</h3>
                                        <div className="sl-lyrics-text">
                                          {renderFormattedLyrics(song.lyrics)}
                                        </div>
                                      </div>
                                    </div>
                                  </details>

                                  <div className="sl-song-admin-actions">
                                    <button
                                      className="sl-btn sl-btn-primary"
                                      disabled={isSavingThis}
                                      onClick={() => saveSong(song, index)}
                                      type="button"
                                    >
                                      {isSavingThis ? "Saving…" : "Save lyrics"}
                                    </button>
                                    {index > 0 && (
                                      <button
                                        className="sl-btn sl-btn-secondary"
                                        disabled={!song.id}
                                        onClick={() =>
                                          moveSong(index, index - 1, "Moved song up.")
                                        }
                                        type="button"
                                      >
                                        ↑ Up
                                      </button>
                                    )}
                                    {index < songs.length - 1 && (
                                      <button
                                        className="sl-btn sl-btn-secondary"
                                        disabled={!song.id}
                                        onClick={() =>
                                          moveSong(index, index + 1, "Moved song down.")
                                        }
                                        type="button"
                                      >
                                        ↓ Down
                                      </button>
                                    )}
                                    {index > 0 && (
                                      <button
                                        className="sl-btn sl-btn-secondary"
                                        disabled={!song.id}
                                        onClick={() => moveSong(index, 0, "Moved song to first.")}
                                        type="button"
                                      >
                                        Move to first
                                      </button>
                                    )}
                                    <button
                                      className="sl-btn sl-btn-danger"
                                      onClick={() => deleteSong(song, index)}
                                      type="button"
                                    >
                                      {song.id ? "Delete song" : "Discard draft"}
                                    </button>
                                  </div>
                                </>
                              ) : (
                                <>
                                  <h3>{song.title}</h3>
                                  <div className="sl-lyrics-text">
                                    {renderFormattedLyrics(song.lyrics)}
                                  </div>
                                </>
                              )}
                            </article>
                          );
                        })}

                        {isAdmin && adminMode && (
                          <button
                            className="sl-btn sl-btn-add-song"
                            onClick={addDraftSong}
                            type="button"
                          >
                            + Add a song
                          </button>
                        )}
                      </div>
                    )}
                  </section>
                )}
              </>
            ) : null}
          </div>
        )}
      </main>

      <footer className="sl-footer">
        <div className="sl-footer-inner">
          <div className="sl-footer-links">
            <Link className="sl-footer-link" to="/">
              Worthy for Worship
            </Link>
            {isFolderView && (
              <>
                <span aria-hidden="true" className="sl-footer-sep">
                  ·
                </span>
                <Link className="sl-footer-link" to="/songlyrics">
                  All ministry folders
                </Link>
              </>
            )}
          </div>

          <div className="sl-footer-auth">
            {!user ? (
              <Link
                className="sl-footer-link"
                state={{ from: location }}
                to="/login"
              >
                Admin sign in
              </Link>
            ) : isAdmin ? (
              <>
                <span className="sl-footer-note">Admin</span>
                <button className="sl-footer-btn" onClick={handleSignOut} type="button">
                  Sign out
                </button>
              </>
            ) : (
              <button className="sl-footer-btn" onClick={handleSignOut} type="button">
                Sign out ({user.email})
              </button>
            )}
          </div>
        </div>
      </footer>

      <QrShareModal folder={qrModalFolder} onClose={() => setQrModalFolder(null)} />
    </div>
  );
}

export default SongLyrics;

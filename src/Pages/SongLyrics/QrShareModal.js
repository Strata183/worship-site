import { useEffect, useState } from "react";
import { getFolderShareUrl, getQrImageUrl } from "./songLyricsUtils";

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function QrShareModal({ folder, onClose }) {
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const shareUrl = getFolderShareUrl(folder?.slug);
  const qrUrl = getQrImageUrl(shareUrl, 512);

  useEffect(() => {
    if (!folder) return undefined;

    function handleKeyDown(event) {
      if (event.key === "Escape") onClose();
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [folder, onClose]);

  if (!folder) return null;

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      window.prompt("Copy this permanent lyrics link:", shareUrl);
    }
  }

  async function handleDownloadQr() {
    setDownloading(true);
    try {
      const response = await fetch(qrUrl);
      if (!response.ok) throw new Error("Could not fetch QR image");
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = `${folder.slug}-lyrics-qr.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
    } catch {
      window.open(qrUrl, "_blank", "noopener,noreferrer");
    } finally {
      setDownloading(false);
    }
  }

  function handlePrintQr() {
    const printWindow = window.open("", "_blank", "width=640,height=780");
    if (!printWindow) {
      window.open(qrUrl, "_blank", "noopener,noreferrer");
      return;
    }

    const safeName = escapeHtml(folder.name);
    const safeUrl = escapeHtml(shareUrl);
    const safeQr = escapeHtml(qrUrl);

    printWindow.document.write(`<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>${safeName} – Song Lyrics QR Code</title>
    <style>
      body {
        margin: 0;
        min-height: 100vh;
        display: grid;
        place-items: center;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        background: #ffffff;
        color: #0f172a;
        padding: 2rem;
        box-sizing: border-box;
      }
      .sheet {
        max-width: 440px;
        width: 100%;
        text-align: center;
        border: 1px solid #cbd5e1;
        border-radius: 20px;
        padding: 2.25rem 2rem;
      }
      .eyebrow {
        font-size: 0.78rem;
        font-weight: 700;
        letter-spacing: 0.14em;
        text-transform: uppercase;
        color: #475569;
        margin: 0 0 0.5rem;
      }
      h1 {
        font-size: 2rem;
        line-height: 1.15;
        margin: 0 0 0.5rem;
      }
      .subtitle {
        font-size: 1rem;
        color: #475569;
        margin: 0 0 1.5rem;
      }
      img {
        width: 280px;
        height: 280px;
        display: block;
        margin: 0 auto 1.25rem;
        border: 1px solid #e2e8f0;
        border-radius: 12px;
        padding: 0.5rem;
        background: #ffffff;
      }
      .url {
        font-size: 0.85rem;
        color: #334155;
        word-break: break-all;
        margin: 0;
      }
    </style>
  </head>
  <body>
    <main class="sheet">
      <p class="eyebrow">Song Lyrics</p>
      <h1>${safeName}</h1>
      <p class="subtitle">Scan for the most recent song lyrics</p>
      <img src="${safeQr}" alt="QR code for ${safeName} song lyrics" />
      <p class="url">${safeUrl}</p>
    </main>
    <script>
      window.addEventListener("load", function () {
        setTimeout(function () { window.print(); }, 250);
      });
    </script>
  </body>
</html>`);
    printWindow.document.close();
  }

  return (
    <div
      aria-labelledby="sl-qr-modal-title"
      aria-modal="true"
      className="sl-modal-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      role="dialog"
    >
      <div className="sl-modal-card">
        <div className="sl-modal-header">
          <div>
            <p className="sl-eyebrow">Folder QR Code</p>
            <h2 id="sl-qr-modal-title">{folder.name}</h2>
          </div>
          <button
            aria-label="Close QR code dialog"
            className="sl-icon-button"
            onClick={onClose}
            type="button"
          >
            ✕
          </button>
        </div>

        <p className="sl-modal-note">
          One permanent QR code for every date in <strong>{folder.name}</strong>. Scanning it always
          opens the most recent lyrics.
        </p>

        <div className="sl-qr-frame">
          {qrUrl && (
            <img
              alt={`Permanent QR code for ${folder.name} song lyrics`}
              height="240"
              src={qrUrl}
              width="240"
            />
          )}
        </div>

        <div className="sl-qr-url-box">
          <code>{shareUrl}</code>
        </div>

        <div className="sl-modal-actions">
          <button className="sl-btn sl-btn-primary" onClick={handleCopyLink} type="button">
            {copied ? "Copied link!" : "Copy link"}
          </button>
          <button
            className="sl-btn sl-btn-secondary"
            disabled={downloading}
            onClick={handleDownloadQr}
            type="button"
          >
            {downloading ? "Downloading…" : "Download PNG"}
          </button>
          <button className="sl-btn sl-btn-secondary" onClick={handlePrintQr} type="button">
            Print QR
          </button>
        </div>
      </div>
    </div>
  );
}

export default QrShareModal;

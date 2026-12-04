import { useEffect } from "react";

const koFiUsername = "dereksmith183";
const koFiScriptId = "ko-fi-overlay-widget-script";
const koFiOverlaySelector =
  '[id^="kofi-widget-overlay-"], .floatingchat-container-wrap, .floatingchat-container-wrap-mobi';

function setKoFiOverlayVisibility(visible) {
  const elements = document.querySelectorAll(koFiOverlaySelector);
  elements.forEach((element) => {
    element.style.display = visible ? "" : "none";
  });
  return elements.length > 0;
}

function drawKoFiWidget() {
  if (!window.kofiWidgetOverlay) {
    return;
  }

  // If the widget was already rendered on an earlier route, just show it again.
  if (setKoFiOverlayVisibility(true)) {
    return;
  }

  window.kofiWidgetOverlay.draw(koFiUsername, {
    type: "floating-chat",
    "floating-chat.donateButton.text": "Support me",
    "floating-chat.donateButton.background-color": "#ffffff",
    "floating-chat.donateButton.text-color": "#323842",
  });
}

function KoFiWidget() {
  useEffect(() => {
    let active = true;

    function showWhenActive() {
      if (!active) return;
      drawKoFiWidget();
    }

    const existingScript = document.getElementById(koFiScriptId);

    if (existingScript) {
      showWhenActive();
    } else {
      const script = document.createElement("script");
      script.id = koFiScriptId;
      script.src = "https://storage.ko-fi.com/cdn/scripts/overlay-widget.js";
      script.async = true;
      script.onload = showWhenActive;
      document.body.appendChild(script);
    }

    return () => {
      active = false;
      setKoFiOverlayVisibility(false);
    };
  }, []);

  return null;
}

export default KoFiWidget;

import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { initMonitoring } from "@/lib/analytics";
import { isMobileApp } from "@/lib/platform";

initMonitoring();

createRoot(document.getElementById("root")!).render(<App />);

// Installable PWA (and the Play Store app, which opens this site): the Capacitor build has its own shell.
if (import.meta.env.PROD && !isMobileApp() && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      /* the site works without it; only install and the offline page are lost */
    });
  });
}

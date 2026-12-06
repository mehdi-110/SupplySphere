// React entry point. Wraps the app in BrowserRouter so the routes
// in App.jsx work.
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import "./index.css";

// Set before rendering: the boot watchdog in index.html checks this
// flag, so a mounted app never shows the "still loading" message.
// (App.jsx also sets it in an effect, once the tree has mounted.)
window.__ssMounted = true;

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);

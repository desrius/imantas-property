import React from "react";
import ReactDOM from "react-dom/client";
import "@desrius/design-tokens/styles.css";
import "@desrius/app-shell/styles.css";
import { App } from "./App";
import "./styles.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

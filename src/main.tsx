import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { SellerAuthGate } from "./components/SellerAuthGate";
import "./index.css";
import { registerServiceWorker } from "./pwa";
registerServiceWorker();
ReactDOM.createRoot(document.getElementById("root")!).render(<React.StrictMode><SellerAuthGate><App /></SellerAuthGate></React.StrictMode>);
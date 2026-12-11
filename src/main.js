import "./styles/base.css";
import "./styles/layout.css";
import "./styles/components.css";
import "./styles/ltr.css";
import "./styles/super-admin.css";
import "./styles/print.css";
import { registerSW } from "virtual:pwa-register";
import "../app.js";
import "../super-admin.js";

registerSW({ immediate: true });

import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";

// Reuse the existing SHOP.CO visual system while page components are migrated.
import "../css/main.css";
import "../css/components.css";
import "../css/storefront.css";
import "../css/shop-cart.css";
import "../css/auth.css";
import "../css/checkout.css";
import "../css/info-pages.css";
import "../css/account.css";
import "../css/admin.css";
import "../css/wishlist.css";
import "../css/responsive.css";

import "./styles/global.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);

import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";

import "./styles/global.css";
import "./styles/components.css";
import "./styles/storefront.css";
import "./styles/shop-cart.css";
import "./styles/auth.css";
import "./styles/checkout.css";
import "./styles/info-pages.css";
import "./styles/account.css";
import "./styles/admin.css";
import "./styles/wishlist.css";
import "./styles/responsive.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);

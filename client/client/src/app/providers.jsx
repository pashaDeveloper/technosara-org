/**
 * Title: Write a program using JavaScript on Providers
 * Author: Hasibul Islam
 * Portfolio: https://devhasibulislam.vercel.app
 * Linkedin: https://linkedin.com/in/devhasibulislam
 * GitHub: https://github.com/devhasibulislam
 * Facebook: https://facebook.com/devhasibulislam
 * Instagram: https://instagram.com/devhasibulislam
 * Twitter: https://twitter.com/devhasibulislam
 * Pinterest: https://pinterest.com/devhasibulislam
 * WhatsApp: https://wa.me/8801906315901
 * Telegram: devhasibulislam
 * Date: 09, November 2023
 */

"use client";

import { Provider } from "react-redux";
import { store } from "./store";
import { useEffect } from "react";

// Later boundaries may hydrate after an earlier product query updates the store.
const initialState = store.getState();

const Providers = ({ children }) => {
  useEffect(() => {
    for (const element of document.querySelectorAll('[style*="cursor"]')) {
      if (element.style.cursor === "none") element.style.removeProperty("cursor");
    }
  }, []);

  return (
    <Provider store={store} serverState={initialState}>
      {children}
    </Provider>
  );
};

export default Providers;

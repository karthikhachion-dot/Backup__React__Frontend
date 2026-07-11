import React from "react";
import ReactDOM from "react-dom/client";
// Single canonical Bootstrap CSS import, guaranteed on every route (user,
// auth, admin) regardless of layout. Previously only reached admin/auth
// pages via a duplicate CDN <link> in public/index.html — user routes
// already got it a second time via scattered per-component imports
// (Topbar.jsx, DiscountCards.jsx, etc.), so the exact same ~230KB
// stylesheet was being downloaded twice on every page load. This one
// import covers all routes; the CDN <link> for the CSS has been removed
// from public/index.html (the CDN <script> for bootstrap.bundle.min.js
// stays — many admin pages use raw data-bs-toggle modals that depend on
// it, and that's unrelated to this CSS duplication).
import "bootstrap/dist/css/bootstrap.min.css";
import "./index.css";
import App from "./App";
import reportWebVitals from "./reportWebVitals";
import { HelmetProvider } from "react-helmet-async";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10 * 60 * 1000,        // 10 minutes
      cacheTime: 30 * 60 * 1000,          // cacheTime (React Query v5 uses gcTime)
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      refetchOnMount: false,
      retry: 1,                        // prevent multiple retries
      networkMode: "online",           // avoid unnecessary refetch logic
    },
  },
});

// Tried ReactDOM.hydrateRoot() here to let prerendered routes (build/<route>/
// index.html, written by scripts/prerender.js via `npm run build:full`) reuse
// their existing markup instead of createRoot()'s full wipe-and-rebuild.
// Reverted after measuring it: every fetched-data component's first client
// render (loading state) can never match the prerendered HTML's captured
// final state, so hydration mismatches (React errors #418/#423) fired on
// every tested page, and course-detail's CLS went from 0.487 to 1.412 —
// worse, not better. Making prerendering actually benefit real users would
// need the fetched data serialized into the prerendered HTML and consumed
// as each hook's initial state (e.g. a `window.__INITIAL_DATA__` payload),
// not just switching the render call.
const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  <React.StrictMode>
    <HelmetProvider>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </HelmetProvider>
  </React.StrictMode>
);

// If you want to start measuring performance in your app, pass a function
// to log results (for example: reportWebVitals(console.log))
// or send to an analytics endpoint. Learn more: https://bit.ly/CRA-vitals
reportWebVitals((metric) => {
  if (window.gtag) {
    window.gtag("event", metric.name, {
      event_category: "Web Vitals",
      event_label: metric.id,
      value: Math.round(
        metric.name === "CLS" ? metric.value * 1000 : metric.value
      ),
      non_interaction: true,
    });
  }
});

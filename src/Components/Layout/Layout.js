// import React, { useEffect, useState, useRef } from "react";
// import Topbar from "./Topbar";
// import Footer from "./Footer";
// import StickyBar from "./StickyBar";
// import { Outlet, useLocation } from "react-router-dom";
// import NavbarTop from "./Navbar/NavbarTop";
// import QueryFormWidget from "../UserPanel/HomePage/QueryFormWidget/QueryFormWidget";

// const Layout = () => {
//   const [showStickyBar, setShowStickyBar] = useState(false);
//   const footerRef = useRef(null);
//   const location = useLocation();

//   useEffect(() => {
//     const handleScroll = () => {
//       const scrollY = window.scrollY;

//       // Show sticky bar after scrolling 200px
//       if (scrollY > 200) {
//         setShowStickyBar(true);
//       } else {
//         setShowStickyBar(false);
//       }
//     };

//     window.addEventListener("scroll", handleScroll);

//     // Run scroll handler on route change
//     handleScroll();

//     return () => window.removeEventListener("scroll", handleScroll);
//   }, [location]);

//   useEffect(() => {
//     const observer = new IntersectionObserver(
//       (entries) => {
//         const isFooterVisible = entries[0].isIntersecting;

//         // If footer is visible → hide the sticky bar
//         if (isFooterVisible) {
//           setShowStickyBar(false);
//         }
//       },
//       { threshold: 0.1 }
//     );

//     if (footerRef.current) {
//       observer.observe(footerRef.current);
//     }

//     return () => observer.disconnect();
//   }, []);

//   return (
//     <div className="layout-wrapper">
//       <Topbar />
//       <NavbarTop />

//       <main className="layout-content">
//         <Outlet />
//       </main>

//       <div ref={footerRef}>
//         <Footer />
//       </div>
//       {/* ✅ This makes it visible on all user pages */}
//       <QueryFormWidget />

//       {/* {showStickyBar && <StickyBar />} */}
//     </div>
//   );
// };

// export default Layout;
import React, { useEffect, useState, useRef, lazy, Suspense } from "react";
import Topbar from "./Topbar";
import { Outlet, useLocation } from "react-router-dom";
import NavbarTop from "./Navbar/NavbarTop";

// ✅ Lazy load QueryFormWidget
const QueryFormWidget = lazy(() =>
  import("../UserPanel/HomePage/QueryFormWidget/QueryFormWidget")
);

// Footer is, by definition, below the fold on every single page — but it
// fires 3 API calls of its own (useTopBarApi/useTrendingData/
// useGeoKeywordsByCourse) on mount. Lazy-loading it keeps its code and
// those requests from competing with above-the-fold critical resources.
const Footer = lazy(() => import("./Footer"));

const Layout = () => {
  const [showStickyBar, setShowStickyBar] = useState(false);
  const [showQueryWidget, setShowQueryWidget] = useState(false);
  const footerRef = useRef(null);
  const location = useLocation();

  // QueryFormWidget pulls in react-world-flags (~20MB source / 256 flag
  // SVGs), which webpack groups into a large shared chunk. It's already
  // React.lazy(), but since it renders unconditionally the instant Layout
  // mounts, that chunk was being fetched immediately on every page load
  // regardless of route. Deferring the mount until the browser is idle (or
  // after a short delay) keeps this off the critical path for FCP/LCP/TTI —
  // the widget still appears well within a second or two, just not before
  // anything the visitor actually came to see.
  useEffect(() => {
    const show = () => setShowQueryWidget(true);
    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(show, { timeout: 3000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(show, 2000);
    return () => clearTimeout(id);
  }, []);

  useEffect(() => {
    const handleScroll = () => {
      const scrollY = window.scrollY;

      if (scrollY > 200) {
        setShowStickyBar(true);
      } else {
        setShowStickyBar(false);
      }
    };

    window.addEventListener("scroll", handleScroll);
    handleScroll();

    return () => window.removeEventListener("scroll", handleScroll);
  }, [location]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const isFooterVisible = entries[0].isIntersecting;

        if (isFooterVisible) {
          setShowStickyBar(false);
        }
      },
      { threshold: 0.1 }
    );

    if (footerRef.current) {
      observer.observe(footerRef.current);
    }

    return () => observer.disconnect();
  }, []);

  return (
    <div className="layout-wrapper">
      <Topbar />
      <NavbarTop />

      <main className="layout-content">
        <Outlet />
      </main>

      <div ref={footerRef}>
        <Suspense fallback={null}>
          <Footer />
        </Suspense>
      </div>

      {/* ✅ Lazy loaded + deferred until idle/timeout — see effect above */}
      {showQueryWidget && (
        <Suspense fallback={null}>
          <QueryFormWidget />
        </Suspense>
      )}

      {/* {showStickyBar && <StickyBar />} */}
    </div>
  );
};

export default Layout;
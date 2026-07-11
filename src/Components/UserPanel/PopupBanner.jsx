import { API_BASE_URL } from "../../config/api";
import React, { useEffect, useState, useRef } from "react";
import axios from "axios";
import "./Home.css";
import { RiCloseCircleLine } from "react-icons/ri";
import { useNavigate } from "react-router-dom";
const PopupBanner = () => {
  const [showPopup, setShowPopup] = useState(false);
  const [popupBanner, setPopupBanner] = useState(null);
  const navigate = useNavigate();
  const popupRef = useRef();

  // Deferred: don't fetch or show this on first paint — it competes with
  // the actual page content for network/main-thread time during the part
  // of the load that Core Web Vitals (LCP/TBT) actually measure. Trigger on
  // whichever comes first: a short delay, or the visitor starting to scroll
  // (both signal the page is already interactive).
  useEffect(() => {
    const alreadyShown = localStorage.getItem("popupShown");
    if (alreadyShown) return;
    const fetchPopupBanner = async () => {
      try {
        const response = await axios.get(`${API_BASE_URL}/banner`);
        const enabledPopup = response.data.find(banner => banner.status === "Enabled" && banner.banner_image);
        if (enabledPopup) {
          setPopupBanner(enabledPopup);
          setShowPopup(true);
          localStorage.setItem("popupShown", "true");
        }
      } catch (error) {
        console.error("Error fetching popup banner:", error);
      }
    };
    let triggered = false;
    const trigger = () => {
      if (triggered) return;
      triggered = true;
      fetchPopupBanner();
    };
    const timer = setTimeout(trigger, 4000);
    window.addEventListener("scroll", trigger, {
      once: true,
      passive: true
    });
    return () => {
      clearTimeout(timer);
      window.removeEventListener("scroll", trigger);
    };
  }, []);
  const handleClose = () => setShowPopup(false);
  const handleExploreMore = () => navigate("/courses");

  // Close popup when clicking outside
  useEffect(() => {
    const handleClickOutside = event => {
      if (popupRef.current && !popupRef.current.contains(event.target)) {
        setShowPopup(false);
      }
    };
    if (showPopup) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [showPopup]);
  if (!showPopup || !popupBanner) return null;
  return <div className="popup-overlay">
      <div className="popup-container" ref={popupRef}>
        <button className="close-popup" onClick={handleClose}>
          <RiCloseCircleLine size={24} />
        </button>
        <a href="/courses">
         <img src={`${API_BASE_URL}/uploads/prod/banner_images/${popupBanner.banner_image}`} alt="Popup Banner" className="popup-image" fetchpriority="high" />

        </a>
        <div className="button-center">
          <button className="join-now" onClick={handleExploreMore}>
            Explore More
          </button>
        </div>
      </div>
    </div>;
};
export default PopupBanner;
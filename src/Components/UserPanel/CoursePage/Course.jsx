import React, { useState, useEffect, useRef } from 'react';
import { useLocation, useSearchParams, useParams, Link } from 'react-router-dom';
import Sidebar from './components/Sidebar';
import SidebarRight from './components/SidebarRight';
import Pagination from '../Common/Pagination';
import './Course.css';
import { Helmet } from 'react-helmet-async';
import Canonical from '../../Common/Canonical';
import TrendingCourseNames from './components/TrendingCourseNames';
import InstructorProfile from './components/InstructorProfile';
import { MdKeyboardArrowRight } from 'react-icons/md';
import { useCategories } from '../../../Api/hooks/SitemapPageApi/useCategories';

// Same slug format Sidebar.jsx already uses to link to this same
// /courses/:categoryName route — duplicated locally (not exported there)
// so this stays a plain reference, not a cross-component dependency.
const slugifyCategory = (text = "") =>
  text.toString().trim().toLowerCase()
    .replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-").replace(/^-+|-+$/g, "");

const Course = () => {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { categoryName } = useParams();
  const [selectedCategoryFromParent, setSelectedCategoryFromParent] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [filters, setFilters] = useState({
    categories: [],
    levels: [],
    price: []
  });
  const [isInitialized, setIsInitialized] = useState(false);
  // Browse-by-category links below the listing — dynamic, same categories
  // Sidebar's filter already uses, no new API call/component duplication.
  const { data: categoriesData = [] } = useCategories();

  const bannerRef = useRef(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [cardsPerPage, setCardsPerPage] = useState(9);
  const [totalCards, setTotalCards] = useState(0);

  // ✅ SINGLE SOURCE OF TRUTH: Initialize category from URL
  useEffect(() => {
    const categoryFromUrl = searchParams.get("category");
    const decodedCategoryFromUrl = categoryFromUrl ? decodeURIComponent(categoryFromUrl) : null;

    if (categoryName) {
      const decodedRouteCategory = decodeURIComponent(categoryName);
      setSelectedCategoryFromParent(decodedRouteCategory);
      setSelectedCategory(decodedRouteCategory);
    } else if (decodedCategoryFromUrl) {
      setSelectedCategoryFromParent(decodedCategoryFromUrl);
      setSelectedCategory(decodedCategoryFromUrl);
    } else {
      setSelectedCategoryFromParent(null);
    }
  }, [searchParams, categoryName]);

  const handleFilterChange = (updatedFilters) => {
    const normalized = {
      categories: Array.isArray(updatedFilters?.categories) ? updatedFilters.categories : [],
      levels: Array.isArray(updatedFilters?.levels) ? updatedFilters.levels : [],
      price: Array.isArray(updatedFilters?.price) ? updatedFilters.price : [],
    };

    // Update selectedCategory based on filter changes
    if (normalized.categories.length > 0) {
      setSelectedCategory(normalized.categories[0]);
    } else {
      setSelectedCategory('All');
    }

    setFilters(normalized);
    setCurrentPage(1);
  };

  const updateTotalCards = (total) => {
    setTotalCards(total);
  };

  useEffect(() => {
    window.scrollTo(0, 0);

    const updateCardsPerPage = () => {
      const width = window.innerWidth;
      if (width <= 768) {
        setCardsPerPage(4);
      } else if (width <= 1024) {
        setCardsPerPage(6);
      } else if (width <= 1366) {
        setCardsPerPage(9);
      } else {
        setCardsPerPage(9);
      }
    };

    updateCardsPerPage();
    window.addEventListener('resize', updateCardsPerPage);
    return () => window.removeEventListener('resize', updateCardsPerPage);
  }, []);

  const handlePageChange = (page) => {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Get display name for breadcrumb
// ✅ UPDATED: Return ALL selected categories for breadcrumb
const getBreadcrumbCategories = () => {
  if (filters.categories.length > 0) {
    return filters.categories; // returns all selected, e.g. ["React", "Python", "Node.js"]
  }
  if (selectedCategoryFromParent) {
    return [selectedCategoryFromParent];
  }
  if (selectedCategory && selectedCategory !== 'All') {
    return [selectedCategory];
  }
  return [];
};

const displayCategories = getBreadcrumbCategories();

  return (
    <>
      <Canonical path={categoryName ? `/courses/${categoryName}` : "/courses"} />
      <Helmet>
        <title>Best Online IT Certification Courses & Programs | Hachion</title>
        <meta
          name="description"
          content="Transform your career with Hachion's online IT courses! Enroll now, earn a certificate, get job assistance & try our FREE demo! Join today!"
        />
      </Helmet>

      <div className="course-top">
        <div ref={bannerRef} className="course-content container">
          <Sidebar
            onFilterChange={handleFilterChange}
            selectedCategoryFromParent={selectedCategoryFromParent}
          />

          <div className="sidebar-right-container">
            {/* Breadcrumb and Course Count */}
            <div className="breadcrumb-course-header">
              <nav aria-label="breadcrumb" className="breadcrumb-nav">
                <ol className="breadcrumb">
                  <li className="breadcrumb-item">
                    <Link to="/">Home</Link> <MdKeyboardArrowRight />
                  </li>

                  {displayCategories.map((cat, index) => (
                    <li
                      key={index}
                      className="breadcrumb-item active"
                      aria-current={index === displayCategories.length - 1 ? "page" : undefined}
                    >
                      {index > 0 && <MdKeyboardArrowRight />}
                      {cat}
                    </li>
                  ))}
                </ol>
              </nav>

              <div className="course-count">
                Count <strong>{totalCards}</strong> courses
              </div>
            </div>

            <SidebarRight
              category={selectedCategory}
              filters={filters}
              currentPage={currentPage}
              cardsPerPage={cardsPerPage}
              onTotalCardsChange={updateTotalCards}
            />

            <div className="pagination-container">
              <Pagination
                currentPage={currentPage}
                totalCards={totalCards}
                cardsPerPage={cardsPerPage}
                onPageChange={handlePageChange}
              />
            </div>
          </div>
        </div>

        {/* Course Categories: dynamic (useCategories), real <a href> links
            to the same category-filtered listing route Sidebar's checkbox
            filter already uses — a separate browse row, not a change to
            Sidebar's existing filter widget. */}
        {categoriesData.length > 0 && (
          <nav aria-label="Course categories" style={{ margin: "24px 0", padding: "0 16px" }}>
            <h2 style={{ fontSize: "16px", fontWeight: 600, marginBottom: "12px" }}>Browse by Category</h2>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
              {categoriesData.map((cat) => (
                <Link
                  key={cat.id}
                  to={`/courses/${slugifyCategory(cat.name)}`}
                  style={{
                    textDecoration: "none",
                    color: "#000",
                    border: "1px solid #000",
                    borderRadius: "50px",
                    padding: "8px 20px",
                    fontSize: "14px",
                    fontWeight: 600,
                  }}
                >
                  {cat.name}
                </Link>
              ))}
            </div>
          </nav>
        )}

        <TrendingCourseNames />
        <InstructorProfile />
      </div>
    </>
  );
};

export default Course;
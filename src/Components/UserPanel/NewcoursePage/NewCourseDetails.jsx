import { API_BASE_URL } from "../../../config/api";
import React, { lazy, Suspense } from 'react';
import CourseBanner from '../NewcoursePage/components/CourseBanner';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAllCourses } from '../../../Api/hooks/SitemapPageApi/useAllCourses';
import { Link } from 'react-router-dom';
import { MdKeyboardArrowRight } from 'react-icons/md';
import { Helmet } from 'react-helmet-async';
import Canonical from '../../Common/Canonical';

// Below-the-fold sections — code-split so they don't add to the initial
// bundle every course page ships. CourseBanner (the hero) stays eager.
const CertificateSection = lazy(() => import('../NewcoursePage/components/CertificateSection'));
const CourseCurriculum = lazy(() => import('../NewcoursePage/components/CourseCurriculum'));
const DemoClassSection = lazy(() => import('../NewcoursePage/components/DemoClassSection'));
const FAQSection = lazy(() => import('../NewcoursePage/components/FAQSection'));
const InstructorSection = lazy(() => import('../NewcoursePage/components/InstructorSection'));
const LearnSection = lazy(() => import('../NewcoursePage/components/LearnSection'));
const StudentsAlsoEnrolled = lazy(() => import('../NewcoursePage/components/StudentsAlsoEnrolled'));
const StudentsSay = lazy(() => import('../NewcoursePage/components/StudentsSay'));
const EnrollmentPopup = lazy(() => import('./Enrollmentpopup'));
// "Latest Blogs" on Course Details — reusing the same component the
// homepage uses, not a new one, per the "reuse existing components" rule.
const RecentEntries = lazy(() => import('../HomePage/TrendingBlogSection/RecentEntries'));

const slugify = (text = "") => text.toLowerCase().trim().replace(/\s+/g, "-").replace(/^-+|-+$/g, "");
const POPUP_DELAY = 30000;
const NewCourseDetails = () => {
  const {
    categoryName,
    courseName
  } = useParams();
  const navigate = useNavigate();
  const [helmetKey, setHelmetKey] = useState(0);
  const isLoggedIn = !!localStorage.getItem("loginuserData");
  const {
    data: allCourses = [],
    isLoading
  } = useAllCourses("courseDetailsPage");
  const courseData = allCourses.find(c => slugify(c.courseName) === slugify(courseName) && slugify(c.courseCategory) === slugify(categoryName));
  const categorySlug = slugify(courseData?.courseCategory);
  const ogImage = courseData?.courseImage ? `${API_BASE_URL}/${courseData.courseImage}` : "https://www.hachion.co/industry-recognized-it-certifications.webp";

  /* ---------------- HELMET FORCE UPDATE ---------------- */
  useEffect(() => {
    if (courseData) {
      setHelmetKey(prev => prev + 1);
    }
  }, [courseData]);

  // Popup state
  const [showPopup, setShowPopup] = useState(false);
  const [hasShownPopup, setHasShownPopup] = useState(false);

  // Section refs for tracking scroll
  const sectionRefs = useRef([]);
  const demoClassRef = useRef(null);
  useEffect(() => {
    if (!isLoading && courseData) {
      const correctCourseSlug = slugify(courseData.courseName);
      const correctCategorySlug = slugify(courseData.courseCategory);
      if (courseName !== correctCourseSlug || categoryName !== correctCategorySlug) {
        navigate(`/courses/${correctCategorySlug}/${correctCourseSlug}`, {
          replace: true
        });
      }
    }
  }, [categoryName, courseName, courseData, isLoading, navigate]);
  {/* Always top on load */}
  useEffect(() => {
    window.scrollTo({
      top: 0,
      behavior: "instant"
    });
  }, [courseName]);

  /** ⏱️ TIME-BASED POPUP LOGIC */
  useEffect(() => {
    // ❌ Do NOT show popup if user is logged in
    if (
    // isLoggedIn
    //  ||
    hasShownPopup) return;
    const timer = setTimeout(() => {
      setShowPopup(true);
      setHasShownPopup(true);
    }, POPUP_DELAY);
    return () => clearTimeout(timer);
  }, [isLoggedIn, hasShownPopup]);

  // useEffect(() => {
  //   if (!isLoggedIn) {
  //     setShowPopup(false);
  //     setHasShownPopup(false);
  //   }
  // }, [courseName, isLoggedIn]);

  /** Lock body scroll */
  useEffect(() => {
    if (showPopup) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "auto";
    }
    return () => {
      document.body.style.overflow = "auto";
    };
  }, [showPopup]);
  const scrollToDemoClass = () => {
    demoClassRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  };
  const handleClosePopup = () => {
    setShowPopup(false);
  };

  // Helper to add section refs
  const addSectionRef = index => el => {
    sectionRefs.current[index] = el;
  };
  return <>
      {/* Rendered unconditionally (unlike the Helmet below) because it only
          needs the route params, which are available on first paint — the
          canonical must never be absent just because courseData hasn't
          loaded yet. */}
      <Canonical path={`/courses/${categoryName}/${courseName}`} />
      {courseData && <Helmet>
          <title>{courseData.metaTitle}</title>

          <meta name="description" content={courseData.metaDescription} />

          <meta name="keywords" content={courseData.metaKeyword} />

          <meta property="og:title" content={courseData.metaTitle} />
          <meta property="og:description" content={courseData.metaDescription} />
          <meta property="og:image" content={ogImage} />
          <meta property="og:url" content={`https://www.hachion.co/courses/${categoryName}/${courseName}`} />

          <meta name="robots" content="index, follow" />
        </Helmet>}

      <div className="blogs-header" style={{
      marginLeft: "11.5vw"
    }}>
        <nav aria-label="breadcrumb" style={{
        display: 'flex',
        alignItems: 'center'
      }}>
          <ol className="breadcrumb">
            <li className="breadcrumb-item">
              <Link to="/">Home</Link> <MdKeyboardArrowRight />
            </li>
            <li className="breadcrumb-item">
              <Link to="/courses">Courses</Link> <MdKeyboardArrowRight />
            </li>
            <li className="breadcrumb-item">
              <Link to={`/courses/${slugify(courseData?.courseCategory)}`}>
                {courseData?.courseCategory}
              </Link> <MdKeyboardArrowRight />
            </li>
            <li className="breadcrumb-item active" aria-current="page">
              {courseData?.courseName}
            </li>
          </ol>
        </nav>
      </div>

      {/* Sections with refs for scroll tracking */}
      <div ref={addSectionRef(0)}>
        <CourseBanner onEnroll={scrollToDemoClass} onAddToCart={() => console.log("Add to cart")} />
      </div>
      {/* Same fix verified on Home.jsx: one Suspense wrapping every
          below-the-fold section forces React to wait for the SLOWEST of the
          8 lazy chunks, then mount all 8 in one synchronous burst. Individual
          boundaries let each section commit as soon as its own chunk is
          ready. */}
      <Suspense fallback={null}>
        <LearnSection />
      </Suspense>
      <div ref={demoClassRef}>
        <Suspense fallback={null}>
          <DemoClassSection ref={demoClassRef} onViewDemoClass={scrollToDemoClass} />
        </Suspense>
      </div>
      <Suspense fallback={null}>
        <CourseCurriculum onViewDemoClass={scrollToDemoClass} />
      </Suspense>
      <Suspense fallback={null}>
        <InstructorSection />
      </Suspense>
      <Suspense fallback={null}>
        <CertificateSection />
      </Suspense>
      <Suspense fallback={null}>
        <StudentsSay />
      </Suspense>
      <Suspense fallback={null}>
        <StudentsAlsoEnrolled preferCategory={courseData?.courseCategory} />
      </Suspense>
      <Suspense fallback={null}>
        <RecentEntries />
      </Suspense>
      <Suspense fallback={null}>
        <FAQSection onChat={() => console.log("Open chat widget")} onSchedule={() => console.log("Open scheduler")} />
      </Suspense>

      {/* Enrollment Popup */}
      <Suspense fallback={null}>
        <EnrollmentPopup isOpen={showPopup} onClose={handleClosePopup} />
      </Suspense>
    </>;
};
export default NewCourseDetails;
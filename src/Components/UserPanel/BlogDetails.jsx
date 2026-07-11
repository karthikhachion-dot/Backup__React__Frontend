import { API_BASE_URL } from "../../config/api";
import React, { useEffect, useMemo, useState, lazy, Suspense } from "react";
import axios from "axios";
import { useParams, useNavigate, Link } from "react-router-dom";
import "./Blogs.css";
import { MdKeyboardArrowRight } from "react-icons/md";
import { Helmet } from "react-helmet-async";
import Canonical from "../Common/Canonical";
import Blogimageplaceholder from "../../Assets/blogplaceholder.webp";
import { FaCalendarAlt } from "react-icons/fa";
import { FaFacebookF } from "react-icons/fa";
import { FaTwitter } from "react-icons/fa";
import { FaLinkedinIn } from "react-icons/fa";
import { IoLogoWhatsapp, IoMdMail } from "react-icons/io";
import { IoIosMail } from "react-icons/io";
import { BiSearch, BiX } from "react-icons/bi";
import { BsArrowRight } from "react-icons/bs";
import TableOfContents from "./BlogDetailComponents/TableOfContents";
import ReadingProgress from "./BlogDetailComponents/ReadingProgress";
import processBlogContent from "./BlogDetailComponents/processBlogContent";
import MobileShareButton from "./BlogDetailComponents/MobileShareButton";
import { useAllCourses } from "../../Api/hooks/SitemapPageApi/useAllCourses";

// Below-the-fold — related posts, share-preview card, and the inquiry form
// all render after the main article; no reason to ship their code upfront.
const MoreBlogs = lazy(() => import("./MoreBlogs"));
const SocialPreviewCard = lazy(() => import("./BlogDetailComponents/SocialPreviewCard"));
const BlogInquiryForm = lazy(() => import("./BlogInquiryForm"));
// "Latest Courses" on Blog Details — reusing the homepage's own course
// listing component, not a new one, per the "reuse existing components" rule.
const TrainingEvents = lazy(() => import("./HomePage/TrainingSection/TrainingEvents"));

const FAQ_HEADING_RE = /faq|frequently\s*asked\s*questions/i;
const QUESTION_PREFIX_RE = /^(?:Q\s*)?\d+\s*[.):]\s*/i;
const ANSWER_PREFIX_RE = /^(?:answer|ans|a)\s*[:.]\s*/i;
const QUESTION_ENDS_WITH_RE = /\?\s*["')]*$/;
const QUESTION_NUM_PREFIX_RE = /^Q\s*\d+\s*[.):]/i;
const looksLikeQuestion = text => QUESTION_ENDS_WITH_RE.test(text) || QUESTION_NUM_PREFIX_RE.test(text);
const extractFaqsFromContent = html => {
  if (!html) return [];
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");
  const headings = Array.from(doc.querySelectorAll("h1, h2, h3, h4, h5, h6"));
  const faqHeading = headings.find(heading => FAQ_HEADING_RE.test(heading.textContent || ""));
  if (!faqHeading) return [];

  // FAQ content is a flat run of <p>/<li> elements between the FAQ heading and
  // the next heading. A line ending in "?" (or numbered "Q1:") starts a new
  // question; everything after it (including bullet lists) is that answer,
  // until the next question-looking line appears.
  const paragraphs = [];
  const collectText = el => {
    const text = (el.textContent || "").trim();
    if (text) paragraphs.push(text);
  };
  let node = faqHeading.nextElementSibling;
  while (node && !/^H[1-6]$/.test(node.tagName)) {
    if (node.tagName === "P" || node.tagName === "LI") {
      collectText(node);
    } else {
      node.querySelectorAll?.("p, li").forEach(collectText);
    }
    node = node.nextElementSibling;
  }
  const faqs = [];
  let currentQuestion = null;
  let currentAnswerParts = [];
  const pushCurrentFaq = () => {
    if (currentQuestion && currentAnswerParts.length) {
      faqs.push({
        question: currentQuestion,
        answer: currentAnswerParts.join(" ").trim()
      });
    }
  };
  for (const text of paragraphs) {
    if (looksLikeQuestion(text)) {
      pushCurrentFaq();
      currentQuestion = text.replace(QUESTION_PREFIX_RE, "").trim();
      currentAnswerParts = [];
    } else if (currentQuestion) {
      currentAnswerParts.push(text.replace(ANSWER_PREFIX_RE, "").trim());
    }
  }
  pushCurrentFaq();
  return faqs;
};

const slugifyCourseText = (text = "") => text.toLowerCase().trim().replace(/\s+/g, "-").replace(/^-+|-+$/g, "");
const escapeRegExp = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// FAQ Links: within the FAQ section only (same heading-to-next-heading range
// extractFaqsFromContent scans), the first mention of a real course name is
// wrapped in a genuine <a href> to that course's Details page. Mutates `doc`
// in place; reuses whatever course list the caller already fetched (no new
// API call), and links each matching course only once per article.
const linkifyFaqCourseMentions = (doc, courses) => {
  if (!Array.isArray(courses) || !courses.length) return;
  const headings = Array.from(doc.querySelectorAll("h1, h2, h3, h4, h5, h6"));
  const faqHeading = headings.find(heading => FAQ_HEADING_RE.test(heading.textContent || ""));
  if (!faqHeading) return;

  const sortedCourses = courses
    .filter(c => c.courseName && c.courseCategory)
    .sort((a, b) => b.courseName.length - a.courseName.length);
  const linkedCourseKeys = new Set();

  let node = faqHeading.nextElementSibling;
  while (node && !/^H[1-6]$/.test(node.tagName)) {
    const targets = node.matches?.("p, li") ? [node] : Array.from(node.querySelectorAll?.("p, li") || []);
    targets.forEach(el => {
      for (const course of sortedCourses) {
        const key = `${course.courseCategory}::${course.courseName}`;
        if (linkedCourseKeys.has(key)) continue;
        const re = new RegExp(`\\b${escapeRegExp(course.courseName)}\\b`, "i");
        const walker = doc.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        let textNode;
        let matched = false;
        while ((textNode = walker.nextNode())) {
          if (textNode.parentElement?.closest("a")) continue;
          const match = textNode.textContent.match(re);
          if (!match) continue;
          const idx = match.index;
          const matchedText = match[0];
          const before = textNode.textContent.slice(0, idx);
          const after = textNode.textContent.slice(idx + matchedText.length);
          const anchor = doc.createElement("a");
          anchor.setAttribute("href", `/courses/${slugifyCourseText(course.courseCategory)}/${slugifyCourseText(course.courseName)}`);
          anchor.textContent = matchedText;
          const parent = textNode.parentNode;
          parent.insertBefore(doc.createTextNode(before), textNode);
          parent.insertBefore(anchor, textNode);
          parent.insertBefore(doc.createTextNode(after), textNode);
          parent.removeChild(textNode);
          matched = true;
          break;
        }
        if (matched) {
          linkedCourseKeys.add(key);
          break;
        }
      }
    });
    node = node.nextElementSibling;
  }
};

const BlogDetails = () => {
  const {
    category_name
  } = useParams();
  const {
    title
  } = useParams();
  // const navigate = useNavigate();
  // const id = title?.split("-").pop();
  const lastPart = title?.split("-").pop();
  const id = /^\d+$/.test(lastPart) ? lastPart : null;

  //   const { category_name } = useParams();
  // const { title } = useParams(); // this will now be short_title
  const navigate = useNavigate();
  const shortTitle = decodeURIComponent(title)?.replace(/-/g, " ");
  const [blogs, setBlogs] = useState([]);
  const [selectedBlog, setSelectedBlog] = useState(null);
  const [helmetKey, setHelmetKey] = useState(0);
  const [headings, setHeadings] = useState([]);
  const [processedHtml, setProcessedHtml] = useState("");
  const [loading, setLoading] = useState(true);
  const [recentLoading, setRecentLoading] = useState(true);
  // Add this state near the top with your other states
  const [searchQuery, setSearchQuery] = useState("");

  // FAQ Links: reuses the same course list already fetched elsewhere in the
  // app (10-min cache) — no new API call just to auto-link FAQ mentions.
  const { data: allCourses = [] } = useAllCourses("blogFaqLinks");

  // ✅ Fetch single blog for details
  useEffect(() => {
    const fetchSelectedBlog = async () => {
      setLoading(true);
      try {
        let response;
        if (id) {
          // ✅ ID based API
          response = await axios.get(`${API_BASE_URL}/blog/${id}`);
        } else if (shortTitle) {
          // ✅ short_title API
          response = await axios.get(`${API_BASE_URL}/blog/check/${encodeURIComponent(shortTitle)}`);
        }
        setSelectedBlog(response?.data || null);
      } catch (error) {
        console.error("Error fetching selected blog:", error);
        setSelectedBlog(null);
      } finally {
        setLoading(false);
      }
    };
    fetchSelectedBlog();
  }, [id, shortTitle]); // ✅ VERY IMPORTANT

  // ✅ Fetch all blogs for sidebar “Recent Post”
  useEffect(() => {
    const fetchAllBlogs = async () => {
      setRecentLoading(true);
      try {
        const response = await axios.get(`${API_BASE_URL}/blog`);
        const mappedBlogs = response.data.map(blog => ({
          ...blog,
          blog_image: blog.blog_image ? `${API_BASE_URL}/uploads/prod/blogs/${blog.blog_image}` : Blogimageplaceholder
        }));
        const sortedBlogs = mappedBlogs.sort((a, b) => new Date(b.date) - new Date(a.date));
        setBlogs(sortedBlogs);
      } catch (error) {
        console.error("Error fetching all blogs:", error);
      } finally {
        setRecentLoading(false);
      }
    };
    fetchAllBlogs();
  }, []);
  const faqs = useMemo(() => extractFaqsFromContent(selectedBlog?.description), [selectedBlog]);
  const filteredBlogs = searchQuery.trim() ? blogs.filter(blog => blog.title.toLowerCase().includes(searchQuery.toLowerCase()) || blog.category_name.toLowerCase().includes(searchQuery.toLowerCase())) : blogs;
  useEffect(() => {
    setHelmetKey(prev => prev + 1);
  }, [selectedBlog]);

  // ✅ Parse HTML for headings and inline images (Enhanced)
  useEffect(() => {
    if (selectedBlog?.description) {
      const parser = new DOMParser();
      const doc = parser.parseFromString(selectedBlog.description, "text/html");
      const foundHeadings = [];
      const headingTags = doc.querySelectorAll("h1, h2, h3, h4, h5, h6");
      headingTags.forEach(heading => {
        const text = heading.textContent.trim();
        const id = text.toLowerCase().replace(/\s+/g, "-").replace(/[^\w-]/g, "");
        heading.setAttribute("id", id);
        foundHeadings.push({
          id,
          text
        });
      });
      const imageUrlRegex = /(https?:\/\/\S+\.(?:png|jpg|jpeg|gif|webp))/gi;
      doc.body.innerHTML = doc.body.innerHTML.replace(imageUrlRegex, '<img src="$1" alt="Blog Image" loading="lazy" class="blog-content-image" />');
      linkifyFaqCourseMentions(doc, allCourses);
      setHeadings(foundHeadings);
      setProcessedHtml(doc.body.innerHTML);
    }
  }, [selectedBlog, allCourses]);
  const handleImageError = e => {
    e.target.src = Blogimageplaceholder;
  };

  // Always share the production URL (never the localhost/staging host the
  // app happens to be running on) so social crawlers can actually fetch it
  // and pull the og/twitter image and title.
  const blogUrl = `https://www.hachion.co${window.location.pathname}`;
  const blogShareTitle = selectedBlog?.title || document.title || "Hachion Blog";

  // Opens each platform's native share dialog (pre-filled with this blog's
  // URL/title) instead of navigating to Hachion's own profile page.
  const shareLinks = {
    facebook: () => window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(blogUrl)}`, "_blank", "noopener,noreferrer,width=600,height=400"),
    twitter: () => window.open(`https://twitter.com/intent/tweet?url=${encodeURIComponent(blogUrl)}&text=${encodeURIComponent(blogShareTitle)}&via=hachionofficial`, "_blank", "noopener,noreferrer,width=600,height=400"),
    linkedin: () => window.open(`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(blogUrl)}`, "_blank", "noopener,noreferrer,width=600,height=600"),
    whatsapp: () => window.open(`https://wa.me/?text=${encodeURIComponent(`${blogShareTitle} ${blogUrl}`)}`, "_blank", "noopener,noreferrer"),
    email: () => {
      const emailSubject = blogShareTitle;
      const emailBody = `I thought you might like this blog: "${blogShareTitle}"\n\n${blogUrl}`;
      const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=&su=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBody)}`;
      window.open(gmailUrl, "_blank");
    }
  };
  const categorySlug = category_name;
  const categoryUrl = `https://www.hachion.co/blogs/${categorySlug}`;
  const blogImage = selectedBlog?.blog_image ? `${API_BASE_URL}/uploads/prod/blogs/${selectedBlog.blog_image}` : "https://www.hachion.co/static/media/logo.01fbce12140022ec183e.webp";
  const authorName = "Hachion";

  // Same slug logic used for every other blog link on this page (recent
  // posts sidebar, MoreBlogs, etc.) — reused here so Previous/Next Blog
  // point at real, valid URLs built from live API data, never hardcoded.
  const getBlogUrl = (blog) => {
    const catSlug = (blog.category_name || "").toLowerCase().replace(/\s+/g, "-");
    const hasShortTitle = blog.shortTitle && blog.shortTitle.trim() !== "";
    const titleSlug = (blog.title || "").toLowerCase().replace(/[^\w\s-]/g, "").replace(/\s+/g, "-");
    return hasShortTitle
      ? `/blogs/${catSlug}/${blog.shortTitle.toLowerCase().replace(/\s+/g, "-")}`
      : `/blogs/${catSlug}/${titleSlug}-${blog.id}`;
  };

  // `blogs` (fetched above, sorted newest-first) already contains every
  // blog needed to derive Previous/Next by publish order — no new API call.
  const currentBlogIndex = selectedBlog
    ? blogs.findIndex((b) => b.id === selectedBlog.id)
    : -1;
  // Array is newest-first: the next-older post (Previous) sits at a higher
  // index; the next-newer post (Next) sits at a lower index.
  const previousBlog = currentBlogIndex > -1 && currentBlogIndex < blogs.length - 1
    ? blogs[currentBlogIndex + 1]
    : null;
  const nextBlog = currentBlogIndex > 0 ? blogs[currentBlogIndex - 1] : null;

  // Related Blogs: same category first, filled from latest if fewer than
  // 3, current post always excluded. Derived from the same already-fetched
  // `blogs` list — no new API call, no hardcoded blog names.
  const relatedBlogs = (() => {
    if (!selectedBlog) return [];
    const others = blogs.filter((b) => b.id !== selectedBlog.id);
    const sameCategory = others.filter((b) => b.category_name === selectedBlog.category_name);
    const filler = others.filter((b) => b.category_name !== selectedBlog.category_name);
    return [...sameCategory, ...filler].slice(0, 6);
  })();
  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "@id": `${blogUrl}/#faq`,
    "mainEntity": faqs.map(faq => ({
      "@type": "Question",
      "name": faq.question || "",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": faq.answer || ""
      }
    }))
  };
  return <>
      {/* Built from the route params (always available), not blogUrl (built
          from window.location.pathname) — so the canonical is stable and
          correct even when the page was reached via a mixed-case URL. */}
      <Canonical path={`/blogs/${category_name}/${title}`} />
      <Helmet key={helmetKey}>
        <title>{selectedBlog?.meta_title || "Hachion Blogs"}</title>
        <meta name="description" content={selectedBlog?.meta_description || "Blogs description"} />
        <meta name="keywords" content={selectedBlog?.meta_keyword || "meta keywords"} />
        <meta property="og:title" content={selectedBlog?.meta_title || "Best Online IT Certification Courses"} />
        <meta property="og:description" content={selectedBlog?.meta_description || "Transform your career with Hachion's Online IT Courses."} />
        <meta property="og:image" content={selectedBlog?.blog_image ? `${API_BASE_URL}/uploads/prod/blogs/${selectedBlog.blog_image}` : "https://hachion.co/images/course-banner.jpg"} />
        <meta property="og:url" content={blogUrl} />
        <meta property="og:type" content={"article"} />
        <meta property="og:site_name" content="Hachion" />
        {/* Tags Hachion's official Facebook page as the article's publisher */}
        <meta property="article:publisher" content="https://www.facebook.com/hachion.official/" />
        {/* Twitter/X reads these directly, so the image/title show reliably
            in the share card, and twitter:site tags the official @hachionofficial page */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:site" content="@hachionofficial" />
        <meta name="twitter:title" content={selectedBlog?.meta_title || "Best Online IT Certification Courses"} />
        <meta name="twitter:description" content={selectedBlog?.meta_description || "Transform your career with Hachion's Online IT Courses."} />
        <meta name="twitter:image" content={blogImage} />
        <meta name="robots" content="index, follow" />

      <script type="application/ld+json">
        {JSON.stringify({
          "@context": "https://schema.org",
          "@type": "BlogPosting",
          "@id": `${blogUrl}#blogposting`,
          "headline": selectedBlog?.title || "",
          "description": selectedBlog?.meta_description || "",
          "image": blogImage,
          "url": blogUrl,
          "datePublished": selectedBlog?.date || "",
          "dateModified": selectedBlog?.date || "",
          "inLanguage": "en",
          "author": {
            "@type": "Organization",
            "@id": "https://www.hachion.co/#organization",
            "name": "Hachion"
          },
          "publisher": {
            "@type": "EducationalOrganization",
            "@id": "https://www.hachion.co/#organization",
            "name": "Hachion",
            "logo": {
              "@type": "ImageObject",
              "url": "https://www.hachion.co/static/media/logo.01fbce12140022ec183e.webp"
            }
          },
          "mainEntityOfPage": {
            "@type": "WebPage",
            "@id": `${blogUrl}#webpage`
          }
        })}
      </script>

      <script type="application/ld+json">
        {JSON.stringify({
          "@context": "https://schema.org",
          "@type": "Person",
          "@id": `${blogUrl}#author`,
          "name": authorName,
          "url": "https://www.hachion.co/",
          "sameAs": ["https://www.linkedin.com/company/hachion", "https://x.com/hachionofficial"]
        })}
      </script>

      <script type="application/ld+json">
        {JSON.stringify({
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          "@id": `${blogUrl}#breadcrumb`,
          "itemListElement": [{
            "@type": "ListItem",
            "position": 1,
            "name": "Home",
            "item": "https://www.hachion.co"
          }, {
            "@type": "ListItem",
            "position": 2,
            "name": "Blogs",
            "item": "https://www.hachion.co/blogs"
          }, {
            "@type": "ListItem",
            "position": 3,
            "name": selectedBlog?.category_name || "Blogs",
            "item": categoryUrl
          }, {
            "@type": "ListItem",
            "position": 4,
            "name": selectedBlog?.title || "Blog",
            "item": blogUrl
          }]
        })}
      </script>

      <script type="application/ld+json">
        {JSON.stringify({
          "@context": "https://schema.org",
          "@type": "WebPage",
          "@id": `${blogUrl}#webpage`,
          "url": blogUrl,
          "name": selectedBlog?.title || "",
          "description": selectedBlog?.meta_description || "",
          "inLanguage": "en",
          "breadcrumb": {
            "@id": `${blogUrl}#breadcrumb`
          },
          "publisher": {
            "@id": "https://www.hachion.co/#organization"
          },
          "primaryImageOfPage": {
            "@type": "ImageObject",
            "url": blogImage
          }
        })}
      </script>

      <script type="application/ld+json">
        {JSON.stringify({
          "@context": "https://schema.org",
          "@type": "EducationalOrganization",
          "@id": "https://www.hachion.co/#organization",
          "name": "Hachion",
          "url": "https://www.hachion.co/",
          "logo": "https://www.hachion.co/static/media/logo.01fbce12140022ec183e.webp",
          "image": "https://www.hachion.co/industry-recognized-it-certifications.webp",
          "description": "Hachion offers professional certification online training courses authored by industry experts.",
          "telephone": "+1 732-485-2499",
          "email": "info@hachion.co",
          "address": {
            "@type": "PostalAddress",
            "streetAddress": "601 Voyage Trace",
            "addressLocality": "Leander",
            "addressRegion": "Texas",
            "postalCode": "78641",
            "addressCountry": "USA"
          },
          "sameAs": ["https://www.facebook.com/hachion.official/", "https://www.instagram.com/hachion.official/", "https://www.linkedin.com/company/hachion", "https://www.youtube.com/@hachion.official", "https://x.com/hachionofficial"]
        })}
      </script>
      {faqs.length > 0 && <script type="application/ld+json">
    {JSON.stringify(faqSchema)}
  </script>}
      </Helmet>

      <div className="home-background">
        {/* ✅ NEW: Reading Progress Bar */}
        <ReadingProgress />
        {/* ✅ NEW: Mobile Share Button - Only visible on mobile */}
        <MobileShareButton selectedBlog={selectedBlog} />

        <div className="blogs-header">
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb">
              <li className="breadcrumb-item">
                <a href="/">Home</a> <MdKeyboardArrowRight />
              </li>
              <li className="breadcrumb-item">
                <a href="/blogs">Blog</a> <MdKeyboardArrowRight />
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                {category_name?.replace(/-/g, " ") || "Loading..."}
              </li>
            </ol>
          </nav>
        </div>

        <div className="detail-blog container">
          <div className="detail-blog-right">
            {loading ? <div className="blog-details-skeleton-card large"></div> : selectedBlog ? <>
                <div className="detail-middle">
                  {/* Above-the-fold hero/LCP image — must load eagerly.
                      `loading="lazy"` here (measured via Lighthouse) let the
                      browser deprioritize the very image the page is judged
                      on, driving LCP past 13s. */}
                  <img src={`${API_BASE_URL}/uploads/prod/blogs/${selectedBlog.blog_image}`} alt={selectedBlog.title} onError={handleImageError} fetchpriority="high" className="featured-blog-image" />
                  <div>
                    <div className="detail-top">
                      <div className="detail-top-date">
                        {(() => {
                      const d = new Date(selectedBlog.date);
                      return d.toLocaleDateString("en-US", {
                        day: "2-digit",
                        month: "long",
                        year: "numeric",
                        timeZone: "UTC"
                      });
                    })()}
                      </div>
                    </div>
                    <h1 className="blog-detail-title">{selectedBlog.title}</h1>
                  </div>
                </div>

                {/* ✅ NEW: Estimated Read Time */}
                {processedHtml && <div className="estimated-read-time">
                    ⏱️ {Math.ceil(processedHtml.split(' ').length / 200)} min read
                    <span className="read-time-separator">•</span>
                    <span className="word-count">{processedHtml.split(' ').length} words</span>
                  </div>}

                {/* ✅ ENHANCED: Modern Table of Contents with active state */}
                {headings.length > 0 && <TableOfContents headings={headings} />}

                {/* ✅ ENHANCED: Blog content with beautiful formatting */}
                <div className="topics enhanced-blog-content" dangerouslySetInnerHTML={{
              __html: processBlogContent(processedHtml)
            }} />
              </> : <div className="blog-not-found">
                <p>Blog post not found</p>
              </div>}

            {/* ✅ ENHANCED: Social Share Sidebar - Kept exactly as is */}
            <div className="detail-right">
              <div className="detail-right-icon">
                <p className="share-label">Share :</p>
                <FaFacebookF className="social-icon facebook" onClick={shareLinks.facebook} style={{
                cursor: "pointer"
              }} />
                <FaTwitter className="social-icon twitter" onClick={shareLinks.twitter} style={{
                cursor: "pointer"
              }} />
                <FaLinkedinIn className="social-icon linkedin" onClick={shareLinks.linkedin} style={{
                cursor: "pointer"
              }} />
                <IoLogoWhatsapp className="social-icon whatsapp" onClick={shareLinks.whatsapp} style={{
                cursor: "pointer"
              }} />
                <IoMdMail onClick={shareLinks.email} className="social-icon mail" />

              </div>
              {/* Preview-when-shared card - temporarily disabled
               <SocialPreviewCard
                selectedBlog={selectedBlog}
                blogUrl={blogUrl}
                shareLinks={shareLinks}
               />
               */}
            </div>
          </div>

          {/* ✅ RECENT POSTS with Skeleton Loader - Kept exactly as is */}
          <div className="detail-blog-left">
            <div className="search-input-blog">
              <div className="search-input-wrapper-blog">
                <BiSearch className="search-icon" />
                <input type="text" placeholder="Search blogs by title or category..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} />
                {searchQuery && <button className="search-clear-btn" onClick={() => setSearchQuery("")} aria-label="Clear search">
                    <BiX />
                    <span className="clear-tooltip">Clear</span>
                  </button>}
              </div>

              {/* Live dropdown results */}
              {searchQuery.trim() && <div className="search-dropdown">
                  <div className="dropdown-header">
                    <span className="results-count">{filteredBlogs.length} result{filteredBlogs.length !== 1 ? 's' : ''}</span>
                    {filteredBlogs.length > 6 && <span className="showing-count">
                        Showing {Math.min(filteredBlogs.length, 10)} of {filteredBlogs.length}
                      </span>}
                  </div>

                  <div className="dropdown-results">
                    {filteredBlogs.length > 0 ? filteredBlogs.slice(0, 10).map((blog, index) => <div key={blog.id} className="search-dropdown-item" style={{
                  animationDelay: `${index * 0.03}s`
                }} onClick={() => {
                  //                          navigate(
                  //   `/blogs/${blog.category_name
                  //     .toLowerCase()
                  //     .replace(/\s+/g, "-")}/${(blog.shortTitle || blog.short_title || blog.title)
                  //       .toLowerCase()
                  //       .replace(/\s+/g, "-")}`
                  // );
                  const categorySlug = blog.category_name.toLowerCase().replace(/\s+/g, "-");
                  const hasShortTitle = blog.shortTitle && blog.shortTitle.trim() !== "";
                  const titleSlug = blog.title.toLowerCase().replace(/[^\w\s-]/g, "").replace(/\s+/g, "-");
                  if (hasShortTitle) {
                    navigate(`/blogs/${categorySlug}/${blog.shortTitle.toLowerCase().replace(/\s+/g, "-")}`);
                  } else {
                    navigate(`/blogs/${categorySlug}/${titleSlug}-${blog.id}`);
                  }
                  setSearchQuery("");
                  window.scrollTo(0, 0);
                }}>
                          <div className="image-wrapper">
                            <img src={blog.blog_image} alt={blog.title} className="search-dropdown-img" onError={e => e.target.src = Blogimageplaceholder} />
                          </div>
                          <div className="search-dropdown-text">
                            <span className="search-dropdown-category">
                              {blog.category_name}
                            </span>
                            <p className="search-dropdown-title">{blog.title}</p>
                            <span className="read-more-hint">
                              Read <BsArrowRight className="arrow-icon" />
                            </span>
                          </div>
                        </div>) : <div className="search-no-results">
                        <BiSearch className="no-results-icon" />
                        <div className="no-results-text">
                          No blogs found for "<strong>{searchQuery}</strong>"
                        </div>
                        <div className="no-results-suggestion">
                          Try different keywords or browse all blogs
                        </div>
                      </div>}
                  </div>

                  {/* Optional scroll indicator */}
                  {filteredBlogs.length > 5 && <div className="scroll-indicator" />}
                </div>}
            </div>

            <h3>Recent Post</h3>

            {/* Recent posts now always show from unfiltered blogs */}
            {recentLoading ? Array.from({
            length: 5
          }).map((_, i) => <div className="recent-post-skeleton" key={i}>
                  <div className="recent-skeleton-image"></div>
                  <div className="recent-skeleton-text subtitle"></div>
                  <div className="recent-skeleton-text title"></div>
                </div>) : blogs.length > 0 ? blogs.slice(0, 5).map(blog => {
            const categorySlug = blog.category_name.toLowerCase().replace(/\s+/g, "-");
            const hasShortTitle = blog.shortTitle && blog.shortTitle.trim() !== "";
            const titleSlug = blog.title.toLowerCase().replace(/[^\w\s-]/g, "").replace(/\s+/g, "-");
            const recentPostUrl = hasShortTitle
              ? `/blogs/${categorySlug}/${blog.shortTitle.toLowerCase().replace(/\s+/g, "-")}`
              : `/blogs/${categorySlug}/${titleSlug}-${blog.id}`;
            return <Link
                    key={blog.id}
                    to={recentPostUrl}
                    className="recent-post-item"
                    style={{ textDecoration: "none", color: "inherit" }}
                    onClick={() => window.scrollTo(0, 0)}
                  >
                    <img src={blog.blog_image} alt={blog.title} className="recent-post-img" onError={e => e.target.src = Blogimageplaceholder} loading="lazy" />
                    <div className="recent-post-text">
                      <div className="recent-post-row">
                        <FaCalendarAlt className="recent-post-date-icon" />
                        <p className="recent-post-date">
                          {(() => {
                    const d = new Date(blog.date);
                    return d.toLocaleDateString("en-US", {
                      day: "2-digit",
                      month: "long",
                      year: "numeric",
                      timeZone: "UTC"
                    });
                  })()}
                        </p>
                      </div>
                      <h5 className="recent-post-title">{blog.title}</h5>
                    </div>
                  </Link>;
          }) : <p className="no-blogs-message">📭 No blogs available</p>}
            {selectedBlog && !loading && (
              <Suspense fallback={null}>
                <BlogInquiryForm blogTitle={selectedBlog?.category_name} />
              </Suspense>
            )}
          </div>
        </div>

        {selectedBlog && !loading && (
          <nav
            aria-label="Blog navigation"
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "12px",
              padding: "16px 0",
              margin: "0 16px",
              borderTop: "1px solid #e5e5e5",
              borderBottom: "1px solid #e5e5e5",
            }}
          >
            {previousBlog ? (
              <Link to={getBlogUrl(previousBlog)} onClick={() => window.scrollTo(0, 0)} style={{ textDecoration: "none", color: "inherit", maxWidth: "45%" }}>
                <div style={{ fontSize: "13px", color: "#888" }}>← Previous Blog</div>
                <div style={{ fontWeight: 600 }}>{previousBlog.title}</div>
              </Link>
            ) : <span />}

            <Link to="/blogs" onClick={() => window.scrollTo(0, 0)} style={{ textDecoration: "none", color: "inherit", fontWeight: 600 }}>
              ← Back to Blogs
            </Link>

            {nextBlog ? (
              <Link to={getBlogUrl(nextBlog)} onClick={() => window.scrollTo(0, 0)} style={{ textDecoration: "none", color: "inherit", textAlign: "right", maxWidth: "45%" }}>
                <div style={{ fontSize: "13px", color: "#888" }}>Next Blog →</div>
                <div style={{ fontWeight: 600 }}>{nextBlog.title}</div>
              </Link>
            ) : <span />}
          </nav>
        )}

        <div className="blog-bottom">
          <Suspense fallback={null}>
            <MoreBlogs scrollToTop={false} blogs={relatedBlogs.length > 0 ? relatedBlogs : undefined} />
          </Suspense>
        </div>

        {/* Latest Courses */}
        <Suspense fallback={null}>
          <TrainingEvents limit={3} hideFilters={true} hideViewMore={true} />
        </Suspense>
      </div>
    </>;
};
export default BlogDetails;
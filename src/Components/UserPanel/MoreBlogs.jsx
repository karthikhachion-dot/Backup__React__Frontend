import { API_BASE_URL } from "../../config/api";
import React, { useEffect, useState } from "react";
import axios from "axios";
import CardsPagination from "./Common/CardsPagination";
import "./Blogs.css";
import RecentEntriesCard from "./HomePage/TrendingBlogSection/components/RecentEntriesCard";
const MoreBlogs = ({
  scrollToTop = false,
  // Optional: a caller (BlogDetails.jsx) that has already fetched and
  // curated a blog list (e.g. same-category-first "Related Blogs") can
  // pass it directly, skipping this component's own fetch entirely — no
  // duplicate API call, and the caller's curation (excluding the current
  // post, preferring its category) is respected instead of overwritten.
  blogs: providedBlogs
}) => {
  const [fetchedBlogs, setFetchedBlogs] = useState([]);
  const [loading, setLoading] = useState(!providedBlogs);

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [cardsPerPage, setCardsPerPage] = useState(4);

  // ✅ Fetch blogs from API (skipped entirely when the caller already
  // supplied a curated list via the `blogs` prop)
  useEffect(() => {
    if (providedBlogs) return;
    const fetchBlogs = async () => {
      setLoading(true);
      try {
        const response = await axios.get(`${API_BASE_URL}/blog`);
        const mappedBlogs = response.data.map(blog => ({
          ...blog,
          avatar: blog.authorImage ? `${API_BASE_URL}/uploads/prod/blogs/${blog.authorImage}` : "",
          blog_image: blog.blog_image ? `${API_BASE_URL}/uploads/prod/blogs/${blog.blog_image}` : ""
        }));

        // Sort blogs by latest date
        const sortedBlogs = mappedBlogs.sort((a, b) => new Date(b.date) - new Date(a.date));
        setFetchedBlogs(sortedBlogs);
      } catch (error) {
        console.error("Error fetching blog data:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchBlogs();
  }, [providedBlogs]);

  const blogs = providedBlogs || fetchedBlogs;

  // ✅ Dynamically adjust cards per page based on screen width
  useEffect(() => {
    const updateCardsPerPage = () => {
      const width = window.innerWidth;
      if (width <= 480) {
        setCardsPerPage(1); // small phones
      } else if (width <= 768) {
        setCardsPerPage(2); // tablets
      } else if (width <= 1024) {
        setCardsPerPage(3); // small laptops
      } else {
        setCardsPerPage(4); // desktops
      }
    };
    updateCardsPerPage();
    window.addEventListener("resize", updateCardsPerPage);
    return () => window.removeEventListener("resize", updateCardsPerPage);
  }, []);
  const start = currentPage - 1;
  const end = start + cardsPerPage;
  const currentBlogs = blogs.slice(start, end);
  const handlePageChange = page => {
    const totalCards = blogs.length;
    const maxPage = Math.max(totalCards - cardsPerPage + 1, 1);
    const next = Math.min(Math.max(page, 1), maxPage);
    setCurrentPage(next);
    if (scrollToTop) {
      window.scrollTo({
        top: 0,
        behavior: "smooth"
      });
    }
  };
  return <div className="training-events container">
      <div className="training-title-head">
        <div className="home-spacing">
          <h2 className="association-head">More Blogs</h2>
        </div>

        {/* Pagination Arrows next to title */}
        {blogs.length > cardsPerPage && <div className="card-pagination-container">
            <CardsPagination currentPage={currentPage} totalCards={blogs.length} cardsPerPage={cardsPerPage} onPageChange={handlePageChange} />
          </div>}
      </div>

      {/* Blog Cards */}
      <div className="home-blog-cards">
        <div className="recent-entries-container">
          <div className="recent-entries-grid">
            {loading ? Array.from({
            length: cardsPerPage
          }).map((_, index) => <div className="skeleton-card" key={index}></div>) : currentBlogs.length > 0 ? currentBlogs.map((blog, index) => <RecentEntriesCard key={blog.id} imageSrc={blog.blog_image} content={blog.title} category={blog.category_name} description={blog.description} author={blog.author} avatarSrc={blog.avatar} date={(() => {
            if (!blog?.date) return "Loading...";
            const d = new Date(blog.date);
            const options = {
              year: "numeric",
              month: "long",
              day: "numeric"
            };
            return d.toLocaleDateString("en-US", options);
          })()} to={(() => {
            const categorySlug = blog.category_name?.replace(/\s+/g, "-").toLowerCase();
            const hasShortTitle = blog.shortTitle && blog.shortTitle.trim() !== "";
            const titleSlug = blog.title?.toLowerCase().replace(/[^\w\s-]/g, "").replace(/\s+/g, "-");
            return hasShortTitle
              ? `/blogs/${categorySlug}/${blog.shortTitle.toLowerCase().replace(/\s+/g, "-")}`
              : `/blogs/${categorySlug}/${titleSlug}-${blog.id}`;
          })()} onClick={() => window.scrollTo(0, 0)} />) : <p>No blogs found.</p>}
          </div>
        </div>
      </div>
    </div>;
};
export default MoreBlogs;
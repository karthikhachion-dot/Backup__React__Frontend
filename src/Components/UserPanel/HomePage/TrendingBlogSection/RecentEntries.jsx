import React, { useMemo } from "react";
import { Link } from "react-router-dom";
import RecentEntriesCard from "./components/RecentEntriesCard";
import { useRecentBlogs } from '../../../../Api/hooks/HomePageApi/TrendingBlogApi/useRecentBlogs';
import "../../Blogs.css";

const RecentEntries = () => {

  // Fetch blogs using TanStack Query
  const { data: blogs = [], isLoading, isError, error } = useRecentBlogs();

  // Memoize date formatter
  const formatDate = useMemo(() => {
    return (dateString) => {
      if (!dateString) return "Loading...";
      const d = new Date(dateString);
      const options = { year: "numeric", month: "long", day: "numeric" };
      return d.toLocaleDateString("en-US", options);
    };
  }, []);

  const toSlug = (text = "") =>
  text
    .replace(/\s+/g, "-")
    .replace(/[^\w-]+/g, "")
    .toLowerCase();
const getBlogUrl = (blog) => {
  const categorySlug = toSlug(blog.category_name);
  const titleSlug = toSlug(blog.title);

  const shortTitleSlug =
    blog.short_title && blog.short_title.trim() !== ""
      ? blog.short_title.replace(/\s+/g, "-").toLowerCase()
      : null;

  return shortTitleSlug
    ? `/blogs/${categorySlug}/${shortTitleSlug}`
    : `/blogs/${categorySlug}/${titleSlug}-${blog.id}`;
};
  
  return (
    <div className="training-events container">
      <h2 className="association-head">Trending Blog</h2>
      <p className="association-head-tag">
        Discover our useful resources and read articles on different categories
      </p>
      
      <div className="home-blog-cards">
        <div className="recent-entries-container">
          {/* Loading State */}
          {isLoading && (
            <div className="recent-entries-grid">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div key={idx} className="skeleton-card" />
              ))}
            </div>
          )}

          {/* Error State */}
          {isError && (
            <div className="error-message">
              <p>Failed to load blogs. Please try again later.</p>
              {error && <small>{error.message}</small>}
            </div>
          )}

          {/* Blogs Grid */}
          {!isLoading && !isError && (
            <div className="recent-entries-grid">
              {blogs.length > 0 ? (
                blogs.map((blog) => (
                  <RecentEntriesCard
                    key={blog.id}
                    imageSrc={blog.blog_image}
                    content={blog.title}
                    category={blog.category_name}
                    author={blog.author}
                    avatarSrc={blog.avatar}
                    date={formatDate(blog.date)}
                    to={getBlogUrl(blog)}
                    onClick={() => window.scrollTo(0, 0)}
                  />
                ))
              ) : (
                <p>No blogs available at the moment.</p>
              )}
            </div>
          )}
        </div>

        {/* View More Button — wrapped in Link (not converted) so it renders
            a real crawlable <a href="/blogs">, while the button itself is
            untouched, guaranteeing the exact same visual appearance */}
        {!isLoading && blogs.length > 0 && (
          <Link to="/blogs" style={{ textDecoration: "none" }}>
            <button className="home-start-button">
              View More Blogs
            </button>
          </Link>
        )}
      </div>
    </div>
  );
};

export default RecentEntries;
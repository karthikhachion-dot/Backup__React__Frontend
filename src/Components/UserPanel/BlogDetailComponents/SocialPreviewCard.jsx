import { API_BASE_URL } from "../../../config/api";
import { useState } from "react";
import { FaFacebookF, FaTwitter, FaLinkedinIn } from "react-icons/fa";
import { IoLogoWhatsapp, IoMdMail } from "react-icons/io";
import Blogimageplaceholder from "../../../Assets/blogplaceholder.webp";
const PLATFORMS = [{
  id: "facebook",
  label: "Facebook",
  icon: <FaFacebookF />
}, {
  id: "twitter",
  label: "X / Twitter",
  icon: <FaTwitter />
}, {
  id: "linkedin",
  label: "LinkedIn",
  icon: <FaLinkedinIn />
}, {
  id: "whatsapp",
  label: "WhatsApp",
  icon: <IoLogoWhatsapp />
}, {
  id: "gmail",
  label: "Gmail",
  icon: <IoMdMail />
}];
const DEFAULT_DESCRIPTION = "Transform your career with Hachion's Online IT Courses.";
const DEFAULT_IMAGE = "https://www.hachion.co/industry-recognized-it-certifications.webp";

// Live preview of how this blog's share card looks on each platform —
// built entirely from data we already have on selectedBlog (same fields
// used for the og:*/twitter:* tags), so it needs no network fetch of its
// own and updates the instant selectedBlog changes.
const SocialPreviewCard = ({
  selectedBlog,
  blogUrl,
  shareLinks
}) => {
  const [platform, setPlatform] = useState("facebook");

  // Clicking a tab both switches the preview and fires that platform's
  // real share action (gmail tab maps to the email handler).
  const handleTabClick = platformId => {
    setPlatform(platformId);
    const shareKey = platformId === "gmail" ? "email" : platformId;
    shareLinks?.[shareKey]?.();
  };
  const title = selectedBlog?.meta_title || selectedBlog?.title || "Hachion Blogs";
  const description = selectedBlog?.meta_description || DEFAULT_DESCRIPTION;
  const image = selectedBlog?.blog_image ? `${API_BASE_URL}/uploads/prod/blogs/${selectedBlog.blog_image}` : DEFAULT_IMAGE;
  const domain = "hachion.co";
  const handleImageError = e => {
    e.target.src = Blogimageplaceholder;
  };
  return <div className="social-preview-card">
      <p className="social-preview-label">Preview when shared:</p>

      <div className="social-preview-tabs">
        {PLATFORMS.map(p => <button key={p.id} type="button" aria-label={p.label} aria-pressed={platform === p.id} className={`social-preview-tab ${p.id} ${platform === p.id ? "active" : ""}`} onClick={() => handleTabClick(p.id)}>
            {p.icon}
          </button>)}
      </div>

      {platform === "gmail" ? <div className="social-preview-body social-preview-body--gmail">
          <p className="social-preview-email-subject">Check out this blog!</p>
          <p className="social-preview-email-body">
            I thought you might like this blog: {title}
          </p>
          <a className="social-preview-email-link" href={blogUrl} onClick={e => e.preventDefault()}>
            {blogUrl}
          </a>
        </div> : platform === "whatsapp" ? <div className="social-preview-body social-preview-body--whatsapp">
          <img src={image} alt="" className="social-preview-thumb" onError={handleImageError} />
          <div className="social-preview-text">
            <p className="social-preview-title">{title}</p>
            <p className="social-preview-domain">{domain}</p>
          </div>
        </div> : <div className={`social-preview-body social-preview-body--${platform}`}>
          <img src={image} alt="" className="social-preview-image" onError={handleImageError} />
          <div className="social-preview-info">
            <p className="social-preview-domain">{domain}</p>
            <p className="social-preview-title">{title}</p>
            <p className="social-preview-description">{description}</p>
          </div>
        </div>}
    </div>;
};
export default SocialPreviewCard;
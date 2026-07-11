import { API_BASE_URL } from "../../../../../config/api";
export const resolveImageUrl = img => {
  if (!img) return "";
  if (/^https?:\/\//i.test(img)) return img;
  return `${API_BASE_URL}/${img.replace(/^\/+/, "")}`;
};
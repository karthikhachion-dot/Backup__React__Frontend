import { API_BASE_URL } from "../../../config/api";
import { useQuery } from "@tanstack/react-query";
import axios from "axios";
const API_BASE = `${API_BASE_URL}`;
export function useFaqsByCourse(courseName) {
  return useQuery({
    queryKey: ["faqsByCourse", courseName],
    enabled: !!courseName,
    queryFn: async () => {
      const encodedCourseName = encodeURIComponent(courseName.trim());
      const res = await axios.get(`${API_BASE}/faq/course/${encodedCourseName}`);
      return res.data || [];
    }
  });
}
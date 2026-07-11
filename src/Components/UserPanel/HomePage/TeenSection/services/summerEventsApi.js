import { API_BASE_URL } from "../../../../../config/api";
import axios from "axios";
export const fetchSummerEvents = async () => {
  const res = await axios.get(`${API_BASE_URL}/summerevents`);
  return res.data || [];
};
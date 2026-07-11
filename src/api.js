import { API_BASE_URL } from "./config/api";
// api.js
import axios from 'axios';

// Retrieve the token from localStorage or your preferred storage
const token = localStorage.getItem('authToken');

// Create an Axios instance
const api = axios.create({
  baseURL: `${API_BASE_URL}/`,
  headers: {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`
  }
});
export default api;
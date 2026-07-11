// Single source of truth for the backend API base URL.
//
// No .env files, no process.env — this file IS the configuration. To point
// the whole app at a different backend (staging, production, etc.), change
// this one constant; every component imports it instead of hardcoding its
// own copy of the URL.
//
// CommonJS, not `export const`: src/setupProxy.js is loaded directly by
// Node (react-scripts requires it outside webpack/babel), so this file
// must be require()-able as-is. Webpack's CommonJS/ESM interop still lets
// every React component `import { API_BASE_URL } from "./config/api"`
// normally — only this file's own export syntax needs to change.
module.exports = {
  API_BASE_URL: "https://api.test.hachion.co",
};

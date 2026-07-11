const { API_BASE_URL } = require("./config/api");
const {
  createProxyMiddleware
} = require('http-proxy-middleware');
module.exports = function (app) {
  app.use('/HachionUserDashboad', createProxyMiddleware({
    target: `${API_BASE_URL}/`,
    changeOrigin: true,
    secure: false,
    // Disable SSL verification if using an HTTP API
    pathRewrite: {
      '^/HachionUserDashboad': '' // Rewrite the path if necessary
    }
  }));
};
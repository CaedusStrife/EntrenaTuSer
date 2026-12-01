// Auto-detect environment: localhost -> local API, production -> Azure API
const isLocal = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
window.API_BASE_URL = window.API_BASE_URL || (isLocal ? 'http://localhost:5143' : 'https://api-entrenatuse-bge9a6g4cyatcpf4.westus3-01.azurewebsites.net');

// Gemini API Key - set via Vite env variable VITE_GEMINI_API_KEY
window.GEMINI_API_KEY = window.GEMINI_API_KEY || import.meta.env.VITE_GEMINI_API_KEY || '';

window.apiFetch = function (url, options = {}) {
  let user = null;
  try {
    user = JSON.parse(localStorage.getItem('entrena-user'));
  } catch {
    user = null;
  }

  const headers = new Headers(options.headers || {});
  if (user?.token) headers.set('Authorization', `Bearer ${user.token}`);
  return fetch(url, { ...options, headers });
};

console.log('API_BASE_URL:', window.API_BASE_URL, '(local:', isLocal + ')');
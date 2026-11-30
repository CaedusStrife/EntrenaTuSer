const accessibilityStorageKey = 'entrena-accessibility';
// Use window.API_BASE_URL set by api-config.js

/**
 * Checks if the user is logged in.
 * @returns {boolean} True if auth token exists in localStorage.
 */
function isLoggedIn() {
  return !!localStorage.getItem('auth_token');
}

/**
 * Gets the auth token from localStorage.
 * @returns {string|null} The auth token or null.
 */
function getAuthToken() {
  return localStorage.getItem('auth_token');
}

// Load preferences from backend (if logged in) or localStorage
/**
 * Loads accessibility preferences from backend (if logged in) or localStorage.
 * @returns {Promise<Object>} The preferences object.
 */
async function loadAccessibilityPreferences() {
  if (isLoggedIn()) {
    try {
      const response = await fetch(`${window.API_BASE_URL}/api/user/preferences`, {
        headers: { Authorization: `Bearer ${getAuthToken()}` },
      });
      if (response.ok) {
        const prefs = await response.json();
        // Convert backend format to frontend format
        return {
          contrast: prefs.highContrast,
          motion: prefs.reducedMotion,
          grayscale: prefs.grayscale,
          darkmode: prefs.theme === 'dark',
          fontSize: prefs.fontSize,
        };
      }
    } catch (e) {
      console.warn('Failed to load preferences from backend:', e);
    }
  }
  // Fallback to localStorage
  return getLocalPreferences();
}

/**
 * Gets preferences from localStorage.
 * @returns {Object} The preferences object.
 */
function getLocalPreferences() {
  try {
    return JSON.parse(localStorage.getItem(accessibilityStorageKey)) || {};
  } catch {
    return {};
  }
}

// Save preferences to both localStorage and backend (if logged in)
/**
 * Saves accessibility preferences to localStorage and backend (if logged in).
 * @param {Object} preferences - The preferences to save.
 * @param {boolean} preferences.contrast - High contrast mode.
 * @param {boolean} preferences.motion - Reduced motion mode.
 * @param {boolean} preferences.grayscale - Grayscale mode.
 * @param {boolean} preferences.darkmode - Dark mode.
 * @param {string} preferences.fontSize - Font size ('small', 'normal', 'large', 'xlarge').
 */
async function saveAccessibilityPreferences(preferences) {
  localStorage.setItem(accessibilityStorageKey, JSON.stringify(preferences));

  if (isLoggedIn()) {
    try {
      await fetch(`${window.API_BASE_URL}/api/user/preferences`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getAuthToken()}`,
        },
        body: JSON.stringify({
          Theme: preferences.darkmode ? 'dark' : 'light',
          FontSize: preferences.fontSize,
          HighContrast: preferences.contrast,
          ReducedMotion: preferences.motion,
          Grayscale: preferences.grayscale,
        }),
      });
    } catch (e) {
      console.warn('Failed to sync preferences to backend:', e);
    }
  }
}

/**
 * Applies accessibility preferences to the document body and updates UI.
 * @param {Object} preferences - The preferences to apply.
 * @param {boolean} preferences.contrast - High contrast mode.
 * @param {boolean} preferences.motion - Reduced motion mode.
 * @param {boolean} preferences.grayscale - Grayscale mode.
 * @param {boolean} preferences.darkmode - Dark mode.
 * @param {string} preferences.fontSize - Font size ('small', 'normal', 'large', 'xlarge').
 */
function applyAccessibilityPreferences(preferences) {
  const fontSize = preferences.fontSize || 'normal';
  document.body.classList.toggle('accessibility-large-text', fontSize === 'large');
  document.body.classList.toggle('accessibility-small-text', fontSize === 'small');
  document.body.classList.toggle('accessibility-xlarge-text', fontSize === 'xlarge');
  document.body.classList.toggle('accessibility-high-contrast', Boolean(preferences.contrast));
  document.body.classList.toggle('accessibility-reduced-motion', Boolean(preferences.motion));
  document.body.classList.toggle('accessibility-grayscale', Boolean(preferences.grayscale));

  // Dark mode: use data-theme attribute for tokens.css compatibility
  if (preferences.darkmode) {
    document.body.setAttribute('data-theme', 'dark');
    document.body.classList.add('dark-theme');
  } else {
    document.body.removeAttribute('data-theme');
    document.body.classList.remove('dark-theme');
  }

  document
    .querySelector('[data-accessibility-action="contrast"]')
    ?.setAttribute('aria-pressed', String(Boolean(preferences.contrast)));
  document
    .querySelector('[data-accessibility-action="motion"]')
    ?.setAttribute('aria-pressed', String(Boolean(preferences.motion)));
  document
    .querySelector('[data-accessibility-action="darkmode"]')
    ?.setAttribute('aria-pressed', String(Boolean(preferences.darkmode)));
  document
    .querySelector('[data-accessibility-action="grayscale"]')
    ?.setAttribute('aria-pressed', String(Boolean(preferences.grayscale)));

  // Update icon for darkmode
  const darkmodeBtn = document.querySelector('[data-accessibility-action="darkmode"]');
  if (darkmodeBtn) {
    const icon = darkmodeBtn.querySelector('i[data-lucide]');
    if (icon) {
      icon.setAttribute('data-lucide', preferences.darkmode ? 'sun' : 'moon');
      if (typeof lucide !== 'undefined') lucide.createIcons();
    }
  }

  // Update icon for grayscale
  const grayscaleBtn = document.querySelector('[data-accessibility-action="grayscale"]');
  if (grayscaleBtn) {
    const icon = grayscaleBtn.querySelector('i[data-lucide]');
    if (icon) {
      icon.setAttribute('data-lucide', preferences.grayscale ? 'circle' : 'circle-slash');
      if (typeof lucide !== 'undefined') lucide.createIcons();
    }
  }

  // Update profile screen toggle switches
  const profileToggles = {
    'pref-dark-mode': preferences.darkmode,
    'pref-high-contrast': preferences.contrast,
    'pref-reduced-motion': preferences.motion,
    'pref-grayscale': preferences.grayscale,
  };
  Object.entries(profileToggles).forEach(([id, checked]) => {
    const input = document.getElementById(id);
    if (input) input.checked = checked;
  });
  const fontSizeSelect = document.getElementById('pref-font-size');
  if (fontSizeSelect) fontSizeSelect.value = preferences.fontSize || 'normal';
}

// Initialize accessibility preferences after DOM is ready
function initAccessibility() {
  // Initialize: load preferences (from backend if logged in, else localStorage)
  loadAccessibilityPreferences().then(applyAccessibilityPreferences);
}

// Listen for login/logout events to reload preferences
window.addEventListener('user-authenticated', () => {
  loadAccessibilityPreferences().then(applyAccessibilityPreferences);
});

window.addEventListener('storage', e => {
  if (e.key === 'auth_token' && !e.newValue) {
    // User logged out - reload from localStorage
    applyAccessibilityPreferences(getLocalPreferences());
  }
});

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initAccessibility);
} else {
  initAccessibility();
}

// Export for global access (used by profile.js)
window.loadAccessibilityPreferences = loadAccessibilityPreferences;
window.applyAccessibilityPreferences = applyAccessibilityPreferences;
window.saveAccessibilityPreferences = saveAccessibilityPreferences;

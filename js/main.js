/* Entry point for Vite build
 * Import styles first so Vite includes them in the bundle
 * v7 - Modular CSS: tokens, base, components, screens, utilities
 */
import '../css/tokens.css';
import '../css/base.css';
import '../css/components.css';
import '../css/screens.css';
import '../css/utilities.css';

// Import Lucide icons with fallback handling
let lucideCreateIcons = null;
let lucideIcons = null;
try {
  const lucideModule = await import('lucide');
  lucideCreateIcons = lucideModule.createIcons;
  lucideIcons = lucideModule.icons;
} catch (e) {
  console.warn('Lucide ES module import failed, will retry on DOM ready:', e);
}

// Make createIcons globally available for other modules that dynamically add icons
// Wrap to auto-pass the required icons object in production bundle
window.createIcons = function(options) {
  if (typeof lucideCreateIcons === 'function' && lucideIcons) {
    return lucideCreateIcons(options || { icons: lucideIcons });
  }
  console.warn('Lucide not ready: createIcons called before initialization');
};

// Global re-initialization function for dynamic content
window.initLucideIcons = function() {
  if (typeof lucideCreateIcons === 'function' && lucideIcons) {
    try {
      lucideCreateIcons({ icons: lucideIcons });
    } catch (e) {
      console.error('Error re-initializing Lucide icons:', e);
    }
  } else {
    // Fallback: try to import dynamically
    import('lucide').then(module => {
      lucideCreateIcons = module.createIcons;
      lucideIcons = module.icons;
      window.createIcons = lucideCreateIcons;
      try { lucideCreateIcons({ icons: lucideIcons }); } catch (err) { console.error('Lucide dynamic import failed:', err); }
    }).catch(err => console.error('Lucide dynamic import failed:', err));
  }
};

// Import Chart.js and register globally for modules that expect it (dashboard-chart, progressCharts)
import Chart from 'chart.js/auto';
window.Chart = Chart;

// Import api-config first to set window.API_BASE_URL before other modules
import './api-config.js';

// Import all application modules
import './notifications.js';
import './navigation.js';
import './auth.js';
import './chatbot.js';
import './accessibility.js';
import './routines.js';
import './map.js';
import './exercise-videos.js';
import './exercises.js';
import './progress.js';
import './social-comments.js';
import './profile.js';
import './accordionController.js';
import './heroAvatarEditor.js';
import './workoutStateMachine.js';
import './routineWizard.js';
import './mapPlacesPanel.js';
import './progressCharts.js';
import './database-status.js';
import './registration.js';

// Legal modals functions
function openLegalModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) {
    modal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    const closeBtn = modal.querySelector('.modal-close');
    if (closeBtn) closeBtn.focus();
  }
}

function closeLegalModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) {
    modal.classList.add('hidden');
    document.body.style.overflow = '';
  }
}

// Initialize main module when DOM is ready
function initMain() {
  // Initialize Lucide icons AFTER DOM load with retry
  window.initLucideIcons();
  
  // Track processed elements to avoid infinite loop (createIcons replaces <i> with <svg>)
  const processedElements = new WeakSet();
  
  // Also set up a MutationObserver to auto-initialize icons on dynamic content
  if (typeof MutationObserver !== 'undefined') {
    const observer = new MutationObserver((mutations) => {
      let hasNewLucideElements = false;
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (node.nodeType === Node.ELEMENT_NODE) {
            // Check if this node or its children have unprocessed data-lucide elements
            const candidates = node.hasAttribute?.('data-lucide') ? [node] : [];
            if (node.querySelectorAll) {
              node.querySelectorAll('[data-lucide]').forEach(el => candidates.push(el));
            }
            for (const el of candidates) {
              if (!processedElements.has(el)) {
                hasNewLucideElements = true;
                break;
              }
            }
            if (hasNewLucideElements) break;
          }
        }
        if (hasNewLucideElements) break;
      }
      if (hasNewLucideElements) {
        window.initLucideIcons();
        // Mark all current data-lucide elements as processed
        document.querySelectorAll('[data-lucide]').forEach(el => processedElements.add(el));
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  // Close on Escape key
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-overlay:not(.hidden)').forEach(modal => {
        closeLegalModal(modal.id);
      });
    }
  });

  // Close on overlay click
  document.querySelectorAll('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        closeLegalModal(overlay.id);
      }
    });
  });

  // Footer link handlers
  const termsLink = document.getElementById('footer-terms');
  const privacyLink = document.getElementById('footer-privacy');
  const cookiesLink = document.getElementById('footer-cookies');
  const contactLink = document.getElementById('footer-contact');

  if (termsLink) termsLink.addEventListener('click', (e) => { e.preventDefault(); openLegalModal('terms-modal'); });
  if (privacyLink) privacyLink.addEventListener('click', (e) => { e.preventDefault(); openLegalModal('privacy-modal'); });
  if (cookiesLink) cookiesLink.addEventListener('click', (e) => { e.preventDefault(); openLegalModal('cookies-modal'); });
  if (contactLink) contactLink.addEventListener('click', (e) => { e.preventDefault(); openLegalModal('contact-modal'); });
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initMain);
} else {
  initMain();
}

// Make functions global for use in onclick handlers
window.openLegalModal = openLegalModal;
window.closeLegalModal = closeLegalModal;
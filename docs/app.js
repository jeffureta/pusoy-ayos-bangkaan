/**
 * Copy command text to clipboard if available.
 * @param {string} text
 * @param {{ writeText?: (value: string) => Promise<void> } | null | undefined} clipboard
 * @returns {Promise<boolean>}
 */
export async function copyCommandText(text, clipboard) {
  if (!clipboard || typeof clipboard.writeText !== 'function') {
    return false;
  }
  try {
    await clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * Return user-facing label for copy buttons.
 * @param {boolean} copied
 * @returns {'Copied!' | 'Copy'}
 */
export function formatCopyButtonLabel(copied) {
  return copied ? 'Copied!' : 'Copy';
}

/**
 * Determine whether to show the loaded media element or placeholder.
 * @param {boolean} hasLoaded
 * @returns {'media' | 'placeholder'}
 */
export function resolveMediaFallback(hasLoaded) {
  return hasLoaded ? 'media' : 'placeholder';
}

function initCopyButtons() {
  const buttons = document.querySelectorAll('[data-copy-target]');
  for (const button of buttons) {
    button.addEventListener('click', async () => {
      const targetId = button.getAttribute('data-copy-target');
      const codeEl = targetId ? document.getElementById(targetId) : null;
      const text = codeEl ? codeEl.textContent?.trim() ?? '' : '';
      if (!text) return;

      const ok = await copyCommandText(text, navigator.clipboard);
      if (ok) {
        button.textContent = formatCopyButtonLabel(true);
        window.setTimeout(() => {
          button.textContent = formatCopyButtonLabel(false);
        }, 1800);
      }
    });
  }
}

function initMediaFallbacks() {
  const containers = document.querySelectorAll('[data-media-container]');
  for (const container of containers) {
    const media = container.querySelector('[data-media-asset]');
    const fallback = container.querySelector('[data-media-fallback]');
    if (!media || !fallback) continue;

    const applyState = (hasLoaded) => {
      const mode = resolveMediaFallback(hasLoaded);
      media.hidden = mode !== 'media';
      fallback.hidden = mode !== 'placeholder';
    };

    media.addEventListener('load', () => applyState(true));
    media.addEventListener('error', () => applyState(false));

    if (media.complete) {
      applyState(media.naturalWidth > 0);
    }
  }
}

if (typeof document !== 'undefined') {
  initCopyButtons();
  initMediaFallbacks();
}

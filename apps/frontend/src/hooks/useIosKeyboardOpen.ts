import { useEffect, useState } from 'react';

function isTextInputElement(el: Element | null): boolean {
  if (!el || !(el instanceof HTMLElement)) return false;
  const tag = el.tagName.toLowerCase();
  if (tag === 'textarea' || el.isContentEditable) return true;
  if (tag === 'input') {
    const type = (el as HTMLInputElement).type.toLowerCase();
    return !['checkbox', 'radio', 'range', 'button', 'submit', 'reset', 'file', 'color'].includes(
      type
    );
  }
  return false;
}

/**
 * Detects when the iOS / mobile software keyboard is open so fixed bottom
 * navigation can gracefully tuck away instead of floating mid-screen.
 */
export function useIosKeyboardOpen(): boolean {
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const vv = window.visualViewport;
    let baseHeight = vv ? vv.height : window.innerHeight;

    const evaluate = () => {
      const currentHeight = vv ? vv.height : window.innerHeight;
      if (currentHeight > baseHeight) {
        baseHeight = currentHeight;
      }
      const heightDrop = baseHeight - currentHeight;
      const inputFocused = isTextInputElement(document.activeElement);
      // Either visualViewport shrank significantly (>140px) or a mobile text input is focused on narrow screens
      const isNarrow = window.innerWidth < 1024;
      setKeyboardOpen(isNarrow && (heightDrop > 140 || (inputFocused && heightDrop > 80)));
    };

    const onFocusIn = () => {
      window.setTimeout(evaluate, 120);
    };
    const onFocusOut = () => {
      window.setTimeout(() => {
        if (!isTextInputElement(document.activeElement)) {
          setKeyboardOpen(false);
        } else {
          evaluate();
        }
      }, 150);
    };

    vv?.addEventListener('resize', evaluate);
    window.addEventListener('focusin', onFocusIn);
    window.addEventListener('focusout', onFocusOut);

    return () => {
      vv?.removeEventListener('resize', evaluate);
      window.removeEventListener('focusin', onFocusIn);
      window.removeEventListener('focusout', onFocusOut);
    };
  }, []);

  return keyboardOpen;
}

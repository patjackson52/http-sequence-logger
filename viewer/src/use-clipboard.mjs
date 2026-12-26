import { useEffect, useRef, useState } from 'react';

/**
 * Reset feedback on a source switch, even if two sources have identical text.
 * A late clipboard settlement cannot replace a newer attempt's result.
 * @param {string} text
 * @param {string | null} [sourceId]
 */
export function useClipboard(text, sourceId = null) {
  const [feedback, setFeedback] = useState('');
  const attempt = useRef(0);
  const timer = useRef(null);

  useEffect(() => {
    setFeedback('');
    return () => {
      attempt.current++;
      clearTimeout(timer.current);
    };
  }, [text, sourceId]);

  async function copy() {
    const current = ++attempt.current;
    clearTimeout(timer.current);
    setFeedback('');
    try {
      await navigator.clipboard.writeText(text);
      if (current !== attempt.current) return;
      setFeedback('copied');
      timer.current = setTimeout(() => setFeedback(''), 2000);
    } catch {
      if (current === attempt.current) setFeedback('failed');
    }
  }

  return { copy, copied: feedback === 'copied', failed: feedback === 'failed' };
}

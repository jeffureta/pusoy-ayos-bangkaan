import React, { useEffect, useRef, useState } from 'react';
import { formatErrorsForCopy, type AppErrorEntry } from '../errors/errorStore';

export interface PersistentErrorBoxProps {
  errors: AppErrorEntry[];
  onDismiss: (id: string) => void;
  onClearAll: () => void;
  initialExpanded?: boolean;
}

function formatLocalTime(timestamp: string): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) {
    return timestamp;
  }
  return date.toLocaleTimeString([], {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export const PersistentErrorBox: React.FC<PersistentErrorBoxProps> = ({
  errors,
  onDismiss,
  onClearAll,
  initialExpanded = false,
}) => {
  const [expanded, setExpanded] = useState(initialExpanded);
  const [copied, setCopied] = useState(false);
  const [pulsing, setPulsing] = useState(false);
  const prevCountRef = useRef(errors.length);

  useEffect(() => {
    if (errors.length > prevCountRef.current && !expanded) {
      setPulsing(true);
      const timer = window.setTimeout(() => setPulsing(false), 600);
      prevCountRef.current = errors.length;
      return () => window.clearTimeout(timer);
    }
    prevCountRef.current = errors.length;
    return undefined;
  }, [errors.length, expanded]);

  useEffect(() => {
    if (!expanded) {
      return undefined;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setExpanded(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [expanded]);

  if (errors.length === 0) {
    return null;
  }

  const handleCopy = async () => {
    const text = formatErrorsForCopy(errors);
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      }
    } catch {
      // Clipboard API may be unavailable in insecure contexts; ignore silently.
    }
  };

  return (
    <section
      className={`persistent-error-box${expanded ? ' is-expanded' : ' is-collapsed'}`}
      role="region"
      aria-live="polite"
      aria-label="Error Log"
    >
      {expanded && (
        <div
          id="persistent-error-popover"
          className="persistent-error-popover"
        >
          <header className="persistent-error-header">
            <span className="persistent-error-title">Error Log ({errors.length})</span>
            <div className="persistent-error-actions">
              <button
                type="button"
                className="persistent-error-btn"
                onClick={() => {
                  void handleCopy();
                }}
              >
                {copied ? 'Copied!' : 'Copy'}
              </button>
              <button
                type="button"
                className="persistent-error-btn persistent-error-btn-danger"
                onClick={onClearAll}
              >
                Clear All
              </button>
              <button
                type="button"
                className="persistent-error-btn"
                onClick={() => setExpanded(false)}
                aria-expanded="true"
                aria-controls="persistent-error-popover"
              >
                Collapse
              </button>
            </div>
          </header>

          <ul className="persistent-error-list">
            {errors.map((err) => (
              <li key={err.id} className="persistent-error-item">
                <div className="persistent-error-item-top">
                  <span className="persistent-error-time">{formatLocalTime(err.timestamp)}</span>
                  <span className="persistent-error-source">{err.source}</span>
                  <button
                    type="button"
                    className="persistent-error-dismiss"
                    onClick={() => onDismiss(err.id)}
                    aria-label={`Dismiss error: ${err.message}`}
                    title="Dismiss"
                  >
                    ×
                  </button>
                </div>
                <div className="persistent-error-message">{err.message}</div>
                {err.details && (
                  <details className="persistent-error-details">
                    <summary>Details</summary>
                    <pre>{err.details}</pre>
                  </details>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {!expanded && (
        <button
          type="button"
          className={`persistent-error-pill${pulsing ? ' has-new-error' : ''}`}
          onClick={() => setExpanded(true)}
          aria-expanded="false"
          aria-controls="persistent-error-popover"
          aria-label={`Open error log (${errors.length} ${errors.length === 1 ? 'error' : 'errors'})`}
          title={`Error Log (${errors.length})`}
        >
          <span className="persistent-error-dot" aria-hidden="true" />
          <span className="persistent-error-count">{errors.length}</span>
        </button>
      )}
    </section>
  );
};

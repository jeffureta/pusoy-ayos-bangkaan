import React, { useState } from 'react';
import { formatErrorsForCopy, type AppErrorEntry } from '../errors/errorStore';

export interface PersistentErrorBoxProps {
  errors: AppErrorEntry[];
  onDismiss: (id: string) => void;
  onClearAll: () => void;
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
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [copied, setCopied] = useState(false);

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
      className={`persistent-error-box${collapsed ? ' is-collapsed' : ''}`}
      role="alert"
      aria-live="assertive"
      aria-label="Error Log"
    >
      <header className="persistent-error-header">
        <span className="persistent-error-title">Error Log ({errors.length})</span>
        <div className="persistent-error-actions">
          <button
            type="button"
            className="persistent-error-btn"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-expanded={!collapsed}
          >
            {collapsed ? 'Expand' : 'Collapse'}
          </button>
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
        </div>
      </header>

      {!collapsed && (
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
      )}
    </section>
  );
};

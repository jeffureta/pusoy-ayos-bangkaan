import React from 'react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  copied: boolean;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      copied: false,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { hasError: true, error };
  }

  override componentDidCatch(_error: Error, _errorInfo: React.ErrorInfo): void {
    // Error is captured in state and rendered in the persistent prompt box.
  }

  private handleCopy = async () => {
    const { error } = this.state;
    const text = [
      `Message: ${error?.message ?? 'Unknown render error'}`,
      error?.stack ? `Stack:\n${error.stack}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        this.setState({ copied: true });
        window.setTimeout(() => this.setState({ copied: false }), 1800);
      }
    } catch {
      // Ignore clipboard errors.
    }
  };

  private handleReload = () => {
    window.location.reload();
  };

  override render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const message = this.state.error?.message || 'An unexpected UI error occurred.';
    const stack = this.state.error?.stack;

    return (
      <div className="persistent-error-box persistent-error-boundary" role="alert" aria-live="assertive">
        <header className="persistent-error-header">
          <span className="persistent-error-title">Application Error</span>
          <div className="persistent-error-actions">
            <button
              type="button"
              className="persistent-error-btn"
              onClick={() => {
                void this.handleCopy();
              }}
            >
              {this.state.copied ? 'Copied!' : 'Copy Error'}
            </button>
            <button
              type="button"
              className="persistent-error-btn persistent-error-btn-danger"
              onClick={this.handleReload}
            >
              Reload Page
            </button>
          </div>
        </header>
        <div className="persistent-error-item">
          <div className="persistent-error-message">{message}</div>
          {stack && (
            <details className="persistent-error-details" open>
              <summary>Stack Trace</summary>
              <pre>{stack}</pre>
            </details>
          )}
        </div>
      </div>
    );
  }
}

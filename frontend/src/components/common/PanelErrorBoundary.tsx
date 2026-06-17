import { Component, type ReactNode, type ErrorInfo } from 'react';
import './PanelErrorBoundary.css';

interface PanelErrorBoundaryProps {
  /** Name of the panel for display purposes */
  panelName: string;
  /** The panel content to render */
  children: ReactNode;
  /** Optional callback when an error is caught */
  onError?: (error: Error, errorInfo: ErrorInfo) => void;
}

interface PanelErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

/**
 * Per-panel error boundary that isolates failures.
 * When one panel throws, only that panel shows a fallback UI
 * while the rest of the dashboard continues operating normally.
 */
export class PanelErrorBoundary extends Component<
  PanelErrorBoundaryProps,
  PanelErrorBoundaryState
> {
  constructor(props: PanelErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): PanelErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    this.props.onError?.(error, errorInfo);
  }

  handleRetry = (): void => {
    this.setState({ hasError: false, error: null });
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="panel-error" role="alert" aria-live="assertive">
          <div className="panel-error__icon" aria-hidden="true">
            !
          </div>
          <h3 className="panel-error__title">
            {this.props.panelName} unavailable
          </h3>
          <p className="panel-error__message">
            {this.state.error?.message || 'An unexpected error occurred.'}
          </p>
          <button
            className="panel-error__retry"
            onClick={this.handleRetry}
            aria-label={`Retry loading ${this.props.panelName}`}
          >
            Retry
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

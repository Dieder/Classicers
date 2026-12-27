import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    let readable = error.message;
    try {
      const parsed = JSON.parse(error.message) as { error?: string; path?: string };
      if (parsed.error) {
        readable = parsed.path ? `${parsed.error} (${parsed.path})` : parsed.error;
      }
    } catch {
      // Plain error message
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Tablehouse ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F4F2EC] p-6">
          <div className="max-w-md w-full bg-white border border-[#DCD7CC] rounded-xl p-8 text-center">
            <h1 className="font-display text-2xl font-semibold text-[#17201C] mb-3">
              Something went wrong
            </h1>
            <p className="text-sm text-[#4D5A54] mb-6 leading-relaxed">
              {this.state.message || 'An unexpected error interrupted this session.'}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.href = window.location.pathname;
              }}
              className="px-5 py-2.5 text-sm font-medium rounded-lg bg-[#0F4C35] text-white hover:bg-[#0B3A28] transition-colors whitespace-nowrap"
            >
              Return to Parlor
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

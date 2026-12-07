import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Unexpected application error',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="min-h-screen flex items-center justify-center p-6"
          style={{
            backgroundColor: 'var(--bg-canvas, #0B0D12)',
            color: 'var(--text-primary, #F1F5F9)',
          }}
        >
          <div
            className="max-w-md w-full p-6 flex flex-col gap-4 text-center"
            style={{
              backgroundColor: 'var(--bg-surface, #121620)',
              border: '1px solid var(--border-strong, rgba(255,255,255,0.16))',
              borderRadius: '12px',
            }}
          >
            <h2 className="text-lg font-bold">حدث خطأ غير متوقع / Unexpected Error</h2>
            <p className="text-xs break-words opacity-80" dir="ltr">
              {this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="py-2.5 px-4 text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: 'var(--accent, #EC4899)',
                color: 'var(--accent-contrast, #FFFFFF)',
                borderRadius: '8px',
              }}
            >
              إعادة تحميل الصفحة / Reload
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

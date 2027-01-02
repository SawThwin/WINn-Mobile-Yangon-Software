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
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Uncaught app error:', error, info);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 px-6 text-center">
        <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-7 shadow-sm">
          <img
            src="/assets/winn_logo_transparent.png"
            alt="WiNn Mobile Yangon"
            className="mx-auto h-14 w-14 object-contain"
          />
          <h1 className="mt-4 text-lg font-bold text-zinc-900">Something went wrong</h1>
          <p className="mt-2 break-words text-xs text-zinc-500">{this.state.message}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 inline-flex min-h-[42px] w-full items-center justify-center rounded-xl bg-orange-500 px-4 text-sm font-semibold text-white hover:bg-orange-600"
          >
            Reload App
          </button>
        </div>
      </div>
    );
  }
}

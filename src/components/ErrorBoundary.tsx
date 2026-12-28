import React from 'react';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error.message || 'একটি অপ্রত্যাশিত ত্রুটি ঘটেছে।' };
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.errorMessage;
      try {
        const parsed = JSON.parse(this.state.errorMessage) as {
          error?: string;
          operationType?: string;
          path?: string;
        };
        if (parsed.error) {
          friendly = `ডাটাবেজ অপারেশন (${parsed.operationType || 'অনুরোধ'} - ${parsed.path || 'রিসোর্স'}) ব্যর্থ হয়েছে: ${parsed.error}`;
        }
      } catch {
        // Keep raw message
      }

      return (
        <div className="min-h-screen bg-[#EAE5F7] text-[#1D1829] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-[#DDD5F0] rounded-2xl p-8 shadow-sm">
            <p className="text-xs font-mono text-[#7C3AED] mb-2">অ্যাপ্লিকেশন রিকভারি</p>
            <h1 className="text-2xl font-semibold tracking-tight text-[#1D1829] mb-3">
              সেশন লোড করতে সমস্যা হয়েছে
            </h1>
            <p className="text-sm text-[#574F6E] leading-relaxed mb-6 break-words">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 text-sm font-medium bg-[#7C3AED] text-white rounded-lg hover:bg-[#6D28D9] transition-colors whitespace-nowrap"
            >
              পুনরায় লোড করুন
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

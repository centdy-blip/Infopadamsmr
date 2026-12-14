import { Component } from "react";
import { AlertTriangle, RotateCw } from "lucide-react";

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: "" };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error instanceof Error ? error.message : String(error || ""),
    };
  }

  componentDidCatch(error, errorInfo) {
    console.error("Terjadi kesalahan antarmuka:", error, errorInfo);
  }

  handleReload = () => {
    this.setState({ hasError: false, errorMessage: "" });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[var(--pls-bg)] p-4 text-[var(--pls-text)]">
          <div className="w-full max-w-md rounded-2xl border border-[var(--pls-border)] bg-[var(--pls-surface)] p-6 text-center shadow-lg">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
              <AlertTriangle className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="mt-4 text-lg font-bold text-[var(--pls-text)]">
              Terjadi Gangguan Tampilan
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--pls-text-muted)]">
              Halaman mengalami kendala tak terduga saat memuat data. Silakan
              muat ulang untuk memulihkan tampilan.
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="mt-5 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#007A91] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#005B6E]"
            >
              <RotateCw className="h-4 w-4" aria-hidden="true" />
              <span>Muat Ulang Halaman</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

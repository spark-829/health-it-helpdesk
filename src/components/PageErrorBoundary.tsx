import { Component, type ReactNode } from "react";

/** Catches a page that fails to load (for example a lost connection while its code downloads). */
export default class PageErrorBoundary extends Component<{ children: ReactNode; resetKey: string }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidUpdate(prev: { resetKey: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.failed) this.setState({ failed: false });
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="card mx-auto my-6 max-w-md space-y-2 text-center">
        <h1 className="text-lg font-bold">This page could not load</h1>
        <p className="text-muted">Check your internet connection, then reload.</p>
        <button className="btn" onClick={() => window.location.reload()}>Reload</button>
      </div>
    );
  }
}

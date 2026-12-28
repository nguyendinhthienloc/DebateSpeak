import { Component, type ReactNode } from 'react';

/** The last resort: without it, one error while drawing leaves a blank page. */
export class CrashScreen extends Component<{ children: ReactNode }, { crashed: boolean }> {
  state = { crashed: false };

  static getDerivedStateFromError() {
    return { crashed: true };
  }

  render() {
    if (!this.state.crashed) return this.props.children;
    return <main className="shell-inner stack-20" role="alert">
      <h1>Something went wrong</h1>
      <p>This page stopped working. Reload it to continue. A debate goes on while you reload.</p>
      <button type="button" className="action action-primary short-action" onClick={() => window.location.reload()}>Reload</button>
    </main>;
  }
}

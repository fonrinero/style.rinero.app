'use client';

import { Component } from 'react';
export class PanelBoundary extends Component {
  state = {
    failed: false
  };
  static getDerivedStateFromError() {
    return {
      failed: true
    };
  }
  render() {
    return this.state.failed ? <section className="manage-note" role="alert"><h3>This section could not be displayed.</h3><p>Your workspace is still open. Choose another tab, or retry this section.</p><button className="button button-outline" onClick={() => this.setState({
        failed: false
      })}>Retry section</button></section> : this.props.children;
  }
}
export function PanelContent({
  render
}) {
  return render();
}

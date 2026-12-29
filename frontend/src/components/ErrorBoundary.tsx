import { Component, type ReactNode } from 'react';
import { useSettings } from '../lib/settings';
import { Button, EmptyState } from './ui';

function CrashMessage() {
  const { t } = useSettings();
  return (
    <div role="alert" className="wrap flex flex-1 flex-col justify-center">
      <EmptyState isPageTitle title={t.error.crash} body={t.error.crashBody}>
        <Button variant="primary" onClick={() => window.location.reload()}>{t.error.reload}</Button>
      </EmptyState>
    </div>
  );
}

export class ErrorBoundary extends Component<{ children: ReactNode }, { hasFailed: boolean }> {
  override state = { hasFailed: false };
  static getDerivedStateFromError() {
    return { hasFailed: true };
  }
  override render() {
    return this.state.hasFailed ? <CrashMessage /> : this.props.children;
  }
}

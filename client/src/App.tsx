import { Toaster } from "sonner";
import Router from "./Router";
import RouteEffects from "./components/layout/RouteEffects";
import { RouteErrorBoundary } from "./components/feedbacks/ErrorBoundary";
import { I18nProvider } from './i18n/i18n';
import { messages } from './i18n/messages';

const App = () => {
  return (
    <I18nProvider messages={messages}>
      <Toaster
        duration={4000}
        toastOptions={{
          classNames: {
            toast: 'rounded-(--radius-control) bg-(--paper) px-4 py-3 shadow-(--shadow-menu) type-body-sm text-(--ink)',
            title: 'type-body-sm text-(--ink)',
            description: 'type-meta leading-snug',
            error: 'text-(--danger)',
          },
        }}
      />
      <RouteErrorBoundary variant="page">
        <RouteEffects />
        <Router />
      </RouteErrorBoundary>
    </I18nProvider>
  );
};

export default App;

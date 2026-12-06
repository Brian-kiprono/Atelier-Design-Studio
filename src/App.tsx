import { useEffect } from 'react';
import { ErrorBoundary } from '@/src/components/feedback/ErrorBoundary';
import { WorkspaceDashboard } from '@/src/features/dashboard/WorkspaceDashboard';
import { DesignEditor } from '@/src/features/editor/DesignEditor';
import { PrototypePlayer } from '@/src/features/prototypes/PrototypePlayer';
import { useAppStore } from '@/src/stores/appStore';
import { useEditorStore } from '@/src/stores/editorStore';

export default function App() {
  const initialized = useAppStore((s) => s.initialized);
  const route = useAppStore((s) => s.route);
  const activeDocumentId = useAppStore((s) => s.activeDocumentId);
  const settings = useAppStore((s) => s.settings);
  const initializeApp = useAppStore((s) => s.initializeApp);
  const openProjectInEditor = useAppStore((s) => s.openProjectInEditor);
  const openPrototypePlayer = useAppStore((s) => s.openPrototypePlayer);
  const setRoute = useAppStore((s) => s.setRoute);
  const refreshProjects = useAppStore((s) => s.refreshProjects);

  const loadDocument = useEditorStore((s) => s.loadDocument);
  const unloadDocument = useEditorStore((s) => s.unloadDocument);
  const activeLoadedDocId = useEditorStore((s) => s.document?.id ?? null);

  useEffect(() => {
    void initializeApp().then(() => {
      // Restore project route on browser refresh if hash has #project=<id>
      const hash = window.location.hash;
      const match = hash.match(/project=([a-zA-Z0-9_-]+)/);
      if (match && match[1]) {
        openProjectInEditor(match[1]);
      }
    });
  }, [initializeApp, openProjectInEditor]);

  useEffect(() => {
    if (!initialized) return;
    if ((route === 'editor' || route === 'prototype') && activeDocumentId) {
      window.location.hash = `project=${activeDocumentId}`;
      if (activeLoadedDocId !== activeDocumentId) {
        void loadDocument(activeDocumentId, settings.defaultZoomBehavior).then((ok) => {
          if (!ok) {
            window.location.hash = '';
            setRoute('workspace');
          }
        });
      }
    } else if (route === 'workspace') {
      if (window.location.hash) {
        window.history.replaceState(null, '', window.location.pathname);
      }
    }
  }, [
    initialized,
    route,
    activeDocumentId,
    activeLoadedDocId,
    loadDocument,
    setRoute,
    settings.defaultZoomBehavior,
  ]);

  if (!initialized) {
    return (
      <div className="flex h-screen items-center justify-center bg-neutral-50 dark:bg-neutral-950 text-xs text-neutral-500">
        Initializing Atelier Workspace...
      </div>
    );
  }

  return (
    <ErrorBoundary
      onReset={() => {
        unloadDocument();
        setRoute('workspace');
      }}
    >
      {route === 'workspace' && <WorkspaceDashboard />}

      {route === 'editor' && (
        <DesignEditor
          onBackToWorkspace={() => {
            unloadDocument();
            setRoute('workspace');
            void refreshProjects();
          }}
          onLaunchPrototype={() => {
            if (activeDocumentId) openPrototypePlayer(activeDocumentId);
          }}
        />
      )}

      {route === 'prototype' && (
        <PrototypePlayer
          onExit={() => {
            if (activeDocumentId) openProjectInEditor(activeDocumentId);
            else setRoute('workspace');
          }}
        />
      )}
    </ErrorBoundary>
  );
}

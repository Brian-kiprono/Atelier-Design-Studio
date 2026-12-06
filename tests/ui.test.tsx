import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '@/src/App';
import { resetDbCacheForTests } from '@/src/services/storage/indexedDbStorage';
import { useAppStore } from '@/src/stores/appStore';

describe('Atelier UI Workflows', () => {
  beforeEach(() => {
    resetDbCacheForTests();
    window.location.hash = '';
    useAppStore.setState({
      initialized: false,
      route: 'workspace',
      activeDocumentId: null,
      projects: [],
      folders: [],
    });
  });

  it('renders empty state, creates a new project, and launches the design editor', async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Start your first design')).toBeInTheDocument();
    });

    const createBtn = screen.getByRole('button', { name: /New Project/i });
    fireEvent.click(createBtn);

    await waitFor(() => {
      expect(screen.getByRole('application', { name: 'Design Canvas' })).toBeInTheDocument();
    });

    // Return to workspace and verify project appears in Recent Projects
    const backBtn = screen.getByTitle('Back to Workspace');
    fireEvent.click(backBtn);

    await waitFor(() => {
      expect(screen.getByText('Untitled Design')).toBeInTheDocument();
    });
  });
});

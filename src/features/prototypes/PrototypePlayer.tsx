import React, { useMemo, useRef, useState } from 'react';
import { ArrowLeft, Maximize2, Minimize2, RotateCcw, X } from 'lucide-react';
import { NodeRenderer } from '@/src/editor/canvas/NodeRenderer';
import { getNodeWorldRect } from '@/src/editor/transforms/coordinates';
import { useEditorStore } from '@/src/stores/editorStore';
import type { FrameNode, PrototypeConnection } from '@/src/types/document';

export const PrototypePlayer: React.FC<{ onExit: () => void }> = ({ onExit }) => {
  const document = useEditorStore((s) => s.document);
  const playerRef = useRef<HTMLDivElement>(null);

  const activePage = useMemo(() => {
    if (!document) return null;
    return document.pages.find((p) => p.id === document.activePageId) ?? document.pages[0];
  }, [document]);

  const frames = useMemo(() => {
    if (!activePage) return [];
    return activePage.rootIds
      .map((id) => activePage.nodes[id])
      .filter((n): n is FrameNode => Boolean(n && n.type === 'frame'));
  }, [activePage]);

  const initialFrameId = useMemo(() => {
    if (!document || !activePage) return null;
    const configured = document.prototype.startFrameIdByPage[activePage.id];
    if (configured && activePage.nodes[configured]) return configured;
    return frames[0]?.id ?? null;
  }, [document, activePage, frames]);

  const [historyStack, setHistoryStack] = useState<string[]>(() =>
    initialFrameId ? [initialFrameId] : [],
  );
  const [overlayFrameId, setOverlayFrameId] = useState<string | null>(null);
  const [transitionClass, setTransitionClass] = useState<string>('opacity-100');
  const [fitToScreen, setFitToScreen] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  if (!document || !activePage) return null;

  const currentFrameId = historyStack[historyStack.length - 1] ?? initialFrameId;
  const currentFrame = currentFrameId
    ? (activePage.nodes[currentFrameId] as FrameNode | undefined)
    : undefined;
  const overlayFrame = overlayFrameId
    ? (activePage.nodes[overlayFrameId] as FrameNode | undefined)
    : undefined;

  const pageConnections = document.prototype.connections.filter(
    (c) => c.pageId === activePage.id,
  );

  // Determine which interactive hotspots belong to the current frame (or overlay)
  const isNodeInsideFrame = (nodeId: string, frameId: string): boolean => {
    if (nodeId === frameId) return true;
    let curr: import('@/src/types/document').SceneNode | undefined = activePage.nodes[nodeId];
    const seen = new Set<string>();
    while (curr && !seen.has(curr.id)) {
      seen.add(curr.id);
      if (curr.parentId === frameId) return true;
      curr = curr.parentId ? activePage.nodes[curr.parentId] : undefined;
    }
    return false;
  };

  const triggerConnection = (conn: PrototypeConnection) => {
    if (conn.isOverlay) {
      setOverlayFrameId(conn.targetFrameId);
      return;
    }
    setOverlayFrameId(null);

    if (conn.transition === 'dissolve') {
      setTransitionClass('opacity-0 transition-opacity duration-150');
      setTimeout(() => {
        setHistoryStack((prev) => [...prev, conn.targetFrameId]);
        setTransitionClass('opacity-100 transition-opacity duration-200');
      }, 90);
    } else if (conn.transition === 'slide-left') {
      setTransitionClass('-translate-x-6 opacity-0 transition-all duration-150');
      setTimeout(() => {
        setHistoryStack((prev) => [...prev, conn.targetFrameId]);
        setTransitionClass('translate-x-0 opacity-100 transition-all duration-200');
      }, 90);
    } else if (conn.transition === 'slide-right') {
      setTransitionClass('translate-x-6 opacity-0 transition-all duration-150');
      setTimeout(() => {
        setHistoryStack((prev) => [...prev, conn.targetFrameId]);
        setTransitionClass('translate-x-0 opacity-100 transition-all duration-200');
      }, 90);
    } else {
      setHistoryStack((prev) => [...prev, conn.targetFrameId]);
    }
  };

  const renderFrameView = (frame: FrameNode, isOverlay = false) => {
    const frameConns = pageConnections.filter((c) =>
      isNodeInsideFrame(c.sourceNodeId, frame.id),
    );

    return (
      <div
        className={`relative shadow-2xl overflow-hidden rounded-lg bg-white ${
          isOverlay ? 'ring-1 ring-black/15' : transitionClass
        }`}
        style={{
          width: fitToScreen ? 'auto' : `${frame.width}px`,
          height: fitToScreen ? 'min(80vh, 100%)' : `${frame.height}px`,
          aspectRatio: `${frame.width} / ${frame.height}`,
          maxWidth: '92vw',
          maxHeight: '82vh',
        }}
      >
        <svg
          viewBox={`${frame.x} ${frame.y} ${frame.width} ${frame.height}`}
          className="h-full w-full block"
        >
          <NodeRenderer
            nodeId={frame.id}
            nodes={activePage.nodes}
            tokens={document.tokens}
            editingTextId={null}
            zoom={1}
            selectedIds={[]}
            hoveredId={null}
          />
        </svg>

        {/* Interactive Click Hotspots */}
        {frameConns.map((conn) => {
          const world = getNodeWorldRect(conn.sourceNodeId, activePage.nodes);
          const leftPct = ((world.x - frame.x) / frame.width) * 100;
          const topPct = ((world.y - frame.y) / frame.height) * 100;
          const widthPct = (world.width / frame.width) * 100;
          const heightPct = (world.height / frame.height) * 100;
          return (
            <button
              key={conn.id}
              type="button"
              aria-label={`Navigate to ${activePage.nodes[conn.targetFrameId]?.name ?? 'Frame'}`}
              onClick={() => triggerConnection(conn)}
              style={{
                left: `${leftPct}%`,
                top: `${topPct}%`,
                width: `${widthPct}%`,
                height: `${heightPct}%`,
              }}
              className="absolute cursor-pointer bg-transparent hover:ring-2 hover:ring-blue-500/40 focus-visible:ring-2 focus-visible:ring-blue-500 transition-shadow rounded"
            />
          );
        })}
      </div>
    );
  };

  const toggleFullscreen = async () => {
    if (!playerRef.current) return;
    try {
      if (!globalThis.document.fullscreenElement) {
        await playerRef.current.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await globalThis.document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Ignore fullscreen denial in restricted iframe
    }
  };

  return (
    <div
      ref={playerRef}
      className="flex h-screen w-full flex-col bg-neutral-950 text-neutral-100 select-none"
    >
      {/* Top Prototype Player Controls */}
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-neutral-800 bg-neutral-900 px-4 text-xs">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 rounded-md border border-neutral-700 px-2.5 py-1.5 font-medium hover:bg-neutral-800"
          >
            <X className="h-3.5 w-3.5" />
            <span>Exit Preview</span>
          </button>
          <span className="font-display font-semibold truncate max-w-48">
            {document.name}
          </span>
          {currentFrame && (
            <span className="hidden sm:inline text-neutral-400">
              {currentFrame.name}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={historyStack.length <= 1}
            onClick={() => {
              setOverlayFrameId(null);
              setHistoryStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
            }}
            className="inline-flex items-center gap-1 rounded-md border border-neutral-700 px-2.5 py-1.5 hover:bg-neutral-800 disabled:opacity-35"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setOverlayFrameId(null);
              setHistoryStack(initialFrameId ? [initialFrameId] : []);
            }}
            className="inline-flex items-center gap-1 rounded-md border border-neutral-700 px-2.5 py-1.5 hover:bg-neutral-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Restart</span>
          </button>

          <button
            type="button"
            onClick={() => setFitToScreen((v) => !v)}
            className="rounded-md border border-neutral-700 px-2.5 py-1.5 hover:bg-neutral-800"
          >
            {fitToScreen ? 'Fit to Screen' : '100% Scale'}
          </button>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label="Toggle Fullscreen"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-neutral-700 hover:bg-neutral-800"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </header>

      {/* Interactive Stage */}
      <div className="relative flex flex-1 items-center justify-center overflow-auto p-6">
        {!currentFrame ? (
          <div className="text-center space-y-2 max-w-sm">
            <h2 className="font-display text-base font-semibold">No Frames to Preview</h2>
            <p className="text-xs text-neutral-400">
              Add at least one Frame on the active page and connect elements in Prototype mode to
              preview interactive flows.
            </p>
          </div>
        ) : (
          renderFrameView(currentFrame, false)
        )}

        {/* Overlay Frame Presentation */}
        {overlayFrame && (
          <div
            onClick={() => setOverlayFrameId(null)}
            className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-6"
          >
            <div onClick={(e) => e.stopPropagation()}>{renderFrameView(overlayFrame, true)}</div>
          </div>
        )}
      </div>
    </div>
  );
};

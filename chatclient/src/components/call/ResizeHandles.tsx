import type { UseResizableReturn } from '../../hooks/useResizable';

interface ResizeHandlesProps {
  resizeHandleProps: UseResizableReturn['resizeHandleProps'];
  disabled?: boolean;
}

export function ResizeHandles({ resizeHandleProps, disabled }: ResizeHandlesProps) {
  if (disabled) return null;

  const { onMouseDown, onTouchStart } = resizeHandleProps;

  const handleStyle = 'absolute bg-transparent hover:bg-blue-500/20 transition-colors z-10';
  const cornerSize = 'w-4 h-4';
  const edgeThickness = 'w-1.5 h-full';
  const edgeThicknessH = 'w-full h-1.5';

  return (
    <>
      {/* Edges */}
      <div
        className={`${handleStyle} ${edgeThicknessH} top-0 left-4 right-4 cursor-n-resize`}
        onMouseDown={onMouseDown('n')}
        onTouchStart={onTouchStart('n')}
      />
      <div
        className={`${handleStyle} ${edgeThicknessH} bottom-0 left-4 right-4 cursor-s-resize`}
        onMouseDown={onMouseDown('s')}
        onTouchStart={onTouchStart('s')}
      />
      <div
        className={`${handleStyle} ${edgeThickness} left-0 top-4 bottom-4 cursor-w-resize`}
        onMouseDown={onMouseDown('w')}
        onTouchStart={onTouchStart('w')}
      />
      <div
        className={`${handleStyle} ${edgeThickness} right-0 top-4 bottom-4 cursor-e-resize`}
        onMouseDown={onMouseDown('e')}
        onTouchStart={onTouchStart('e')}
      />

      {/* Corners */}
      <div
        className={`${handleStyle} ${cornerSize} top-0 left-0 cursor-nw-resize rounded-tl-xl`}
        onMouseDown={onMouseDown('nw')}
        onTouchStart={onTouchStart('nw')}
      />
      <div
        className={`${handleStyle} ${cornerSize} top-0 right-0 cursor-ne-resize rounded-tr-xl`}
        onMouseDown={onMouseDown('ne')}
        onTouchStart={onTouchStart('ne')}
      />
      <div
        className={`${handleStyle} ${cornerSize} bottom-0 left-0 cursor-sw-resize rounded-bl-xl`}
        onMouseDown={onMouseDown('sw')}
        onTouchStart={onTouchStart('sw')}
      />

      {/* Bottom-right corner with visible grip lines */}
      <div
        className={`${handleStyle} ${cornerSize} bottom-0 right-0 cursor-se-resize rounded-br-xl flex items-end justify-end p-0.5`}
        onMouseDown={onMouseDown('se')}
        onTouchStart={onTouchStart('se')}
      >
        <ResizeGrip />
      </div>
    </>
  );
}

// Windows-style resize grip with diagonal lines
function ResizeGrip() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      className="text-gray-500 opacity-60 hover:opacity-100 transition-opacity"
    >
      {/* Three diagonal lines */}
      <line x1="10" y1="2" x2="2" y2="10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="10" y1="6" x2="6" y2="10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="10" y1="10" x2="10" y2="10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

import { useState } from 'react';
import type { DesignVariant } from '../types';
import DesignPreview from './DesignPreview';
import { isPackaging } from './PackagingArtwork';
import PackagingPreview from './PackagingPreview';

export default function ProductPreview({ design, expanded = false }: { design: DesignVariant; expanded?: boolean }) {
  const [mode, setMode] = useState<'2d' | '3d'>('3d');
  const supported = isPackaging(design);

  return (
    <div className={'product-preview' + (expanded ? ' expanded' : '')}>
      {supported && (
        <div className="preview-modes" role="group" aria-label="效果预览方式">
          <button type="button" aria-pressed={mode === '3d'} onClick={() => setMode('3d')}>3D 包装</button>
          <button type="button" aria-pressed={mode === '2d'} onClick={() => setMode('2d')}>2D 效果图</button>
        </div>
      )}
      {supported && mode === '3d' ? (
        <PackagingPreview key={design.id} design={design} />
      ) : (
        <div className="flat-preview"><DesignPreview design={design} /></div>
      )}
    </div>
  );
}

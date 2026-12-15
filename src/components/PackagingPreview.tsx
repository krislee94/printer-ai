import { useLayoutEffect, useId, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, PointerEvent } from 'react';
import type { DesignVariant } from '../types';
import { PRODUCTS } from '../services/catalog';
import PackagingArtwork, { packagingColors } from './PackagingArtwork';

const DEFAULT_VIEW = { x: -17, y: -29, zoom: 1 };
const MIN_ZOOM = .7;
const MAX_ZOOM = 1.6;
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

function packageDimensions(design: DesignVariant) {
  const product = design.spec.product === 'bag' ? 'bag' : 'box';
  const defaults = PRODUCTS[product].defaultSize.match(/\d+/g)!.map(Number);
  const raw = design.spec.size?.normalize('NFKC').replace(/\s/g, '');
  const match = raw?.match(/^(\d+(?:\.\d+)?)[×xX*＊](\d+(?:\.\d+)?)(?:[×xX*＊](\d+(?:\.\d+)?))?(mm|cm|毫米|厘米)?$/i);
  const unit = /^(?:cm|厘米)$/i.test(match?.[4] ?? '') ? 10 : 1;
  const measure = (index: number) => {
    const mm = Number(match?.[index + 1]) * unit;
    return Number.isFinite(mm) && mm > 0 ? mm : defaults[index];
  };
  const dimensions = [measure(0), measure(1), measure(2)];
  const max = Math.max(...dimensions);
  // Keep thin edges renderable while preserving the proportions of ordinary formats.
  const [width, height, depth] = dimensions.map(mm => Math.max(3, mm / max * (product === 'bag' ? 178 : 218)));
  return { width, height, depth, dimensions, estimated: !match?.[3] || Number(match[3]) === 0 };
}

interface Drag {
  id: number;
  clientX: number;
  clientY: number;
  x: number;
  y: number;
}

function BagHandle() {
  return (
    <svg className="package-cord" viewBox="0 0 110 65" aria-hidden="true">
      <path d="M25 60 C14 22 37 6 55 6 S96 22 85 60" fill="none" stroke="#493321" strokeWidth="6" strokeLinecap="round" />
      <path d="M23 54 C17 24 36 7 55 7 S91 24 87 54" fill="none" stroke="#a38663" strokeWidth="1.4" opacity=".8" />
      <circle cx="25" cy="59" r="3.4" fill="#36271e" />
      <circle cx="85" cy="59" r="3.4" fill="#36271e" />
    </svg>
  );
}

export default function PackagingPreview({ design }: { design: DesignVariant }) {
  const descriptionId = useId();
  const viewport = useRef<HTMLDivElement>(null);
  const pointer = useRef<Drag | null>(null);
  const [view, setView] = useState(DEFAULT_VIEW);
  const [scale, setScale] = useState(1);
  const [dragging, setDragging] = useState(false);
  const box = design.spec.product === 'box';
  const colors = packagingColors(design);
  const { width, height, depth, dimensions, estimated } = packageDimensions(design);

  useLayoutEffect(() => {
    const node = viewport.current;
    if (!node) return;
    const resize = () => setScale(Math.min(node.clientWidth / 348, node.clientHeight / 246));
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const zoom = (delta: number) => setView(current => ({
    ...current,
    zoom: clamp(Math.round((current.zoom + delta) * 10) / 10, MIN_ZOOM, MAX_ZOOM),
  }));
  const rotate = (x: number, y: number) => setView(current => ({
    ...current,
    x: clamp(current.x + x, -85, 85),
    y: (current.y + y) % 360,
  }));

  const startDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || pointer.current) return;
    pointer.current = { id: event.pointerId, clientX: event.clientX, clientY: event.clientY, x: view.x, y: view.y };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  };
  const moveDrag = (event: PointerEvent<HTMLDivElement>) => {
    const start = pointer.current;
    if (!start || start.id !== event.pointerId) return;
    const x = clamp(start.x - (event.clientY - start.clientY) * .55, -85, 85);
    const y = (start.y + (event.clientX - start.clientX) * .65) % 360;
    setView(current => ({ ...current, x, y }));
  };
  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (pointer.current?.id !== event.pointerId) return;
    pointer.current = null;
    setDragging(false);
  };
  const keyboard = (event: KeyboardEvent<HTMLDivElement>) => {
    switch (event.key) {
      case 'ArrowUp': rotate(-12, 0); break;
      case 'ArrowDown': rotate(12, 0); break;
      case 'ArrowLeft': rotate(0, -12); break;
      case 'ArrowRight': rotate(0, 12); break;
      case '+':
      case '=': zoom(.1); break;
      case '-': zoom(-.1); break;
      case 'Home': setView(DEFAULT_VIEW); break;
      default: return;
    }
    event.preventDefault();
  };

  const style = {
    '--pack-width': width + 'px',
    '--pack-height': height + 'px',
    '--pack-depth': depth + 'px',
    '--pack-paper': colors.bg,
    '--pack-ink': colors.primary,
    '--pack-edge': colors.accent,
    '--pack-shadow': box ? '#624522' : '#4c301f',
    '--pack-shine': design.spec.finishes.includes('覆亮膜') ? .38 : .13,
    transform: 'scale(' + (scale * view.zoom) + ') rotateX(' + view.x + 'deg) rotateY(' + view.y + 'deg)',
  } as CSSProperties;

  return (
    <div className="package-view">
      <div
        ref={viewport}
        className={'package-stage' + (dragging ? ' dragging' : '')}
        tabIndex={0}
        role="group"
        aria-label={(box ? '包装盒' : '手提袋') + '立体模型'}
        aria-describedby={descriptionId}
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={endDrag}
        onKeyDown={keyboard}
      >
        <div className="package-ground" aria-hidden="true" />
        <div className={'package-model ' + (box ? 'box' : 'bag')} style={style} aria-hidden="true">
          <div className="package-face front">
            <div className="package-print"><PackagingArtwork design={design} />{!box && <BagHandle />}</div>
            {!box && <i className="package-inner" />}
          </div>
          <div className="package-face back">
            <div className="package-print"><PackagingArtwork design={design} secondary />{!box && <BagHandle />}</div>
            {!box && <i className="package-inner" />}
          </div>
          <div className="package-face right"><div className="package-print side" />{!box && <i className="package-inner" />}</div>
          <div className="package-face left"><div className="package-print side" />{!box && <i className="package-inner" />}</div>
          {box && <div className="package-face lid"><div className="package-print lid-print" /></div>}
          <div className="package-face base"><div className="package-print base-print" />{!box && <i className="package-inner" />}</div>
        </div>
      </div>
      <div className="package-controls">
        <span className="package-dimension">
          {dimensions.join(' × ')} mm{estimated && <small> · 部分尺寸按默认比例</small>}
        </span>
        <div className="package-tools" aria-label="模型视角">
          <button type="button" className="package-tool" aria-label="缩小" disabled={view.zoom <= MIN_ZOOM} onClick={() => zoom(-.1)}>−</button>
          <output className="package-zoom" aria-label="缩放比例">{Math.round(view.zoom * 100)}%</output>
          <button type="button" className="package-tool" aria-label="放大" disabled={view.zoom >= MAX_ZOOM} onClick={() => zoom(.1)}>+</button>
          <button type="button" className="package-tool reset-view" onClick={() => setView(DEFAULT_VIEW)}>复位</button>
        </div>
      </div>
      <p className="package-help" id={descriptionId}>拖动旋转。键盘可用方向键旋转、加减键缩放、Home 复位。</p>
    </div>
  );
}

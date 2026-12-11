import { imageBounds } from '../js/scene.js';
import { layoutText, TEXT_DEFAULTS } from '../js/text.js';
import { DRAWING_TOOLS, bounds, handles, contains } from "../js/objects.js";
import { renderOperations, resolveOperations } from "../js/mosaic.js";
import { buildOutputName, exportImage, scaledDimensions } from "../js/export.js";
import { MosaicEditor } from "../js/editor.js";

const result = document.getElementById("result");
const assertions = [];
const assert = (condition, description) => {
  if (!condition) throw new Error(description);
  assertions.push(`PASS: ${description}`);
};

try {
  const canvas = document.createElement("canvas");
  canvas.width = 120;
  canvas.height = 80;
  const context = canvas.getContext("2d");
  const gradient = context.createLinearGradient(0, 0, 120, 80);
  gradient.addColorStop(0, "#ff0000");
  gradient.addColorStop(1, "#0000ff");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 120, 80);
  const beforeOutside = [...context.getImageData(2, 2, 1, 1).data];
  const beforeInside = [...context.getImageData(50, 30, 1, 1).data];

  renderOperations(context, canvas, [{
    type: "rectangleMosaic",
    x: 30,
    y: 15,
    width: 55,
    height: 38,
    blockSize: 12,
  }], { scale: 1, offsetX: 0, offsetY: 0 });

  const afterOutside = [...context.getImageData(2, 2, 1, 1).data];
  const afterInside = [...context.getImageData(50, 30, 1, 1).data];
  assert(beforeOutside.every((value, index) => value === afterOutside[index]), "矩形の外側を変更しない");
  assert(beforeInside.some((value, index) => value !== afterInside[index]), "矩形の内側をモザイク化する");

  const brushOutside = [...context.getImageData(105, 70, 1, 1).data];
  renderOperations(context, canvas, [{
    type: "brushMosaic",
    points: [{ x: 15, y: 65 }, { x: 45, y: 62 }, { x: 75, y: 68 }],
    brushSize: 14,
    blockSize: 9,
  }], { scale: 1, offsetX: 0, offsetY: 0 });
  const brushOutsideAfter = [...context.getImageData(105, 70, 1, 1).data];
  assert(brushOutside.every((value, index) => value === brushOutsideAfter[index]), "ブラシ範囲の外側を変更しない");

  const annotationCanvas = document.createElement("canvas");
  annotationCanvas.width = 120;
  annotationCanvas.height = 80;
  const annotationContext = annotationCanvas.getContext("2d");
  annotationContext.fillStyle = "#ffffff";
  annotationContext.fillRect(0, 0, 120, 80);
  renderOperations(annotationContext, annotationCanvas, [
    { type: "arrowAnnotation", x1: 10, y1: 40, x2: 110, y2: 40, color: "#2563eb", strokeWidth: 6 },
    { type: "ellipseAnnotation", x: 20, y: 10, width: 80, height: 50, color: "#e53935", strokeWidth: 4 },
    { type: "rectangleMosaic", x: 0, y: 0, width: 120, height: 80, blockSize: 12 },
  ], { scale: 1, offsetX: 0, offsetY: 0, imageWidth: 120, imageHeight: 80 });
  const arrowPixel = annotationContext.getImageData(60, 40, 1, 1).data;
  const ellipsePixel = annotationContext.getImageData(60, 10, 1, 1).data;
  assert(arrowPixel[2] > arrowPixel[0], "矢印をモザイクより上に描画する");
  assert(ellipsePixel[0] > ellipsePixel[1], "丸囲みを輪郭線として描画する");

  const arrowMoves = [];
  const arrowLines = [];
  const arrowShapeContext = {
    save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, stroke() {}, closePath() {}, fill() {},
    moveTo(x, y) { arrowMoves.push({ x, y }); },
    lineTo(x, y) { arrowLines.push({ x, y }); },
    set strokeStyle(value) {}, set fillStyle(value) {}, set lineWidth(value) {}, set lineCap(value) {}, set lineJoin(value) {},
  };
  renderOperations(arrowShapeContext, { width: 120, height: 80 }, [
    { type: "arrowAnnotation", x1: 0, y1: 40, x2: 100, y2: 40, color: "#e53935", strokeWidth: 8 },
  ], { scale: 1, offsetX: 0, offsetY: 0, imageWidth: 120, imageHeight: 80 });
  assert(Math.abs(arrowLines[0].x - 68) < 0.01 && arrowLines[0].y === 40, "矢印の軸を矢尻の付け根で終了する");
  assert(arrowMoves[1].x === 100 && arrowLines[1].x === arrowLines[2].x, "終点を頂点とする対称な矢尻を描画する");
  assert(buildOutputName("photo.jpeg", "image/jpeg") === "photo_mosaic.jpg", "JPEGの出力名を生成する");
  assert(buildOutputName("photo.png", "image/png") === "photo_mosaic.png", "PNGの出力名を生成する");
  assert(buildOutputName("photo.webp", "image/webp") === "photo_mosaic.webp", "WebPの出力名を生成する");

  const editorHost = document.createElement("div");
  editorHost.style.cssText = "width:400px;height:250px";
  const editorCanvas = document.createElement("canvas");
  editorCanvas.style.cssText = "width:100%;height:100%";
  editorHost.append(editorCanvas);
  document.body.append(editorHost);
  const editor = new MosaicEditor(editorCanvas);
  editor.resize();
  const source = document.createElement("canvas");
  source.width = 200;
  source.height = 100;
  const sourceContext = source.getContext("2d");
  sourceContext.fillStyle = "#f5f5f5";
  sourceContext.fillRect(0, 0, 100, source.height);
  sourceContext.fillStyle = "#172033";
  sourceContext.fillRect(100, 0, 100, source.height);
  editor.setImage(source);
  editor.setTool("brush");
  const editorRect = editorCanvas.getBoundingClientRect();
  const hoverClientX = editorRect.left + editor.state.offsetX + 50 * editor.displayScale;
  const hoverClientY = editorRect.top + editor.state.offsetY + 40 * editor.displayScale;
  editorCanvas.dispatchEvent(new PointerEvent("pointermove", { pointerType: "mouse", clientX: hoverClientX, clientY: hoverClientY }));
  assert(Math.abs(editor.hoverPointer.x - 50) < 0.01 && Math.abs(editor.hoverPointer.y - 40) < 0.01, "マウス位置を元画像座標で保持する");
  assert(editorCanvas.classList.contains("has-brush-cursor"), "画像上ではカスタムブラシカーソルを有効にする");

  editor.setBrushSize(120);
  let cursorArc = null;
  const lineWidths = [];
  const overlayContext = {
    save() {}, beginPath() {},
    arc(...args) { cursorArc = args; },
    stroke() {}, restore() {},
    set strokeStyle(value) {},
    set lineWidth(value) { lineWidths.push(value); },
  };
  editor.renderOverlay(overlayContext, { scale: 3, offsetX: 10, offsetY: 20 }, 2);
  assert(cursorArc[2] === 180, "ブラシサイズと表示倍率から円の半径を算出する");
  assert(lineWidths.length === 2 && lineWidths[0] === 6 && lineWidths[1] === 3, "明暗二重アウトラインをHiDPI倍率で描画する");

  editor.panStart = { x: 0, y: 0, offsetX: 0, offsetY: 0 };
  editor.updateHoverPointer(new PointerEvent("pointermove", { pointerType: "mouse", clientX: hoverClientX, clientY: hoverClientY }));
  assert(editor.hoverPointer === null, "パン中はブラシカーソルを表示しない");
  editor.panStart = null;
  editor.pinch = { distance: 1 };
  editor.updateHoverPointer(new PointerEvent("pointermove", { pointerType: "pen", clientX: hoverClientX, clientY: hoverClientY }));
  assert(editor.hoverPointer === null, "ピンチズーム中はブラシカーソルを表示しない");
  editor.pinch = null;
  editorCanvas.dispatchEvent(new PointerEvent("pointermove", { pointerType: "touch", clientX: hoverClientX, clientY: hoverClientY }));
  assert(editor.hoverPointer === null, "タッチ操作ではブラシカーソルを表示しない");
  editorCanvas.dispatchEvent(new PointerEvent("pointermove", { pointerType: "mouse", clientX: editorRect.left, clientY: editorRect.top }));
  assert(editor.hoverPointer === null, "画像領域外ではブラシカーソルを表示しない");

  // Deliberate subpixel noise reproduces the CI brush export integer-boundary regression.
  const clientPoint = (x, y) => ({
    clientX: editorRect.left + editor.state.offsetX + x * editor.displayScale + 1e-10,
    clientY: editorRect.top + editor.state.offsetY + y * editor.displayScale - 1e-10,
  });
  editor.canvas.setPointerCapture = () => {};
  editor.setTool("arrow");
  editor.setAnnotationColor("#16a34a");
  editor.setAnnotationStrokeWidth("12");
  editor.onPointerDown({ pointerId: 7, button: 0, pointerType: "mouse", ...clientPoint(20, 20) });
  editor.onPointerMove({ pointerId: 7, pointerType: "mouse", ...clientPoint(160, 70) });
  editor.onPointerUp({ pointerId: 7, pointerType: "mouse", ...clientPoint(160, 70) });
  const arrowOperation = editor.state.operations.at(-1);
  assert(arrowOperation.type === "arrowAnnotation" && arrowOperation.color === "#16a34a" && arrowOperation.strokeWidth === 12, "矢印を色・線幅付きで履歴へ確定する");

  editor.setTool("ellipse");
  editor.onPointerDown({ pointerId: 8, button: 0, altKey: true, pointerType: "mouse", ...clientPoint(30, 15) });
  editor.onPointerMove({ pointerId: 8, pointerType: "mouse", ...clientPoint(140, 75) });
  editor.onPointerUp({ pointerId: 8, pointerType: "mouse", ...clientPoint(140, 75) });
  const ellipseOperation = editor.state.operations.at(-1);
  assert(ellipseOperation.type === "ellipseAnnotation" && Math.abs(ellipseOperation.width - 110) < 0.01 && Math.abs(ellipseOperation.height - 60) < 0.01, "ドラッグ範囲を楕円注釈として確定する");
  editor.undo();
  assert(editor.state.redoStack.at(-1).type === "ellipseAnnotation", "丸囲みをUndoできる");
  editor.redo();
  assert(editor.state.operations.at(-1).type === "ellipseAnnotation", "丸囲みをRedoできる");

  editor.state.operations = [
    { type: "rectangleMosaic", x: 1, y: 2, width: 30, height: 20, blockSize: 20 },
    { type: "brushMosaic", points: [{ x: 10, y: 10 }], brushSize: 55, blockSize: 20 },
  ];
  editor.state.redoStack = [
    { type: "brushMosaic", points: [{ x: 20, y: 20 }], brushSize: 65, blockSize: 20 },
  ];
  editor.activeDraft = { type: "brushMosaic", points: [{ x: 30, y: 30 }], brushSize: 75, blockSize: 20 };
  let renderRequests = 0;
  editor.requestRender = () => { renderRequests += 1; };
  editor.setMosaicSize("40");
  assert(editor.state.mosaicSize === 40, "新しいモザイク強度を状態へ設定する");
  assert(editor.state.operations.every((operation) => operation.blockSize === 40), "確定済みの矩形・ブラシへ最新強度を反映する");
  assert(editor.state.redoStack.every((operation) => operation.blockSize === 40), "Redo待ちのモザイクへ最新強度を反映する");
  assert(editor.activeDraft.blockSize === 40, "描画中のブラシへ最新強度を反映する");
  assert(editor.state.operations[1].brushSize === 55 && editor.state.redoStack[0].brushSize === 65 && editor.activeDraft.brushSize === 75, "既存ブラシのサイズを変更しない");
  assert(renderRequests === 1, "強度変更後に再描画を要求する");
  editor.activeDraft = null;
  editor.redo();
  assert(editor.state.operations.at(-1).blockSize === 40, "Redo後も最新のモザイク強度を維持する");

  editor.state.operations = [
    { type: "arrowAnnotation", x1: 1, y1: 2, x2: 30, y2: 20, color: "#e53935", strokeWidth: 8 },
    { type: "ellipseAnnotation", x: 5, y: 6, width: 40, height: 25, color: "#2563eb", strokeWidth: 8 },
    { type: "rectangleMosaic", x: 1, y: 2, width: 30, height: 20, blockSize: 40 },
  ];
  editor.state.redoStack = [
    { type: "arrowAnnotation", x1: 3, y1: 4, x2: 20, y2: 30, color: "#16a34a", strokeWidth: 8 },
  ];
  editor.activeDraft = { type: "ellipseDraft", start: { x: 1, y: 1 }, end: { x: 20, y: 15 }, color: "#f4b400", strokeWidth: 8 };
  renderRequests = 0;
  editor.setAnnotationStrokeWidth("20");
  assert(editor.state.annotationStrokeWidth === 20, "新しい注釈線幅を状態へ設定する");
  assert(editor.state.operations.slice(0, 2).every((operation) => operation.strokeWidth === 20), "既存の矢印・丸囲みへ最新線幅を反映する");
  assert(editor.state.redoStack.every((operation) => operation.strokeWidth === 20), "Redo待ちの注釈へ最新線幅を反映する");
  assert(editor.activeDraft.strokeWidth === 20, "編集中の注釈へ最新線幅を反映する");
  assert(editor.state.operations[0].color === "#e53935" && editor.state.operations[1].color === "#2563eb" && editor.activeDraft.color === "#f4b400", "注釈色は変更しない");
  assert(editor.state.operations[2].blockSize === 40, "モザイク強度は変更しない");
  assert(renderRequests === 1, "線幅変更後に再描画を要求する");
  editor.activeDraft = null;
  editor.redo();
  assert(editor.state.operations.at(-1).strokeWidth === 20, "Redo後も最新の注釈線幅を維持する");

  const near = (a, b) => Math.abs(a - b) < 0.001;
  const equivalent = (a, b) => typeof a === "number" ? near(a, b)
    : a && typeof a === "object" ? Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => equivalent(a[k], b[k])) : a === b;
  const drag = (start, end, pointerType = "mouse", cancel = false) => {
    editor.onPointerDown({ pointerId: 20, button: 0, pointerType, ...clientPoint(start.x, start.y) });
    editor.onPointerMove({ pointerId: 20, pointerType, ...clientPoint(end.x, end.y) });
    editor.onPointerUp({ pointerId: 20, pointerType, ...clientPoint(end.x, end.y) }, cancel);
  };
  const pixelsFor = history => {
    const c = document.createElement("canvas"); c.width = source.width; c.height = source.height;
    const ctx = c.getContext("2d"); ctx.drawImage(source, 0, 0);
    renderOperations(ctx, c, history, { scale: 1, offsetX: 0, offsetY: 0, imageWidth: source.width, imageHeight: source.height });
    return ctx.getImageData(0, 0, c.width, c.height).data;
  };
  const checkExport = async (expected, description, expectedWidth = source.width, expectedHeight = source.height) => {
    let blob;
    const createURL = URL.createObjectURL, click = HTMLAnchorElement.prototype.click;
    try {
      URL.createObjectURL = value => { blob = value; return createURL.call(URL, value); };
      HTMLAnchorElement.prototype.click = () => {};
      await exportImage(editor.state, "test.png", "image/png");
    } finally { URL.createObjectURL = createURL; HTMLAnchorElement.prototype.click = click; }
    const bitmap = await createImageBitmap(blob);
    assert(bitmap.width === expectedWidth && bitmap.height === expectedHeight, `${description}: 保存寸法`);
    const c = document.createElement("canvas"); c.width = bitmap.width; c.height = bitmap.height;
    c.getContext("2d").drawImage(bitmap, 0, 0); bitmap.close();
    const actual = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    assert(expected.every((v, i) => actual[i] === v), description);
  };
  // Independent fixtures make missing or incorrect geometry adapters fail.
  const fixtures = {
    rectangle: { type: "rectangleMosaic", x: 25, y: 15, width: 60, height: 40, blockSize: 20 },
    ellipseMosaic: { type: "ellipseMosaic", x: 25, y: 15, width: 60, height: 40, blockSize: 20 },
    brush: { type: "brushMosaic", points: [{ x: 25, y: 15 }, { x: 85, y: 55 }], brushSize: 16, blockSize: 20 },
    rectangleAnnotation: { type: "rectangleAnnotation", x: 25, y: 15, width: 60, height: 40, color: "#e53935", strokeWidth: 8 },
    ellipse: { type: "ellipseAnnotation", x: 25, y: 15, width: 60, height: 40, color: "#e53935", strokeWidth: 8 },
    textBox: { type: "textBoxAnnotation", x: 25, y: 15, width: 60, height: 40, text: 'テキスト', fontMode: 'auto', fontSize: 32, bold: false, textColor: '#192439', align: 'left', verticalAlign: 'top', background: '#ffffff', borderColor: '#192439', opacity: 1, borderWidth: 2 },
    text: { type: "textAnnotation", x: 25, y: 15, width: 60, height: 40, text: 'テキスト', fontMode: 'auto', fontSize: 32, bold: false, textColor: '#192439', align: 'left', verticalAlign: 'top', background: '#ffffff', borderColor: '#192439', opacity: 1, borderWidth: 2 },
    speech: { type: "speechAnnotation", x: 25, y: 15, width: 60, height: 40, text: 'テキスト', fontMode: 'auto', fontSize: 32, bold: false, textColor: '#192439', align: 'left', verticalAlign: 'top', background: '#ffffff', borderColor: '#192439', opacity: 1, borderWidth: 2, tailX: 45, tailY: 60 },
    arrow: { type: "arrowAnnotation", x1: 25, y1: 15, x2: 85, y2: 55, color: "#e53935", strokeWidth: 8 },
  };
  assert(Object.keys(DRAWING_TOOLS).every(tool => fixtures[tool]), "全描画ツールに独立した回帰テストが存在する");
  for (const pointerType of ["mouse", "touch"]) for (const [tool, descriptor] of Object.entries(DRAWING_TOOLS)) {
    editor.setImage(source); editor.setMosaicSize(20); editor.setBrushSize(16);
    editor.setAnnotationColor("#e53935"); editor.setAnnotationStrokeWidth(8);
    editor.setTool(tool);
    drag({ x: 25, y: 15 }, { x: 85, y: 55 }, pointerType);
    const original = resolveOperations(editor.state.operations)[0];
    const expectedOriginal = fixtures[tool];
    assert(original.type === descriptor.type && equivalent(original, expectedOriginal), `${tool}/${pointerType}: 作成座標と設定`);
    assert(editor.selectedIndex === 0, `${tool}/${pointerType}: 描画直後は選択状態`);
    drag({ x: 55, y: 35 }, { x: 95, y: 45 }, pointerType);
    assert(editor.selectedIndex === 0 && editor.state.tool === tool, `${tool}/${pointerType}: 同じツールのまま直接ドラッグで移動`);
    const moved = tool === "brush" ? { ...expectedOriginal, points: expectedOriginal.points.map(p => ({ x: p.x + 40, y: p.y + 10 })) }
      : tool === "arrow" ? { ...expectedOriginal, x1: 65, y1: 25, x2: 125, y2: 65 }
      : { ...expectedOriginal, x: 65, y: 25 };
    const actual = resolveOperations(editor.state.operations)[0];
    assert(equivalent(actual, moved), `${tool}/${pointerType}: 全座標と設定を保持`);
    assert(near(bounds(actual).x, bounds(moved).x) && near(bounds(actual).y, bounds(moved).y), `${tool}/${pointerType}: 移動座標`);
    if (tool === "brush") assert(actual.points.every((p, i) => near(p.x, moved.points[i].x) && near(p.y, moved.points[i].y)), "ブラシ全軌跡を移動");
    if (tool === "arrow") assert(near(actual.x2, moved.x2) && near(actual.y2, moved.y2), "矢印両端点を移動");
    assert(actual.color === original.color && actual.strokeWidth === original.strokeWidth, "編集で色・線幅を保持");
    editor.undo(); assert(JSON.stringify(resolveOperations(editor.state.operations)[0]) === JSON.stringify(original), `${tool}: 移動Undo`);
    editor.redo(); assert(JSON.stringify(resolveOperations(editor.state.operations)[0]) === JSON.stringify(actual), `${tool}: 移動Redo`);
    await checkExport(pixelsFor(editor.state.operations), `${tool}/${pointerType}: 履歴と保存PNGの全画素一致`);
    await checkExport(pixelsFor([moved]), `${tool}/${pointerType}: 保存PNGへ移動を反映し選択枠を除外`);
    const movedPixels = pixelsFor([moved]);
    assert(pixelsFor([original]).some((v, i) => v !== movedPixels[i]), `${tool}: 移動前後で保存画素が変わる`);
    // Select without creating a history entry, then manipulate the selected handle.
    drag({ x: 95, y: 45 }, { x: 95, y: 45 }, pointerType);
    for (const handle of handles(actual)) {
      const before = resolveOperations(editor.state.operations)[0];
      const currentHandle = handles(before).find(h => h.id === handle.id);
      const end = { x: currentHandle.x + 15, y: currentHandle.y + 8 };
      drag(currentHandle, end, pointerType);
      const resized = resolveOperations(editor.state.operations)[0];
      const expected = handle.id === "resize" ? { ...before, width: before.width + 15, height: before.height + 8 }
        : handle.id === "tail" ? { ...before, tailX: end.x - before.x, tailY: end.y - before.y }
        : { ...before, [handle.id === "start" ? "x1" : "x2"]: end.x, [handle.id === "start" ? "y1" : "y2"]: end.y };
      assert(Object.keys(expected).every(k => typeof expected[k] !== "number" || near(expected[k], resized[k])), `${tool}/${pointerType}: サイズ・端点変更座標`);
      editor.undo(); assert(JSON.stringify(resolveOperations(editor.state.operations)[0]) === JSON.stringify(before), `${tool}: サイズUndo`);
      editor.redo(); assert(JSON.stringify(resolveOperations(editor.state.operations)[0]) === JSON.stringify(resized), `${tool}: サイズRedo`);
      await checkExport(pixelsFor([expected]), `${tool}: 保存PNGへサイズ変更を反映`);
      drag({ x: 95, y: 45 }, { x: 95, y: 45 }, pointerType);
    }
    const length = editor.state.operations.length;
    drag({ x: 95, y: 45 }, { x: 100, y: 50 }, pointerType, true);
    assert(editor.state.operations.length === length && editor.activeDraft === null, "pointercancelで編集を破棄");
  }
  for (const type of ['textBoxAnnotation', 'speechAnnotation', 'textAnnotation']) {
    editor.setImage(source);
    editor.commit({ ...TEXT_DEFAULTS, type, x: 5, y: 5, width: 60, height: 40, ...(type === 'speechAnnotation' ? { tailX: 45, tailY: 60 } : {}) });
    const text = '日本語 ABC 👨‍👩‍👧‍👦 é ' .repeat(50) + '\n\n明示改行\n末尾';
    editor.setTextStyle({ text, bold: true, textColor: '#2563eb', background: '#f4b400', borderColor: '#16a34a', align: 'center', opacity: .65 });
    const styled = editor.selectedText();
    const layout = layoutText(styled);
    assert(layout.lines.join('') === text.replaceAll('\n', ''), `${type}: 大量の文字・絵文字・改行で全文を保持`);
    assert(layout.lines.length * layout.lineHeight <= styled.height - layout.padding * 2, `${type}: 自動で全文の高さが収まる`);
    const narrow = layoutText({ ...styled, width: 1, height: 1 });
    assert(narrow.size > 0 && narrow.lines.length * narrow.lineHeight <= 1 - narrow.padding * 2, `${type}: 極小枠でも切り捨てない`);
    const measurement = document.createElement('canvas').getContext('2d');
    measurement.font = `700 ${narrow.size}px sans-serif`;
    assert(narrow.lines.every(line => measurement.measureText(line).width <= .75), `${type}: 極小枠でも横方向に収まる`);
    editor.undo(); assert(editor.selectedText() == null, `${type}: スタイルUndoで選択解除`);
    assert(resolveOperations(editor.state.operations)[0].text === 'テキスト', `${type}: 編集内容Undo`);
    editor.redo(); editor.selectedIndex = 0;
    await checkExport(pixelsFor([styled]), `${type}: 文字・色・太字・揃え・透明度を保存へ厳密反映`);
    editor.setTextStyle({ fontMode: 'manual', fontSize: 19 });
    assert(layoutText(editor.selectedText()).size === 19, `${type}: 手動サイズを保持`);
    editor.setTextStyle({ text: '短文', fontMode: 'auto' });
    assert(layoutText(editor.selectedText()).size > layout.size, `${type}: 文字削除で自動拡大`);
    editor.deleteText(); assert(!resolveOperations(editor.state.operations)[0], `${type}: 個別削除`);
    editor.undo(); assert(resolveOperations(editor.state.operations)[0].text === '短文', `${type}: 削除Undo`);
    editor.redo(); assert(!resolveOperations(editor.state.operations)[0], `${type}: 削除Redo`);
  }
  for (const pointerType of ['mouse', 'touch']) {
    editor.setImage(source); editor.commit({ ...fixtures.speech });
    for (const tip of [{ x: 70, y: 5 }, { x: 140, y: 35 }, { x: 70, y: 95 }, { x: 5, y: 35 }]) {
      const before = editor.selectedText();
      drag(handles(before).find(handle => handle.id === 'tail'), tip, pointerType);
      const expected = { ...fixtures.speech, tailX: tip.x - 25, tailY: tip.y - 15 };
      assert(equivalent(editor.selectedText(), expected), `speech/${pointerType}: しっぽの上下左右の先端座標`);
      assert(contains(editor.selectedText(), tip, 0), `speech/${pointerType}: しっぽも選択可能`);
      await checkExport(pixelsFor([expected]), `speech/${pointerType}: しっぽの方向を保存へ反映`);
      editor.undo(); editor.redo(); editor.selectedIndex = 0;
    }
  }
  for (const tool of ['textBox', 'speech']) {
    editor.setImage(source); editor.commit({ ...fixtures[tool] }); editor.state.zoom = 2;
    drag({ x: 55, y: 35 }, { x: 65, y: 40 });
    await checkExport(pixelsFor([{ ...fixtures[tool], x: 35, y: 20 }]), `${tool}: ズーム中の直接移動と保存PNG`);
  }
  editor.setImage(source);
  editor.commit({ ...fixtures.textBox, width: 2, height: 2 });
  assert(editor.selectedText().width >= 32 && editor.selectedText().height >= 24, '自動モードの極小枠を拡張して文字の可読性を優先');
  editor.setTextStyle({ text: '日本語の説明 ABC\n改行と折り返し', fontMode: 'manual', fontSize: 19 });
  const manual = editor.selectedText(), manualLayout = layoutText(manual);
  assert(manual.fontSize === 19 && manual.height > 24 && manual.width <= 200 && manual.height <= 100, '手動サイズは保持して枠を画像内で拡張');
  assert(manualLayout.lines.length * manualLayout.lineHeight <= manual.height - manualLayout.padding * 2, '手動サイズの通常の説明文も枠内に収める');
  // Paint expected alignment positions independently of the production renderer.
  const alignedPixels = object => {
    const c = document.createElement('canvas'); c.width = 200; c.height = 100;
    const ctx = c.getContext('2d'); ctx.drawImage(source, 0, 0);
    const { x, y, width: w, height: h } = object;
    if (object.type !== 'textAnnotation') {
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h);
    if (object.type === 'speechAnnotation') {
      ctx.lineTo(x + w * .65, y + h); ctx.lineTo(x + object.tailX, y + object.tailY); ctx.lineTo(x + w * .35, y + h);
    }
    ctx.lineTo(x, y + h); ctx.closePath(); ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.strokeStyle = '#192439'; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke();
    }
    // Wrapping/font fitting is separately covered; independently derive all placement coordinates here.
    const wrapped = layoutText(object);
    ctx.font = `400 ${wrapped.size.toFixed(15)}px sans-serif`; ctx.fillStyle = '#192439'; ctx.textBaseline = 'alphabetic';
    const metrics = wrapped.lines.map(line => ctx.measureText(line));
    const ascent = metrics.reduce((max, m) => Math.max(max, m.actualBoundingBoxAscent), wrapped.size * .9);
    const descent = metrics.reduce((max, m) => Math.max(max, m.actualBoundingBoxDescent), wrapped.size * .3);
    const row = Math.max(wrapped.size * 1.5, ascent + descent);
    const spare = Math.max(0, h - 20 - wrapped.lines.length * row);
    const shift = { top: 0, middle: spare / 2, bottom: spare }[object.verticalAlign];
    wrapped.lines.forEach((line, index) => {
      const m = metrics[index], left = Math.min(0, -m.actualBoundingBoxLeft);
      const inkWidth = Math.max(m.width, m.actualBoundingBoxRight) - left;
      const start = { left: x + 10, center: x + (w - inkWidth) / 2, right: x + w - 10 - inkWidth }[object.align];
      ctx.fillText(line, start - left, y + 10 + shift + ascent + index * row);
    });
    return ctx.getImageData(0, 0, 200, 100).data;
  };
  for (const type of ['textBoxAnnotation', 'speechAnnotation', 'textAnnotation']) for (const fontMode of ['manual', 'auto']) {
    for (const align of ['left', 'center', 'right']) for (const verticalAlign of ['top', 'middle', 'bottom']) {
      editor.setImage(source);
      const base = { ...TEXT_DEFAULTS, type, x: 10, y: 10, width: 100, height: 80,
        text: 'WWWWWWWWWWW\nC', fontMode, fontSize: 12, ...(type === 'speechAnnotation' ? { tailX: 75, tailY: 88 } : {}) };
      editor.commit(base); editor.setTextStyle({ align, verticalAlign });
      const label = `${type}/${fontMode}/${align}/${verticalAlign}`;
      const object = editor.selectedText();
      assert(object.align === align && object.verticalAlign === verticalAlign, `${label}: 揃えを個別履歴へ保持`);
      assert(layoutText(object).lines.join('') === 'WWWWWWWWWWWC', `${label}: 改行・折り返しで全文を保持`);
      await checkExport(alignedPixels(object), `${label}: 独立した水平・垂直位置の期待画素と保存PNGが厳密一致`);
      editor.undo();
      assert(resolveOperations(editor.state.operations)[0].verticalAlign === 'top', `${label}: 揃えUndo`);
      editor.redo(); editor.selectedIndex = 0;
      assert(editor.selectedText().verticalAlign === verticalAlign, `${label}: 揃えRedo`);
      drag({ x: 110, y: 90 }, { x: 120, y: 95 });
      assert(editor.selectedText().align === align && editor.selectedText().verticalAlign === verticalAlign, `${label}: サイズ変更で揃えを維持`);
      await checkExport(alignedPixels(editor.selectedText()), `${label}: サイズ変更後の揃え保存`);
    }
  }
  editor.setImage(source);
  editor.commit({ ...fixtures.textBox, align: 'right', verticalAlign: 'bottom' });
  editor.commit({ ...fixtures.speech, align: 'left', verticalAlign: 'top' });
  editor.selectedIndex = 0; editor.setTextStyle({ align: 'center', verticalAlign: 'middle' });
  assert(resolveOperations(editor.state.operations)[1].align === 'left' && resolveOperations(editor.state.operations)[1].verticalAlign === 'top', '他の注釈の水平・垂直揃えを変更しない');
  const legacy = { ...fixtures.textBox }; delete legacy.verticalAlign;
  assert(layoutText(legacy).verticalOffset === 0, '垂直揃えを持たない既存オブジェクトは上揃え');
  const croppedPixels = (history, rect) => {
    const c = document.createElement('canvas'); c.width = 200; c.height = 100;
    c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(pixelsFor(history)), 200, 100), 0, 0);
    return c.getContext('2d').getImageData(rect.x, rect.y, rect.width, rect.height).data;
  };
  for (const pointerType of ['mouse', 'touch']) for (const [tool, fixture] of Object.entries(fixtures)) {
    editor.setImage(source); editor.setTool(tool); editor.commit(structuredClone(fixture));
    const initial = JSON.stringify(resolveOperations(editor.state.operations)[0]);
    editor.startCrop(); drag({ x: 40, y: 20 }, { x: 160, y: 90 }, pointerType);
    drag({ x: 100, y: 55 }, { x: 105, y: 55 }, pointerType);
    assert(equivalent(editor.cropSelection, { x: 45, y: 20, width: 120, height: 70 }), `${tool}/${pointerType}: トリミング範囲を移動`);
    drag({ x: 165, y: 90 }, { x: 170, y: 95 }, pointerType);
    assert(equivalent(editor.cropSelection, { x: 45, y: 20, width: 125, height: 75 }), `${tool}/${pointerType}: トリミング範囲をサイズ変更`);
    editor.cancelCrop();
    assert(editor.state.operations.length === 1 && !editor.cropMode, `${tool}/${pointerType}: キャンセルで履歴・画像を維持`);
    editor.startCrop(); drag({ x: 40, y: 20 }, { x: 160, y: 90 }, pointerType); editor.confirmCrop();
    const rect = { x: 40, y: 20, width: 120, height: 70 };
    assert(equivalent(imageBounds(editor.state), rect), `${tool}/${pointerType}: 切り抜き範囲を確定`);
    assert(JSON.stringify(resolveOperations(editor.state.operations)[0]) === initial, `${tool}/${pointerType}: 元の注釈座標と編集状態を維持`);
    editor.render();
    const preview = document.createElement('canvas'); preview.width = editor.canvas.width; preview.height = editor.canvas.height;
    const previewContext = preview.getContext('2d', { alpha: false }); previewContext.fillStyle = '#e9edf3'; previewContext.fillRect(0, 0, preview.width, preview.height);
    const pixels = document.createElement('canvas'); pixels.width = 120; pixels.height = 70;
    pixels.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(croppedPixels([fixture], rect)), 120, 70), 0, 0);
    const ratio = editor.canvas.width / editor.canvas.clientWidth, scale = editor.displayScale * ratio;
    const px = (editor.state.offsetX + 40 * editor.displayScale) * ratio, py = (editor.state.offsetY + 20 * editor.displayScale) * ratio;
    previewContext.beginPath(); previewContext.rect(px, py, 120 * scale, 70 * scale); previewContext.clip();
    previewContext.drawImage(pixels, px, py, 120 * scale, 70 * scale);
    const expectedPreview = previewContext.getImageData(0, 0, preview.width, preview.height).data;
    const actualPreview = editor.context.getImageData(0, 0, preview.width, preview.height).data;
    assert(expectedPreview.every((v, i) => v === actualPreview[i]), `${tool}/${pointerType}: 編集画面は保存画素の表示倍率への描画と全画素一致`);

    await checkExport(croppedPixels([fixture], rect), `${tool}/${pointerType}: 境界にまたがる編集を含む保存PNGの厳密一致`, 120, 70);
    editor.undo(); await checkExport(pixelsFor([fixture]), `${tool}/${pointerType}: トリミングUndoで全画像・注釈を復元`);
    editor.redo();
    assert(equivalent(imageBounds(editor.state), rect), `${tool}/${pointerType}: トリミングRedo`);
    editor.zoomIn(); editor.zoomIn();
    drag({ x: 55, y: 35 }, { x: 65, y: 40 }, pointerType);
    const moved = tool === 'brush' ? { ...fixture, points: fixture.points.map(p => ({ x: p.x + 10, y: p.y + 5 })) }
      : tool === 'arrow' ? { ...fixture, x1: 35, y1: 20, x2: 95, y2: 60 } : { ...fixture, x: 35, y: 20 };
    assert(equivalent(resolveOperations(editor.state.operations)[0], moved), `${tool}/${pointerType}: 切り抜き後もズーム中に直接移動`);
    await checkExport(croppedPixels([moved], rect), `${tool}/${pointerType}: トリミング後の移動保存`, 120, 70);
    editor.undo(); assert(JSON.stringify(resolveOperations(editor.state.operations)[0]) === initial, `${tool}/${pointerType}: 移動Undoでトリミングを維持`);
    editor.redo();
    if (['text', 'textBox', 'speech'].includes(tool)) {
      editor.selectedIndex = 0; editor.setTextStyle({ text: '切り抜き後の編集', align: 'right', verticalAlign: 'bottom' });
      assert(editor.selectedText().text === '切り抜き後の編集', `${tool}/${pointerType}: トリミング後も文字を編集`);
      editor.deleteText(); assert(!resolveOperations(editor.state.operations)[0], `${tool}/${pointerType}: トリミング後の個別削除`);
      editor.undo(); editor.undo();
    }
    editor.startCrop(); drag({ x: 70, y: 30 }, { x: 140, y: 80 }, pointerType); editor.confirmCrop();
    const nested = { x: 70, y: 30, width: 70, height: 50 };
    await checkExport(croppedPixels([moved], nested), `${tool}/${pointerType}: 再トリミングの原画像座標と保存`, 70, 50);
    editor.undo(); assert(equivalent(imageBounds(editor.state), rect), `${tool}/${pointerType}: 再トリミングUndo`);
    editor.redo(); assert(equivalent(imageBounds(editor.state), nested), `${tool}/${pointerType}: 再トリミングRedo`);
    editor.setTool('rectangleAnnotation');
    drag({ x: 110, y: 40 }, { x: 135, y: 65 }, pointerType);
    const added = editor.state.operations.at(-1);
    assert(added.type === 'rectangleAnnotation' && added.x === 110 && added.y === 40, `${tool}/${pointerType}: トリミング後に元画像座標で新規描画`);
  }
  editor.setImage(source); editor.startCrop();
  drag({ x: 150.2, y: 80.1 }, { x: 30.8, y: 10.9 }); editor.confirmCrop();
  assert(equivalent(editor.viewBounds, { x: 31, y: 11, width: 119, height: 69 }), '逆方向・小数座標のトリミングを最寄りの整数画素に確定');
  editor.undo(); editor.startCrop();
  drag({ x: 30, y: 20 }, { x: 150, y: 80 }, 'touch', true);
  assert(!editor.cropSelection && editor.state.operations.length === 0, 'キャンセルされたタッチ範囲を確定しない');
  editor.cancelCrop();
  editor.startCrop(); drag({ x: 40.2, y: 30.2 }, { x: 40.2, y: 30.2 }); editor.confirmCrop();
  assert(editor.cropMode && editor.state.operations.length === 0, 'クリックだけの空範囲をキーボード確定しない');
  editor.cancelCrop();
  for (const tool of ['rectangle', 'textBox', 'speech', 'text']) {
    editor.setImage(source); editor.commit({ ...fixtures[tool] });
    editor.startCrop(); drag({ x: 40, y: 20 }, { x: 60, y: 40 }); editor.confirmCrop();
    editor.selectedIndex = 0;
    const handle = editor.visibleHandles(editor.selectedText()).find(h => h.id === 'resize');
    drag(handle, { x: handle.x - 5, y: handle.y - 5 });
    assert(near(editor.selectedText().width, 55) && near(editor.selectedText().height, 35), `${tool}: 切り抜き境界外のハンドルも画面内でサイズ変更可能`);
  }
  // Independently paint a fixed text fixture, without calling the text renderer/layout.
  editor.setImage(source);
  editor.commit({ ...TEXT_DEFAULTS, type: 'textBoxAnnotation', x: 10, y: 10, width: 100, height: 60,
    text: 'AB\nC', fontMode: 'manual', fontSize: 12 });
  const expectedTextCanvas = document.createElement('canvas');
  expectedTextCanvas.width = 200; expectedTextCanvas.height = 100;
  const expectedTextContext = expectedTextCanvas.getContext('2d');
  expectedTextContext.drawImage(source, 0, 0);
  expectedTextContext.fillStyle = '#ffffff'; expectedTextContext.fillRect(10, 10, 100, 60);
  expectedTextContext.strokeStyle = '#192439'; expectedTextContext.lineWidth = 2; expectedTextContext.lineJoin = 'round';
  expectedTextContext.strokeRect(10, 10, 100, 60);
  expectedTextContext.font = '400 12px sans-serif'; expectedTextContext.textBaseline = 'alphabetic';
  expectedTextContext.fillStyle = '#192439';
  expectedTextContext.fillText('AB', 17.5 + Math.max(0, expectedTextContext.measureText('AB').actualBoundingBoxLeft), 28.3);
  expectedTextContext.fillText('C', 17.5, 46.3);
  await checkExport(expectedTextContext.getImageData(0, 0, 200, 100).data, '独立した文字位置・サイズ・改行の期待画素と保存PNGが全画素一致');
  editor.setImage(source);
  editor.commit(fixtures.rectangleAnnotation); editor.commit(fixtures.rectangle);
  editor.setTool("rectangle"); drag({ x: 55, y: 35 }, { x: 55, y: 35 });
  assert(editor.selectedIndex === 0, "描画順に従いモザイクより前面の注釈を選択");
  editor.commit(fixtures.ellipse); drag({ x: 55, y: 35 }, { x: 55, y: 35 });
  assert(editor.selectedIndex === 2, "重なる注釈は最前面を選択");
  drag({ x: 180, y: 90 }, { x: 180, y: 90 });
  assert(editor.selectedIndex === null, "空白クリックで選択解除");
  editor.setTool("rectangleAnnotation"); drag({ x: 10, y: 5 }, { x: 70, y: 45 });
  assert(editor.state.operations.at(-1).type === "rectangleAnnotation", "空白からのドラッグで既存図形と重なる新規図形を作成");
  const length = editor.state.operations.length;
  editor.spacePressed = true; drag({ x: 55, y: 35 }, { x: 60, y: 40 }); editor.spacePressed = false;
  assert(editor.state.operations.length === length, "Spaceパンは編集履歴を変更しない");
  editor.onPointerDown({ pointerId: 1, button: 0, pointerType: "touch", ...clientPoint(55, 35) });
  editor.onPointerMove({ pointerId: 1, pointerType: "touch", ...clientPoint(60, 40) });
  editor.onPointerDown({ pointerId: 2, button: 0, pointerType: "touch", ...clientPoint(120, 65) });
  assert(editor.activeDraft === null && editor.pinch, "2本指は編集ドラフトを破棄しピンチへ切り替える");
  editor.onPointerUp({ pointerId: 2, pointerType: "touch" }); editor.onPointerUp({ pointerId: 1, pointerType: "touch" });
  assert(editor.state.operations.length === length, "ピンチ開始時の移動を確定しない");
  editor.state.zoom = 2;
  const selectedBeforeZoom = resolveOperations(editor.state.operations)[3];
  drag({ x: 55, y: 35 }, { x: 65, y: 40 });
  const selectedAfterZoom = resolveOperations(editor.state.operations)[3];
  assert(near(selectedAfterZoom.x, selectedBeforeZoom.x + 10) && near(selectedAfterZoom.y, selectedBeforeZoom.y + 5), "ズーム後も元画像座標で移動");
  // Overlap creation is a gesture, never a dedicated selection/drawing mode.
  for (const pointerType of ["mouse", "touch"]) for (const [tool, descriptor] of Object.entries(DRAWING_TOOLS)) {
    editor.setImage(source); editor.setTool(tool);
    editor.commit(structuredClone(fixtures.rectangle));
    const historyLength = editor.state.operations.length;
    editor.onPointerDown({ pointerId: 20, button: 0, pointerType, ...clientPoint(55, 35) });
    editor.onPointerMove({ pointerId: 20, pointerType, ...clientPoint(55.1, 35.1) });
    await new Promise(resolve => setTimeout(resolve, 500));
    assert(editor.activeDraft.type !== "shapeEditDraft", `${tool}/${pointerType}: 長押しで重ね描き開始`);
    editor.onPointerMove({ pointerId: 20, pointerType, ...clientPoint(75, 45) });
    editor.onPointerUp({ pointerId: 20, pointerType, ...clientPoint(75, 45) });
    assert(editor.state.operations.length === historyLength + 1 && editor.state.operations.at(-1).type === descriptor.type && editor.selectedIndex === historyLength, `${tool}/${pointerType}: 同じツールのまま図形の内側にも新規作成`);
    assert(editor.state.tool === tool, `${tool}/${pointerType}: 重ね描きでもツールを維持`);
    editor.undo(); assert(editor.state.operations.length === historyLength, `${tool}: 重ね描きUndo`);
    editor.redo(); assert(editor.state.operations.at(-1).type === descriptor.type, `${tool}: 重ね描きRedo`);
  }
  editor.setImage(source); editor.setTool("rectangle"); editor.commit(structuredClone(fixtures.rectangle));
  editor.onPointerDown({ pointerId: 20, button: 0, pointerType: "mouse", altKey: true, ...clientPoint(55, 35) });
  editor.onPointerMove({ pointerId: 20, pointerType: "mouse", ...clientPoint(75, 45) });
  editor.onPointerUp({ pointerId: 20, pointerType: "mouse", ...clientPoint(75, 45) });
  assert(editor.state.operations.at(-1).type === "rectangleMosaic", "Altドラッグでも重ね描きできる");
  editor.setTool("brush");
  const crossToolLength = editor.state.operations.length;
  drag({ x: 40, y: 25 }, { x: 45, y: 30 });
  assert(editor.state.operations.length === crossToolLength + 1 && editor.state.operations.at(-1).type === "shapeEdit", "異なる描画ツールでも既存図形の移動を優先");
  editor.onPointerDown({ pointerId: 20, button: 0, pointerType: "touch", ...clientPoint(50, 35) });
  editor.onPointerUp({ pointerId: 20, pointerType: "touch" }, true);
  await new Promise(resolve => setTimeout(resolve, 500));
  assert(editor.activeDraft === null && editor.drawHoldTimer === null, "キャンセル後に長押しが発火しない");
  editor.onPointerDown({ pointerId: 20, button: 0, pointerType: "touch", ...clientPoint(50, 35) });
  editor.setTool("arrow");
  editor.onPointerUp({ pointerId: 20, pointerType: "touch" });
  await new Promise(resolve => setTimeout(resolve, 500));
  assert(editor.activeDraft === null && editor.drawHoldTimer === null, "ツール変更後に長押しが発火しない");
  assert(contains(fixtures.rectangleAnnotation, { x: 55, y: 35 }, 0), "矩形注釈は内側も選択可能");
  assert(contains(fixtures.ellipse, { x: 55, y: 35 }, 0), "丸囲み注釈は内側も選択可能");
  assert(!contains(fixtures.brush, { x: 25, y: 55 }, 0), "ブラシは境界矩形の空白ではなく軌跡で選択");
  assert(contains(fixtures.arrow, { x: 76, y: 59 }, 2), "矢尻の近傍を選択可能");
  editor.setImage(source); editor.setTool("brush");
  drag({ x: 25, y: 15 }, { x: 85, y: 55 });
  drag({ x: 55, y: 35 }, { x: 95, y: 45 });
  assert(resolveOperations(editor.state.operations)[0].points[0].x === 65 && resolveOperations(editor.state.operations)[0].points[0].y === 25, "微小なポインター誤差でブラシの切り出し座標を変えない");
  await checkExport(pixelsFor([{ ...fixtures.brush, points: [{ x: 65, y: 25 }, { x: 125, y: 65 }] }]), "ブラシ保存の整数境界回帰：全画素一致");
  const shapeCanvas = document.createElement("canvas");
  shapeCanvas.width = 120; shapeCanvas.height = 80;
  const shapeContext = shapeCanvas.getContext("2d");
  shapeContext.fillStyle = gradient;
  shapeContext.fillRect(0, 0, 120, 80);
  const corner = [...shapeContext.getImageData(31, 16, 1, 1).data];
  const center = [...shapeContext.getImageData(50, 30, 1, 1).data];
  renderOperations(shapeContext, shapeCanvas, [{ type: "ellipseMosaic", x: 30, y: 15, width: 60, height: 40, blockSize: 18 }], { scale: 1, offsetX: 0, offsetY: 0 });
  assert(corner.every((v, i) => v === shapeContext.getImageData(31, 16, 1, 1).data[i]), "楕円の外側にある矩形の角を変更しない");
  assert(center.some((v, i) => v !== shapeContext.getImageData(50, 30, 1, 1).data[i]), "楕円の内側だけモザイク化する");
  const unfilled = [...shapeContext.getImageData(60, 35, 1, 1).data];
  renderOperations(shapeContext, shapeCanvas, [{ type: "rectangleAnnotation", x: 30, y: 15, width: 60, height: 40, color: "#16a34a", strokeWidth: 4 }], { scale: 1, offsetX: 0, offsetY: 0 });
  assert(unfilled.every((v, i) => v === shapeContext.getImageData(60, 35, 1, 1).data[i]), "矩形注釈の内側を塗りつぶさない");
  assert(shapeContext.getImageData(30, 35, 1, 1).data[1] === 163, "矩形注釈の枠線を指定色で描画する");

  const expectedOutput = document.createElement("canvas");
  expectedOutput.width = source.width;
  expectedOutput.height = source.height;
  const expectedContext = expectedOutput.getContext("2d");
  expectedContext.drawImage(source, 0, 0);
  renderOperations(expectedContext, expectedOutput, editor.state.operations, { scale: 1, offsetX: 0, offsetY: 0, imageWidth: source.width, imageHeight: source.height });
  let outputBlob;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalAnchorClick = HTMLAnchorElement.prototype.click;
  try {
    URL.createObjectURL = (blob) => { outputBlob = blob; return originalCreateObjectURL.call(URL, blob); };
    HTMLAnchorElement.prototype.click = () => {};
    await exportImage(editor.state, "selection.png", "image/png");
  } finally {
    URL.createObjectURL = originalCreateObjectURL;
    HTMLAnchorElement.prototype.click = originalAnchorClick;
  }
  const outputImage = await createImageBitmap(outputBlob);
  assert(outputImage.width === source.width && outputImage.height === source.height, "選択枠表示中も保存画像の元解像度を維持する");
  const expectedPixels = expectedContext.getImageData(0, 0, source.width, source.height).data;
  expectedContext.clearRect(0, 0, source.width, source.height);
  expectedContext.drawImage(outputImage, 0, 0);
  const outputPixels = expectedContext.getImageData(0, 0, source.width, source.height).data;
  assert(expectedPixels.every((value, index) => value === outputPixels[index]), "保存PNGはモザイク描画のみと全画素が一致し選択枠を含まない");
  outputImage.close();

  // Output scale: shrink only at export time, 100% stays byte-identical to the legacy path.
  const exportBlob = async (...scaleArg) => {
    let blob;
    const createURL = URL.createObjectURL, click = HTMLAnchorElement.prototype.click;
    try {
      URL.createObjectURL = value => { blob = value; return createURL.call(URL, value); };
      HTMLAnchorElement.prototype.click = () => {};
      await exportImage(editor.state, "scale.png", "image/png", ...scaleArg);
    } finally { URL.createObjectURL = createURL; HTMLAnchorElement.prototype.click = click; }
    return blob;
  };
  const blobSize = async blob => { const b = await createImageBitmap(blob); const size = { width: b.width, height: b.height }; b.close(); return size; };
  const sameBytes = async (a, b) => { const x = new Uint8Array(await a.arrayBuffer()), y = new Uint8Array(await b.arrayBuffer()); return x.length === y.length && x.every((v, i) => v === y[i]); };
  for (const crop of [null, { from: { x: 30.8, y: 10.9 }, to: { x: 150.2, y: 80.1 } }]) {
    editor.setImage(source);
    editor.commit({ ...fixtures.rectangle });
    if (crop) { editor.startCrop(); drag(crop.from, crop.to); editor.confirmCrop(); }
    const label = crop ? 'トリミング後' : '全体';
    const legacy = await exportBlob();
    const full = await exportBlob(1);
    assert(await sameBytes(legacy, full), `出力サイズ${label}: 100%は従来の書き出しと同一バイト`);
    const fullSize = await blobSize(full);
    const viewSize = imageBounds(editor.state);
    assert(fullSize.width === viewSize.width && fullSize.height === viewSize.height, `出力サイズ${label}: 100%は${viewSize.width}×${viewSize.height}`);
    const halfSize = await blobSize(await exportBlob(0.5));
    assert(halfSize.width === Math.round(fullSize.width * 0.5) && halfSize.height === Math.round(fullSize.height * 0.5),
      `出力サイズ${label}: 50%は100%の丸め後の半分 (${halfSize.width}×${halfSize.height})`);
    const quarter = await blobSize(await exportBlob(0.25));
    assert(quarter.width === Math.round(fullSize.width * 0.25) && quarter.height === Math.round(fullSize.height * 0.25), `出力サイズ${label}: 25%`);
    const custom = await blobSize(await exportBlob(0.33));
    assert(custom.width === Math.round(fullSize.width * 0.33) && custom.height === Math.round(fullSize.height * 0.33), `出力サイズ${label}: カスタム33%`);
    assert(equivalent(scaledDimensions(fullSize.width, fullSize.height, 0.5), halfSize), `出力サイズ${label}: 表示用寸法計算が書き出しと一致`);
    assert(editor.state.imageWidth === source.width && editor.state.imageHeight === source.height, `出力サイズ${label}: 編集解像度は変更しない`);
  }
  assert(equivalent(scaledDimensions(3, 2, 0.01), { width: 1, height: 1 }), '出力サイズ: 縮小後も最小1px');
  assert(equivalent(scaledDimensions(119, 69, 0.5), { width: 60, height: 35 }), '出力サイズ: Math.roundで丸める');
  const previewHeading = document.createElement("h2");
  previewHeading.textContent = "Brush cursor preview";
  editorHost.before(previewHeading);
  editor.setHoverPointer({ x: 100, y: 50 });
  editor.render();
  editor.resizeObserver.disconnect();

  result.textContent = `${assertions.join("\n")}\n\n${assertions.length} tests passed.`;
  document.title = "PASS — JustMosaic! smoke test";
} catch (error) {
  result.textContent = `FAIL: ${error.message}`;
  document.title = "FAIL — JustMosaic! smoke test";
  throw error;
}

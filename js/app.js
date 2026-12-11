import { isTextObject, layoutText } from './text.js?v=10';
import { MosaicEditor } from "./editor.js?v=10";
import { exportImage, scaledDimensions } from "./export.js?v=10";
import { outputDimensions } from "./scene.js?v=10";

const elements = Object.fromEntries([
  "outputScale", "outputScaleCustom", "outputScaleCustomGroup", "outputSize", "startCrop", "confirmCrop", "cancelCrop", "cropSettings", "cropSize", "textBackgroundSetting", "textBorderSetting",
  "textSettings", "shapeSettings", "textStatus", "fontMode", "fontSize", "textBold", "textColor", "textAlign", "textVerticalAlign", "textBackground", "textBorder", "textOpacity", "editText", "deleteText",
  "stage", "dropZone", "editorView", "editorCanvas", "openInitial", "openAnother", "fileInput",
  "loading", "message", "mosaicSize", "mosaicValue", "brushSize", "brushValue", "brushSizeRow",
  "annotationStrokeWidth", "annotationStrokeValue", "undo", "redo", "saveImage", "zoomIn", "zoomOut", "zoomReset", "zoomValue",
].map((id) => [id, document.getElementById(id)]));

let currentFile = null;
let currentObjectUrl = null;
let messageTimer = null;

const editor = new MosaicEditor(elements.editorCanvas, {
  onStateChange: updateInterface,
});

function updateInterface(state) {
  elements.undo.disabled = editor.cropMode || state.operations.length === 0;
  elements.redo.disabled = editor.cropMode || state.redoStack.length === 0;
  elements.saveImage.disabled = !state.sourceImage || editor.cropMode;
  updateOutputScale(state);
  elements.zoomValue.value = `${Math.round(state.zoom * 100)}%`;
  elements.zoomValue.textContent = `${Math.round(state.zoom * 100)}%`;
  const selected = editor.selectedText();
  const hasText = isTextObject(selected);
  elements.textSettings.hidden = !hasText && !['speech', 'textBox', 'text'].includes(state.tool);
  elements.shapeSettings.hidden = !elements.textSettings.hidden;
  const textOnly = hasText ? selected.type === 'textAnnotation' : state.tool === 'text';
  elements.textBackgroundSetting.hidden = elements.textBorderSetting.hidden = textOnly;
  elements.startCrop.disabled = !state.sourceImage || editor.cropMode;
  elements.startCrop.setAttribute('aria-pressed', String(Boolean(editor.cropMode)));
  elements.cropSettings.hidden = !editor.cropMode;
  elements.confirmCrop.disabled = !editor.cropSelection || editor.cropSelection.width < 1 || editor.cropSelection.height < 1;
  const crop = editor.cropSelection;
  elements.cropSize.textContent = crop ? `${Math.ceil(crop.x + crop.width) - Math.floor(crop.x)} × ${Math.ceil(crop.y + crop.height) - Math.floor(crop.y)} px` : '範囲を選択してください';
  const style = hasText ? selected : state.textStyle;
  elements.fontMode.value = style.fontMode;
  elements.fontSize.value = style.fontSize;
  elements.fontSize.disabled = style.fontMode !== 'manual';
  elements.textBold.checked = style.bold;
  elements.textColor.value = style.textColor;
  elements.textAlign.value = style.align;
  elements.textVerticalAlign.value = style.verticalAlign || 'top';
  elements.textBackground.value = style.background;
  elements.textBorder.value = style.borderColor;
  elements.textOpacity.value = style.opacity * 100;
  elements.editText.disabled = elements.deleteText.disabled = !hasText;
  elements.textStatus.textContent = hasText ? '選択中の注釈を編集。ダブルクリックでも文字を編集できます。' : '空白からドラッグして配置。配置後に「文字を編集」で入力できます。';
  if (hasText && selected.fontMode === 'manual') {
    const layout = layoutText(selected);
    if (layout.lines.length * layout.lineHeight > selected.height - layout.padding * 2 || layout.spans.some(span => span.width > selected.width - layout.padding * 2)) {
      elements.textStatus.textContent = '指定サイズでは画像内に全文が収まりません。「自動」に切り替えるか、文字サイズを小さくしてください。';
    }
  }

}

function currentOutputScale() {
  if (elements.outputScale.value !== "custom") return Number(elements.outputScale.value) || 1;
  const percent = Math.round(Number(elements.outputScaleCustom.value));
  return Number.isFinite(percent) && percent > 0 ? Math.max(10, Math.min(100, percent)) / 100 : 0.5;
}

// Output-size controls share saveImage's disabled condition.
function updateOutputScale(state) {
  const disabled = !state.sourceImage || editor.cropMode;
  elements.outputScale.disabled = disabled;
  elements.outputScaleCustom.disabled = disabled || elements.outputScale.value !== "custom";
  // The custom percentage input and its unit are only shown while "custom" is selected.
  elements.outputScaleCustomGroup.hidden = elements.outputScale.value !== "custom";
  if (!state.sourceImage) {
    elements.outputSize.value = "";
    elements.outputSize.textContent = "";
    return;
  }
  const full = outputDimensions(state);
  const { width, height } = scaledDimensions(full.width, full.height, currentOutputScale());
  elements.outputSize.value = `${width} × ${height} px`;
  elements.outputSize.textContent = `${width} × ${height} px`;
}

function showMessage(text, success = false) {
  window.clearTimeout(messageTimer);
  elements.message.textContent = text;
  elements.message.classList.toggle("is-success", success);
  elements.message.hidden = false;
  messageTimer = window.setTimeout(() => { elements.message.hidden = true; }, 4500);
}

function setLoading(isLoading) {
  elements.loading.hidden = !isLoading;
  elements.openInitial.disabled = isLoading;
  elements.openAnother.disabled = isLoading;
}

function releaseCurrentImage() {
  if (currentObjectUrl) URL.revokeObjectURL(currentObjectUrl);
  currentObjectUrl = null;
  currentFile = null;
}

async function decodeImage(file) {
  const objectUrl = URL.createObjectURL(file);
  const image = new Image();
  image.decoding = "async";
  image.src = objectUrl;
  try {
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight) throw new Error("DECODE_FAILED");
    return { image, objectUrl };
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error;
  }
}

async function loadFile(file) {
  if (!file) return;
  if (!file.type.startsWith("image/")) {
    showMessage("この画像形式には対応していません。JPEG、PNG、WebP形式の画像を選択してください。");
    return;
  }
  setLoading(true);
  try {
    const decoded = await decodeImage(file);
    releaseCurrentImage();
    currentFile = file;
    currentObjectUrl = decoded.objectUrl;
    elements.dropZone.hidden = true;
    elements.editorView.hidden = false;
    editor.setImage(decoded.image);
  } catch (error) {
    const likelyMemoryError = error instanceof RangeError || /memory|allocation/i.test(error?.message || "");
    showMessage(likelyMemoryError ? "画像サイズが大きすぎるため処理できませんでした。" : "画像を読み込めませんでした。別の画像をお試しください。");
  } finally {
    setLoading(false);
    elements.fileInput.value = "";
  }
}

function requestFile() {
  if (editor.state.operations.length > 0 && !window.confirm("現在の編集内容を破棄して、別の画像を開きますか？")) return;
  elements.fileInput.click();
}

function isTextPasteTarget(target) {
  if (!(target instanceof Element)) return false;
  if (target.closest('textarea, input:not([type]), input[type="text"], input[type="search"], input[type="email"], input[type="url"], input[type="tel"], input[type="password"], input[type="number"]')) return true;
  return Boolean(target.closest("[contenteditable]")?.isContentEditable);
}

elements.openInitial.addEventListener("click", requestFile);
elements.openAnother.addEventListener("click", requestFile);
elements.fileInput.addEventListener("change", () => loadFile(elements.fileInput.files[0]));

for (const eventName of ["dragenter", "dragover"]) {
  elements.stage.addEventListener(eventName, (event) => {
    event.preventDefault();
    if (!editor.hasImage) elements.dropZone.classList.add("is-dragging");
  });
}
for (const eventName of ["dragleave", "drop"]) {
  elements.stage.addEventListener(eventName, (event) => {
    event.preventDefault();
    elements.dropZone.classList.remove("is-dragging");
  });
}
elements.stage.addEventListener("drop", (event) => {
  const file = [...event.dataTransfer.files].find((item) => item.type.startsWith("image/")) || event.dataTransfer.files[0];
  if (editor.state.operations.length > 0 && !window.confirm("現在の編集内容を破棄して、別の画像を開きますか？")) return;
  loadFile(file);
});

window.addEventListener("paste", (event) => {
  if (isTextPasteTarget(event.target)) return;
  const clipboard = event.clipboardData;
  if (!clipboard) return;
  const imageItem = Array.from(clipboard.items).find((item) => item.kind === "file" && item.type.startsWith("image/"));
  const image = imageItem?.getAsFile() || Array.from(clipboard.files).find((file) => file.type.startsWith("image/"));
  if (!image) return;
  event.preventDefault();
  if (editor.state.operations.length > 0 && !window.confirm("現在の編集内容を破棄して、クリップボードの画像を開きますか？")) return;
  loadFile(image);
});

document.querySelectorAll("[data-tool]").forEach((button) => {
  button.addEventListener("click", () => {
    const tool = button.dataset.tool;
    editor.setTool(tool);
    document.querySelectorAll("[data-tool]").forEach((item) => {
      const active = item === button;
      item.classList.toggle("is-active", active);
      item.setAttribute("aria-pressed", String(active));
    });
    const brushActive = tool === "brush";
    elements.brushSize.disabled = !brushActive;
    elements.brushSizeRow.classList.toggle("is-muted", !brushActive);
  });
});

elements.mosaicSize.addEventListener("input", () => {
  elements.mosaicValue.value = `${elements.mosaicSize.value} px`;
  elements.mosaicValue.textContent = `${elements.mosaicSize.value} px`;
  editor.setMosaicSize(elements.mosaicSize.value);
});
elements.brushSize.addEventListener("input", () => {
  elements.brushValue.value = `${elements.brushSize.value} px`;
  elements.brushValue.textContent = `${elements.brushSize.value} px`;
  editor.setBrushSize(elements.brushSize.value);
});
elements.annotationStrokeWidth.addEventListener("input", () => {
  elements.annotationStrokeValue.value = `${elements.annotationStrokeWidth.value} px`;
  elements.annotationStrokeValue.textContent = `${elements.annotationStrokeWidth.value} px`;
  editor.setAnnotationStrokeWidth(elements.annotationStrokeWidth.value);
});
document.querySelectorAll("[data-annotation-color]").forEach((button) => {
  button.addEventListener("click", () => {
    editor.setAnnotationColor(button.dataset.annotationColor);
    document.querySelectorAll("[data-annotation-color]").forEach((item) => {
      const active = item === button;
      item.classList.toggle("is-active", active);
      item.setAttribute("aria-pressed", String(active));
    });
  });
});

for (const [id, key, value] of [
  ['fontMode', 'fontMode', el => el.value], ['fontSize', 'fontSize', el => Math.max(1, Math.min(1000, Number(el.value) || 32))],
  ['textBold', 'bold', el => el.checked], ['textColor', 'textColor', el => el.value],
  ['textAlign', 'align', el => el.value], ['textVerticalAlign', 'verticalAlign', el => el.value], ['textBackground', 'background', el => el.value],
  ['textBorder', 'borderColor', el => el.value], ['textOpacity', 'opacity', el => Number(el.value) / 100],
]) elements[id].addEventListener('change', () => { editor.setTextStyle({ [key]: value(elements[id]) }); updateInterface(editor.state); });
elements.outputScale.addEventListener('change', () => {
  updateInterface(editor.state);
  if (elements.outputScale.value === "custom" && !elements.outputScaleCustom.disabled) elements.outputScaleCustom.focus();
});
elements.outputScaleCustom.addEventListener('input', () => updateInterface(editor.state));
elements.outputScaleCustom.addEventListener('change', () => {
  elements.outputScaleCustom.value = String(Math.round(currentOutputScale() * 100));
  updateInterface(editor.state);
});
elements.startCrop.addEventListener('click', () => editor.startCrop());
elements.confirmCrop.addEventListener('click', () => editor.confirmCrop());
elements.cancelCrop.addEventListener('click', () => editor.cancelCrop());
elements.editText.addEventListener('click', () => editor.editText());
elements.deleteText.addEventListener('click', () => editor.deleteText());

elements.undo.addEventListener("click", () => editor.undo());
elements.redo.addEventListener("click", () => editor.redo());
elements.zoomIn.addEventListener("click", () => editor.zoomIn());
elements.zoomOut.addEventListener("click", () => editor.zoomOut());
elements.zoomReset.addEventListener("click", () => editor.resetView());

elements.saveImage.addEventListener("click", async () => {
  if (!currentFile || !editor.hasImage) return;
  elements.saveImage.disabled = true;
  elements.saveImage.textContent = "保存中…";
  try {
    const scale = currentOutputScale();
    await exportImage(editor.state, currentFile.name || "clipboard-image", currentFile.type, scale);
    showMessage(scale < 1 ? `出力サイズ ${Math.round(scale * 100)}% で画像を保存しました。` : "元の解像度で画像を保存しました。", true);
  } catch (error) {
    const likelyMemoryError = error instanceof RangeError || /memory|allocation/i.test(error?.message || "");
    showMessage(likelyMemoryError ? "画像サイズが大きすぎるため保存できませんでした。" : "画像を保存できませんでした。もう一度お試しください。");
  } finally {
    elements.saveImage.textContent = "画像を保存";
    elements.saveImage.disabled = false;
  }
});

window.addEventListener("keydown", (event) => {
  if (event.target.closest?.("input, textarea, select, [contenteditable]")) return;
  const modifier = event.ctrlKey || event.metaKey;
  if (modifier && event.key.toLowerCase() === "z") {
    event.preventDefault();
    if (event.shiftKey) editor.redo(); else editor.undo();
    return;
  }
  if (modifier && event.key.toLowerCase() === "y") { event.preventDefault(); editor.redo(); return; }
  editor.handleKeyDown(event);
});
window.addEventListener("keyup", (event) => editor.handleKeyUp(event));
window.addEventListener("blur", () => { editor.spacePressed = false; });
window.addEventListener("beforeunload", releaseCurrentImage);

updateInterface(editor.state);

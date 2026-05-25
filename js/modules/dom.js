import { VUE_BODY_SELS, DOM_PREFIX, THEME, THEME_LIGHT, isDarkTheme } from "./constants.js";

const _vueSelCache = new Map();

export function vueSels(id) {
    let cached = _vueSelCache.get(id);
    if (!cached) {
        cached = [`[data-node-id="${id}"]`, `[data-id="${id}"]`, `#node-${id}`];
        _vueSelCache.set(id, cached);
    }
    return cached;
}

export function clearVueSelCache(id) { _vueSelCache.delete(id); }

export function hasVueDomNode(node) {
    const now = Date.now();
    if (node._vueDomCache !== undefined && now - node._vueDomCacheTime < 16) return node._vueDomCache;
    let found = false;
    for (const sel of vueSels(node.id)) {
        const el = document.querySelector(sel);
        if (el && el.getBoundingClientRect().width > 0) { found = true; break; }
    }
    node._vueDomCache     = found;
    node._vueDomCacheTime = now;
    return found;
}

export function getNodeViewportRect(node) {
    const cv = LGraphCanvas.active_canvas || window.app?.canvas;
    if (cv?.canvas && cv?.ds) {
        const rect = cv.canvas.getBoundingClientRect();
        const sc   = cv.ds.scale;
        return { left: rect.left + (node.pos[0] + cv.ds.offset[0]) * sc,
                 top:  rect.top  + (node.pos[1] + cv.ds.offset[1]) * sc, scale: sc };
    }
    for (const sel of vueSels(node.id)) {
        const el = document.querySelector(sel);
        if (!el) continue;
        const body = el.querySelector(VUE_BODY_SELS);
        const r = (body || el).getBoundingClientRect();
        if (r.width > 0) return { left: r.left, top: r.top, scale: 1 };
    }
    return null;
}

export function applyNodeStyle(node, isEditing) {
    if (!node?.properties) return;
    const p   = node.properties;
    const tid = `${DOM_PREFIX}-bg-${node.id}`;
    const rad = (p.borderRadius || 0) + "px";
    node.bgcolor = "transparent";
    node.color   = "#fff0";
    let el = document.getElementById(tid);
    if (!el) { el = document.createElement("style"); el.id = tid; document.head.appendChild(el); }
    const nodeSels = vueSels(node.id).join(",");
    el.textContent =
        `${nodeSels}{` +
        `background:transparent!important;background-color:transparent!important;` +
        `border:none!important;box-shadow:none!important;` +
        `border-radius:0!important;overflow:hidden!important;` +
        `color:transparent!important;}` +
        `${nodeSels} *{` +
        `background:transparent!important;background-color:transparent!important;` +
        `border:none!important;box-shadow:none!important;` +
        `border-radius:${rad}!important;overflow:visible!important;` +
        `color:transparent!important;}` +
        `${nodeSels} ${VUE_BODY_SELS},${nodeSels} .litegraph-node,${nodeSels} .node-container{` +
        `background:transparent!important;background-color:transparent!important;` +
        `border:none!important;box-shadow:none!important;` +
        `border-radius:0!important;color:transparent!important;}`;
    for (const sel of vueSels(node.id)) {
        const dom = document.querySelector(sel);
        if (!dom) continue;
        dom.style.setProperty("background",       "transparent", "important");
        dom.style.setProperty("background-color", "transparent", "important");
        dom.style.setProperty("border",           "none",        "important");
        dom.style.setProperty("box-shadow",       "none",        "important");
        dom.style.setProperty("border-radius",    "0",           "important");
        dom.style.setProperty("overflow",         "hidden",      "important");
        dom.style.setProperty("color",            "transparent", "important");
        const containers = dom.querySelectorAll(`${VUE_BODY_SELS}, .litegraph-node, .node-container`);
        containers.forEach(container => {
            container.style.setProperty("background",       "transparent", "important");
            container.style.setProperty("background-color", "transparent", "important");
            container.style.setProperty("border",           "none",        "important");
            container.style.setProperty("box-shadow",       "none",        "important");
            container.style.setProperty("border-radius",    rad,           "important");
            container.style.setProperty("color",            "transparent", "important");
        });
    }
}

export function removeNodeStyle(nodeId) { document.getElementById(`${DOM_PREFIX}-bg-${nodeId}`)?.remove(); }

export function ensureSliderCSS() {
    document.getElementById(`${DOM_PREFIX}-slider-css`)?.remove();
    const T = isDarkTheme() ? THEME : THEME_LIGHT;
    const s = document.createElement("style");
    s.id = `${DOM_PREFIX}-slider-css`;
    // 只保留 pseudo-element thumb（无法用 inline style 设置）
    s.textContent =
        `#${DOM_PREFIX}-panel input[type="range"]::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;` +
        `width:16px;height:16px;border-radius:50%;background:${T.textAccent};cursor:pointer;}` +
        `#${DOM_PREFIX}-panel input[type="range"]::-moz-range-thumb{width:16px;height:16px;` +
        `border-radius:50%;background:${T.textAccent};cursor:pointer;border:none;}`;
    document.head.appendChild(s);
}

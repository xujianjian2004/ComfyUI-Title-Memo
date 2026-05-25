export const NODE_TYPE  = "Title_Memo";
export const NODE_TITLE = "Title Memo";
export const VERSION    = "3.0";

export const PRESET_KEY   = "xjj-custom-presets";
export const PANEL_WIDTH  = 360;
export const PANEL_OFFSET = 12;
export const SWATCH_SIZE  = 22;
export const BADGE_DELAYS = [500, 1500, 3000];
export const FONT_TTL     = 3000;
export const DOM_PREFIX   = "xjj";

export const THEME = {
    panelBg:       "rgba(23,23,24,0.96)",      // 面板整体背景色 #171718
    controlBg:     "rgba(56,58,66,0.95)",      // 所有按钮默认背景色 #383a42
    inputBg:       "rgba(22,25,34,0.92)",      // 命名输入框背景色 #161922
    borderMuted:   "rgba(42,45,54,0.70)",      // 面板底部分隔线颜色 #2a2d36
    borderNormal:  "rgba(80,85,106,0.90)",     // 所有按钮默认边框色 #50556a
    activeBg:      "rgba(245,137,79,0.18)",    // 按钮选中/激活态背景色 #F5894F
    activeBorder:  "rgba(245,137,79,0.90)",    // 按钮选中/激活态边框色，滑块填充色 #F5894F
    activeHoverBg: "rgba(245,137,79,0.28)",    // 按钮悬浮态背景色 #F5894F
    textPrimary:   "#ffffff",                  // 主文字色（标签、数值）#ffffff ← 保留
    textSecondary: "#8b9ab0",                  // 次要文字色（标签说明）#8b9ab0 ← 保留
    textAccent:    "#F5894F",                  // 数值高亮色（滑块圆点/数值）#F5894F
    textActive:    "#ffffff",                  // 按钮选中/激活态文字色 #ffffff ← 保留
    textHover:     "#ffffff",                  // 按钮悬浮态文字色 #ffffff（深色主题用白色）
    saveBg:        "rgba(244,124,60,0.90)",    // 保存按钮背景色 #f47c3c
    saveBorder:    "rgba(220,100,36,0.95)",    // 保存按钮边框色 #dc6424
    panelBorder:   "rgba(245,137,79,0.70)",    // 面板外边框颜色 #F5894F 橙色
    panelShadow:   "0 16px 48px rgba(0,0,0,0.80)", // 面板投影
    sliderBg:      "rgba(42,45,54,0.95)"       // 滑块轨道背景色（未填充部分）#2a2d36
};

export const THEME_LIGHT = {
    panelBg:       "rgba(255,255,255,0.98)",   // 面板整体背景色 #ffffff
    controlBg:     "rgba(237,213,195,0.92)",   // 所有按钮默认背景色 #edd5c3
    inputBg:       "rgba(255,250,246,0.96)",   // 命名输入框背景色 #fffaf6
    borderMuted:   "rgba(240,200,175,0.65)",   // 面板底部分隔线颜色 #f0c8af
    borderNormal:  "rgba(201,152,122,0.85)",   // 所有按钮默认边框色 #c9987a
    activeBg:      "rgba(245,137,79,0.18)",    // 按钮选中/激活态背景色 #F5894F
    activeBorder:  "rgba(245,137,79,0.90)",    // 按钮选中/激活态边框色，滑块填充色 #F5894F
    activeHoverBg: "rgba(245,137,79,0.28)",    // 按钮悬浮态背景色 #F5894F
    textPrimary:   "#1a1a1a",                  // 主文字色（标签、数值）#1a1a1a ← 保留
    textSecondary: "#8a7060",                  // 次要文字色（标签说明）#8a7060 ← 保留
    textAccent:    "#F5894F",                  // 数值高亮色（滑块圆点/数值）#F5894F
    textActive:    "#ffffff",                  // 按钮选中/激活态文字色 #ffffff
    textHover:     "#81695a",                  // 按钮悬浮态文字色 #81695a（浅色主题专用）
    saveBg:        "rgba(244,124,60,0.90)",    // 保存按钮背景色 #f47c3c
    saveBorder:    "rgba(220,100,36,0.95)",    // 保存按钮边框色 #dc6424
    panelBorder:   "rgba(245,137,79,0.65)",    // 面板外边框颜色 #F5894F 橙色
    panelShadow:   "0 12px 36px rgba(180,100,60,0.18)", // 面板投影
    sliderBg:      "rgba(220,170,140,0.60)"    // 滑块轨道背景色（未填充部分）#dcaa8c
};

export function isDarkTheme() {
    // 1. 读 CSS 变量（toggleTheme 写入或 ComfyUI 启动时已设置）
    const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg-color').trim();
    if (bg) {
        const h = bg.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
        if (h) return 0.299*parseInt(h[1],16) + 0.587*parseInt(h[2],16) + 0.114*parseInt(h[3],16) < 128;
        const r = bg.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
        if (r) return 0.299*+r[1] + 0.587*+r[2] + 0.114*+r[3] < 128;
    }
    // 2. CSS 变量未就绪时，读 ComfyUI 写入 localStorage 的启动色
    try {
        const stored = localStorage.getItem('comfy-splash-bg');
        if (stored) {
            const h2 = stored.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
            if (h2) return 0.299*parseInt(h2[1],16) + 0.587*parseInt(h2[2],16) + 0.114*parseInt(h2[3],16) < 128;
        }
    } catch(e) {}
    // 3. 终极 fallback：系统偏好
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true;
}

export function toggleTheme() {
    const isDark = isDarkTheme();
    const html = document.documentElement;
    if (isDark) {
        html.style.setProperty('--bg-color', '#f5f5f5');
        html.style.setProperty('--fg-color', '#000000');
        try { localStorage.setItem('comfy-splash-bg', '#f5f5f5'); localStorage.setItem('comfy-splash-fg', '#000000'); } catch(e) {}
        const w = document.querySelector('#vue-app > div');
        if (w) { w.classList.remove('dark-theme','bg-neutral-900','text-neutral-300'); w.classList.add('bg-neutral-300','text-neutral-900'); }
    } else {
        html.style.setProperty('--bg-color', '#202020');
        html.style.setProperty('--fg-color', '#ffffff');
        try { localStorage.setItem('comfy-splash-bg', '#202020'); localStorage.setItem('comfy-splash-fg', '#ffffff'); } catch(e) {}
        const w = document.querySelector('#vue-app > div');
        if (w) { w.classList.remove('bg-neutral-300','text-neutral-900'); w.classList.add('dark-theme','bg-neutral-900','text-neutral-300'); }
    }
    document.getElementById(`${DOM_PREFIX}-slider-css`)?.remove();
}

export const _URL_SAFE = "a-zA-Z0-9._~:/?#\\[\\]@!$&'()*+,;=%\\-";
export const LINK_RE   = new RegExp(
    "\\[([^\\]]+)\\]\\(([^\\)]+)\\)" +
    "|(\\[\\[(.+?)\\]\\])" +
    "|(https?:\\/\\/[" + _URL_SAFE + "]+)" +
    "|(www\\.[" + _URL_SAFE + "]+)",
    "g"
);

export const INLINE_RE = /(\*\*\*(.+?)\*\*\*)|(\*\*(.+?)\*\*)|(\*(.+?)\*)|~~(.+?)~~|==(.+?)==|\^(.+?)\^|~(.+?)~|`([^`]+)`|\[([^\]]*)\]\(([^)]+)\)|(https?:\/\/[^\s]+)|(www\.[^\s]+)/g;

export const isChinese     = (c) => /[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]/.test(c);
export const isBreak       = (c) => /[\s\p{P}\p{S}]/u.test(c);
export const isPunct       = (c) => /\p{P}|\p{S}/u.test(c);
const _CJK_PUNCT_STR = '，。、！？：；「」『』【】《》（）\u201C\u201D\u2018\u2019—…～．';
export const CJK_PUNCT     = new Set(_CJK_PUNCT_STR.split(''));
export const isCJKLike     = (c) => isChinese(c) || CJK_PUNCT.has(c);
const _LINE_FORBIDDEN_STR = ',，.。;；!！\u201D\u2019」』';
export const LINE_FORBIDDEN= new Set(_LINE_FORBIDDEN_STR.split(''));
export const isForbidStart = (c) => LINE_FORBIDDEN.has(c);

export const _refs = {};

export const _imageCache = {};
const IMAGE_CACHE_MAX = 50;

export function loadImage(url) {
    if (_imageCache[url]) return _imageCache[url];
    const keys = Object.keys(_imageCache);
    if (keys.length >= IMAGE_CACHE_MAX) delete _imageCache[keys[0]];
    const entry = { img: null, loaded: false, error: false };
    _imageCache[url] = entry;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
        entry.img = img;
        entry.loaded = true;
        window.app?.graph?.setDirtyCanvas(true);
    };
    img.onerror = () => { entry.error = true; };
    img.src = url;
    return entry;
}

export const DEFAULT_PROPS = {
    text:"双击编辑内容...", fontSize:72, fontWeight:"bold",   textAlign:"left", fontColor:"#ffffff", backgroundColor:"#1d4ed8", backgroundAlpha:0.92, lineHeight:0.8, padding:20, borderRadius:50, borderEnabled:true, borderColor:"#3b82f6", borderWidth:2, shadowColor:"#3b82f6", shadowBlur:12, width:1200 
};

export const BUILTIN_PRESETS = {
    "大标题": {
        // 1号色：蓝色 #1d4ed8
        dark:  { fontSize:72, fontWeight:"bold",   textAlign:"left", fontColor:"#ffffff", backgroundColor:"#1d4ed8", backgroundAlpha:0.92, lineHeight:0.8, padding:20, borderRadius:50, borderEnabled:true, borderColor:"#3b82f6", borderWidth:2, shadowColor:"#3b82f6", shadowBlur:12, width:1200 },
        light: { fontSize:72, fontWeight:"bold",   textAlign:"left", fontColor:"#ffffff", backgroundColor:"#1d4ed8", backgroundAlpha:0.92, lineHeight:0.8, padding:20, borderRadius:50, borderEnabled:true, borderColor:"#3b82f6", borderWidth:2, shadowColor:"#3b82f6", shadowBlur:12, width:1200 },
    },
    "小标题": {
        // 2号色：紫色 #5b21b6
        dark:  { fontSize:52, fontWeight:"bold",   textAlign:"left", fontColor:"#ffffff", backgroundColor:"#5b21b6", backgroundAlpha:0.92, lineHeight:0.8, padding:20, borderRadius:50, borderEnabled:true, borderColor:"#8b5cf6", borderWidth:2, shadowColor:"#8b5cf6", shadowBlur:10, width:600 },
        light: { fontSize:52, fontWeight:"bold",   textAlign:"left", fontColor:"#ffffff", backgroundColor:"#5b21b6", backgroundAlpha:0.92, lineHeight:0.8, padding:20, borderRadius:50, borderEnabled:true, borderColor:"#8b5cf6", borderWidth:2, shadowColor:"#8b5cf6", shadowBlur:10, width:600 },
    },
    "正文": {
        // 3号色：暗红棕 #452626
        dark:  { fontSize:36, fontWeight:"normal", textAlign:"left", fontColor:"#ffffff", backgroundColor:"#452626", backgroundAlpha:0.88, lineHeight:1.4, padding:20, borderRadius:8,  borderEnabled:true,  borderColor:"#643c3c", borderWidth:2, shadowColor:"#643c3c", shadowBlur:0,  width:600 },
        light: { fontSize:36, fontWeight:"normal", textAlign:"left", fontColor:"#ffffff", backgroundColor:"#452626", backgroundAlpha:0.88, lineHeight:1.4, padding:20, borderRadius:8,  borderEnabled:true, borderColor:"#643c3c", borderWidth:2, shadowColor:"#643c3c", shadowBlur:0,  width:600 },
    },
    "摘要": {
        // 4号色：绿色 #065f46
        dark:  { fontSize:24, fontWeight:"normal", textAlign:"left", fontColor:"#ffffff", backgroundColor:"#065f46", backgroundAlpha:0.88, lineHeight:1.4, padding:20, borderRadius:8,  borderEnabled:true,  borderColor:"#10b981", borderWidth:2, shadowColor:"#10b981", shadowBlur:0,  width:600 },
        light: { fontSize:24, fontWeight:"normal", textAlign:"left", fontColor:"#ffffff", backgroundColor:"#065f46", backgroundAlpha:0.88, lineHeight:1.4, padding:20, borderRadius:8,  borderEnabled:true,  borderColor:"#10b981", borderWidth:2, shadowColor:"#10b981", shadowBlur:0,  width:600 },
    },
    "注释": {
        // 5号色：透明无边框
        dark:  { fontSize:52, fontWeight:"bold", textAlign:"left", fontColor:"#ffffff", backgroundColor:"#000000", backgroundAlpha:0,    lineHeight:0.8, padding:12, borderRadius:0,  borderEnabled:false, borderColor:"#2a2d36", borderWidth:0, shadowColor:"#000000", shadowBlur:0,  width:600 },
        light: { fontSize:52, fontWeight:"bold", textAlign:"left", fontColor:"#ffffff", backgroundColor:"#000000", backgroundAlpha:0,    lineHeight:0.8, padding:12, borderRadius:0,  borderEnabled:false, borderColor:"#2a2d36", borderWidth:0, shadowColor:"#000000", shadowBlur:0,  width:600 },
    },
};

export function loadCustomPresets() { try { return JSON.parse(localStorage.getItem(PRESET_KEY) || "{}"); } catch { return {}; } }
export function saveCustomPresets(obj) { try { localStorage.setItem(PRESET_KEY, JSON.stringify(obj)); } catch {} }

export const VUE_BODY_SELS = ".node-body,.litegraph-node-body,[class*='node-body'],[class*='node_body']";

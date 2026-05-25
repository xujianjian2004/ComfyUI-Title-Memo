import { FONT_TTL } from "./constants.js";

let _fontCache = null, _fontTime = 0;

export function getUIFont() {
    const now = Date.now();
    if (_fontCache && now - _fontTime < FONT_TTL) return _fontCache;
    const root = getComputedStyle(document.documentElement);
    for (const v of ['--font-family','--fontFamily','--p-font-family','--ui-font-family','--body-font-family']) {
        const val = root.getPropertyValue(v).trim();
        if (val && val !== 'inherit' && val !== 'initial') { _fontCache = val; _fontTime = now; return val; }
    }
    for (const sel of ['.comfy-multiline-input','.p-button','.p-panelmenu','#vue-app','#app']) {
        const el = document.querySelector(sel);
        if (el) {
            const ff = getComputedStyle(el).fontFamily;
            if (ff && !/^["']?serif/i.test(ff.trim())) { _fontCache = ff; _fontTime = now; return ff; }
        }
    }
    for (const el of document.querySelectorAll('button,label,span,.p-component')) {
        const ff = getComputedStyle(el).fontFamily;
        if (ff) {
            const lo = ff.trim().toLowerCase();
            if (lo && lo !== 'serif' && !lo.startsWith('serif,')) { _fontCache = ff; _fontTime = now; return ff; }
        }
    }
    _fontCache = '"PingFang SC","Microsoft YaHei","Noto Sans",BlinkMacSystemFont,"Segoe UI",sans-serif';
    _fontTime  = now;
    return _fontCache;
}

export function resetFontCache() { _fontCache = null; _fontTime = 0; }

export function hexToRGBA(hex, alpha) {
    if (typeof hex !== 'string') hex = '#333333';
    if (/^#[0-9A-Fa-f]{3}$/.test(hex)) hex = '#' + hex[1]+hex[1]+hex[2]+hex[2]+hex[3]+hex[3];
    if (!/^#[0-9A-Fa-f]{6}$/.test(hex)) hex = '#333333';
    const r = parseInt(hex.slice(1,3),16), g = parseInt(hex.slice(3,5),16), b = parseInt(hex.slice(5,7),16);
    return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, +alpha || 0))})`;
}

export function lightenColor(hex, amount) {
    if (typeof hex !== 'string' || !/^#[0-9A-Fa-f]{6}$/.test(hex)) return hex;
    let r = parseInt(hex.slice(1,3),16)/255, g = parseInt(hex.slice(3,5),16)/255, b = parseInt(hex.slice(5,7),16)/255;
    const max = Math.max(r,g,b), min = Math.min(r,g,b), l0 = (max+min)/2;
    let h, s;
    if (max === min) { h = 0; s = 0; }
    else {
        const d = max - min;
        s = l0 > 0.5 ? d/(2-max-min) : d/(max+min);
        switch(max) {
            case r: h = ((g-b)/d + (g<b?6:0))/6; break;
            case g: h = ((b-r)/d + 2)/6;          break;
            default: h = ((r-g)/d + 4)/6;
        }
    }
    const l1 = Math.min(1, l0 + amount * (l0 < 0.5 ? 0.4 : 0.25));
    const hue2rgb = (p,q,t) => { if(t<0)t+=1; if(t>1)t-=1; if(t<1/6)return p+(q-p)*6*t; if(t<0.5)return q; if(t<2/3)return p+(q-p)*(2/3-t)*6; return p; };
    const q = l1 < 0.5 ? l1*(1+s) : l1+s-l1*s, p = 2*l1-q;
    r = Math.round(hue2rgb(p,q,h+1/3)*255);
    g = Math.round(hue2rgb(p,q,h)*255);
    b = Math.round(hue2rgb(p,q,h-1/3)*255);
    return `#${r.toString(16).padStart(2,'0')}${g.toString(16).padStart(2,'0')}${b.toString(16).padStart(2,'0')}`;
}

export function openURL(url) {
    try {
        if (!/^https?:\/\//i.test(url)) url = "https://" + url;
        window.open(url, "_blank", "noopener,noreferrer");
    } catch(e) { /* silent */ }
}

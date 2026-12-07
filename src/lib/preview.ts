// Costruisce l'anteprima di un sito web dai file del progetto (nessun server):
// CSS e JS locali vengono incorporati, le immagini SVG diventano data URL.
import type { TemplateFile } from './templates';

const CONSOLE_HOOK = `<script>(function(){
  var send=function(level,args){try{parent.postMessage({__codium:'console',level:level,args:[].map.call(args,function(a){
    if(a instanceof Error)return a.name+': '+a.message;
    if(typeof a==='object'){try{return JSON.stringify(a)}catch(e){return String(a)}}return String(a)})},'*')}catch(e){}};
  ['log','info','warn','error','debug'].forEach(function(l){var o=console[l];console[l]=function(){send(l,arguments);o.apply(console,arguments)}});
  window.addEventListener('error',function(e){send('error',[e.message+(e.lineno?' (riga '+e.lineno+')':'')])});
  window.addEventListener('unhandledrejection',function(e){send('error',['Promise rifiutata: '+(e.reason&&e.reason.message||e.reason)])});
  document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href]');if(a){var h=a.getAttribute('href');
    if(h&&!/^(https?:|mailto:|#|javascript:)/i.test(h)){e.preventDefault();parent.postMessage({__codium:'navigate',href:h},'*')}}},true);
})();</script>`;

function resolve(from: string, rel: string): string {
  if (/^(https?:|data:|blob:|\/\/)/i.test(rel)) return '';
  const clean = rel.split(/[?#]/)[0];
  const base = clean.startsWith('/') ? [] : from.split('/').slice(0, -1);
  for (const seg of clean.replace(/^\//, '').split('/')) {
    if (seg === '..') base.pop();
    else if (seg && seg !== '.') base.push(seg);
  }
  return base.join('/');
}

export function buildPreview(files: TemplateFile[], htmlPath: string): string {
  const map = new Map(files.map((f) => [f.path, f.content]));
  let html = map.get(htmlPath) ?? '<p>Nessun file HTML</p>';
  const esc = (s: string) => s.replace(/<\/script/gi, '<\\/script');

  html = html.replace(/<link\b[^>]*?href=["']([^"']+)["'][^>]*>/gi, (tag, href) => {
    if (!/stylesheet/i.test(tag)) return tag;
    const p = resolve(htmlPath, href);
    const css = p ? map.get(p) : undefined;
    return css !== undefined ? `<style data-file="${p}">\n${inlineCssUrls(css, p, map)}\n</style>` : tag;
  });
  html = html.replace(/<script\b([^>]*?)\bsrc=["']([^"']+)["']([^>]*)>\s*<\/script>/gi, (tag, a, src, b) => {
    const p = resolve(htmlPath, src);
    const js = p ? map.get(p) : undefined;
    return js !== undefined ? `<script${a}${b} data-file="${p}">\n${esc(js)}\n</script>` : tag;
  });
  html = html.replace(/(<img\b[^>]*?\bsrc=["'])([^"']+)(["'])/gi, (m, a, src, b) => {
    const p = resolve(htmlPath, src);
    const svg = p && p.endsWith('.svg') ? map.get(p) : undefined;
    return svg !== undefined ? `${a}data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}${b}` : m;
  });
  if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, (h) => h + CONSOLE_HOOK);
  return CONSOLE_HOOK + html;
}

function inlineCssUrls(css: string, from: string, map: Map<string, string>) {
  return css.replace(/url\(["']?([^"')]+)["']?\)/g, (m, u) => {
    const p = resolve(from, u);
    const svg = p && p.endsWith('.svg') ? map.get(p) : undefined;
    return svg !== undefined ? `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")` : m;
  });
}

export { resolve as resolvePath };

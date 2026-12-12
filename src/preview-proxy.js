import { sendJson as defaultSendJson, readBody as defaultReadBody } from "./http-util.js";
/* Script chọn phần tử tiêm vào trang xem trước qua proxy (cùng origin nên
   khung cha đọc được lựa chọn): bật/tắt bằng postMessage từ bảng xem trước,
   khi bật thì di chuột hiện viền xanh, chọn thì viền vàng và gửi thông tin
   phần tử về khung cha. Kiểu cơ chế inspector của Bolt. */
export const PREVIEW_PICKER_SCRIPT = `(function(){if(window.__codingPicker)return;window.__codingPicker=true;var enabled=false,hover=null,selected=null,prevOutline="";function cssPath(el){var parts=[];var n=el;while(n&&n.nodeType===1&&n!==document.body){var p=n.tagName.toLowerCase();if(n.id){parts.unshift(p+"#"+CSS.escape(n.id));break;}var par=n.parentElement;if(par){var sibs=[].filter.call(par.children,function(c){return c.tagName===n.tagName;});if(sibs.length>1)p+=":nth-of-type("+(sibs.indexOf(n)+1)+")";}parts.unshift(p);n=par;}return parts.join(" > ");}function info(el){var r=el.getBoundingClientRect();return{tag:el.tagName.toLowerCase(),id:el.id||"",classes:String(el.className||"").split(/\\s+/).filter(Boolean).slice(0,4).join(" "),text:(el.innerText||"").trim().replace(/\\s+/g," ").slice(0,80),selector:cssPath(el),rect:{x:Math.round(r.x),y:Math.round(r.y),width:Math.round(r.width),height:Math.round(r.height)}};}document.addEventListener("mouseover",function(e){if(!enabled)return;if(hover&&hover!==e.target)hover.style.outline=prevOutline;hover=e.target;prevOutline=hover.style.outline||"";hover.style.outline="2px solid #22c55e";},true);document.addEventListener("click",function(e){if(!enabled)return;e.preventDefault();e.stopPropagation();if(selected)selected.style.outline="2px solid #22c55e";selected=e.target;selected.style.outline="3px solid #f59e0b";try{window.parent.postMessage({type:"coding-element-pick",element:info(selected)},location.origin);}catch(err){}},true);window.addEventListener("message",function(e){if(e.source!==window.parent)return;if(e.data&&e.data.type==="coding-picker-mode"){enabled=!!e.data.enabled;if(!enabled&&hover){hover.style.outline=prevOutline;hover=null;}}});})();`;

export async function handlePreviewProxy(req, res, match, ctx = {}) {
  const sendJson = ctx.sendJson || defaultSendJson;
  const readBody = ctx.readBody || defaultReadBody;
    const port = Number(match[1]);
    if (!(port >= 1024 && port <= 65535)) return sendJson(res, 400, { detail: "Cổng xem trước không hợp lệ" });
    const restPath = match[2] || "/";
    const reqUrl = new URL(req.url, "http://localhost");
    const target = `http://127.0.0.1:${port}${restPath}${reqUrl.search}`;
    const hasBody = !["GET", "HEAD"].includes(req.method);
    let bodyBuf = null;
    if (hasBody) { try { bodyBuf = await readBody(req, 5 * 1024 * 1024); } catch { return sendJson(res, 413, { detail: "Dữ liệu gửi lên không hợp lệ" }); } }
    const fwdHeaders = {};
    for (const [k, v] of Object.entries(req.headers)) {
      const lk = k.toLowerCase();
      if (!["host", "connection", "content-length", "accept-encoding"].includes(lk)) fwdHeaders[k] = v;
    }
    let upstream;
    try {
      upstream = await fetch(target, {
        method: req.method, headers: fwdHeaders,
        body: bodyBuf && bodyBuf.length ? bodyBuf : undefined,
        redirect: "manual", signal: AbortSignal.timeout(30000),
      });
    } catch {
      return sendJson(res, 502, { detail: "Chưa kết nối được tới cổng xem trước" });
    }
    const outHeaders = {};
    for (const [k, v] of upstream.headers.entries()) {
      const lk = k.toLowerCase();
      if (!["content-length", "content-encoding", "transfer-encoding", "x-frame-options", "content-security-policy"].includes(lk)) outHeaders[k] = v;
    }
    if (upstream.status >= 300 && upstream.status < 400) {
      const loc = upstream.headers.get("location");
      if (loc) {
        try {
          const lu = new URL(loc, target);
          if (lu.hostname === "127.0.0.1" || lu.hostname === "localhost")
            outHeaders.location = `/api/coding/preview/${port}${lu.pathname}${lu.search}`;
        } catch {}
      }
    }
    res.writeHead(upstream.status, outHeaders);
    if (req.method === "HEAD") return res.end();
    const ctype = (upstream.headers.get("content-type") || "").toLowerCase();
    if (ctype.includes("text/html")) {
      let html = await upstream.text().catch(() => "");
      const prefix = `/api/coding/preview/${port}`;
      html = html.replace(/(src|href|action)=(["'])\/(?!\/)/gi, `$1=$2${prefix}/`);
      html = html.replace(new RegExp(`(src|href|action)=(["'])https?://(?:127\\.0\\.0\\.1|localhost):${port}/`, "gi"), `$1=$2${prefix}/`);
      const pickerTag = `<script>${PREVIEW_PICKER_SCRIPT}<\/script>`;
      if (/<\/body>/i.test(html)) html = html.replace(/<\/body>/i, pickerTag + "</body>");
      else html += pickerTag;
      return res.end(html);
    }
    const reader2 = upstream.body?.getReader();
    if (!reader2) return res.end();
    for (;;) { const { done, value } = await reader2.read(); if (done) break; res.write(value); }
    return res.end();

}

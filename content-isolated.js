(function(){"use strict";const Je="langtube-db",ye="translations",W="dictionary",ve="vocabulary",ee="__LANGTUBE_",Qe=`${ee}CAPTION_TRACKS__`,Ze=`${ee}SUBTITLE_XML__`,et=`${ee}SUBTITLE_JSON3__`,tt=`${ee}REQUEST_INITIAL_PLAYER__`,Se=1500,nt={targetLanguage:"ar"},xe={maxSentenceWords:24,maxSentenceChars:180,maxSentenceDuration:3,hardGapSeconds:1,abbreviationRegex:/^(?:etc|mr|mrs|ms|dr|prof|sr|jr|u\.s|u\.k|co|inc|ltd|st|p\.a|\d+)\.$/i,softSplitWords:new Set(["and","but","so","because","which","that","when","while","then"]),breakWords:new Set(["mhm","um","well","okay","oh","yep","yes","hey","hi","yeah","because","and","but","which","so","where","what","now","or","how","after"]),endWords:new Set(["in","is","and","are","not","an","a","some","the","but","our","for","of","if","his","her","my","this","has"]),startWords:new Set(["or","to","in","has","of","are","is","with","days","years"])},ot=new Set(["a","an","the","of","to","for","in","on","at","by","with","from","as","is","are","was","were","be","been","being","and","or","but","so","if","that","this","these","those","i","you","he","she","it","we","they","me","him","her","us","them","my","your","his","its","our","their"]);let _pt=null,_ps=null;function Te(e){return e.replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&#39;/g,"'")}function ke(e){if(!e)return[];const t=[],n=/<text\s+([^>]*)>([\s\S]*?)<\/text>/g;let r;for(;(r=n.exec(e))!==null;){const o=r[1]??"",a=r[2]??"",i=o.match(/start="([^"]+)"/),c=i?parseFloat(i[1]??"0"):0,f=o.match(/dur="([^"]+)"/),p=f?parseFloat(f[1]??"3"):3,l=Te(a).trim();l&&t.push({start:c,duration:p,text:l})}return t}function rt(e){const t=Ee(e);if(t.length===0)return[];return Ie(t.map(a=>({...a,translationSourceText:a.text,translationGroupId:0,translationStartRatio:0,translationEndRatio:1})))}function at(e){return Ie(Ee(e))}function st(e,t){const n=at(t);if(n.length===0)return 0;let r=0;for(const o of e){const a=yt(o,n);a&&(o.translatedText=a,r++)}return r}function Ee(e){if(!e.trim())return[];let t;try{t=JSON.parse(e)}catch{return[]}return(t.events??[]).map(n=>{const segs=(n.segs??[]).map(s=>({text:s.utf8??"",offset:s.tOffsetMs??0}));const r=segs.map(s=>s.text).join("").replace(/\s+/g," ").trim();const o=typeof n.tStartMs=="number"?n.tStartMs/1e3:0,a=typeof n.dDurationMs=="number"?n.dDurationMs/1e3:0;return{start:o,duration:a,text:r,segs}}).filter(n=>n.text.length>0)}function it(e,t=xe){const n=[];let r=null;const o=()=>{!r||r.tokens.length===0||(se(n,r.start,r.end,r.tokens),r=null)};for(const a of e){const i=Le(a.text);if(!i)continue;const c=ft(i),f=te(i);if(f.length===0)continue;const p=a.start+a.duration;if(!r){r={start:a.start,end:p,tokens:f},Re(n,()=>r,g=>{r=g},t);continue}const l=a.start-r.end,h=mt(Y(r.tokens),t),d=h&&Me(r.tokens,f,l,t);if(c||l>t.hardGapSeconds||h&&!d)o(),r={start:a.start,end:p,tokens:f};else{const g=gt(r.tokens,f),b=f.slice(g);b.length>0&&r.tokens.push(...b),r.end=Math.max(r.end,p)}Re(n,()=>r,g=>{r=g},t)}return o(),n}function lt(e){return ct(e)}function ct(e){const t=l=>{const h=l.languageCode.toLowerCase(),d=l.vssId?.toLowerCase()??"";return h.startsWith("en")||d.includes("en-orig")},n=l=>l.kind!=="asr"&&!l.vssId?.startsWith("a."),r=l=>l.languageCode.toLowerCase()==="en",o=l=>{const h=l.languageCode.toLowerCase(),d=l.vssId?.toLowerCase()??"";return h==="en-orig"||d.includes("en-orig")},a=e.find(l=>t(l)&&n(l)&&r(l));if(a)return a;const i=e.find(l=>t(l)&&n(l));if(i)return i;const c=e.find(l=>t(l)&&o(l));if(c)return c;const f=e.find(l=>t(l)&&l.kind==="asr"&&r(l));if(f)return f;const p=e.find(l=>t(l)&&l.kind==="asr");return p||null}function ut(e){return e.trim()?e.split(/\s+/).filter(t=>t.length>0):[]}function dt(e,t,cue){const r=e.split(/\n+/).map(a=>ut(a).map(i=>{const c=i.toLowerCase().replace(/[^a-z'-]/g,"");return`<span class="clickable-word aw-word" data-word="${pt(c)}">${Ce(i)}</span>`}).join(" ")).join("<br>");const o=Ce(t).replace(/\n/g,"<br>");return`<div class="subtitle-original">${r}</div><div class="subtitle-translated">${o}</div>`}function Ce(e){return e.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function pt(e){return e.replace(/&/g,"&amp;").replace(/"/g,"&quot;")}function Le(e){return Te(e).replace(/\s+/g," ").trim()}function ft(e){return/^>>\s*/.test(e)}function te(e){return e.split(/\s+/).filter(Boolean)}function A(e){return e.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu,"")}function gt(e,t){const n=Math.min(e.length,t.length);for(let r=n;r>0;r--){let o=!0;for(let a=0;a<r;a++)if(A(e[e.length-r+a]??"")!==A(t[a]??"")){o=!1;break}if(o)return r===1&&ht(e[e.length-1]??"")?0:r}return 0}function ht(e){const t=A(e);return t.length>2&&!ot.has(t)}function Y(e){return e.join(" ").replace(/\s+([,.?!:;])/g,"$1").trim()}function mt(e,t=xe){if(!/[.!?。？！]\s*$/.test(e))return!1;const n=e.split(/\s+/).filter(Boolean).at(-1)??"";return!Ae(n,t)}function se(e,t,n,r){const o=Y(r).replace(/^>>\s*/,"").trim();o&&e.push({start:t,duration:Math.max(.5,n-t),text:o})}function bt(e,t){const n=[];for(let r=0;r<e.length;r++){const o=e[r],a=te(o.text);if(a.length===0)continue;const i=o.start+o.duration;let c=0;const f=[];for(const p of t){if(p.start+p.duration<o.start-.25||p.start>i+.25)continue;if(c>=a.length)break;const h=te(Le(p.text).replace(/^>>\s*/,"")),d=wt(a,c,h);if(!d||d.length===0)continue;const g=c;c+=d.length;const b=c,S=f[f.length-1],C=S?S.start+S.duration:o.start,T=Math.max(p.start,o.start,C),U=Math.min(Math.max(p.start+p.duration,T+.5),i),V=Y(d).trim();V&&f.push({start:T,duration:Math.max(.5,U-T),text:V,translationSourceText:o.text,translationGroupId:r,translationStartRatio:g/a.length,translationEndRatio:b/a.length})}if(c<a.length){const p=c,l=a.slice(c),h=f[f.length-1],d=h?Math.min(i,h.start+h.duration):o.start,g=Y(l).trim();g&&f.push({start:d,duration:Math.max(.5,i-d),text:g,translationSourceText:o.text,translationGroupId:r,translationStartRatio:p/a.length,translationEndRatio:1})}if(f.length===0){n.push({...o,translationSourceText:o.text,translationGroupId:r,translationStartRatio:0,translationEndRatio:1});continue}n.push(..._t(f))}return Ie(n)}function wt(e,t,n){for(let r=0;r<n.length;r++){if(A(n[r]??"")!==A(e[t]??""))continue;const o=[];let a=t,i=r;for(;a<e.length&&i<n.length&&A(n[i]??"")===A(e[a]??"");)o.push(e[a]),a++,i++;if(o.length>0)return o}return null}function _t(e){const t=[];for(const n of e){const r=t[t.length-1],o=te(n.text).length;r&&r.translationGroupId===n.translationGroupId&&o<=2&&n.start-(r.start+r.duration)<.5?(r.text=`${r.text} ${n.text}`.trim(),r.duration=Math.max(r.duration,n.start+n.duration-r.start),r.translationEndRatio=n.translationEndRatio):t.push({...n})}return t}function Ie(e){const t=e.filter(r=>r.text.trim().length>0).map(r=>({...r})).sort((r,o)=>r.start-o.start||r.duration-o.duration),n=[];for(let r=0;r<t.length;r++){const o=t[r],a=t[r+1],i=o.start+o.duration;a&&a.start>o.start&&a.start<i&&(o.duration=Math.max(.15,a.start-o.start)),!(o.duration<=0)&&n.push(o)}return n}function yt(e,t){const n=e.start,r=e.start+e.duration,o=n+e.duration/2;let a=null;for(const i of t){const c=i.start,f=i.start+i.duration,p=Math.max(0,Math.min(r,f)-Math.max(n,c)),l=o>=c&&o<f,h=Math.max(Math.abs(o-c),Math.abs(o-f)),d=p+(l?10:0)-h*.001;d>0&&(!a||d>a.score)&&(a={cue:i,score:d})}return a?.cue.text.trim()??""}function Re(e,t,n,r){const o=t();if(!o)return;let a=vt(o.tokens,r);if(a===-1&&St(o,r)&&(a=xt(o.tokens,r)),a===-1||a>=o.tokens.length-1){a===o.tokens.length-1&&(se(e,o.start,o.end,o.tokens),n(null));return}const i=o.tokens.slice(0,a+1),c=o.tokens.slice(a+1),f=i.length/o.tokens.length,p=o.start+(o.end-o.start)*f;se(e,o.start,p,i),n({start:p,end:o.end,tokens:c})}function vt(e,t){return e.findIndex((n,r)=>{if(!/[.!?。？！]\s*$/.test(n)||Ae(n,t))return!1;const o=e.slice(r+1);return!(o.length>0&&Me(e.slice(0,r+1),o,0,t))})}function St(e,t){const n=Y(e.tokens);return e.tokens.length>t.maxSentenceWords||n.length>t.maxSentenceChars||e.end-e.start>t.maxSentenceDuration}function xt(e,t){const n=Math.min(8,e.length-1),r=Math.min(e.length-2,t.maxSentenceWords);for(let o=r;o>=n;o--)if(/[,;:]\s*$/.test(e[o]??""))return o;for(let o=r;o>=n;o--)if(t.softSplitWords.has(A(e[o]??"")))return o;return Math.min(r,Math.max(n,e.length-2))}function Ae(e,t){const n=e.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}.]+$/gu,"");return t.abbreviationRegex.test(n)}function Me(e,t,n,r){const o=A(e[e.length-1]??""),a=A(t[0]??"");return!o||!a||n>r.hardGapSeconds?!1:r.endWords.has(o)||r.startWords.has(a)}function Tt(e,t,n=2){return e.length===0?[]:e.filter(o=>{const a=o.start+o.duration;return t>=o.start&&t<a}).sort((o,a)=>o.start-a.start).slice(-n)}function kt(e,t){let n=null;return(...o)=>{n!==null&&clearTimeout(n),n=setTimeout(()=>{e(...o),n=null},t)}}function ie(e){try{const t=new URL(e);return(t.hostname==="www.youtube.com"||t.hostname==="m.youtube.com"||t.hostname==="youtube.com")&&t.pathname==="/watch"&&t.searchParams.has("v")}catch{return!1}}function P(e){return e.match(/[?&]v=([a-zA-Z0-9_-]{11})/)?.[1]??null}function Et(){return{looping:!1,segment:null,speed:1}}function Ct(e,t){return{...e,looping:!0,segment:t}}function Lt(){return{looping:!1,segment:null,speed:1}}function It(e,t){if(!e.looping||!e.segment)return!1;const n=e.segment.start+e.segment.duration;return t>=n}const Rt="langtube_v1",At=["licenseKey","licenseStatus","licenseType","licenseLastVerified","_lc"];async function Mt(){const e=await chrome.storage.local.get([...At]),{licenseKey:t,licenseStatus:n,licenseType:r,licenseLastVerified:o,_lc:a}=e;if(!t||n!=="active"||!r||!o)return!1;const i=Pt(t,n,r,o);return a===i}function Pt(e,t,n,r){const o=`${Rt}_${e}|${n}|${t}|${r}`;return $t(o).toString(36)}function $t(e){let t=0;for(let n=0;n<e.length;n++)t=(t<<5)-t+e.charCodeAt(n),t|=0;return t>>>0}function Ot(e){const n=e.toLowerCase().replace(/^[^a-z]+/,"").replace(/[^a-z']+$/,"");return/[a-z]/.test(n)?n:""}function Pe(e){return new Promise((t,n)=>{e.onsuccess=()=>t(e.result),e.onerror=()=>n(e.error)})}function $e(e){return new Promise((t,n)=>{e.oncomplete=()=>t(),e.onerror=()=>n(e.error)})}let ne=null;async function Oe(){if(ne)return ne;const e=indexedDB.open(Je,1);return e.onupgradeneeded=()=>{const t=e.result;if(t.objectStoreNames.contains(ye)||t.createObjectStore(ye,{keyPath:"key"}).createIndex("by-cachedAt","cachedAt",{unique:!1}),t.objectStoreNames.contains(W)||t.createObjectStore(W,{keyPath:"key"}).createIndex("by-lastAccessedAt","lastAccessedAt",{unique:!1}),!t.objectStoreNames.contains(ve)){const n=t.createObjectStore(ve,{keyPath:"id"});n.createIndex("by-yearMonth","yearMonth",{unique:!1}),n.createIndex("by-savedAt","savedAt",{unique:!1}),n.createIndex("by-word","word",{unique:!1})}},ne=await Pe(e),ne}async function Ft(e){const n=(await Oe()).transaction(W,"readwrite"),r=n.objectStore(W),o=await Pe(r.get(e));return o?(o.lastAccessedAt=Date.now(),r.put(o),await $e(n),o.result):null}async function Ut(e,t){const n=await Oe(),r=Date.now(),o=n.transaction(W,"readwrite");o.objectStore(W).put({key:e,result:t,lastAccessedAt:r}),await $e(o)}function $(e){return e.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}const Nt=8;function Bt(e,t){const n=e.top-t.top,r=e.left-t.left+e.width/2,a=t.height-n+Nt,i=140;let c=r-i;c<0&&(c=0);const f=t.width-i*2;return c>f&&(c=f),{bottom:a,left:c}}function Dt(e,t,n){const r=$(t);if("error"in e){const a=`https://www.google.com/search?q=define+${encodeURIComponent(t)}`;return`
      <div class="word-popup-header">
        <span class="word-popup-word">${r}</span>
      </div>
      <div class="word-popup-error">
        Definition not found.
        <a href="${$(a)}" target="_blank" rel="noopener noreferrer"
           class="word-popup-google-link">Search on Google</a>
      </div>
    `}const o=[];if(o.push('<div class="word-popup-header">'),o.push(`<span class="word-popup-word">${$(e.word)}</span>`),e.phonetic&&o.push(`<span class="word-popup-phonetic">${$(e.phonetic)}</span>`),e.audioUrl&&o.push(`<button class="word-popup-audio" data-audio-url="${$(e.audioUrl)}" title="Play pronunciation">&#128264;</button>`),o.push("</div>"),e.meanings.length>0){o.push('<div class="word-popup-meanings">');for(const a of e.meanings){o.push(`<span class="word-popup-pos">${$(a.partOfSpeech)}</span>`);const i=a.definitions[0];i&&(o.push(`<div class="word-popup-definition">${$(i.definition)}</div>`),i.example&&o.push(`<div class="word-popup-example">"${$(i.example)}"</div>`))}o.push("</div>")}return n&&o.push(`<div class="word-popup-context-translation">${$(n)}</div>`),o.push(`<button class="word-popup-save" data-word="${r}" title="Save to vocabulary">+</button>`),o.join(`
`)}const zt="https://extpilot.com/feedback/";function Gt(e,t){const n={reviewPrompt:{root:"ep-growth-review-prompt",title:"ep-growth-review-prompt__title",body:"ep-growth-review-prompt__body",actions:"ep-growth-review-prompt__actions",primaryButton:"ep-growth-btn ep-growth-btn--primary",secondaryButton:"ep-growth-btn ep-growth-btn--secondary",quietButton:"ep-growth-btn ep-growth-btn--quiet",link:"ep-growth-link",footer:"ep-growth-review-prompt__footer"},sharePanel:{root:"ep-growth-share-panel",title:"ep-growth-share-panel__title",body:"ep-growth-share-panel__body",actions:"ep-growth-share-panel__actions",primaryButton:"ep-growth-btn ep-growth-btn--secondary",secondaryButton:"ep-growth-btn ep-growth-btn--secondary",quietButton:"ep-growth-btn ep-growth-btn--quiet",link:"ep-growth-link",footer:"ep-growth-share-panel__footer"},brandFooter:{root:"ep-growth-brand-footer",title:"ep-growth-brand-footer__brand",body:"ep-growth-brand-footer__disclaimer",actions:"ep-growth-brand-footer__actions",primaryButton:"ep-growth-link",secondaryButton:"ep-growth-link",quietButton:"ep-growth-link",link:"ep-growth-link",footer:"ep-growth-brand-footer__line"}};function r(){return{successCount:0,activeSessionCount:0,reviewPromptCount:0,reviewState:"not_eligible",shareCount:0,footerIncludedCount:0,footerRemovedCount:0,qualifiedSuccessSessionIds:[]}}async function o(){const s=await chrome.storage.local.get("growth.flywheelState");return Bn(s["growth.flywheelState"])}async function a(s){await chrome.storage.local.set({"growth.flywheelState":s})}async function i(s){const u=await o(),m=u.qualifiedSuccessSessionIds??[];return m.includes(s.sessionId)||(u.qualifiedSuccessSessionIds=[...m,s.sessionId].slice(-25),u.successCount+=1,u.lastSuccessAt=new Date().toISOString()),s.hasNegativeSignal&&(u.lastNegativeSignalAt=new Date().toISOString()),await a(u),u}async function c(s){return i(Ue(s))}async function f(){const s=await o();return s.activeSessionCount+=1,await a(s),s}function p(s,u){const m=K(u)?Ue(u):u;if(s.reviewState==="reviewed")return{eligible:!1,trigger:"not_eligible",reason:"review_confirmed"};if(s.lastReviewImpressionSessionId===m.sessionId)return{eligible:!1,trigger:"not_eligible",reason:"already_prompted_for_result"};if(m.resultCount<=0)return{eligible:!1,trigger:"not_eligible",reason:K(u)?"empty_export":"empty_result"};if(m.reason==="limit_reached"||m.isPartial)return{eligible:!1,trigger:"not_eligible",reason:(K(u),"partial_or_limit_reached")};if(m.hasNegativeSignal)return{eligible:!1,trigger:"not_eligible",reason:"negative_signal"};const j=e.thresholds.highValueResultCount;return typeof j=="number"&&m.resultCount>=j?{eligible:!0,trigger:K(u)?"high_value_export":"high_value_result"}:s.successCount>=e.thresholds.reviewSuccessCount?{eligible:!0,trigger:K(u)?"export_completed":"core_result_completed"}:s.activeSessionCount>=e.thresholds.reviewActiveSessions?{eligible:!0,trigger:K(u)?"export_completed":"core_result_completed"}:{eligible:!1,trigger:"not_eligible",reason:"threshold_not_met"}}function l(s=navigator.userAgent){return s.includes("Edg/")?{store:"edge_addons",browserTarget:"edge",storeResolutionSource:"user_agent"}:s.includes("Chrome/")?{store:"chrome_web_store",browserTarget:"chrome",storeResolutionSource:"user_agent"}:/Chromium|Brave|OPR\/|Opera|Vivaldi|Arc\//.test(s)?{store:"chrome_web_store",browserTarget:"chrome",storeResolutionSource:"chromium_default"}:{store:"website",browserTarget:"unknown",storeResolutionSource:"fallback"}}function h(s){return s==="edge_addons"&&e.urls.edgeReview?e.urls.edgeReview:s==="chrome_web_store"&&e.urls.chromeReview?e.urls.chromeReview:e.urls.product}function d(s){const u=new URL(e.urls.product);return u.searchParams.set("utm_source",s),u.searchParams.set("utm_medium","product_growth"),u.searchParams.set("utm_campaign",`${e.pluginId}_share_panel`),u.searchParams.set("utm_content",e.promptVariant),u.toString()}function g(s){const u=d(s);return s==="x"?`https://twitter.com/intent/tweet?text=${encodeURIComponent(e.copy.shareText)}&url=${encodeURIComponent(u)}`:s==="reddit"?`https://www.reddit.com/submit?title=${encodeURIComponent(e.copy.shareText)}&url=${encodeURIComponent(u)}`:s==="facebook"?`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(u)}`:`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(u)}`}function b(){return[{channel:"x",label:"X",url:g("x")},{channel:"reddit",label:"Reddit",url:g("reddit")},{channel:"facebook",label:"Facebook",url:g("facebook")},{channel:"linkedin",label:"LinkedIn",url:g("linkedin")},{channel:"copy_link",label:"Copy link",url:d("copy_link")}]}function S(){const s=d("copy_link");return{title:`Share ${e.pluginName}`,body:"Share this tool without including any user data.",targets:b(),copyText:e.copy.shareText,copyUrl:s,copyClipboardText:`${e.copy.shareText} ${s}`,webShareLabel:"Share"}}function C(s){const u=l(),m=new URL(zt);return m.searchParams.set("product",e.pluginSlug),m.searchParams.set("source",s.source),m.searchParams.set("type",s.type),m.searchParams.set("subject",Fe(s.subject,e.copy.feedbackSubject,e.privacy?.sensitiveUrlHosts)),m.searchParams.set("version",s.version??Ne()??"unknown"),s.extensionId&&m.searchParams.set("extensionId",s.extensionId),m.searchParams.set("browser",s.browser??u.browserTarget),m.toString()}function T(s){return{productLabel:s.productLabel??`${e.pluginName} by`,brandLabel:"ExtPilot",productUrl:e.urls.product,feedbackLabel:s.feedbackLabel??"Feedback",feedbackUrl:C({source:s.source,type:s.feedbackType??"other",subject:e.copy.feedbackSubject,extensionId:s.extensionId??void 0,browser:s.browser}),disclaimer:s.disclaimer}}function U(s,u){const m=p(s,u),j=l();return{visible:m.eligible,title:`Enjoying ${e.pluginName}?`,body:"A quick review helps more people find this tool.",rateNowLabel:"Rate now",reviewedLabel:"I reviewed",closeLabel:"Close",reviewUrl:h(j.store),store:j.store,browserTarget:j.browserTarget,storeResolutionSource:j.storeResolutionSource,trigger:m.trigger,reason:m.reason}}function V(s="Rate Us"){const u=l();return{label:s,url:h(u.store),store:u.store,browserTarget:u.browserTarget,storeResolutionSource:u.storeResolutionSource}}function we(){return n}async function ae(s){const u=C(s);try{await chrome.tabs.create({url:u})}catch(m){return console.warn("[growth] feedback tab open failed",m),null}return await R("feedback_opened",{surface:"feedback_link",trigger:"feedback_click",channel:"website",outcome:"feedback_page_opened",url_target:u,usage_count:s.usageCount??0,session_count:s.sessionCount??0,plan:s.plan??"unknown",result_type:s.resultType??"feedback",source_surface:s.source,feedback_type:s.type}),u}async function L(s){try{await chrome.tabs.create({url:s.url})}catch(u){return console.warn("[growth] website tab open failed",u),null}return await R("growth_website_open",{surface:s.surface,trigger:s.trigger??(s.surface==="brand_footer"?"brand_footer_click":"website_click"),channel:"website",outcome:"website_opened",url_target:s.url,source_surface:s.source}),s.url}async function R(s,u={}){const m=l();await t(s,{plugin_id:e.pluginId,plugin_name:e.pluginName,event_version:e.eventVersion,browser_target:m.browserTarget,store:m.store,store_resolution_mode:"runtime",store_resolution_source:m.storeResolutionSource,extension_version:Ne(),experiment_id:e.experimentId,prompt_variant:e.promptVariant,locale:navigator.language||"unknown",...u})}async function _e(s){const u=await o();return u.lastReviewImpressionSessionId!==s&&(u.reviewPromptCount+=1,u.lastReviewImpressionAt=new Date().toISOString(),u.lastReviewImpressionSessionId=s),u.reviewState="prompted",await a(u),u}async function On(){const s=await o();return s.reviewState="review_page_opened",await a(s),s}async function Fn(){const s=await o();return s.reviewState="reviewed",await a(s),s}async function Un(){return o()}async function Nn(){const s=await o();return s.shareCount+=1,await a(s),s}return{config:e,getDefaultFlywheelState:r,getFlywheelState:o,setFlywheelState:a,recordQualifiedCoreResult:i,recordQualifiedExport:c,recordActiveFlywheelSession:f,canShowReviewPrompt:p,resolveStoreTarget:l,getReviewUrl:h,buildProductUrl:d,buildShareUrl:g,buildShareTargets:b,buildSharePanelModel:S,buildFeedbackUrl:C,buildBrandFooterModel:T,buildReviewPromptModel:U,buildRateUsLinkModel:V,getGrowthUiTokens:we,sanitizeFeedbackSubject:Fe,openFeedbackAndTrack:ae,openWebsiteAndTrack:L,trackFlywheelEvent:R,markReviewPromptShown:_e,markReviewOpened:On,markReviewConfirmed:Fn,markReviewClosed:Un,incrementShareCount:Nn};function Bn(s){return{...r(),...s,successCount:Number(s?.successCount??0),activeSessionCount:Number(s?.activeSessionCount??0),reviewPromptCount:Number(s?.reviewPromptCount??0),reviewState:qt(s?.reviewState),shareCount:Number(s?.shareCount??0),footerIncludedCount:Number(s?.footerIncludedCount??0),footerRemovedCount:Number(s?.footerRemovedCount??0),qualifiedSuccessSessionIds:s?.qualifiedSuccessSessionIds??[]}}}function qt(e){return e==="reviewed"?"reviewed":e==="opened"||e==="review_page_opened"?"review_page_opened":e==="prompted"?"prompted":e==="eligible"?"eligible":"not_eligible"}function Fe(e,t,n=[]){const r=t.trim()||"Feedback for ExtPilot";let o=String(e||"");o=o.replace(/\b(?:https?|chrome-extension|file):\/\/\S+/gi," "),o=o.replace(/\b(license|api|token|secret|password)(?:[_-]?key)?\s*[:=]\s*\S+/gi,"$1=[redacted]");for(const a of n)o=o.replace(new RegExp(`\\b(?:www\\.)?${Ht(a)}\\/\\S+`,"gi")," ");return o=o.replace(/@\w[\w.]{1,29}\b/g,"[redacted]"),o=o.replace(/\b(username|user|profile|account|id|userId)\s*[:=#-]?\s*[A-Za-z0-9_.-]{2,}\b/gi,"$1 [redacted]"),o=o.replace(/\b\d{8,}\b/g,"[redacted]"),o=o.replace(/\b[A-Za-z0-9_-]{16,}\b/g,"[redacted]"),o=o.replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,"[redacted]"),o=o.replace(/\+?\d[\d\s().-]{8,}\d/g,"[redacted]"),o=o.split(/[\r\n]+/).map(a=>(a.match(/[,\t;]/g)||[]).length>=3?"[redacted]":a).join(" "),o=o.replace(/\s+/g," ").trim(),(!o||o==="[redacted]")&&(o=r),o.length>90&&(o=`${o.slice(0,87).trimEnd()}...`),o}function K(e){return"rowsExported"in e}function Ue(e){return{sessionId:e.sessionId,resultCount:e.rowsExported,resultType:e.mode,coreAction:"export_completed",reason:e.reason,isPartial:e.isPartial,plan:e.plan,targetType:e.targetType}}function Ne(){try{return chrome.runtime?.getManifest?.().version??null}catch{return null}}function Ht(e){return e.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")}const Vt=new Set(["ad_activeview","ad_click","ad_exposure","ad_query","ad_reward","adunit_exposure","app_clear_data","app_exception","app_install","app_remove","app_store_refund","app_update","app_upgrade","dynamic_link_app_open","dynamic_link_app_update","dynamic_link_first_open","error","firebase_campaign","firebase_in_app_message_action","firebase_in_app_message_dismiss","firebase_in_app_message_impression","first_open","first_visit","in_app_purchase","notification_dismiss","notification_foreground","notification_open","notification_receive","notification_send","os_update","session_start","user_engagement"]),jt=["license_key","licenseKey","api_key","apiKey","token","secret","password","email","customerEmail","profile_url","profileUrl","profile_pic_url","public_email","public_phone_number","public_phone","contact_phone_number","whatsapp_number","biography","bio","username","full_name","fullName"];function Wt(e){const t=new Set([...jt,...e.blockedParamKeys??[]]);let n=Promise.resolve();async function r(){const l=await chrome.storage.local.get("growthInstallId");if(l.growthInstallId)return l.growthInstallId;const h=crypto.randomUUID();return await chrome.storage.local.set({growthInstallId:h}),h}async function o(l,h={}){return n=n.catch(()=>{}).then(()=>a(l,h)),n}async function a(l,h={}){i(l);const d=await r(),g={id:crypto.randomUUID(),name:l,product_id:e.productId,install_id:d,created_at:new Date().toISOString(),params:p({ext_id:e.productId,version:e.getVersion(),install_id:d,...h})},S=[...(await chrome.storage.local.get("growthEventQueue")).growthEventQueue??[],g].slice(-200);await chrome.storage.local.set({growthEventQueue:S});try{await c()}catch(C){console.warn("[core-event-tracking] flush failed; event kept in queue",C)}}function i(l){if(Vt.has(l))throw new Error(`Reserved GA4 Measurement Protocol event name is not allowed: ${l}`)}async function c(l=e.endpoint){if(!l)return;const d=(await chrome.storage.local.get("growthEventQueue")).growthEventQueue??[];if(d.length===0)return;const g=d.slice(0,e.flushBatchSize),b=await fetch(l,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({events:g})});if(!b.ok)throw new Error(`Core event tracking flush failed: ${b.status}`);await chrome.storage.local.set({growthEventQueue:d.slice(g.length)})}async function f(){return(await chrome.storage.local.get("growthFirstOpenAt")).growthFirstOpenAt?!1:(await chrome.storage.local.set({growthFirstOpenAt:Date.now()}),!0)}function p(l){const h={};for(const[d,g]of Object.entries(l))t.has(d)||g!==void 0&&(typeof g=="string"||typeof g=="number"||typeof g=="boolean"||g===null)&&(h[d]=g);return h}return{trackEvent:o,flushEvents:c,getOrCreateInstallId:r,markExtensionOpen:f}}const N=Wt({productId:"ext-005",endpoint:"https://extpilot-growth-tracking.hellopipichong.workers.dev/collect",debugMode:!1,queueLimit:200,flushBatchSize:20,getVersion:Kt,blockedParamKeys:["video_url","videoUrl","video_title","videoTitle","subtitle_text","subtitleText","translated_text","translatedText","context_sentence","contextSentence","word","definition","example","audio_url","audioUrl","notion_token","notionToken"]}).trackEvent;function Kt(){try{return chrome.runtime.getManifest().version||null}catch{return null}}const Yt="https://extpilot.com/langtube/",Xt="growthFlywheelEvents",Be="growthFlywheelEvent.",oe="growth.langtube.subtitleVideos";let De=Promise.resolve();const le=Gt({pluginId:"ext-005",pluginSlug:"langtube",pluginName:"LangTube",eventVersion:"1",promptVariant:"langtube_growth_v1",experimentId:"langtube_growth_flywheel_20260512",urls:{product:Yt},thresholds:{reviewSuccessCount:3,reviewActiveSessions:3,highValueResultCount:20},copy:{shareText:"Learn English with YouTube using bilingual subtitles and a vocabulary book.",feedbackSubject:"LangTube feedback",feedbackErrorSubject:"LangTube issue report"},privacy:{sensitiveUrlHosts:["youtube.com","www.youtube.com","youtu.be"]}},Jt);async function Jt(e,t={}){const n=an(t),r={eventName:e,surface:String(n.surface??n.source_surface??"unknown"),timestamp:Date.now(),version:un(),payload:n},o=De.catch(()=>{}).then(()=>nn(r));De=o.catch(()=>{}),await o}async function ce(e){await N("target_detected",{surface:"content",target_type:"youtube_video",source:e.source,result_count:e.cueCount}),await N("core_task_started",{surface:"content",task_type:"subtitle_translation",target_type:"youtube_video",mode:e.source,target_language:e.targetLanguage,result_count:e.cueCount})}async function ze(e){if(!e.videoId||e.cueCount<=0)return;const t=`subtitle:${e.videoId}`;await rn(t)||(await le.trackFlywheelEvent("subtitle_translation_completed",{surface:"content",result_type:"subtitle_translation",result_count:e.cueCount}),await N("core_task_completed",{surface:"content",task_type:"subtitle_translation",target_type:"youtube_video",result_type:"bilingual_subtitles",result_count:e.cueCount,is_partial:e.isPartial??!1}))}async function O(e){await N("core_task_failed",{surface:"content",task_type:"subtitle_translation",target_type:"youtube_video",mode:e.source??"unknown",error_type:e.errorType,recoverable:e.recoverable??!0})}async function Qt(){await N("core_task_started",{surface:"content",task_type:"subtitle_lookup",target_type:"subtitle_word",mode:"dictionary_lookup"})}async function Zt(){await tn({sessionId:cn("lookup"),resultCount:1,resultType:"subtitle_lookup",coreAction:"subtitle_lookup_completed",plan:"free",targetType:"youtube_subtitle"},"subtitle_lookup_completed","content"),await N("core_task_completed",{surface:"content",task_type:"subtitle_lookup",target_type:"subtitle_word",result_type:"dictionary_definition",result_count:1})}async function en(e){await N("core_task_failed",{surface:"content",task_type:"subtitle_lookup",target_type:"subtitle_word",error_type:e,recoverable:!0})}async function tn(e,t,n){await le.recordQualifiedCoreResult(e),await le.trackFlywheelEvent(t,{surface:n,result_type:e.resultType,result_count:e.resultCount,core_action:e.coreAction,plan:e.plan,target_type:e.targetType})}async function nn(e){const t=`${e.timestamp}.${Math.random().toString(36).slice(2,10)}`,n=`${Be}${t}`;await chrome.storage.local.set({[n]:e}),await on()}async function on(){const e=await chrome.storage.local.get(null),t=Object.entries(e).filter(([a,i])=>a.startsWith(Be)&&sn(i)).map(([a,i])=>({key:a,record:i})).sort((a,i)=>a.record.timestamp-i.record.timestamp),n=t.slice(-100),r=new Set(n.map(a=>a.key)),o=t.filter(a=>!r.has(a.key)).map(a=>a.key);o.length>0&&await chrome.storage.local.remove(o),await chrome.storage.local.set({[Xt]:n.map(a=>a.record)})}async function rn(e){const t=await chrome.storage.local.get(oe),n=Array.isArray(t[oe])?t[oe]:[];return n.includes(e)?!0:(await chrome.storage.local.set({[oe]:[...n,e].slice(-50)}),!1)}function an(e){const t={};for(const[n,r]of Object.entries(e))r==null||typeof r=="boolean"||typeof r=="number"?t[n]=r:t[n]=ln(r);return t}function sn(e){return!!(e&&typeof e=="object"&&typeof e.eventName=="string"&&typeof e.timestamp=="number")}function ln(e){return e.replace(/\b(?:https?|chrome-extension|file):\/\/\S+/gi,"[redacted-url]").replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,"[redacted-email]").replace(/\b(?:license|api|token|secret|password)[_-]?(?:key)?\s*[:=]\s*\S+/gi,"[redacted-secret]").slice(0,120)}function cn(e){return`${e}:${Date.now()}:${Math.random().toString(36).slice(2,8)}`}function un(){try{return chrome.runtime.getManifest().version}catch{return"unknown"}}let F=null,M=0,_=[],B=!1,w=null,v=null,D=null,k=null,X="",E=null,z=null,G=null,q=null,I=nt.targetLanguage,y=Et(),ue=!1,H=null,Ge="not_video_page";function x(e,t){Ge=e;const n=t!=null?{status:e,progress:t}:e;chrome.storage.local.set({subtitleStatus:n}).catch(()=>{})}const dn=`
  :host {
    all: initial;
    display: block;
    position: absolute;
    bottom: 24px;
    left: 50%;
    transform: translateX(-50%);
    max-width: 88%;
    z-index: 61;
    pointer-events: auto;
    font-family: 'YouTube Noto', Roboto, Arial, sans-serif;
    --sub-size: 18px;
  }

  #langtube-subtitle-container {
    background: rgba(8, 8, 8, 0.76);
    border-radius: 8px;
    padding: 8px 18px 10px;
    text-align: center;
    border-left: var(--sentence-highlight-border, 3px solid #4CAF50);
    padding-left: 16px;
    transition: opacity 0.15s ease, border-left 0.15s ease;
    opacity: 1;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35);
  }

  #langtube-subtitle-container.fade-out {
    opacity: 0;
  }

  .subtitle-original {
    color: #ffffff;
    font-size: var(--sub-size);
    line-height: 1.22;
    margin-bottom: 3px;
    font-weight: 600;
    text-shadow: 0 1px 2px rgba(0, 0, 0, 0.85);
  }

  .subtitle-translated {
    color: #4CAF50;
    font-size: calc(var(--sub-size) * 1.17);
    line-height: 1.2;
    font-weight: 700;
    text-shadow: 0 1px 2px rgba(0, 0, 0, 0.85);
    direction: rtl;
    unicode-bidi: embed;
  }
  .aw-sentence-current {
    border-left: 3px solid #4CAF50;
  }

  .clickable-word {
    cursor: pointer;
    border-radius: 2px;
    transition: background-color 0.1s;
  }

  .clickable-word:hover {
    background-color: rgba(255, 255, 255, 0.2);
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  /* Sentence loop icon (T09) */
  .loop-icon {
    cursor: pointer;
    opacity: 0.6;
    transition: opacity 0.15s;
    display: inline-block;
    margin-left: 8px;
    font-size: 14px;
    vertical-align: middle;
    user-select: none;
  }

  .loop-icon:hover {
    opacity: 1;
  }

  .loop-icon.active {
    opacity: 1;
    color: #4FC3F7;
  }

  /* Loop control bar (T09) */
  .loop-controls {
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 6px;
    margin-top: 6px;
    padding: 4px 8px;
    background: rgba(0, 0, 0, 0.85);
    border-radius: 6px;
  }

  .loop-controls button {
    all: unset;
    cursor: pointer;
    color: #B0C4DE;
    font-size: 12px;
    padding: 2px 8px;
    border-radius: 4px;
    transition: background-color 0.1s, color 0.1s;
    user-select: none;
  }

  .loop-controls button:hover {
    background: rgba(255, 255, 255, 0.15);
  }

  .loop-controls button.active-speed {
    color: #4FC3F7;
    background: rgba(79, 195, 247, 0.15);
  }

  .loop-controls button.stop-btn {
    color: #EF5350;
  }

  .loop-controls button.stop-btn:hover {
    background: rgba(239, 83, 80, 0.15);
  }

  /* Fullscreen adaptation */
  :host(.fullscreen) {
    bottom: 34px;
    max-width: 90%;
  }

  :host(.fullscreen) .subtitle-original {
    font-size: calc(var(--sub-size) * 1.25);
  }

  :host(.fullscreen) .subtitle-translated {
    font-size: calc(var(--sub-size) * 1.42);
  }

  /* Word popup (T06) */
  #langtube-word-popup {
    position: absolute;
    background: #1a1a2e;
    border-radius: 8px;
    padding: 12px;
    max-width: 280px;
    width: 280px;
    max-height: 200px;
    overflow-y: auto;
    z-index: 65;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.5);
    font-family: 'YouTube Noto', Roboto, Arial, sans-serif;
    text-align: left;
    pointer-events: auto;
  }

  .word-popup-header {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-bottom: 8px;
    flex-wrap: wrap;
  }

  .word-popup-word {
    color: #ffffff;
    font-size: 18px;
    font-weight: bold;
  }

  .word-popup-phonetic {
    color: #888888;
    font-size: 14px;
  }

  .word-popup-audio {
    background: none;
    border: none;
    cursor: pointer;
    font-size: 16px;
    padding: 2px 4px;
    border-radius: 4px;
    color: #ffffff;
  }

  .word-popup-audio:hover {
    background: rgba(255, 255, 255, 0.15);
  }

  .word-popup-meanings {
    margin-bottom: 8px;
  }

  .word-popup-pos {
    color: #4CAF50;
    font-size: 12px;
    font-style: italic;
    display: block;
    margin-bottom: 4px;
  }

  .word-popup-definition {
    color: #ffffff;
    font-size: 14px;
    line-height: 1.4;
    margin-bottom: 4px;
  }

  .word-popup-example {
    color: #aaaaaa;
    font-size: 13px;
    font-style: italic;
    line-height: 1.3;
  }

  .word-popup-context-translation {
    color: #B0C4DE;
    font-size: 12px;
    line-height: 1.3;
    margin-top: 8px;
    padding-top: 8px;
    border-top: 1px solid rgba(255, 255, 255, 0.1);
  }

  .word-popup-error {
    color: #aaaaaa;
    font-size: 14px;
    line-height: 1.4;
  }

  .word-popup-google-link {
    color: #4CAF50;
    text-decoration: underline;
    display: block;
    margin-top: 4px;
  }

  .word-popup-save {
    position: absolute;
    top: 8px;
    right: 8px;
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: #4CAF50;
    color: #ffffff;
    border: none;
    cursor: pointer;
    font-size: 16px;
    font-weight: bold;
    line-height: 24px;
    text-align: center;
    padding: 0;
  }

  .word-popup-save:hover {
    background: #66BB6A;
  }
`;function re(){const e=document.querySelector("#movie_player");if(!e)return!1;pn(),v=document.createElement("div"),v.id="langtube-subtitle-host",e.appendChild(v),w=v.attachShadow({mode:"closed"});const t=document.createElement("style");t.textContent=dn,w.appendChild(t);const n=document.createElement("div");return n.id="langtube-subtitle-container",w.appendChild(n),fn(),Mn(),Rn(),chrome.storage.local.get(["subtitleFontSize","sentenceHighlight"],function(r){if(r.subtitleFontSize&&v)v.style.setProperty("--sub-size",r.subtitleFontSize+"px");if(r.sentenceHighlight===false&&v)v.style.setProperty("--sentence-highlight-border","none");else if(v)v.style.removeProperty("--sentence-highlight-border")}),!0}function pn(){D&&(D.disconnect(),D=null),v?.parentElement&&v.parentElement.removeChild(v),w=null,v=null}function fn(){v?.parentElement&&(D=new MutationObserver(e=>{for(const t of e)for(const n of t.removedNodes)if(n===v){console.warn("[AraSub] Shadow host removed, remounting..."),D?.disconnect(),D=null,w=null,v=null,re()&&k&&J(k);return}}),D.observe(v.parentElement,{childList:!0}))}function J(e,t){if(!w)return;const n=w.querySelector("#langtube-subtitle-container");n&&(Z(),n.classList.add("fade-out"),setTimeout(()=>{const o=(e.translatedText??"")||(Ge==="translating"?e.text:"");let a=dt(e.text,o,e);if(ue){const i=y.looping&&y.segment!==null&&y.segment.start===e.start&&y.segment.duration===e.duration;a+=`<span class="${i?"loop-icon active":"loop-icon"}" data-loop-start="${e.start}" data-loop-duration="${e.duration}" title="Loop this sentence">🔁</span>`,i&&(a+=Cn(y.speed))}n.innerHTML=a,n.classList.remove("fade-out")},40),k=e,X=t??He(e))}function qe(){if(!w)return;const e=w.querySelector("#langtube-subtitle-container");e&&(e.innerHTML=""),k=null,X=""}function He(e){return`${e.start}:${e.duration}:${e.text}`}function gn(e){const t=Tt(_,e,2);if(t.length===0)return null;const n=t.map(He).join("|");if(t.length===1)return{cue:t[0],key:n};const r=Math.min(...t.map(a=>a.start)),o=Math.max(...t.map(a=>a.start+a.duration));return{key:n,cue:{start:r,duration:Math.max(.5,o-r),text:t.map(a=>a.text).join(`
`),translatedText:t.map(a=>a.translatedText??"").join(`
`)}}}function de(e=!1){const t=document.querySelector("video");if(!t)return;const n=gn(_pt||t.currentTime);n&&(e||n.key!==X)?J(n.cue,n.key):!n&&k&&qe()}function pe(){Ve();const e=document.querySelector("video");if(!e)return;function t(){const n=document.querySelector("video");if(!n){E=null;return}const r=_pt||n.currentTime;if(It(y,r)&&y.segment){n.currentTime=y.segment.start,E=requestAnimationFrame(t);return}de(),n.paused?E=null:E=requestAnimationFrame(t)}G&&e.removeEventListener("play",G),q&&e.removeEventListener("seeked",q),G=()=>{E===null&&(E=requestAnimationFrame(t))},q=()=>{k=null,X="",E===null&&(E=requestAnimationFrame(t))},e.addEventListener("play",G),e.addEventListener("seeked",q),e.paused||(E=requestAnimationFrame(t))}function Ve(){E!==null&&(cancelAnimationFrame(E),E=null);const e=document.querySelector("video");e&&(G&&e.removeEventListener("play",G),q&&e.removeEventListener("seeked",q)),G=null,q=null}function hn(){if(!v)return;!!document.fullscreenElement?v.classList.add("fullscreen"):v.classList.remove("fullscreen")}document.addEventListener("fullscreenchange",hn);const je=15,mn=200;async function fe(e,t,n){const r=wn(e);if(r.length===0){x("ready"),ze({videoId:F??P(window.location.href)??"",cueCount:_.length}),de(!0);return}x("translating",0);const o=[];for(let c=0;c<r.length;c+=je)o.push(r.slice(c,c+je));let a=0,i=0;for(const c of o){if(n!==M){console.log("[AraSub] Translation cancelled: video changed");return}try{const p=await chrome.runtime.sendMessage({type:"TRANSLATE",payload:{texts:c,targetLang:t}});if(p.success&&p.data){const h=p.data.translated.split(`
`);if(h.length===c.length)for(let d=0;d<c.length;d++)Ke(e,c[d],h[d].trim());else console.warn(`[AraSub] Batch line mismatch: expected ${c.length}, got ${h.length}`),await bn(e,c,t,n)===0&&i++}else i++}catch(p){i++,console.warn("[AraSub] Translation batch failed:",p)}de(!0),a++;const f=Math.round(a/o.length*100);x("translating",f),await yn(mn)}if(n===M){x("ready");const c=e.some(f=>f.translatedText);if(i>0&&!c){O({errorType:"translation_failed",source:"fallback",recoverable:!0});return}ze({videoId:F??P(window.location.href)??"",cueCount:_.length,isPartial:i>0})}}async function bn(e,t,n,r){let o=0;for(const a of t){if(r!==M)return o;try{const i=await chrome.runtime.sendMessage({type:"TRANSLATE",payload:{texts:[a],targetLang:n}});i.success&&i.data&&(Ke(e,a,i.data.translated.trim()),o++)}catch{}}return o}function We(e){return e.translationSourceText??e.text}function wn(e){const t=[],n=new Set;for(const r of e){if(r.translatedText)continue;const o=We(r);!o||n.has(o)||(n.add(o),t.push(o))}return t}function Ke(e,t,n){for(const r of e)We(r)===t&&(r.translatedText=_n(r,n));Q().catch(()=>{})}function _n(e,t){const n=t.trim();if(!n||e.translationStartRatio===void 0||e.translationEndRatio===void 0||e.translationStartRatio<=0&&e.translationEndRatio>=1)return n;if(/\s/.test(n)){const a=n.split(/\s+/).filter(Boolean),i=Math.floor(a.length*e.translationStartRatio),c=Math.max(i+1,Math.ceil(a.length*e.translationEndRatio));return a.slice(i,c).join(" ")}const r=Math.floor(n.length*e.translationStartRatio),o=Math.max(r+1,Math.ceil(n.length*e.translationEndRatio));return n.slice(r,o).trim()}function yn(e){return new Promise(t=>setTimeout(t,e))}async function Q(){const e=P(window.location.href)??F??"";if(!e||_.length===0)return;const t={videoId:e,title:document.title.replace(/\s*-\s*YouTube\s*$/i,"").trim()||"YouTube Video",targetLanguage:I,updatedAt:Date.now(),cues:_.map(n=>({start:n.start,duration:n.duration,text:n.text,translatedText:n.translatedText,translationSourceText:n.translationSourceText,translationGroupId:n.translationGroupId,translationStartRatio:n.translationStartRatio,translationEndRatio:n.translationEndRatio}))};await chrome.storage.local.set({currentSubtitleExport:t})}async function vn(e,t){B=!0,console.log(`[AraSub] Received pre-fetched XML (${e.length} bytes) for ${t.languageCode}`);const n=++M;try{if(_=ke(e),_.length===0){x("no_subtitle"),O({errorType:"empty_subtitle",source:"xml",recoverable:!0});return}if(console.log(`[AraSub] Parsed ${_.length} subtitle cues from pre-fetched XML`),n!==M)return;if(!w&&!re()){console.warn("[AraSub] Failed to mount Shadow DOM — #movie_player not found");return}pe();try{const r=await chrome.storage.sync.get("targetLanguage");r.targetLanguage&&(I=r.targetLanguage)}catch{}await Q(),ce({cueCount:_.length,targetLanguage:I,source:"xml"}),await fe(_,I,n),await Q()}catch(r){console.warn("[AraSub] handleSubtitleXML failed:",r),x("no_subtitle"),O({errorType:"xml_parse_or_translate_failed",source:"xml",recoverable:!0})}}async function Sn(e,t){B=!0,console.log(`[AraSub] Received pre-fetched json3 (${e.length} bytes) for ${t.languageCode}`);const n=++M;try{if(_=rt(e),_.length===0){x("no_subtitle"),O({errorType:"empty_subtitle",source:"json3",recoverable:!0});return}if(console.log(`[AraSub] Parsed ${_.length} display-timed cues from pre-fetched json3`),n!==M)return;if(!w&&!re()){console.warn("[AraSub] Failed to mount Shadow DOM — #movie_player not found");return}pe();try{const r=await chrome.storage.sync.get("targetLanguage");r.targetLanguage&&(I=r.targetLanguage)}catch{}if(t.translatedJson3&&xn(I)){const r=Tn(_,t.translatedJson3);console.log(`[AraSub] tlang: matched ${r}/${_.length} cues (${t.translatedTrack?.languageCode??"ar"})`)}else console.log("[AraSub] tlang: skipped — translatedJson3="+!!t.translatedJson3+" xn(I)="+xn(I));await Q(),ce({cueCount:_.length,targetLanguage:I,source:"json3"}),await fe(_,I,n),await Q()}catch(r){console.warn("[AraSub] handleSubtitleJson3 failed:",r),x("no_subtitle"),O({errorType:"json3_parse_or_translate_failed",source:"json3",recoverable:!0})}}function xn(e){return/^zh(?:-|$)/i.test(e)||e==="ar"}function Tn(e,t){return st(e,t)}async function kn(e){B=!0;const t=lt(e);if(!t){x("no_subtitle"),O({errorType:"subtitle_track_missing",source:"caption_track",recoverable:!0}),console.log("[AraSub] No English subtitle track found");return}console.log(`[AraSub] Selected track: ${t.name.simpleText} (${t.languageCode})`);const n=++M;try{const r=await fetch(t.baseUrl);if(!r.ok){console.warn(`[AraSub] Subtitle XML fetch failed: HTTP ${r.status}`),x("no_subtitle"),O({errorType:"caption_fetch_failed",source:"caption_track",recoverable:!0});return}const o=await r.text();if(n!==M)return;if(_=ke(o),_.length===0){x("no_subtitle"),O({errorType:"empty_subtitle",source:"caption_track",recoverable:!0});return}if(console.log(`[AraSub] Parsed ${_.length} subtitle cues`),!w&&!re()){console.warn("[AraSub] Failed to mount Shadow DOM — #movie_player not found");return}pe();try{const a=await chrome.storage.sync.get("targetLanguage");a.targetLanguage&&(I=a.targetLanguage)}catch{}ce({cueCount:_.length,targetLanguage:I,source:"caption_track"}),await fe(_,I,n)}catch(r){console.warn("[AraSub] Caption track processing failed:",r),x("no_subtitle"),O({errorType:"caption_track_processing_failed",source:"caption_track",recoverable:!0})}}function En(){const e=P(location.href);if(!ie(location.href)){F=null,Ye(),x("not_video_page");return}e!==F&&(console.log(`[AraSub] Video change detected: ${e}`),F=e,Ye(),B=!1,me())}function Ye(){M++,be(),Ve(),z&&(clearTimeout(z),z=null),qe(),_=[],k=null,X=""}const ge=kt(En,300);document.addEventListener("yt-navigate-finish",()=>{ge()}),window.addEventListener("popstate",()=>{ge()});let he=null;setInterval(()=>{const e=P(location.href);e!==he&&(he=e,ge())},500),window.addEventListener("message",e=>{if(e.source!==window)return;const t=e.data;if(t)if(t.type===Ze){const n=t.payload;vn(n.xml,n.track).catch(r=>{console.warn("[AraSub] handleSubtitleXML error:",r)})}else if(t.type===et){const n=t.payload;Sn(n.json3,{...n.track,translatedJson3:n.translatedJson3,translatedTrack:n.translatedTrack}).catch(r=>{console.warn("[AraSub] handleSubtitleJson3 error:",r)})}else if(t.type==="__ARA_TIMING__"){_pt=t.t;_ps=t.ps;}else t.type===Qe&&kn(t.payload).catch(n=>{console.warn("[AraSub] handleCaptionTracks error:",n)})});function me(){const e=P(location.href);setTimeout(()=>{!B&&P(location.href)===e&&(console.log("[AraSub] Fallback: requesting initial player data"),window.postMessage({type:tt},"*"))},Se),z&&clearTimeout(z),z=setTimeout(()=>{!B&&P(location.href)===e&&(console.warn("[AraSub] Fallback: no caption data received, marking no_subtitle"),x("no_subtitle")),z=null},Se+4e4)}function Cn(e){return`<div class="loop-controls">${[.75,1,1.25].map(r=>`<button class="loop-speed-btn ${r===e?"active-speed":""}" data-speed="${r}">${r}x</button>`).join("")}<button class="stop-btn loop-stop-btn">Stop</button></div>`}function be(){if(y.looping){const e=document.querySelector("video");e&&(e.playbackRate=1),y=Lt(),k&&J(k)}}function Ln(e){const t=document.querySelector("video");t&&(y=Ct(y,e),t.currentTime=e.start,t.paused&&t.play().catch(()=>{}),J(e))}function In(e){const t=document.querySelector("video");!t||!y.looping||(y={...y,speed:e},t.playbackRate=e,k&&J(k))}function Rn(){w&&w.addEventListener("click",e=>{const t=e.target;if(t.classList.contains("loop-icon")){e.stopPropagation();const n=t.dataset.loopStart,r=t.dataset.loopDuration;if(!n||!r)return;const o=parseFloat(n),a=parseFloat(r),i=_.find(c=>c.start===o&&c.duration===a);if(!i)return;y.looping&&y.segment!==null&&y.segment.start===i.start&&y.segment.duration===i.duration?be():Ln(i);return}if(t.classList.contains("loop-speed-btn")){e.stopPropagation();const n=t.dataset.speed;n&&In(parseFloat(n));return}if(t.classList.contains("loop-stop-btn")){e.stopPropagation(),be();return}})}function Z(){H&&(H.remove(),console.log("[AraSub] Word popup dismissed")),H=null}async function An(e){if(!w)return;const t=e.dataset.word;if(!t)return;const n=Ot(t);if(!n)return;const r=document.querySelector("video");r&&r.pause(),Z();let o;Qt();try{const g=await Ft(n);if(g)o=g;else{const b=await chrome.runtime.sendMessage({type:"LOOKUP_WORD",payload:{word:n}});b.success&&b.data?(o=b.data,await Ut(n,b.data).catch(()=>{})):o={error:b.success?"not found":b.error||"not found"}}}catch{o={error:"not found"}}if(!w||!w.querySelector("#langtube-subtitle-container"))return;const i=e.getBoundingClientRect(),c=v?.getBoundingClientRect();if(!c)return;const f=Bt(i,c);if("error"in o)en(o.error||"not_found");else{const g=o;chrome.storage.local.get("recentLookups").then(b=>{const S=b.recentLookups,T=(Array.isArray(S)?S:[]).filter(U=>U.word!==n);T.unshift({word:n,definition:g.meanings[0]?.definitions[0]?.definition??"",partOfSpeech:g.meanings[0]?.partOfSpeech}),chrome.storage.local.set({recentLookups:T.slice(0,5)}).catch(()=>{})}).catch(()=>{}),Zt()}const p=document.createElement("div");p.id="langtube-word-popup",p.innerHTML=Dt(o,n,k?.translatedText),p.style.bottom=`${f.bottom}px`,p.style.left=`${f.left}px`;const l=document.querySelector("video");if(l){const g=()=>{Z(),l.removeEventListener("play",g)};l.addEventListener("play",g)}w.appendChild(p),H=p,console.log("[AraSub] Word popup shown for:",n);const h=p.querySelector(".word-popup-audio");h&&h.addEventListener("click",g=>{g.stopPropagation();const b=h.dataset.audioUrl;b&&new Audio(b).play().catch(()=>{})});const d=p.querySelector(".word-popup-save");d&&d.addEventListener("click",g=>{g.stopPropagation();const b=k?.text??"",S="error"in o?void 0:o;let C="";const T=[],U=[];let V=0;const we=3,ae=2;if(S?.meanings)for(const L of S.meanings){if(V>=we)break;L.partOfSpeech&&U.push(L.partOfSpeech);const R=L.definitions[0];if(R){const _e=L.partOfSpeech?`(${L.partOfSpeech}) `:"";C+=(C?`
`:"")+_e+R.definition,T.length<ae&&R.example&&T.push(R.example),V++}T.length<ae&&L.definitions[1]?.example&&T.push(L.definitions[1].example)}chrome.runtime.sendMessage({type:"SAVE_VOCABULARY",payload:{word:n,phonetic:S?.phonetic,partOfSpeech:U.join(", "),definition:C||S?.meanings?.[0]?.definitions?.[0]?.definition||"",example:T.join(`
`)||void 0,audioUrl:S?.audioUrl,contextSentence:b,videoId:F??"",videoTitle:document.title??"",timestamp:document.querySelector("video")?.currentTime??0}}).then(L=>{if(!L.success){d.textContent="!",d.style.background="#EF5350";return}const R=L.data?.result;switch(R){case"saved":case"soft_25":d.textContent="✓",d.style.background="#4CAF50",R==="soft_25";break;case"already_exists":d.textContent="✓",d.style.background="#888";break;case"hard_50":d.textContent="🔒",d.style.background="#EF5350";break}}).catch(()=>{d.textContent="!",d.style.background="#EF5350"})})}function Mn(){w&&(w.addEventListener("click",e=>{const t=e.target;if(t.classList.contains("clickable-word")){e.stopPropagation(),An(t).catch(n=>{console.warn("[AraSub] Word lookup failed:",n)});return}H&&!H.contains(t)&&Z()}),document.addEventListener("keydown",e=>{e.key==="Escape"&&H&&Z()}))}(function(){Mt().then(t=>{ue=t}).catch(()=>{ue=!1}),ie(location.href)?(F=P(location.href),he=F,me()):x("not_video_page")})(),document.addEventListener("DOMContentLoaded",()=>{ie(location.href)&&!B&&me()},{once:!0}),console.log("[AraSub] Content script (isolated) loaded")})();

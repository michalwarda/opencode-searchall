"use strict";Object.defineProperties(exports,{__esModule:{value:!0},[Symbol.toStringTag]:{value:"Module"}});const e=require("solid-js/web"),l=require("solid-js"),k=require("@opencode/plugin/gui"),fe=require("@opencode/plugin/rpc"),N={type:"object",properties:{ready:{type:"boolean"},syncing:{type:"boolean"},progress:{type:"object",properties:{done:{type:"number"},total:{type:"number"}},required:["done","total"]},messages:{type:"number"},sessions:{type:"number"},error:{type:"string"}},required:["ready","syncing","messages","sessions"]},Z=fe.Rpc.define({id:"searchall",methods:{search:{input:{type:"object",properties:{query:{type:"string",description:'Words to look for. Wrap a phrase in "double quotes".'},sort:{type:"string",enum:["recent","relevance"]},limit:{type:"number",description:"Most sessions to return. Defaults to 40."}},required:["query"],additionalProperties:!1},output:{type:"object",properties:{sessions:{type:"array",items:{type:"object",additionalProperties:!0}},total:{type:"number"},status:N},required:["sessions","total","status"]}},status:{input:{type:"object",additionalProperties:!1},output:N},rebuild:{input:{type:"object",additionalProperties:!1},output:N}},events:{}});var ve=e.template("<div class=osa-empty><span class=osa-spin></span><div class=osa-empty-title></div><div class=osa-empty-text>"),G=e.template("<div class=osa-empty><div class=osa-empty-title></div><div class=osa-empty-text>"),xe=e.template("<div class=osa-empty><span class=osa-spin></span><div class=osa-empty-text>"),be=e.template("<div class=osa-empty data-error><div class=osa-empty-title></div><div class=osa-empty-text>"),ye=e.template("<div class=osa-root><div class=osa-search><span class=osa-search-icon></span><input class=osa-field type=text autofocus autocomplete=off autocapitalize=off><div class=osa-sort role=group></div></div><div class=osa-results></div><div class=osa-foot><span class=osa-foot-info></span><span class=osa-keys><span class=osa-key></span><span class=osa-key></span><span class=osa-key>"),we=e.template("<button type=button>"),$e=e.template("<div class=osa-group>"),X=e.template("<span class=osa-tag>"),ke=e.template("<button type=button class=osa-row tabindex=-1><div class=osa-head><span class=osa-title></span><span class=osa-when></span></div><div class=osa-meta><span class=osa-dir><span></span></span><span class=osa-sep>·</span><span class=osa-count></span></div><div class=osa-snippets>"),Se=e.template("<div class=osa-snippet><span class=osa-role>"),Ce=e.template("<mark>");const _e=k.Plugin.define({i18n:{en:{title:"Search conversations","command.open":"Search conversations","command.open.description":"Find text in every past conversation, in any folder","command.rebuild":"Rebuild conversation search index","command.group":"History",placeholder:"Search everything you and your agents wrote…","sort.label":"Sort results","sort.recent":"Newest","sort.relevance":"Best match","hint.title":"Search every conversation",hint:'Type a few words you remember. Wrap an exact phrase in "quotes".',searching:"Searching…","none.title":"No matches",none:"No conversation mentions “{{query}}”.",partial:"Matching only some of the words","indexing.title":"Indexing your history",indexing:"This only happens once and takes a few seconds.","indexing.progress":"{{done}} of {{total}} conversations","failed.title":"Search failed",you:"You",agent:"Agent",subagent:"Subagent of {{parent}}","subagent.plain":"Subagent",archived:"Archived","hits.one":"{{count}} match","hits.other":"{{count}} matches","shown.one":"{{count}} conversation","shown.other":"{{count}} conversations","shown.of":"{{shown}} of {{total}} conversations",indexed:"{{messages}} messages indexed","key.navigate":"Navigate","key.open":"Open","key.close":"Close","rebuild.running":"Rebuilding the conversation search index…","rebuild.done":"Conversation search index rebuilt","rebuild.failed":"Could not rebuild the search index"}}}),ze=`
[data-component="dialog-v2"]:has(.osa-root) [data-slot="dialog-container"] [data-slot="dialog-header"] { display: none !important; }
[data-component="dialog-v2"] [data-slot="dialog-container"] [data-scrollable]:has(> .osa-root) {
  display: flex !important; flex-direction: column; padding: 0 !important; overflow: hidden !important;
}

.osa-root {
  display: flex; flex-direction: column; flex: 1 1 auto; height: 100%; min-height: 0; min-width: 0;
  font-family: var(--font-family-sans, inherit); font-size: 13px; line-height: 16px; letter-spacing: -0.04px;
  color: var(--v2-text-text-base, inherit);
}

.osa-search {
  flex: none; display: flex; align-items: center; gap: 10px; height: 52px; padding: 0 12px 0 18px;
  border-bottom: 1px solid var(--v2-border-border-muted, rgba(127, 127, 127, 0.2));
}
.osa-search-icon { flex: none; display: flex; color: var(--v2-icon-icon-muted, currentColor); }
.osa-field {
  all: unset; box-sizing: border-box; flex: 1 1 auto; min-width: 0; height: 100%;
  font-size: 15px; font-weight: 440; letter-spacing: -0.13px; color: var(--v2-text-text-base, inherit);
}
.osa-field::placeholder { color: var(--v2-text-text-faint, rgba(127, 127, 127, 0.7)); }
.osa-field::-webkit-search-cancel-button { display: none; }

.osa-sort {
  flex: none; display: flex; gap: 2px; padding: 2px; border-radius: 7px;
  background: color-mix(in srgb, var(--v2-background-bg-layer-02, rgba(127, 127, 127, 0.2)) 70%, transparent);
}
.osa-sort button {
  all: unset; box-sizing: border-box; height: 22px; padding: 0 9px; border-radius: 5px; cursor: default;
  font-size: 12px; font-weight: 440; line-height: 22px; white-space: nowrap; color: var(--v2-text-text-muted, inherit);
}
.osa-sort button:hover { color: var(--v2-text-text-base, inherit); }
.osa-sort button[aria-pressed="true"] {
  color: var(--v2-text-text-base, inherit); background: var(--v2-background-bg-base, transparent);
  box-shadow: var(--v2-elevation-input, 0 0 0 0.5px rgba(127, 127, 127, 0.4));
}
.osa-sort button:focus-visible { outline: 1px solid var(--v2-border-border-focus, currentColor); outline-offset: -1px; }

.osa-results {
  flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain;
  display: flex; flex-direction: column; gap: 1px; padding: 6px 6px 8px; scroll-padding-block: 6px;
  scrollbar-width: thin; scrollbar-color: var(--v2-border-border-muted, rgba(127, 127, 127, 0.3)) transparent;
}
.osa-row {
  all: unset; box-sizing: border-box; display: block; flex: none; width: 100%;
  padding: 10px 12px 12px; border-radius: 8px; cursor: default;
}
.osa-row[data-selected] { background: var(--v2-overlay-simple-overlay-hover, rgba(127, 127, 127, 0.14)); }
[data-color-scheme="dark"] .osa-row[data-selected] { background: var(--v2-alpha-light-10, rgba(255, 255, 255, 0.1)); }
.osa-row:focus-visible { outline: 1px solid var(--v2-border-border-focus, currentColor); outline-offset: -1px; }

.osa-head { display: flex; align-items: baseline; gap: 12px; }
.osa-title {
  flex: 1 1 auto; min-width: 0; font-size: 13px; font-weight: 530; line-height: 20px;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.osa-when {
  flex: none; font-size: 11px; letter-spacing: 0.05px; font-variant-numeric: tabular-nums; white-space: nowrap;
  color: var(--v2-text-text-muted, inherit);
}
.osa-meta {
  display: flex; align-items: center; gap: 6px; min-width: 0; margin-top: 1px;
  font-size: 12px; line-height: 16px; color: var(--v2-text-text-muted, inherit); white-space: nowrap;
}
.osa-dir { display: inline-flex; align-items: center; gap: 5px; min-width: 0; }
.osa-dir > svg { flex: none; color: var(--v2-icon-icon-muted, currentColor); }
.osa-dir > span {
  min-width: 0; overflow: hidden; text-overflow: ellipsis;
  font-family: var(--font-family-mono, ui-monospace, monospace); font-size: 11px;
}
.osa-sep { flex: none; color: var(--v2-text-text-faint, inherit); }
.osa-count { flex: none; }
.osa-tag {
  flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; height: 16px; padding: 0 5px; border-radius: 4px;
  font-size: 11px; line-height: 16px; background: var(--v2-background-bg-layer-02, rgba(127, 127, 127, 0.18));
}

.osa-snippets {
  display: flex; flex-direction: column; gap: 6px; margin-top: 8px; padding-left: 10px;
  border-left: 2px solid var(--v2-border-border-muted, rgba(127, 127, 127, 0.25));
}
.osa-row[data-selected] .osa-snippets { border-left-color: var(--v2-border-border-strong, rgba(127, 127, 127, 0.5)); }
.osa-snippet {
  font-size: 13px; font-weight: 440; line-height: 19px; color: var(--v2-text-text-muted, inherit);
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere;
}
.osa-role { margin-right: 7px; font-size: 11px; font-weight: 530; letter-spacing: 0.05px; color: var(--v2-text-text-faint, inherit); }
.osa-role[data-role="user"] { color: var(--v2-text-text-accent, inherit); }
.osa-snippet mark {
  padding: 1px 2px; margin: 0 -1px; border-radius: 3px; color: var(--v2-text-text-base, inherit);
  background: color-mix(in srgb, var(--v2-state-fg-warning, #e0a400) 26%, transparent);
}

.osa-group {
  flex: none; margin-top: 8px; padding: 12px 12px 6px; font-size: 12px; color: var(--v2-text-text-muted, inherit);
  border-top: 1px solid var(--v2-border-border-muted, rgba(127, 127, 127, 0.2));
}

.osa-empty {
  margin: auto; padding: 24px; max-width: 360px; display: flex; flex-direction: column; align-items: center; gap: 4px;
  text-align: center; color: var(--v2-text-text-muted, inherit);
}
.osa-empty > svg, .osa-empty > .osa-spin { margin-bottom: 8px; color: var(--v2-icon-icon-muted, currentColor); }
.osa-empty-title { font-weight: 530; color: var(--v2-text-text-base, inherit); }
.osa-empty[data-error] .osa-empty-title { color: var(--v2-state-fg-danger, #d33); }
.osa-empty-text { line-height: 18px; overflow-wrap: anywhere; }

.osa-foot {
  flex: none; display: flex; align-items: center; justify-content: space-between; gap: 16px; height: 36px; padding: 0 16px;
  border-top: 1px solid var(--v2-border-border-muted, rgba(127, 127, 127, 0.2));
  font-size: 12px; color: var(--v2-text-text-muted, inherit); white-space: nowrap;
}
.osa-foot-info { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.osa-keys { flex: none; display: flex; align-items: center; gap: 14px; }
.osa-key { display: inline-flex; align-items: center; gap: 6px; }
`,Te=o=>o.replace(/^(\/Users|\/home)\/[^/]+(?=\/|$)/,"~");function De(o,r){const c=new Date(o),f=new Date,v=Math.round((new Date(f.getFullYear(),f.getMonth(),f.getDate()).getTime()-new Date(c.getFullYear(),c.getMonth(),c.getDate()).getTime())/864e5),s=c.toLocaleTimeString(r,{hour:"numeric",minute:"2-digit"});if(v<=0)return s;if(v===1){const m=new Intl.RelativeTimeFormat(r,{numeric:"auto"}).format(-1,"day");return`${m.charAt(0).toLocaleUpperCase(r)}${m.slice(1)} ${s}`}return v<7?`${c.toLocaleDateString(r,{weekday:"short"})} ${s}`:c.toLocaleDateString(r,{month:"short",day:"numeric",year:c.getFullYear()===f.getFullYear()?void 0:"numeric"})}function qe(o){const r=o.ctx,c=r.ui,[f,v]=l.createSignal(o.initial??""),[s,m]=l.createSignal(f().trim()),[T,ee]=l.createSignal("recent"),[F,D]=l.createSignal(0),[te,re]=l.createSignal(0);let q,b,A,j;l.onMount(()=>q?.focus({preventScroll:!0})),l.onCleanup(()=>{clearTimeout(A),clearTimeout(j),o.onClosed?.()});const Y=t=>{clearTimeout(A),m(t.trim()),D(0),b&&(b.scrollTop=0)},ne=t=>{v(t),clearTimeout(A),A=setTimeout(()=>Y(t),140)},oe=l.createMemo(()=>JSON.stringify([s(),T(),te()])),y=k.createLatest(oe,async t=>{const[a,i]=JSON.parse(t),d=await r.client.rpc(Z).search({query:a,sort:i,limit:50});return!d.status.ready&&!d.status.error&&(clearTimeout(j),j=setTimeout(()=>re(h=>h+1),700)),d}),w=()=>s()?y.latest?.sessions??[]:[],S=()=>y.latest?.status,K=()=>{const t=y.error??S()?.error;if(t)return t instanceof Error?t.message:String(t)},ae=()=>r.servers.list().map(t=>r.servers.get(t)).find(t=>t?.builtin)?.id??"sidecar",O=t=>{t&&(r.tabs.open({server:ae(),id:t.id},{focus:!0}),o.close())},ie=t=>{if(t.trim()!==s())return Y(t);O(w()[F()])},se=t=>{if(t.key!=="ArrowDown"&&t.key!=="ArrowUp")return;const a=w().length;if(a===0)return;t.preventDefault();const i=(F()+(t.key==="ArrowDown"?1:-1)+a)%a;D(i),b?.querySelector(`[data-index="${i}"]`)?.scrollIntoView({block:"nearest"})},le=t=>{ee(t),D(0),b&&(b.scrollTop=0),q?.focus({preventScroll:!0})},C=t=>t.toLocaleString(r.locale.locale()),ce=()=>{const t=S(),a=t?r.t("indexed",{messages:C(t.messages)}):"",i=y.latest?.total??0;if(!s()||i===0)return a;const d=w().length,h=d<i?r.t("shown.of",{shown:C(d),total:C(i)}):r.plural("shown",i);return a?`${h} · ${a}`:h},de=()=>e.createComponent(l.Switch,{get fallback(){return(()=>{var t=G(),a=t.firstChild,i=a.nextSibling;return e.insert(t,e.createComponent(c.Icon,{name:"magnifying-glass",size:"large"}),a),e.insert(a,()=>r.t("none.title")),e.insert(i,()=>r.t("none",{query:s()})),t})()},get children(){return[e.createComponent(l.Match,{get when(){return K()},children:t=>(()=>{var a=be(),i=a.firstChild,d=i.nextSibling;return e.insert(i,()=>r.t("failed.title")),e.insert(d,t),a})()}),e.createComponent(l.Match,{get when(){return e.memo(()=>!!S())()&&!S().ready},get children(){var t=ve(),a=t.firstChild,i=a.nextSibling,d=i.nextSibling;return e.insert(a,e.createComponent(c.Loader,{size:"large"})),e.insert(i,()=>r.t("indexing.title")),e.insert(d,e.createComponent(l.Show,{get when(){return S()?.progress},get fallback(){return r.t("indexing")},children:h=>r.t("indexing.progress",{done:C(h().done),total:C(h().total)})})),t}}),e.createComponent(l.Match,{get when(){return!s()},get children(){var t=G(),a=t.firstChild,i=a.nextSibling;return e.insert(t,e.createComponent(c.Icon,{name:"magnifying-glass",size:"large"}),a),e.insert(a,()=>r.t("hint.title")),e.insert(i,()=>r.t("hint")),t}}),e.createComponent(l.Match,{get when(){return y.loading||!y.latest},get children(){var t=xe(),a=t.firstChild,i=a.nextSibling;return e.insert(a,e.createComponent(c.Loader,{size:"large"})),e.insert(i,()=>r.t("searching")),t}})]}});return e.createComponent(c.Dialog,{get title(){return r.t("title")},size:"x-large",get children(){var t=ye(),a=t.firstChild,i=a.firstChild,d=i.nextSibling,h=d.nextSibling,M=a.nextSibling,pe=M.nextSibling,R=pe.firstChild,ue=R.nextSibling,I=ue.firstChild,E=I.nextSibling,J=E.nextSibling;t.$$keydown=se,e.insert(i,e.createComponent(c.Icon,{name:"magnifying-glass"})),d.$$keydown=n=>{n.key!=="Enter"||n.isComposing||(n.preventDefault(),ie(n.currentTarget.value))},d.$$input=n=>ne(n.currentTarget.value);var U=q;typeof U=="function"?e.use(U,d):q=d,e.setAttribute(d,"spellcheck",!1),e.insert(h,e.createComponent(l.For,{each:["recent","relevance"],children:n=>(()=>{var u=we();return u.$$click=()=>le(n),e.insert(u,()=>r.t(`sort.${n}`)),e.effect(()=>e.setAttribute(u,"aria-pressed",T()===n)),u})()}));var W=b;return typeof W=="function"?e.use(W,M):b=M,e.insert(M,e.createComponent(l.Show,{get when(){return e.memo(()=>w().length>0)()&&!K()},get fallback(){return e.createComponent(de,{})},get children(){return e.createComponent(l.For,{get each(){return w()},children:(n,u)=>[e.createComponent(l.Show,{get when(){return e.memo(()=>!!n.partial)()&&!w()[u()-1]?.partial},get children(){var g=$e();return e.insert(g,()=>r.t("partial")),g}}),(()=>{var g=ke(),_=g.firstChild,B=_.firstChild,H=B.nextSibling,L=_.nextSibling,P=L.firstChild,Q=P.firstChild,ge=P.nextSibling,me=ge.nextSibling,he=L.nextSibling;return g.$$click=()=>O(n),g.$$mousemove=()=>D(u()),e.insert(B,()=>n.title),e.insert(H,()=>De(n.time,r.locale.locale())),e.insert(P,e.createComponent(c.Icon,{name:"folder",size:"small"}),Q),e.insert(Q,()=>Te(n.directory)),e.insert(me,()=>r.plural("hits",n.hits)),e.insert(L,e.createComponent(l.Show,{get when(){return n.parentID},get children(){var p=X();return e.insert(p,(()=>{var x=e.memo(()=>!!n.parentTitle);return()=>x()?r.t("subagent",{parent:n.parentTitle}):r.t("subagent.plain")})()),p}}),null),e.insert(L,e.createComponent(l.Show,{get when(){return n.archived},get children(){var p=X();return e.insert(p,()=>r.t("archived")),p}}),null),e.insert(he,e.createComponent(l.For,{get each(){return n.matches.slice(0,2)},children:p=>(()=>{var x=Se(),z=x.firstChild;return e.insert(z,()=>r.t(p.role==="user"?"you":"agent")),e.insert(x,e.createComponent(l.For,{get each(){return p.snippet},children:$=>$.hit?(()=>{var V=Ce();return e.insert(V,()=>$.text),V})():e.memo(()=>$.text)}),null),e.effect(()=>e.setAttribute(z,"data-role",p.role)),x})()})),e.effect(p=>{var x=u(),z=F()===u()?"":void 0,$=new Date(n.time).toLocaleString(r.locale.locale());return x!==p.e&&e.setAttribute(g,"data-index",p.e=x),z!==p.t&&e.setAttribute(g,"data-selected",p.t=z),$!==p.a&&e.setAttribute(H,"title",p.a=$),p},{e:void 0,t:void 0,a:void 0}),g})()]})}})),e.insert(R,ce),e.insert(I,e.createComponent(c.Keybind,{keys:["↑","↓"]}),null),e.insert(I,()=>r.t("key.navigate"),null),e.insert(E,e.createComponent(c.Keybind,{keys:["↵"]}),null),e.insert(E,()=>r.t("key.open"),null),e.insert(J,e.createComponent(c.Keybind,{keys:["Esc"]}),null),e.insert(J,()=>r.t("key.close"),null),e.effect(n=>{var u=r.t("title"),g=r.t("placeholder"),_=r.t("sort.label");return u!==n.e&&e.setAttribute(d,"aria-label",n.e=u),g!==n.t&&e.setAttribute(d,"placeholder",n.t=g),_!==n.a&&e.setAttribute(h,"aria-label",n.a=_),n},{e:void 0,t:void 0,a:void 0}),e.effect(()=>d.value=f()),t}})}const Ae=k.Plugin.define({..._e,setup(o){o.add(k.Style,ze);let r;const c=s=>{if(r)return;const m=o.dialogs.open(T=>e.createComponent(qe,{ctx:o,get close(){return T.close},initial:s,onClosed:()=>{r===m&&(r=void 0)}}));r=m},f=`${o.id}.open`,v=s=>{s.repeat||s.isComposing||o.keybinds.matches(f,s)&&(!r&&o.dialogs.active()||(s.preventDefault(),s.stopImmediatePropagation(),c()))};return window.addEventListener("keydown",v,!0),o.add(k.Command,()=>({id:"open",title:o.t("command.open"),description:o.t("command.open.description"),keywords:"history find full text messages sessions past chats",group:o.t("command.group"),section:"navigation",bind:"mod+shift+f",slash:{name:"searchall",arguments:!0},featured:!0,run:s=>c(s)})),o.add(k.Command,()=>({id:"rebuild",title:o.t("command.rebuild"),keywords:"history search reindex",group:o.t("command.group"),run:async()=>{const s=o.toast.show({variant:"loading",title:o.t("rebuild.running"),persistent:!0});try{await o.client.rpc(Z).rebuild({}),o.toast.show({variant:"success",title:o.t("rebuild.done")})}catch(m){o.toast.show({variant:"error",title:o.t("rebuild.failed"),description:m instanceof Error?m.message:String(m)})}finally{s.dismiss()}}})),()=>window.removeEventListener("keydown",v,!0)}});e.delegateEvents(["keydown","input","click","mousemove"]);exports.default=Ae;

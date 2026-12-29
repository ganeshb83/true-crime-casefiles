(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const moduleUrl = document.currentScript;
  const edition = window.tcReaderEdition;
  if (!edition?.live || !$("visitors") || !moduleUrl.dataset.event) return;
  const scope = edition.scope;
  $("visitor-data").hidden = false;
  $("analytics-preferences").hidden = false;
  const consentKey = scope + ":analytics-consent:v3";
  const legacyCountryConsentKey = scope + ":analytics-consent:v2";
  const anonymousKey = scope + ":anonymous-browser:v1";
  const referralConsentKey = consentKey+":ai-referral:v1";
  let config, sent = false, memoryConsent = null, referralChoice=false;
  const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const set = (k,v) => { try { localStorage.setItem(k,v); } catch {} };
  const remove = k => { try { localStorage.removeItem(k); } catch {} };
  if(!get(consentKey) && get(legacyCountryConsentKey)==="denied") set(consentKey,"denied");
  const blocked=()=>navigator.globalPrivacyControl===true || navigator.doNotTrack==="1";
  const referralOpt=$("ai-referral-opt-in");
  referralChoice=get(referralConsentKey)==="accepted" && get(consentKey)==="accepted";
  if(referralOpt){referralOpt.checked=referralChoice;referralOpt.addEventListener("change",()=>{referralChoice=referralOpt.checked; if(!blocked()&&(memoryConsent||get(consentKey))==="accepted"){set(referralConsentKey,referralChoice?"accepted":"denied");}});}
  const panel=$("analytics-choice"), accept=$("analytics-accept"), decline=$("analytics-decline"), close=$("analytics-close");
  let confirmed=false, configFailed=false;
  const setStatus=text=>{$("analytics-status").textContent=text;$("analytics-feedback").textContent=text;$("analytics-feedback").hidden=false;};
  function controls(){
    if(blocked()){if(referralOpt)referralOpt.disabled=true;accept.disabled=true;accept.textContent="Blocked by browser privacy settings";return;}
    const opted=(memoryConsent||get(consentKey))==="accepted";
    accept.disabled=opted&&sent;accept.textContent=!opted?"Accept analytics":confirmed?"Analytics accepted":sent?"Sending visit…":"Retry analytics";
  }
  function suppress(){
    memoryConsent="denied";set(consentKey,"denied");remove(anonymousKey);remove(referralConsentKey);referralChoice=false;if(referralOpt)referralOpt.checked=false;controls();
    setStatus("Analytics is blocked by your browser’s Global Privacy Control or Do Not Track setting. No visit will be sent. You can close this panel and continue reading.");
  }
  function choice(value){
    if(blocked()){suppress();if(value==="denied")panel.hidden=true;return;}
    memoryConsent=value;set(consentKey,value);$("analytics-preferences").textContent="Analytics preferences";
    if(value==="accepted"){
      set(referralConsentKey,referralChoice?"accepted":"denied");
      setStatus("Consent saved. Sending your visit when analytics is ready…");
      if(configFailed){setStatus("Consent saved, but analytics could not initialize. Reload the page to try again.");controls();return;}
      if(confirmed){setStatus("Analytics accepted. This page visit was already received.");controls();return;}
      capture();
    }else{
      remove(anonymousKey);remove(referralConsentKey);referralChoice=false;if(referralOpt)referralOpt.checked=false;panel.hidden=true;
      setStatus("Optional visitor analytics declined on this browser.");
      controls();
    }
  }
  const aiLabels={chatgpt:"ChatGPT",perplexity:"Perplexity",claude:"Claude",gemini:"Gemini",copilot:"Microsoft Copilot"};
  function aiReferralProperties(){
    if(blocked() || !referralChoice || (memoryConsent||get(consentKey))!=="accepted")return {};
    let host;try{host=new URL(document.referrer).hostname.toLowerCase();}catch{return {};}
    const match=(name)=>host===name||host.endsWith("."+name);
    const service=match("chatgpt.com")||host==="chat.openai.com"?"chatgpt":match("perplexity.ai")?"perplexity":match("claude.ai")?"claude":host==="gemini.google.com"?"gemini":host==="copilot.microsoft.com"?"copilot":null;
    return service?{ai_referral_consent:true,ai_referral_source:service}:{};
  }
  function renderAiReferrals(stats){
    const status=$("ai-referral-status"),tbl=$("ai-referral-table"),rows=$("ai-referral-rows");if(!status||!tbl||!rows)return;
    const data=(Array.isArray(stats?.ai_referrals)?stats.ai_referrals:[]).filter(x=>Object.hasOwn(aiLabels,x.source)&&Number.isInteger(x.visitors)&&x.visitors>=5);
    rows.replaceChildren();for(const x of data){const tr=document.createElement("tr"),name=document.createElement("th"),total=document.createElement("td");name.scope="row";name.textContent=aiLabels[x.source];total.textContent=x.visitors.toLocaleString();tr.append(name,total);rows.append(tr);}
    tbl.hidden=!data.length;status.textContent=!Array.isArray(stats?.ai_referrals)?"AI referral aggregates are awaiting the first successful refresh.":data.length?"Published referral groups in the last 30 days.":"No recognised AI referral service has reached five consenting browsers yet.";
  }
  async function capture(){
    if(blocked()){suppress();return;}
    if(sent || !config || (memoryConsent||get(consentKey))!=="accepted" || !config.projectToken)return;
    sent=true;controls();
    setStatus("Consent saved. Sending your visit…");
    try{
      let id=get(anonymousKey);
      if(!id){id=crypto.randomUUID();set(anonymousKey,id);}
      // Public write-only token; never collect identity, form content, full referring URLs or session recordings.
      const response=await fetch(config.ingestHost+"/i/v0/e/",{
        method:"POST",headers:{"Content-Type":"application/json"},keepalive:true,credentials:"omit",referrerPolicy:"no-referrer",
        body:JSON.stringify({api_key:config.projectToken,event:moduleUrl.dataset.event,distinct_id:id,properties:{site:moduleUrl.dataset.site || scope,city_aggregate_consent:true,country_presence_consent_v3:true,...aiReferralProperties(),$process_person_profile:false}})
      });
      if(!response.ok)throw Error("Ingestion error");
      confirmed=true;
      if((memoryConsent||get(consentKey))==="accepted"&&!blocked())setStatus("Analytics accepted. Visit received; the public map refreshes separately. You can close this panel.");
    }catch{
      sent=false;confirmed=false;
      if((memoryConsent||get(consentKey))==="accepted"&&!blocked())setStatus("Consent saved, but the visit could not be sent. A network or content blocker may be preventing analytics. Retry or close the panel.");
    }finally{controls();}
  }
  accept.addEventListener("click",()=>choice("accepted"));
  decline.addEventListener("click",()=>choice("denied"));
  const preferences=$("analytics-preferences");
  let openedFromPreferences=false;
  close.addEventListener("click",()=>{
    panel.hidden=true;
    const focusTarget=openedFromPreferences ? preferences : (document.querySelector("main h1") || document.querySelector("h1"));
    openedFromPreferences=false;
    if(!focusTarget) return;
    if(focusTarget!==preferences && !focusTarget.hasAttribute("tabindex")) focusTarget.setAttribute("tabindex","-1");
    focusTarget.focus({preventScroll:true});
  });
  preferences.addEventListener("click",()=>{
    openedFromPreferences=true;
    panel.hidden=false;
    if(blocked())suppress();else controls();
    (accept.disabled?close:accept).focus();
  });
  if(blocked()){suppress();panel.hidden=true;}
  else if(get(consentKey)==="accepted")setStatus("Optional visitor analytics enabled on this browser.");
  else if(get(consentKey)==="denied")setStatus("Optional visitor analytics declined on this browser.");
  else{panel.hidden=false;setStatus(get(legacyCountryConsentKey)==="accepted"?"Updated analytics disclosure: please opt in again to enable country presence.":"Analytics are optional and off until accepted.");}
  controls();
  async function map(stats) {
    const ns="http://www.w3.org/2000/svg", svg=$("visitor-map");
    const shapes=await fetch(new URL("world-map.json", moduleUrl.src)).then(r=>{if(!r.ok)throw Error();return r.json()});
    const visits=new Map((stats?.countries||[]).filter(x=>/^[A-Z]{2}$/.test(x.code)&&Number.isInteger(x.visitors)&&x.visitors>=5).map(x=>[x.code,x.visitors]));
    const presence=new Set((stats?.country_presence||[]).filter(x=>typeof x==="string"&&/^[A-Z]{2}$/.test(x)));
    for(const code of visits.keys())presence.add(code);
    const countryStatus=$("country-status");
    const levels=["#303c40","#36685f","#4d9a87","#8bd7bf"];
    for(const country of shapes){
      const p=document.createElementNS(ns,"path");
      p.setAttribute("d",country.path);p.setAttribute("fill-rule","evenodd");
      const n=visits.get(country.code);
      p.setAttribute("fill",n>=100?levels[3]:n>=20?levels[2]:n>=5?levels[1]:presence.has(country.code)?"#dfb27a":levels[0]);
      p.dataset.countryCode=country.code;p.setAttribute("stroke","#1b2629");p.setAttribute("stroke-width",".55");
      const title=document.createElementNS(ns,"title");
      title.textContent=country.name+(n>=5?" — "+n.toLocaleString()+" opted-in browsers":presence.has(country.code)?" — reader country (count withheld)":" — no published count");
      p.append(title);svg.append(p);
    }
    const tbody=$("visitor-countries");
    const display=new Intl.DisplayNames(["en"],{type:"region"});
    const countries=[...presence].sort((a,b)=>(visits.get(b)||0)-(visits.get(a)||0)||(display.of(a)||a).localeCompare(display.of(b)||b));
    const shapeCodes=new Set(shapes.map(x=>x.code));
    for(const code of countries){
      const row=document.createElement("tr"), name=document.createElement("th"), total=document.createElement("td");
      name.scope="row";name.textContent=(display.of(code)||code)+(shapeCodes.has(code)?"":" (map shape unavailable)");
      total.textContent=visits.has(code)?visits.get(code).toLocaleString():"Present — count withheld";
      row.append(name,total);tbody.append(row);
    }
    $("visitor-country-table").hidden=!countries.length;
    countryStatus.textContent=!stats?"Country data is awaiting a successful export.":countries.length?countries.length+" reader "+(countries.length===1?"country":"countries")+" in the last 30 days. Gold indicates country presence with no published count.":"No countries are eligible for public display yet. New readers who accept the updated analytics disclosure can make their country appear at the next refresh.";
    if(countries.some(code=>!shapeCodes.has(code)))countryStatus.textContent+=" Very small countries without a map shape are listed below.";
    const cities=(stats?.cities||[]).filter(c=>c.visitors>=5);
    const rows=$("visitor-cities");
    for(const c of cities){
      const row=document.createElement("tr"), city=document.createElement("th"), country=document.createElement("td"), count=document.createElement("td");
      city.scope="row";city.textContent=c.city;country.textContent=display.of(c.code)||c.code;count.textContent=c.visitors.toLocaleString();row.append(city,country,count);rows.append(row);
    }
    $("visitor-city-table").hidden=!cities.length;
    $("city-status").textContent=!Array.isArray(stats?.cities)?"City aggregates are awaiting the first refresh.":cities.length?"City counts over the last 30 days. A browser may appear in more than one city.":"No city has a published count yet. At least five consenting browsers per city are required.";
    if(!cities.length)return;
    // Coordinates are from a public gazetteer, never from individual events.
    let places;
    try{places=await fetch(new URL("city-centres.json", moduleUrl.src)).then(r=>{if(!r.ok)throw Error();return r.json()})}
    catch{$("city-status").textContent+=" City markers could not load; the table remains available.";return;}
    const norm=s=>s.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().trim();
    let plotted=0;
    for(const c of cities){
      const matches=places.filter(p=>p[0]===c.code&&p[1].some(n=>norm(n)===norm(c.city)));
      if(matches.length!==1)continue; // Don't guess ambiguous or unknown centres.
      const [, ,lat,lon]=matches[0], x=(lon+180)*2.75,y=232.5-lat*2.8;
      if(x<0||x>990||y<0||y>450)continue;
      const marker=document.createElementNS(ns,"circle");
      marker.setAttribute("cx",x);marker.setAttribute("cy",y);marker.setAttribute("r",Math.min(10,4+Math.log2(c.visitors)));
      marker.setAttribute("fill","#ffd18a");marker.setAttribute("fill-opacity",".9");marker.setAttribute("stroke","#20292c");marker.setAttribute("stroke-width","1.5");
      marker.setAttribute("tabindex","0");marker.setAttribute("aria-label",c.city+", "+display.of(c.code)+": "+c.visitors+" consenting browsers");
      const title=document.createElementNS(ns,"title");title.textContent=c.city+", "+display.of(c.code)+" — "+c.visitors.toLocaleString()+" consenting browsers";marker.append(title);svg.append(marker);plotted++;
    }
    if(plotted<cities.length)$("city-status").textContent+=" Some cities appear only in the table because a unique public centre could not be matched.";

  }
  (async()=>{
    let stats=null;
    try{
      try{
        config=await fetch(new URL("assets/analytics-config.json", location.href),{cache:"no-store"}).then(r=>{if(!r.ok)throw Error("Config unavailable");return r.json()});
        if(!config.projectToken||!config.ingestHost)throw Error("Invalid config");
      }catch(err){configFailed=true;if((memoryConsent||get(consentKey))==="accepted"&&!blocked())setStatus("Consent saved, but analytics could not initialize. Reload the page to try again.");throw err;}
      capture();
      stats=await fetch(config.statsUrl+"?version="+Math.floor(Date.now()/300000),{cache:"no-cache",credentials:"omit",referrerPolicy:"no-referrer"}).then(r=>{if(!r.ok)throw Error();return r.json()});
      if(stats.status!=="ready"){ $("stats-status").textContent="Visit collection is enabled for consenting readers; published aggregates are awaiting the first authorised refresh.";stats=null; }
      else{
        $("visitor-total").textContent=stats.visitors.toLocaleString();$("pageview-total").textContent=stats.pageviews.toLocaleString();
        $("stats-status").textContent="Last refreshed "+new Date(stats.generated_at).toLocaleString()+" · Hourly snapshot; recent visits may not yet appear. Only consenting browsers are counted.";
        const time=new Date(stats.generated_at).getTime();if(Date.now()-time>86400000*2)$("stats-status").textContent+=" · Data may be stale.";
      }
    }catch{ $("stats-status").textContent="Visitor totals are not yet available. No numbers are estimated."; }
    renderAiReferrals(stats);
    try{await map(stats)}catch{$("map-note").textContent="Map could not load. Any published country totals are listed below."}
  })();
})();

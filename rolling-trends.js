(() => {
  "use strict";
  // Six calendar months, clamped to the final day of the target month.
  function rollingWindow(now) {
    const year=now.getFullYear(),month=now.getMonth(),day=now.getDate();
    const startMonth=new Date(year,month-6,1);
    const daysInStartMonth=new Date(startMonth.getFullYear(),startMonth.getMonth()+1,0).getDate();
    const start=new Date(startMonth.getFullYear(),startMonth.getMonth(),Math.min(day,daysInStartMonth));
    const fmt=date=>[date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-");
    return {start:fmt(start),end:fmt(now)};
  }
  const keyword="murder case";
  const label=date=>new Date(date+"T12:00:00").toLocaleDateString("en-GB",{day:"numeric",month:"long",year:"numeric"});
  let previous="";
  function update(){
    const {start,end}=rollingWindow(new Date());
    const period=start+" "+end;
    if(previous===period)return;
    previous=period;
    const status=document.getElementById("rolling-window");
    if(status)status.textContent=label(start)+" – "+label(end);
    for(const link of document.querySelectorAll("[data-live-trends-link]")){
      const geo=link.dataset.liveTrendsLink,params=new URLSearchParams({date:period,q:keyword});
      if(geo)params.set("geo",geo);
      link.href="https://trends.google.com/trends/explore?"+params.toString();
    }
    for(const panel of document.querySelectorAll("[data-trend-widget]")){
      const geo=panel.dataset.trendWidget;
      const req={comparisonItem:[{keyword,geo,time:period}],category:0,property:""};
      const explore=new URLSearchParams({date:period,q:keyword});
      if(geo)explore.set("geo",geo);
      const query=new URLSearchParams({req:JSON.stringify(req),tz:String(new Date().getTimezoneOffset()),eq:explore.toString(),hl:"en"});
      // Google Trends' official RELATED_QUERIES embed, issued for the current period.
      const frame=panel.querySelector("iframe");
      const url="https://trends.google.com/trends/embed/explore/RELATED_QUERIES?"+query.toString();
      frame.src=url;
      const direct=panel.querySelector("[data-trend-fallback]");
      direct.href="https://trends.google.com/trends/explore?"+explore.toString();
    }
  }
  update();
  // Recompute on an open page when the local calendar date changes.
  setInterval(update,60000);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)update()});
})();

(() => {
  "use strict";
  const canvas=document.getElementById("case-map");
  if(!canvas) return;
  const figure=canvas.closest(".tc-case-map"), fallback=figure.querySelector(".tc-map-fallback"), reset=figure.querySelector(".tc-map-reset");
  const fail=()=>{canvas.innerHTML="<p class='tc-map-loading'>Interactive map unavailable.</p>";fallback.hidden=false;};
  if(!window.L){fail();return;}
  fetch("assets/case-map-data.json").then(r=>{if(!r.ok)throw Error();return r.json();}).then(cfg=>{
    canvas.replaceChildren();
    const map=L.map(canvas,{scrollWheelZoom:false,minZoom:cfg.minZoom,maxZoom:cfg.maxZoom,zoomSnap:.5});
    const bounds=L.latLngBounds(cfg.points.flatMap(p=>p.radius?[L.latLng(p.coords).toBounds(p.radius*2).getSouthWest(),L.latLng(p.coords).toBounds(p.radius*2).getNorthEast()]:[p.coords]));
    const fit=()=>{map.invalidateSize();map.fitBounds(bounds,{padding:[32,32],maxZoom:cfg.fitZoom,animate:false});};
    fit();
    const tile=L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'}).addTo(map);
    let tileErrors=0;
    tile.on("tileerror",()=>{if(++tileErrors>=3)fallback.hidden=false;});
    tile.on("tileload",()=>{if(tileErrors===0)fallback.hidden=true;});
    cfg.points.forEach((p,i)=>{
      if(p.radius)L.circle(p.coords,{radius:p.radius,color:"#e5b56f",weight:2,fillOpacity:.19,interactive:false}).addTo(map);
      const marker=L.marker(p.coords,{icon:L.divIcon({className:"tc-map-pin"+(p.radius?" tc-map-pin-area":""),html:String(i+1),iconSize:[28,28],iconAnchor:[14,14]}),title:p.name,alt:p.name,keyboard:true}).addTo(map);
      const content=document.createElement("div");const name=document.createElement("strong"),desc=document.createElement("p");name.textContent=p.name;desc.textContent=p.detail;content.append(name,desc);marker.bindPopup(content);
    });
    reset.hidden=false;reset.addEventListener("click",fit);
    if("ResizeObserver" in window){let w=canvas.clientWidth;new ResizeObserver(()=>{const nw=canvas.clientWidth;if(nw!==w){w=nw;fit();}}).observe(canvas);}
  }).catch(fail);
})();

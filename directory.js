(() => {
  const input=document.querySelector('#case-search'),cards=[...document.querySelectorAll('.case-card')],results=document.querySelector('#results'),empty=document.querySelector('#empty');
  const update=()=>{
    const words=input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let count=0;
    for(const card of cards){
      const text=(card.dataset.search+' '+card.innerText).toLowerCase();
      card.hidden=!words.every(word=>text.includes(word));
      if(!card.hidden)count++;
    }
    results.textContent=count+' case '+(count===1?'study':'studies');
    empty.hidden=count!==0;
  };
  input.addEventListener('input',update);
  update();
})();

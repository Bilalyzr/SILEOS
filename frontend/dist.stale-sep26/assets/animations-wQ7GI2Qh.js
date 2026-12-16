const s=()=>{const e=["#9333ea","#2563eb","#16a34a","#ea580c","#db2777"];for(let o=0;o<50;o++){const t=document.createElement("div");t.className="confetti-particle",t.style.cssText=`
      position: fixed;
      width: 10px;
      height: 10px;
      background: ${e[Math.floor(Math.random()*e.length)]};
      top: 50%;
      left: 50%;
      opacity: 1;
      pointer-events: none;
      z-index: 9999;
      border-radius: ${Math.random()>.5?"50%":"0"};
    `,document.body.appendChild(t);const n=Math.PI*2*o/50,a=5+Math.random()*10,i=Math.cos(n)*a*50,c=Math.sin(n)*a*50-100;t.animate([{transform:"translate(0, 0) rotate(0deg)",opacity:1},{transform:`translate(${i}px, ${c}px) rotate(${Math.random()*360}deg)`,opacity:0}],{duration:1e3+Math.random()*500,easing:"cubic-bezier(0, .9, .57, 1)",fill:"forwards"}).onfinish=()=>t.remove()}};export{s as c};

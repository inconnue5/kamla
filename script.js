const screens=[...document.querySelectorAll(".screen")];
const petals=document.getElementById("petals");
let awakened=0;
function go(id){
  screens.forEach(s=>s.classList.toggle("active",s.id===id));
  if(id==="final") shower(28);
}
function shower(n){
  for(let i=0;i<n;i++){
    const p=document.createElement("span");
    p.className="petal";
    p.style.left=Math.random()*100+"vw";
    p.style.setProperty("--x",(Math.random()*240-120)+"px");
    p.style.animationDuration=(4+Math.random()*4)+"s";
    p.style.animationDelay=(Math.random()*1.5)+"s";
    petals.appendChild(p);
    setTimeout(()=>p.remove(),9000);
  }
}
function chime(){
  try{
    const C=window.AudioContext||window.webkitAudioContext;
    const a=new C(),o=a.createOscillator(),g=a.createGain();
    o.type="sine";o.frequency.value=660;g.gain.setValueAtTime(.0001,a.currentTime);
    g.gain.exponentialRampToValueAtTime(.06,a.currentTime+.02);
    g.gain.exponentialRampToValueAtTime(.0001,a.currentTime+.45);
    o.connect(g);g.connect(a.destination);o.start();o.stop(a.currentTime+.46);
  }catch(e){}
}
document.querySelectorAll("[data-next]").forEach(b=>b.onclick=()=>{chime();go(b.dataset.next)});
document.querySelectorAll(".flower").forEach(f=>f.onclick=()=>{
  if(f.classList.contains("awake")) return;
  chime();f.classList.add("awake");awakened++;
  document.getElementById("counter").textContent=`${awakened} / 5 flowers awakened`;
  if(awakened===5) document.getElementById("bouquetBtn").classList.add("show");
});
document.getElementById("bouquetBtn").onclick=()=>go("letter");
document.getElementById("replay").onclick=()=>{awakened=0;document.querySelectorAll(".flower").forEach(f=>f.classList.remove("awake"));document.getElementById("counter").textContent="0 / 5 flowers awakened";document.getElementById("bouquetBtn").classList.remove("show");go("home")};
shower(8);
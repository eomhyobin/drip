'use strict';
const canvas=document.querySelector('canvas'), g=canvas.getContext('2d');
const statusLine=document.querySelector('output');
const N=1254, home={x:242,y:1052,a:-.355}, port={x:778,y:966};
const seated={x:801,y:1013,a:-3.605};
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const intro=new Image(), cover=new Image();
intro.src='images/intro.png';
cover.src='images/cover.jpg';
const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>1-(1-clamp(x))**3;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const mix=(a,b,f)=>({x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f,a:a.a+(b.a-a.a)*f});
let phase='idle', plug={...home}, from, start=0, pointer=null, offset, ready=false;
let ctx,filter,volume,meter,song,decoded,playing=false,beat=0;
const bins=new Uint8Array(512);
// 독립 실행본은 내장 음원을 사용하고 서버에서는 MP3를 직접 읽는다.
async function loadMusic(){
  if(location.protocol==='file:'&&!window.trackData){
    await new Promise((ok,no)=>{
      const script=document.createElement('script');
      script.onload=ok;script.onerror=no;script.src='audio/offline.js';
      document.head.append(script);
    });
  }
  if(window.trackData) return Uint8Array.from(atob(window.trackData),c=>c.charCodeAt(0)).buffer;
  const res=await fetch('audio/drip.mp3');
  if(!res.ok) throw Error('mp3');
  return res.arrayBuffer();
}
const bytes=loadMusic().catch(()=>null);
function listen(){
  if(!ctx){
    ctx=new (window.AudioContext||window.webkitAudioContext)();
    filter=ctx.createBiquadFilter(); filter.type='lowpass';filter.frequency.value=650;
    volume=ctx.createGain();volume.gain.value=.075;
    meter=ctx.createAnalyser();meter.fftSize=1024;meter.smoothingTimeConstant=.64;
    filter.connect(volume).connect(meter).connect(ctx.destination);
  }
  ctx.resume().catch(()=>statusLine.textContent='소리를 켜려면 화면을 한 번 눌러주세요.');
  if(playing)return;
  playing=true;
  decoded??=bytes.then(data=>ctx.decodeAudioData(data));
  decoded.then(buffer=>{
    song=ctx.createBufferSource();song.buffer=buffer;song.connect(filter);
    song.onended=()=>{playing=false;change('end')};
    duration.textContent=clock(buffer.duration);songStart=ctx.currentTime;
    song.start();
  }).catch(()=>{playing=false;statusLine.textContent='음원을 열 수 없어요. 독립 실행본이나 Live Server로 열어주세요.'});
}
function connectSound(){
  const t=ctx.currentTime;
  filter.frequency.exponentialRampToValueAtTime(21000,t+.28);
  volume.gain.setValueAtTime(.075,t);volume.gain.linearRampToValueAtTime(1,t+.30);
  for(const delay of [0,.036]){
    const o=ctx.createOscillator(),v=ctx.createGain();
    o.type='triangle';o.frequency.setValueAtTime(delay?1350:2300,t+delay);
    o.frequency.exponentialRampToValueAtTime(190,t+delay+.024);
    v.gain.setValueAtTime(.115,t+delay);v.gain.exponentialRampToValueAtTime(.0001,t+delay+.03);
    o.connect(v).connect(ctx.destination);o.start(t+delay);o.stop(t+delay+.032);
  }
}
const stage=document.querySelector('main'), progress=document.querySelector('.progress');
const elapsed=document.querySelector('.elapsed'),duration=document.querySelector('.duration');
const stateLabel=document.querySelector('#state'), bars=document.querySelectorAll('.bars i');
let songStart=0;
function clock(seconds){
  return Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0');
}
function trackInfo(){
  if(!song?.buffer)return;
  const length=song.buffer.duration, pos=Math.min(length,Math.max(0,ctx.currentTime-songStart));
  const active=ctx.state==='running';
  progress.style.transform='scaleX('+pos/length+')';
  const label=active?'NOW PLAYING':'PAUSED';
  if(stateLabel.textContent!==label)stateLabel.textContent=label;
  if(elapsed.textContent!==clock(pos))elapsed.textContent=clock(pos);
  bars.forEach((bar,i)=>{
    bar.style.transform='scaleY('+(active?(reduced ? .65:.16+.84*bins[2+i*i*2]/255):.16)+')';
  });
}
function change(next){
  if(next==='idle')stage.classList.remove('album','ending');
  if(next==='end')stage.classList.add('ending');
  phase=next;start=performance.now();from={...plug};
  if(next==='snap'){pointer=null;connectSound()}
  if(next==='cover'){
    canvas.style.cursor='pointer';canvas.ariaLabel='DRIP 일시정지 또는 재생';
  }
}
function point(e){
  const r=canvas.getBoundingClientRect();
  return {x:(e.clientX-r.left)*N/r.width,y:(e.clientY-r.top)*N/r.height};
}
function pause(){
  if(ctx.state==='running')ctx.suspend();else ctx.resume();
}
canvas.onpointerdown=e=>{
  if(!ready||!e.isPrimary||e.button!==0)return;
  if(phase==='cover'){pause();return}
  if(phase!=='idle'||dist(point(e),plug)>108)return;
  listen();pointer=e.pointerId;canvas.setPointerCapture(pointer);
  const p=point(e); offset={x:plug.x-p.x,y:plug.y-p.y};
  change('drag');canvas.style.cursor='grabbing';
};
canvas.onpointermove=e=>{
  const p=point(e);
  if(phase==='idle')canvas.style.cursor=dist(p,plug)<108?'grab':'default';
  if(phase!=='drag'||pointer!==e.pointerId)return;
  const x=Math.min(1180,Math.max(75,p.x+offset.x)),y=Math.min(1170,Math.max(80,p.y+offset.y));
  const d=dist({x,y},seated);
  plug={x,y,a:home.a+(seated.a-home.a)*ease((535-d)/500)};
  if(d<108||dist(p,port)<88)change('snap');
};
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
  if(pointer===e.pointerId&&phase==='drag'){pointer=null;change('return');canvas.style.cursor='grab'}
};
canvas.onkeydown=e=>{
  if(!ready||e.repeat||!['Enter',' '].includes(e.key))return;
  e.preventDefault();
  if(phase==='idle'){listen();change('drag')}
  else if(phase==='drag')change('snap');
  else if(phase==='cover')pause();
};
function glow(p,r,opacity){
  const grad=g.createRadialGradient(p.x,p.y,0,p.x,p.y,r);
  grad.addColorStop(0,'rgba(0,255,221,'+opacity+')');grad.addColorStop(1,'rgba(0,255,221,0)');
  g.fillStyle=grad;g.fillRect(p.x-r,p.y-r,r*2,r*2);
}
function wire(path){
  g.lineCap='round';
  for(const [width,color] of [[12,'#201a18'],[11,'#d2bcaa'],[9,'#f6e8dc'],[5,'#fffaf4']]){
    g.lineWidth=width;g.strokeStyle=color;g.stroke(path);
  }
}
function head(p,alpha=1){
  g.save();g.globalAlpha=alpha;g.translate(p.x,p.y);g.rotate(p.a);
  for(const [x,y,w,h,colors] of [[-18,40,36,35,['#665449','#ebd4bd','#a68d77','#fff1da','#665449']],[-10,-74,20,36,['#c9b5a3','#fff9f4','#f4e2d0']],[-25,-46,50,89,['#dec7b7','#fff8ee','#fffefd','#f7e8da','#d6bbaa']]]){
    const grad=g.createLinearGradient(x,0,x+w,0);colors.forEach((c,i)=>grad.addColorStop(i/(colors.length-1),c));
    if(y===40&&dist(p,seated)<16)continue;
    g.fillStyle=grad;g.beginPath();g.roundRect(x,y,w,h,3);g.fill();
  }
  g.restore();
}
function scene(now){
  g.drawImage(intro,0,0,N,N);
  // 단자 뒤를 지나는 고정 케이블과 움직이는 선을 따로 그린다.
  g.fillStyle='black';g.fill(new Path2D('M174 875 L202 875 L210 938 L229 970 L265 991 L302 1106 L298 1140 L234 1142 L184 1039 L185 985 Z'));
  const s=Math.sin(plug.a),c=Math.cos(plug.a),x=plug.x+70*s,y=plug.y-70*c;
  const tension=clamp(dist(plug,home)/450),path=new Path2D();
  path.moveTo(190,874);
  path.bezierCurveTo(185,915+300*tension,x+44*s-75*tension,y-44*c+65*tension,x,y);
  wire(path);
  if(phase==='idle'){
    const pulse=reduced ? .5:(1+Math.sin(now*.003))/2;
    glow(plug,108,.28+.4*pulse);
    if(!reduced)head({...plug,x:plug.x-13,y:plug.y+2},.13*pulse);
  }
  if(phase==='drag')glow(port,105,.68);
  head(plug);
  wire(new Path2D('M177 1009 C202 1054 260 1077 329 1070'));
}
// 커버에서 액정의 네 줄을 직접 샘플링한다.
const rowTimes=[];
let revealed=0, previousBass=0;
function lettering(t){
  if(t<.24){revealed=0;previousBass=0}
  meter.getByteFrequencyData(bins);
  const bass=bins[2];
  if(revealed<4 && t>.24+revealed*.33 && (bass>previousBass+6 || t>.41+revealed*.33)){
    rowTimes[revealed++]=t;
  }
  previousBass=bass;
  g.save();g.translate(605,625);g.rotate(-.457);
  g.beginPath();g.rect(-153,-257,306,514);g.clip();
  for(let i=0;i<revealed;i++){
    const f=reduced?1:ease((t-rowTimes[i])/.44);
    if(!f)continue;
    g.save();g.beginPath();g.rect(-154,-150+75*i,308,75);g.clip();
    g.globalAlpha=f;g.translate((i%2?1:-1)*310*(1-f),0);
    g.rotate(.457);g.drawImage(cover,-604,-626,N,N);g.restore();
  }
  g.restore();
}
function finalArt(){
  meter.getByteFrequencyData(bins);
  const bass=(bins[1]+bins[2]+bins[3])/765;
  beat+=((reduced?0:Math.max(0,bass-.58)*.026)-beat)*.4;
  const margin=N*.5*beat;
  g.drawImage(cover,margin,margin,N-2*margin,N-2*margin);
}
function frame(now){
  const t=Math.max(0,(now-start)/1000);
  g.fillStyle='black';g.fillRect(0,0,N,N);
  if(phase==='idle'){
    const n=reduced?0:Math.sin(Math.PI*clamp((now%2600-900)/1300))**2;
    plug={x:home.x+27*n,y:home.y-6*n,a:home.a-.12*n};
  }
  if(phase==='return'){
    plug=mix(from,home,ease(t/.32));if(t>.32)change('idle');
  }
  if(phase==='snap'){
    plug=mix(from,seated,ease(t/.19));
    if(t>.19){change('reveal');revealed=0;canvas.style.cursor='default';return requestAnimationFrame(frame)}
  }
  if(phase==='cover'||phase==='end'||(phase==='reveal'&&t>=2.1)){
    finalArt();
    if(phase==='cover'&&t>=.95){
      if(!stage.classList.contains('album'))stage.classList.add('album');
      trackInfo();
    }
    if(phase==='end'){
      g.fillStyle='rgba(0,0,0,'+clamp(t/.8)+')';g.fillRect(0,0,N,N);
      if(t>.85){
        volume.gain.value=.075;filter.frequency.value=650;pointer=null;
        canvas.ariaLabel='이어폰 연결';canvas.style.cursor='default';change('idle');
      }
    }
  }else{
    scene(now);if(phase==='reveal')lettering(t);
  }
  if(phase==='reveal'&&t>=2){
    const alpha=t<2.1?(t-2)*10:1-ease((t-2.1)/.62);
    g.fillStyle='rgba(255,255,255,'+clamp(alpha)*(reduced ? .12:.94)+')';g.fillRect(0,0,N,N);
    if(t>2.75)change('cover');
  }
  requestAnimationFrame(frame);
}
Promise.all([cover.decode(),intro.decode()]).then(()=>{
  ready=true;requestAnimationFrame(frame);
}).catch(()=>statusLine.textContent='이미지 폴더를 확인해주세요.');

// Original demo landscapes. Draw once per scene and keep them inside this page.
const sceneCache = new Map();
function scenicArt(name) {
  if (sceneCache.has(name)) return sceneCache.get(name);
  if (!["Dune: Part Two", "Breaking Bad", "Interstellar"].includes(name)) return "";
  const canvas = document.createElement("canvas");
  const w = canvas.width = 1680, h = canvas.height = 760;
  const ctx = canvas.getContext("2d");
  let seed = 375028;
  const rng = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
  function color(stops, grad) {
    stops.forEach((value,i)=>grad.addColorStop(i / (stops.length - 1), value));
    return grad;
  }
  const vertical = (stops, y=0, end=h) => color(stops,ctx.createLinearGradient(0,y,0,end));
  function oval(x,y,rx,ry,fill,tilt=0) {
    ctx.beginPath();
    ctx.ellipse(x,y,rx,ry,tilt,0,Math.PI*2);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  function glow(x,y,r,stops) {
    oval(x,y,r,r,color(stops,ctx.createRadialGradient(x,y,0,x,y,r)));
  }
  function shape(path,fill) {
    ctx.fillStyle=fill;
    ctx.fill(new Path2D(path));
  }
  function ridge(y,amp,fill,period=72,roughness=1) {
    ctx.beginPath();
    ctx.moveTo(-2,h+1);
    const phases = Array.from({length:8},()=>rng()*7);
    for(let x=-2;x<=w+2;x++){
      let m = 0;
      for(let j=0;j<8;j++) m+=Math.sin(phases[j]+x/period*(2**j))*Math.pow(.53,j);
      ctx.lineTo(x, y+amp*m+(rng()-.5)*roughness);
    }
    ctx.lineTo(w+2,h+1);
    ctx.closePath();
    ctx.fillStyle=fill;
    ctx.fill();
  }
  function stars(n) {
    for(let i=0;i<n;i++) {
      const r=(.18+Math.pow(rng(),9)*1.5);
      oval(rng()*w,rng()*h,r,r,"rgba(239,246,252,"+(.3+.7*rng())+")");
    }
  }
  if(name==="Dune: Part Two"){
    ctx.fillStyle=vertical(["#672932","#b6462c","#f48242","#ffc994","#ffba68","#e8783d","#431e22"],40,600);
    ctx.fillRect(0,0,w,h);
    glow(1220,273,564,["#fff6bb","#ffbf5b99","#ffc45740","#f8843900"]);
    oval(1220,256,156,156,vertical(["#fff8ce","#fff8cc","#ffdd86"],100,410));
    for(let i=0;i<145;i++) {
      const x=rng()*w,y=rng()*350;
      oval(x,y,40+rng()*340,.4+rng()*4,"rgba(255,214,178,"+(rng()*.05)+")",-.03);
    }
    ridge(372,18,"#e49455",143);
    ridge(414,26,"#d77843",119,2);
    ridge(472,31,"#ae492c",127,2);
    shape("M0 400 C 400 340 810 505 1050 465 Q 1300 402 1415 441 T1690 423 L1690 780H0Z",vertical(["#ffb666","#e16b32","#863124"],403,534));
    shape("M0 380 C 500 355 640 514 990 472 C770 560 1550 410 1690 445 L1690 780H0Z",vertical(["#b64f2d","#602021"],405,650));
    shape("M0 442 Q470 295 810 485 C1150 675 1455 402 1690 362 L1690 780H0Z",vertical(["#e07540","#fa9a4f","#bd4926","#451b20"],363,676));
    shape("M1690 362 C1490 402 1444 559 1120 544 Q870 532 788 599 L0 548V760H1690Z",vertical(["#87321f","#41191a","#140f19"],358,693));
    shape("M0 515 Q690 354 1120 544 C1330 652 1580 513 1690 527 V780H0Z",vertical(["#ff9b50","#d95f2d","#7a271d"],464,670));
    shape("M0 500 Q400 368 700 505 C905 605 1160 579 1290 570 Q1530 542 1690 595 V780H0Z",vertical(["#7a281c","#29141a"],480,690));
    shape("M0 680 Q528 710 950 540 Q1152 458 1226 428 C1290 405 1460 640 1690 540 V780H0Z",vertical(["#ffbd6d","#e1713c","#93321e","#46191b"],431,645));
    shape("M0 685 Q528 715 950 545 Q1152 463 1226 430 C1294 414 1300 533 1460 589 Q1590 654 1690 600 V780H0Z",vertical(["#62251b","#341417","#170f17","#0e0e16"],431,712));
    // A small figure on the ridge gives the horizon scale.
    ctx.save();ctx.translate(1229,430);ctx.scale(.83,.83);
    oval(0,-95,7,9,"#291117");
    shape("M-5 -89 Q-16 -84 -17 -61 Q-19 -41 -36 -21 L-20 -24 L-24 -12 L-12 -20 L-13 2 H-6 L0 -31 L6 0 H15 L10 -22 L22 -18 L14 -53 L15 -70 L6 -89Z","#201015");
    shape("M-7 -86 Q-21 -69 -46 -71 Q-58 -71 -80 -49 Q-62 -62 -41 -59 Q-53 -55 -61 -41 Q-36 -38 -14 -61Z","#301217");
    ctx.restore();
    for(let i=0;i<1050;i++){
      const x=740+rng()*580,y=452+(1220-x)*.36-rng()**4*120;
      oval(x,y,rng()*3,.3+rng()*.65,"#ffcf902d",-.25);
    }
    shape("M0 470 Q380 412 783 645 Q1101 822 1680 584 V770 H0Z",vertical(["#27121a","#0e0f17"],515,697));
    glow(1240,373,325,["#ffaf523d","#e4491b00"]);
  } else if(name==="Breaking Bad"){
    ctx.fillStyle=vertical(["#041625","#145562","#5a9e8d","#f0cf75","#955030"],40,633);
    ctx.fillRect(0,0,w,h);
    glow(1104,376,340,["#ffe9a7","#f8b96c66","#f6aa5a00"]);
    for(let i=0;i<300;i++) oval(rng()*w,rng()*325,10+rng()*139,rng()*5,"#f8f6dd0e");
    ridge(386,26,"#be8151");
    shape("M0 300 L870 395 997 362 1075 339 1120 258 1153 252 1166 221 1277 216 1292 275 1311 265 1334 332 1500 390 1680 396 V760H0Z","#8b4935");
    shape("M1120 258 L1153 252 1166 221 1277 216 1292 275 1311 265 1334 332 1500 390 900 488 1184 333 1200 242Z","#4d3430");
    ridge(430,26,"#684339",82);
    ridge(480,13,"#463433",135);
    ridge(526,12,vertical(["#ae6834","#533222","#0b1518"],500,760),190);
    shape("M0 760 L1000 518 H1056 L705 760 Z","#d09651");
    ctx.save();ctx.translate(1215,526);
    for(let i=0;i<180;i++)oval(80+Math.pow(i,1.3)*.65+rng()*35,-126-i*1.1+rng()*27,18+rng()*i*.4,2+i*.15,"#ecd5ae0a");
    ctx.fillStyle="#efd9b6";ctx.fillRect(-134,-122,265,105);
    ctx.fillStyle="#372423";ctx.fillRect(-136,-61,267,19);
    ctx.fillStyle="#a45122";ctx.fillRect(-136,-39,267,7);
    ctx.fillStyle="#f1ddaf";ctx.fillRect(-100,-132,66,12);
    ctx.fillStyle="#18282b";for(const x of [-118,-62,0,84])ctx.fillRect(x,-107,39,35);
    ctx.fillStyle="#927352";ctx.fillRect(124,-122,30,106);
    ctx.fillStyle="#2e2723";ctx.fillRect(127,-109,24,36);
    ctx.fillStyle="#151919";ctx.fillRect(-136,-23,294,12);
    for(const x of [-96,89]){oval(x,-13,19,19,"#101a1a");oval(x,-13,9,9,"#8d7a60");}
    ctx.restore();
    for(let i=0;i<880;i++){
      const x=rng()*w,y=540+rng()*220;
      if(x<1670-y*1.5&&x>300)continue;
      oval(x,y,1+rng()*12,1+rng()*4,"#211f1a66");
    }
    ridge(671,41,"#0c191b",180,9);
  } else {
    ctx.fillStyle=vertical(["#050715","#273343","#06131b"]);
    ctx.fillRect(0,0,w,h);stars(3600);
    ctx.save();ctx.translate(1180,329);ctx.rotate(-.16);
    glow(0,0,410,["#000000","#ffca78a0","#da8a6c34","#00000000"]);
    for(let i=0;i<195;i++){
      const radius=179+rng()**2*71;
      ctx.strokeStyle="rgba(255,222,175,"+(.006+rng()*.047)+")";
      ctx.lineWidth=.2+rng()*5;
      ctx.beginPath();ctx.arc(0,0,radius,0,Math.PI*2);ctx.stroke();
    }
    oval(0,0,174,174,"#04040a");
    for(let i=0;i<420;i++){
      const angle=rng()*Math.PI,rx=160+rng()*673;
      ctx.strokeStyle="rgba(255,"+(150+rng()*100)+",151,"+(.05+rng()*.38)+")";ctx.lineWidth=rng()*3;
      ctx.beginPath();ctx.ellipse(0,0,rx,6+rx*.08*Math.pow(rng(),2),0,angle-.7,angle+.95);ctx.stroke();
    }
    oval(0,8,950,9,color(["#fff0ac00","#ffda87","#ffffef","#fee6af","#ffc47a00"],ctx.createLinearGradient(-790,0,790,0)));
    ctx.restore();
    ridge(597,61,"#263644",93,6);
    ridge(664,37,"#0a1422",67,4);
  }
  const pixels=ctx.getImageData(0,0,w,h);
  for(let i=0;i<pixels.data.length;i+=4){
    const grain=(rng()+rng()-1)*13;
    for(let k=0;k<3;k++)pixels.data[i+k]+=grain;
  }
  ctx.putImageData(pixels,0,0);
  const url=canvas.toDataURL("image/jpeg",.92);
  sceneCache.set(name,url);
  return url;
}

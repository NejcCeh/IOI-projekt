(function () {
  "use strict";

  const data = window.OLYMPICS_DATA;
  if (!data || !data.editions) throw new Error("Podatkov ni mogoče naložiti.");

  const $ = (id) => document.getElementById(id);
  const NS = "http://www.w3.org/2000/svg";
  const nf = new Intl.NumberFormat("sl-SI");
  const colors = ["#397b5d", "#789eb0", "#d49b32", "#a66f83", "#6d7e52", "#7c70a1"];
  const palette = { green:"#397b5d", greenLight:"#91b59a", gold:"#d49b32", silver:"#9da9a6", bronze:"#b86f4d", grid:"#e8ede8", text:"#718078", ink:"#26352d", blue:"#789eb0" };

  const state = {
    season:"All",
    year:"All",
    editionKey:null,
    sport:"All",
    event:"All",
    medal:"total",
    economic:"gdp",
    countries:[],
    hoverCountry:null,
    gdpScale:"log",
    gdpSize:"none",
    gdpTrend:false,
  };

  $("hero-first-year").textContent = data.source.firstYear;
  $("hero-last-year").textContent = data.source.lastYear;

  function svg(container, width, height) {
    container.replaceChildren();
    const node = document.createElementNS(NS, "svg");
    node.setAttribute("viewBox", `0 0 ${width} ${height}`);
    container.appendChild(node);
    return node;
  }
  function el(parent, name, attrs, text) {
    const node = document.createElementNS(NS, name);
    Object.entries(attrs || {}).forEach(([k,v]) => node.setAttribute(k, v));
    if (text !== undefined) node.textContent = text;
    parent.appendChild(node);
    return node;
  }
  function text(svgNode, x, y, value, opts) {
    opts = opts || {};
    return el(svgNode, "text", {
      x,y,fill:opts.fill || palette.text,"font-size":opts.size || 9,
      "font-family":"DM Sans, Segoe UI, sans-serif",
      "text-anchor":opts.anchor || "middle","font-weight":opts.weight || 400
    }, value);
  }
  function line(svgNode,x1,y1,x2,y2,stroke,width) {
    return el(svgNode,"line",{x1,y1,x2,y2,stroke:stroke || palette.grid,"stroke-width":width || 1});
  }
  function empty(container, message) {
    container.replaceChildren();
    const node = document.createElement("div");
    node.className = "chart-empty";
    node.textContent = message;
    container.appendChild(node);
  }
  function editionsFiltered() {
    return data.editions.filter(e =>
      (state.season === "All" || e.season === state.season) &&
      (state.year === "All" || String(e.year) === state.year)
    );
  }
  function allSeasonEditions() {
    return data.editions.filter(e => state.season === "All" || e.season === state.season);
  }
  function countryColor(name) {
    const index = state.countries.indexOf(name);
    return index >= 0 ? colors[index % colors.length] : palette.blue;
  }

  function fillYearOptions() {
    const current = $("year-filter").value;
    const years = [...new Set(data.editions.filter(e => state.season === "All" || e.season === state.season).map(e => e.year))].sort((a,b)=>a-b);
    $("year-filter").replaceChildren(new Option("Vsa leta","All"));
    years.forEach(y => $("year-filter").add(new Option(String(y),String(y))));
    $("year-filter").value = years.includes(Number(current)) ? current : "All";
  }

  function aggregate(editions) {
    const out={participants:0,medalistEntries:0,men:0,women:0,countries:new Map(),sports:new Map(),age:data.ageGroups.map(()=>0)};
    editions.forEach(e=>{
      out.participants += e.participants;
      out.medalistEntries += e.medalistEntries;
      out.men += e.men;
      out.women += e.women;
      e.ageGroups.forEach((v,i)=>out.age[i]+=v);
      e.countries.forEach(c=>{
        const r=out.countries.get(c.name)||{name:c.name,gold:0,silver:0,bronze:0,total:0};
        r.gold+=c.gold;r.silver+=c.silver;r.bronze+=c.bronze;r.total+=c.total;
        out.countries.set(c.name,r);
      });
      e.sports.forEach(s=>out.sports.set(s.name,(out.sports.get(s.name)||0)+s.total));
    });
    return out;
  }

  function medalState(values) {
    if(!values)return null;
    return {
      participated:true,
      athletes:values[0],
      gold:values[1],
      silver:values[2],
      bronze:values[3],
      total:values[1]+values[2]+values[3],
    };
  }

  function d3Svg(container,width,height){
    container.replaceChildren();
    return d3.select(container).append("svg").attr("viewBox",`0 0 ${width} ${height}`).attr("role","img");
  }

  function addAxes(svg,x,y,width,height,m,xLabel,yLabel,xAxis=null,yAxis=null){
    svg.append("g").attr("transform",`translate(0,${height-m.bottom})`).call(xAxis||d3.axisBottom(x));
    svg.append("g").attr("transform",`translate(${m.left},0)`).call(yAxis||d3.axisLeft(y));
    svg.append("text").attr("x",(m.left+width-m.right)/2).attr("y",height-5).attr("text-anchor","middle").attr("fill",palette.text).attr("font-size",9).text(xLabel);
    svg.append("text").attr("x",12).attr("y",(m.top+height-m.bottom)/2).attr("text-anchor","middle").attr("fill",palette.text).attr("font-size",9).attr("transform",`rotate(-90 12 ${(m.top+height-m.bottom)/2})`).text(yLabel);
  }

  function editionScale(editions,width,m){
    return d3.scalePoint()
      .domain(editions.map(e=>e.editionId))
      .range([m.left,width-m.right]);
  }

  function drawParticipation(container, editions) {
    if(!window.d3)return empty(container,"Knjižnica D3 ni naložena.");
    const rows=[...editions].sort((a,b)=>a.year-b.year||a.season.localeCompare(b.season));
    if (!rows.length) return empty(container,"Ni podatkov.");
    const width=760,height=250,m={top:18,right:18,bottom:34,left:48};
    const s=d3Svg(container,width,height);
    const x=editionScale(rows,width,m);
    const y=d3.scaleLinear().domain([0,d3.max(rows,d=>d.participants)||1]).nice().range([height-m.bottom,m.top]);
    addAxes(s,x,y,width,height,m,"Olimpijska izdaja (leto in sezona)","Število različnih športnikov");
    s.select(".domain").remove();
    s.selectAll(".tick text").attr("transform","rotate(-45)").attr("text-anchor","end");
    ["Summer","Winter"].forEach(season=>{
      const rr=rows.filter(e=>e.season===season);
      if(!rr.length)return;
      s.append("path").datum(rr).attr("fill","none").attr("stroke",season==="Summer"?palette.green:palette.blue).attr("stroke-width",2.5)
        .attr("d",d3.line().x(d=>x(d.editionId)).y(d=>y(d.participants)).defined(d=>d.participants!=null));
      s.selectAll(`.point-${season}`).data(rr).join("circle").attr("cx",d=>x(d.editionId)).attr("cy",d=>y(d.participants)).attr("r",4)
        .attr("fill",d=>state.editionKey===d.editionId||state.year===String(d.year)?palette.gold:(season==="Summer"?palette.green:palette.blue))
        .attr("stroke","#fff").attr("stroke-width",1.5)
        .append("title").text(d=>`${d.year} ${d.season==="Summer"?"poletne":"zimske"} igre\nŠportniki: ${nf.format(d.participants)}`);
    });
    const legend=s.append("g").attr("transform",`translate(${width-170},12)`);
    [["Poletne",palette.green],["Zimske",palette.blue]].forEach((d,i)=>{
      legend.append("circle").attr("cx",i*82).attr("cy",0).attr("r",4).attr("fill",d[1]);
      legend.append("text").attr("x",i*82+8).attr("y",3).attr("fill",palette.text).attr("font-size",8).text(d[0]);
    });
  }

  function drawGender(container, out) {
    if(!window.d3)return empty(container,"Knjižnica D3 ni naložena.");
    const total=out.men+out.women;if(!total)return empty(container,"Ni podatkov o spolu.");
    const width=360,height=240,cx=180,cy=115;
    const s=d3Svg(container,width,height);
    const rows=[{name:"Moški",value:out.men,color:"#789eb0"},{name:"Ženske",value:out.women,color:"#397b5d"}];
    const pie=d3.pie().sort(null).value(d=>d.value);
    const arc=d3.arc().innerRadius(48).outerRadius(78);
    s.selectAll("path").data(pie(rows)).join("path").attr("transform",`translate(${cx},${cy})`).attr("d",arc).attr("fill",d=>d.data.color)
      .append("title").text(d=>`${d.data.name}: ${nf.format(d.data.value)} (${(d.data.value/total*100).toFixed(1)} %)`);
    s.append("text").attr("x",cx).attr("y",cy-3).attr("text-anchor","middle").attr("fill",palette.ink).attr("font-size",20).attr("font-weight",700).text(`${(out.women/total*100).toFixed(1)} %`);
    s.append("text").attr("x",cx).attr("y",cy+16).attr("text-anchor","middle").attr("fill",palette.text).attr("font-size",10).text("športnic");
    const legend=s.append("g").attr("transform",`translate(${cx-65},${cy+105})`);
    rows.forEach((d,i)=>{legend.append("circle").attr("cx",i*80).attr("r",4).attr("fill",d.color);legend.append("text").attr("x",i*80+8).attr("y",3).attr("font-size",9).attr("fill",palette.text).text(d.name);});
  }

  function drawCountries(container,out) {
    const rows=[...out.countries.values()].sort((a,b)=>b.total-a.total).slice(0,10);
    if(!rows.length)return empty(container,"Ni medalj.");
    const width=520,height=28+rows.length*22,m={left:124,right:38,top:9,bottom:28};
    const s=d3Svg(container,width,height);
    const y=d3.scaleBand().domain(rows.map(d=>d.name)).range([m.top,height-m.bottom]).padding(.25);
    const x=d3.scaleLinear().domain([0,d3.max(rows,d=>d.total)||1]).nice().range([m.left,width-m.right]);
    s.append("g").attr("transform",`translate(0,${height-m.bottom})`).call(d3.axisBottom(x).ticks(5));
    s.append("g").attr("transform",`translate(${m.left},0)`).call(d3.axisLeft(y).tickSize(0));
    s.append("text").attr("x",(m.left+width-m.right)/2).attr("y",height-4).attr("text-anchor","middle").attr("font-size",9).attr("fill",palette.text).text("Število medalj");
    const stack=d3.stack().keys(["gold","silver","bronze"]);
    s.selectAll("g.medals").data(stack(rows)).join("g").attr("fill",d=>d.key==="gold"?palette.gold:d.key==="silver"?palette.silver:palette.bronze).selectAll("rect").data(d=>d.map(v=>({...v,medal:d.key,name:v.data.name}))).join("rect")
      .attr("x",d=>x(d[0])).attr("y",d=>y(d.name)).attr("width",d=>Math.max(0,x(d[1])-x(d[0]))).attr("height",y.bandwidth()).attr("rx",2).style("cursor","pointer")
      .on("click",(event,d)=>toggleCountry(d.name))
      .append("title").text(d=>`${d.name}: ${d.data[d.medal]} medalj`);
  }

  function drawSports(container,out) {
    const rows=[...out.sports].map(([name,total])=>({name,total})).sort((a,b)=>b.total-a.total||a.name.localeCompare(b.name,"sl")).slice(0,10);
    if(!rows.length)return empty(container,"Ni športov.");
    const width=520,height=250,m={top:12,right:25,bottom:40,left:125};
    const s=d3Svg(container,width,height);
    const y=d3.scaleBand().domain(rows.map(d=>d.name)).range([m.top,height-m.bottom]).padding(.25);
    const x=d3.scaleLinear().domain([0,d3.max(rows,d=>d.total)||1]).nice().range([m.left,width-m.right]);
    s.append("g").attr("transform",`translate(0,${height-m.bottom})`).call(d3.axisBottom(x).ticks(5));
    s.append("g").attr("transform",`translate(${m.left},0)`).call(d3.axisLeft(y).tickSize(0));
    s.append("text").attr("x",(m.left+width-m.right)/2).attr("y",height-5).attr("text-anchor","middle").attr("font-size",9).attr("fill",palette.text).text("Število medalj");
    s.selectAll("rect").data(rows).join("rect").attr("x",m.left).attr("y",d=>y(d.name)).attr("width",d=>x(d.total)-m.left).attr("height",y.bandwidth()).attr("rx",3).attr("fill",(d,i)=>i===0?palette.green:palette.greenLight).style("cursor","pointer")
      .on("click",(event,d)=>{state.sport=d.name;state.event="All";syncSportControls();renderAll();})
      .append("title").text(d=>`${d.name}: ${nf.format(d.total)} medalj`);
  }

  function drawAges(container,out) {
    const total=out.age.reduce((a,b)=>a+b,0);if(!total)return empty(container,"Ni podatkov o starosti.");
    const width=520,height=240,m={top:18,right:12,bottom:40,left:45};
    const s=d3Svg(container,width,height);
    const rows=data.ageGroups.map((name,i)=>({name,value:out.age[i]}));
    const x=d3.scaleBand().domain(rows.map(d=>d.name)).range([m.left,width-m.right]).padding(.25);
    const y=d3.scaleLinear().domain([0,d3.max(rows,d=>d.value)||1]).nice().range([height-m.bottom,m.top]);
    s.append("g").attr("transform",`translate(0,${height-m.bottom})`).call(d3.axisBottom(x));
    s.append("g").attr("transform",`translate(${m.left},0)`).call(d3.axisLeft(y).ticks(5));
    s.append("text").attr("x",(m.left+width-m.right)/2).attr("y",height-5).attr("text-anchor","middle").attr("font-size",9).attr("fill",palette.text).text("Starostna skupina (leta)");
    s.append("text").attr("x",12).attr("y",(m.top+height-m.bottom)/2).attr("text-anchor","middle").attr("font-size",9).attr("fill",palette.text).attr("transform",`rotate(-90 12 ${(m.top+height-m.bottom)/2})`).text("Število nastopov");
    s.selectAll("rect").data(rows).join("rect").attr("x",d=>x(d.name)).attr("y",d=>y(d.value)).attr("width",x.bandwidth()).attr("height",d=>height-m.bottom-y(d.value)).attr("rx",3).attr("fill",(d,i)=>i===2||i===3?palette.green:palette.greenLight)
      .append("title").text(d=>`${d.name} let: ${nf.format(d.value)} nastopov`);
  }
  function editionForGdp() {
    if (state.editionKey) {
      return data.editions.find(e=>e.editionId===state.editionKey);
    }
    if (state.year !== "All") {
      return data.editions.find(e=>String(e.year)==state.year&&(state.season==="All"||e.season===state.season));
    }
    const rr=data.editions.filter(e=>state.season==="All"||e.season===state.season);
    return rr[rr.length-1];
  }

  function gdpRowsForEdition(edition) {
    if (!edition) return [];
    return edition.gdpPoints.map(p=>{
      let medals=p.medals,athletes=p.athletes,status="participated";
      if(state.medal==="gold")medals=p.gold;
      if(state.medal==="silver")medals=p.silver;
      if(state.medal==="bronze")medals=p.bronze;
      if(state.medal==="perMillion")medals=p.medalsPerMillion;
      if(state.medal==="per100Athletes")medals=p.medalsPer100Athletes;
      if(state.sport!=="All"){
        const cs=medalState((edition.sportMatrix||[]).find(s=>s.name===state.sport)?.countries[p.name]);
        if(!cs){medals=null;athletes=0;status="nonparticipation";}
        else{
          medals=state.medal==="gold"?cs.gold:state.medal==="silver"?cs.silver:state.medal==="bronze"?cs.bronze:cs.total;
          if(state.medal==="perMillion")medals=p.population>0?medals/p.population*1000000:null;
          if(state.medal==="per100Athletes")medals=cs.athletes>0?medals/cs.athletes*100:null;
          athletes=cs.athletes;
          status=medals==null?"missing":medals===0?"zero":"participated";
        }
      }
      if(state.event!=="All"){
        const cs=medalState((edition.events||[]).find(e=>e.name===state.event)?.countries[p.name]);
        if(!cs){medals=null;athletes=0;status="nonparticipation";}
        else{
          medals=state.medal==="gold"?cs.gold:state.medal==="silver"?cs.silver:state.medal==="bronze"?cs.bronze:cs.total;
          if(state.medal==="perMillion")medals=p.population>0?medals/p.population*1000000:null;
          if(state.medal==="per100Athletes")medals=cs.athletes>0?medals/cs.athletes*100:null;
          athletes=cs.athletes;
          status=medals==null?"missing":medals===0?"zero":"participated";
        }
      }
      if(status==="participated"&&medals===0)status="zero";
      const economicValue=state.economic==="gdpPerCapita"?p.gdpPerCapita:p.gdp;
      return economicValue>0?{...p,economicValue,medals:Number.isFinite(medals)?medals:0,athletes,status}:null;
    }).filter(Boolean);
  }

  /*
  function drawGdpLegacy(container) {
    $("gdp-meta").textContent="";
    const edition=editionForGdp();
    if(!edition){
      $("gdp-meta").textContent="Za izbrano leto ni olimpijskih podatkov.";
      return empty(container,"Za izbrano leto ni podatkov.");
    }
    const rows=gdpRowsForEdition(edition).filter(p=>p.gdp>0);
    if(!rows.length){
      $("gdp-meta").textContent=`Izdaja ${edition.year} · za leto ni veljavnih podatkov o BDP. Podatki o BDP se začnejo leta 1960.`;
      return empty(container,"Za izbrano leto ni povezanih podatkov o BDP.");
    }
    const width=760,height=320,m={top:18,right:22,bottom:48,left:56},s=svg(container,width,height);
    const plotW=width-m.left-m.right,plotH=height-m.top-m.bottom;
    const logValues=rows.map(p=>Math.log10(p.gdp)),minLog=Math.floor(Math.min(...logValues)),maxLog=Math.ceil(Math.max(...logValues));
    const minGdp=state.gdpScale==="log"?10**minLog:Math.min(...rows.map(p=>p.gdp)),maxGdp=state.gdpScale==="log"?10**maxLog:Math.max(...rows.map(p=>p.gdp));
    const x=p=>state.gdpScale==="log"
      ?m.left+(Math.log10(p.gdp)-minLog)/Math.max(.001,maxLog-minLog)*plotW
      :m.left+(p.gdp-minGdp)/Math.max(1,maxGdp-minGdp)*plotW;
    const maxMedal=Math.max(1,...rows.map(p=>p.medals)),medalStep=Math.max(1,Math.ceil(maxMedal/4));
    const ceiling=Math.ceil(maxMedal/medalStep)*medalStep||1;
    const y=v=>height-m.bottom-v/ceiling*plotH;
    for(let v=0;v<=ceiling;v+=medalStep){const py=y(v);line(s,m.left,py,width-m.right,py);text(s,m.left-8,py+3,String(v),{anchor:"end"});}
    if(state.gdpScale==="log"){
      for(let power=minLog;power<=maxLog;power++){
        const px=x({gdp:10**power});line(s,px,m.top,px,height-m.bottom);
        text(s,px,height-m.bottom+16,power>=9?`$${10**(power-9)} mrd`:`$${nf.format(10**power/1e6)} mio`,{size:8});
      }
    }else{
      for(let i=0;i<=4;i++){const g=minGdp+(maxGdp-minGdp)*i/4,px=m.left+plotW*i/4;line(s,px,m.top,px,height-m.bottom);text(s,px,height-m.bottom+16,`$${nf.format(Math.round(g/1e9))} mrd`,{size:8});}
    }
    text(s,(m.left+width-m.right)/2,height-3,"BDP države (tekoči USD)",{size:9});
    text(s,13,(m.top+height-m.bottom)/2,"Medalje",{size:9});

    rows.forEach(p=>{
      const selected=state.countries.includes(p.name);
      const hover=state.hoverCountry===p.name;
      const area=state.gdpSize?Math.max(5,Math.sqrt(Math.max(1,p.athletes))*1.7):3.5;
      const r=el(s,"circle",{cx:x(p),cy:y(p.medals),r:area,fill:selected?countryColor(p.name):(hover?palette.gold:palette.blue),opacity:selected||hover?.9:.68,stroke:selected||hover?"#fff":"none","stroke-width":selected?2:1,cursor:"pointer"});
      el(r,"title",{},`${p.name}\n${edition.year} ${edition.season==="Summer"?"poletne":"zimske"} igre\nBDP: ${nf.format(Math.round(p.gdp))} USD\nBDP na prebivalca: ${p.gdpPerCapita!=null?nf.format(Math.round(p.gdpPerCapita))+" USD":"—"}\nPrebivalstvo: ${p.population!=null?nf.format(p.population):"—"}\nMedalje: ${p.medals}\nMedalje na milijon: ${p.medalsPerMillion!=null?p.medalsPerMillion.toFixed(2):"—"}\nMedalje na 100 športnikov: ${p.medalsPer100Athletes!=null?p.medalsPer100Athletes.toFixed(2):"—"}\nŠportniki: ${p.athletes}`);
      r.onmouseenter=()=>{state.hoverCountry=p.name;renderLinkedHighlights();};
      r.onmouseleave=()=>{state.hoverCountry=null;renderLinkedHighlights();};
      r.onclick=()=>toggleCountry(p.name);
      if(selected||hover)text(s,x(p)+area+4,y(p.medals)-area,p.name,{anchor:"start",fill:palette.ink,size:8,weight:600});
    });

    const brush=el(s,"rect",{x:0,y:0,width:0,height:0,fill:"#397b5d","fill-opacity":.12,stroke:"#397b5d","stroke-width":1,"pointer-events":"none",display:"none"});
    let brushStart=null;
    const svgPoint=(event)=>{
      const bounds=s.getBoundingClientRect();
      return {x:(event.clientX-bounds.left)/bounds.width*width,y:(event.clientY-bounds.top)/bounds.height*height};
    };
    s.onmousedown=(event)=>{
      const point=svgPoint(event);
      if(point.x<m.left||point.x>width-m.right||point.y<m.top||point.y>height-m.bottom)return;
      brushStart=point;
      brush.setAttribute("display","block");
      brush.setAttribute("x",point.x);brush.setAttribute("y",point.y);
      brush.setAttribute("width","0");brush.setAttribute("height","0");
    };
    s.onmousemove=(event)=>{
      if(!brushStart)return;
      const point=svgPoint(event);
      const x1=Math.max(m.left,Math.min(width-m.right,brushStart.x));
      const x2=Math.max(m.left,Math.min(width-m.right,point.x));
      const y1=Math.max(m.top,Math.min(height-m.bottom,brushStart.y));
      const y2=Math.max(m.top,Math.min(height-m.bottom,point.y));
      brush.setAttribute("x",Math.min(x1,x2));brush.setAttribute("y",Math.min(y1,y2));
      brush.setAttribute("width",Math.abs(x2-x1));brush.setAttribute("height",Math.abs(y2-y1));
    };
    s.onmouseup=(event)=>{
      if(!brushStart)return;
      const point=svgPoint(event);
      const left=Math.min(brushStart.x,point.x),right=Math.max(brushStart.x,point.x);
      const top=Math.min(brushStart.y,point.y),bottom=Math.max(brushStart.y,point.y);
      const selectedNames=rows.filter(p=>{const px=x(p),py=y(p.medals);return px>=left&&px<=right&&py>=top&&py<=bottom;}).map(p=>p.name).slice(0,5);
      if(selectedNames.length)state.countries=selectedNames;
      brushStart=null;
      brush.setAttribute("display","none");
      renderAll();
    };

    if(state.gdpTrend&&rows.length>=2){
      const pts=rows.map(p=>({x:state.gdpScale==="log"?Math.log10(p.gdp):p.gdp,y:p.medals}));
      const n=pts.length,meanX=pts.reduce((a,p)=>a+p.x,0)/n,meanY=pts.reduce((a,p)=>a+p.y,0)/n;
      let cov=0,varX=0,varY=0;
      pts.forEach(p=>{cov+=(p.x-meanX)*(p.y-meanY);varX+=(p.x-meanX)**2;varY+=(p.y-meanY)**2;});
      const corr=varX&&varY?cov/Math.sqrt(varX*varY):0,b=cov/varX,a=meanY-b*meanX;
      const xAtGdp=g=>state.gdpScale==="log"?Math.log10(g):g;
      const p1={gdp:state.gdpScale==="log"?10**minLog:minGdp},p2={gdp:state.gdpScale==="log"?10**maxLog:maxGdp};
      line(s,x(p1),y(a+b*xAtGdp(p1.gdp)),x(p2),y(a+b*xAtGdp(p2.gdp)),palette.green,2);
      text(s,width-m.right-4,m.top+10,`r = ${corr.toFixed(2)} · n = ${n} · ${state.gdpScale==="log"?"log10(BDP)":"BDP"}`,{anchor:"end",fill:palette.ink,size:9,weight:700});
    }

    const meta=edition.gdpMeta;
    $("gdp-meta").textContent=`Izdaja ${edition.year} · ${meta.validCountries} od ${meta.participatingCountries} sodelujočih držav ima veljaven BDP; ${meta.populationValidCountries||0} ima prebivalstvo, ${meta.gdpPerCapitaValidCountries||0} pa veljaven BDP na prebivalca. ${meta.excludedCountries} je izključenih, ${meta.missingCountries||0} pa nima podatka za leto. Nominalni BDP ni inflacijsko prilagojen.`;
  }

  */
  function drawGdp(container) {
    if(!window.d3)return empty(container,"Knjižnica D3 ni naložena.");
    container.replaceChildren();
    $("gdp-meta").textContent="";
    const edition=editionForGdp();
    if(!edition)return empty(container,"Za izbrano leto ni podatkov.");
    const rows=gdpRowsForEdition(edition);
    if(!rows.length){
      $("gdp-meta").textContent="Za izbrano leto ni veljavnih podatkov o izbranih kazalnikih.";
      return empty(container,"Za izbrano leto ni povezanih podatkov.");
    }
    const width=760,height=320,m={top:18,right:22,bottom:48,left:56};
    const svg=d3.select(container).append("svg").attr("viewBox",`0 0 ${width} ${height}`).attr("role","img");
    const values=rows.map(d=>d.economicValue);
    let x;
    if(state.gdpScale==="log"){
      const [min,max]=d3.extent(values);
      x=d3.scaleLog().domain([Math.max(.01,min),Math.max(max,min*1.001)]).nice().range([m.left,width-m.right]);
    }else x=d3.scaleLinear().domain(d3.extent(values)).nice().range([m.left,width-m.right]);
    const y=d3.scaleLinear().domain([0,d3.max(rows,d=>d.medals)||1]).nice().range([height-m.bottom,m.top]);
    svg.append("g").attr("transform",`translate(0,${height-m.bottom})`).call(d3.axisBottom(x).ticks(6).tickFormat(d=>d3.format(".2s")(d)));
    svg.append("g").attr("transform",`translate(${m.left},0)`).call(d3.axisLeft(y).ticks(6));
    svg.append("text").attr("x",(m.left+width-m.right)/2).attr("y",height-3).attr("text-anchor","middle").attr("fill",palette.text).attr("font-size",9).text(state.economic==="gdpPerCapita"?"BDP na prebivalca (tekoči USD)":"BDP države (tekoči USD)");
    svg.append("text").attr("x",13).attr("y",(m.top+height-m.bottom)/2).attr("text-anchor","middle").attr("fill",palette.text).attr("font-size",9).attr("transform",`rotate(-90 13 ${(m.top+height-m.bottom)/2})`).text(state.medal==="perMillion"?"Medalje na milijon prebivalcev":state.medal==="per100Athletes"?"Medalje na 100 športnikov":"Medalje");

    const maxSize=d3.max(rows,d=>state.gdpSize==="population"?d.population||0:state.gdpSize==="athletes"?d.athletes||0:1)||1;
    const bubble=d3.scaleSqrt().domain([0,maxSize]).range([4.5,18]);
    const points=svg.append("g").selectAll("circle").data(rows,d=>d.name).join("circle")
      .attr("cx",d=>x(d.economicValue)).attr("cy",d=>y(d.medals))
      .attr("r",d=>state.gdpSize==="none"?3.5:bubble(state.gdpSize==="population"?d.population||0:d.athletes||0))
      .attr("fill",palette.blue).attr("opacity",.78).attr("stroke","#fff").attr("stroke-width",1).style("cursor","pointer");
    points.append("title").text(d=>`${d.name}\n${edition.year} ${edition.season==="Summer"?"poletne":"zimske"} igre\nBDP: ${d.gdp!=null?nf.format(Math.round(d.gdp))+" USD":"—"}\nBDP na prebivalca: ${d.gdpPerCapita!=null?nf.format(Math.round(d.gdpPerCapita))+" USD":"—"}\nPrebivalstvo: ${d.population!=null?nf.format(d.population):"—"}\nMedalje: ${nf.format(d.medals)}\nMedalje na milijon: ${d.medalsPerMillion!=null?d.medalsPerMillion.toFixed(2):"—"}\nMedalje na 100 športnikov: ${d.medalsPer100Athletes!=null?d.medalsPer100Athletes.toFixed(2):"—"}\nŠportniki: ${nf.format(d.athletes||0)}\n${d.status==="zero"?"Nastopila, brez medalj":d.status==="missing"?"Manjkajoči podatki":d.status==="nonparticipation"?"Ni nastopila v izbranem športu/disciplini":"Participira"}`);
    points.on("mouseenter",(event,d)=>{state.hoverCountry=d.name;updateGDPHighlights();}).on("mouseleave",()=>{state.hoverCountry=null;updateGDPHighlights();}).on("click",(event,d)=>toggleCountry(d.name));

    function updateGDPHighlights(){
      points.attr("fill",d=>{
        if(state.countries.includes(d.name))return countryColor(d.name);
        if(state.hoverCountry===d.name)return palette.gold;
        if(d.status==="zero")return palette.silver;
        if(d.status==="missing")return palette.grid;
        if(d.status==="nonparticipation")return "#b8c5ba";
        if(d.trend==="above")return "#397b5d";
        if(d.trend==="below")return "#789eb0";
        return palette.blue;
      }).attr("opacity",d=>state.countries.includes(d.name)||state.hoverCountry===d.name?0.95:0.68).attr("stroke",d=>state.countries.includes(d.name)||state.hoverCountry===d.name?"#26352d":"#fff").attr("stroke-width",d=>state.countries.includes(d.name)||state.hoverCountry===d.name?2:1);
    }
    container.updateGDPHighlights=updateGDPHighlights;

    let trendText="";
    const trendRows=rows.filter(d=>d.status==="participated"||d.status==="zero");
    if(state.gdpTrend&&trendRows.length>=2){
      const pts=trendRows.map(d=>({x:state.gdpScale==="log"?Math.log10(d.economicValue):d.economicValue,y:d.medals}));
      const meanX=d3.mean(pts,d=>d.x),meanY=d3.mean(pts,d=>d.y);
      const vx=d3.sum(pts,d=>(d.x-meanX)*(d.x-meanX));
      const vy=d3.sum(pts,d=>(d.y-meanY)*(d.y-meanY));
      const covariance=d3.sum(pts,d=>(d.x-meanX)*(d.y-meanY));
      const corr=vx>0&&vy>0?covariance/Math.sqrt(vx*vy):null;
      if(vx>0&&vy>0){
        const b=covariance/vx,a=meanY-b*meanX,[left,right]=x.domain();
        const lx=state.gdpScale==="log"?Math.log10(left):left,lr=state.gdpScale==="log"?Math.log10(right):right;
        svg.append("line").attr("x1",x(left)).attr("y1",y(a+b*lx)).attr("x2",x(right)).attr("y2",y(a+b*lr)).attr("stroke",palette.green).attr("stroke-width",2);
        trendRows.forEach(d=>{const dx=state.gdpScale==="log"?Math.log10(d.economicValue):d.economicValue;d.trend=d.medals>a+b*dx?"above":"below";});
        trendText=corr!=null?`Pearson r = ${corr.toFixed(2)} · n = ${pts.length}.`:`Konstantni podatki · n = ${pts.length}.`;
      }else trendText=`Regresija ni določljiva · n = ${pts.length}; podatki so konstantni.`;
    }
    updateGDPHighlights();
    svg.append("g").attr("pointer-events","all").call(d3.brush().extent([[m.left,m.top],[width-m.right,height-m.bottom]]).on("end",event=>{
      if(!event.selection)return;
      const [[x0,y0],[x1,y1]]=event.selection;
      const names=rows.filter(d=>x(d.economicValue)>=x0&&x(d.economicValue)<=x1&&y(d.medals)>=y0&&y(d.medals)<=y1).map(d=>d.name).slice(0,5);
      if(names.length){state.countries=names;updateGDPHighlights();drawCountryPills();updateActiveFilters();}
    }));
    const meta=edition.gdpMeta;
    $("gdp-meta").textContent=`Izdaja ${edition.year} ${edition.season==="Summer"?"poletne":"zimske"} igre · ${meta.validCountries} od ${meta.participatingCountries} sodelujočih držav ima veljaven BDP. ${trendText} Brez vzročnega sklepanja.`;
  }

  function drawMatrix() {
    const mode=$("matrix-mode").value,metric=$("matrix-metric").value,search=$("matrix-search").value.trim().toLowerCase();
    const country=$("matrix-country").value;
    let names;
    if(mode==="sports"){
      names=[...new Set(data.editions.flatMap(e=>e.sportMatrix.map(s=>s.name)))];
    }else{
      names=[...new Set(data.editions.flatMap(e=>e.events.map(ev=>`${ev.sport} — ${ev.name}`)))];
    }
    names=names.filter(n=>!search||n.toLowerCase().includes(search));
    if(mode==="sports"){
      names.sort((a,b)=>{
        const sort=$("matrix-sort").value;
        if(sort==="name")return a.localeCompare(b);
        const aRows=data.sportTimeline[a]||[],bRows=data.sportTimeline[b]||[];
        if(sort==="frequency")return bRows.length-aRows.length||a.localeCompare(b);
        if(sort==="medals")return (bRows.reduce((v,r)=>v+r.medals,0))-(aRows.reduce((v,r)=>v+r.medals,0))||a.localeCompare(b);
        return (aRows[0]?.year||9999)-(bRows[0]?.year||9999)||a.localeCompare(b);
      });
    }else names.sort((a,b)=>a.localeCompare(b));
    const editions=data.editions.filter(e=>state.season==="All"||e.season===state.season);
    const labelW=260,rowH=18,width=labelW+editions.length*17+20,height=28+names.length*rowH;
    const container=$("sports-matrix"),s=svg(container,width,height);
    editions.forEach((e,i)=>{
      const x=labelW+i*17+8;
      const editionLabel=text(s,x,14,String(e.year),{size:8,anchor:"end"});
      editionLabel.setAttribute("transform",`rotate(-60 ${x} 14)`);
      editionLabel.style.cursor="pointer";
      editionLabel.onclick=()=>{state.year=String(e.year);state.editionKey=e.editionId;$("year-filter").value=state.year;renderAll();};
    });
    names.forEach((name,r)=>{
      const y=26+r*rowH;
      const label=text(s,labelW-8,y+11,name,{anchor:"end",size:8,fill:palette.ink});label.style.cursor="pointer";
      label.onclick=()=>{if(mode==="sports"){state.sport=name;state.event="All";syncSportControls();}else{const sep=name.lastIndexOf(" — ");state.sport=name.slice(0,sep);state.event=name.slice(sep+3);syncSportControls();}renderAll();};
      editions.forEach((e,i)=>{
        const x=labelW+i*17;
        let cell=null;
        if(mode==="sports")cell=(e.sportMatrix||[]).find(s=>s.name===name);
        else{const sep=name.lastIndexOf(" — ");cell=(e.events||[]).find(s=>s.sport===name.slice(0,sep)&&s.name===name.slice(sep+3));}
        if(!cell){const absent=el(s,"rect",{x,y:y,width:14,height:14,rx:2,fill:"#f1f3ef",stroke:"#e2e7e2"});el(absent,"title",{},`${name}\n${e.year} ${e.season==="Summer"?"poletne":"zimske"} igre\nNi prisotnost/ni zabeleženega nastopa v programu.`);return;}
        let fill="#dce8df",value="";
        if(metric==="athletes")value=cell.athletes;
        if(metric==="medals")value=country?(medalState(cell.countries[country])?.total||0):cell.medals;
        if(metric==="events")value=cell.events||0;
        if(country){
          const cs=medalState(cell.countries[country]);
          if(cs?.total>0)fill="#397b5d";
          else if(cs?.participated)fill="#ded09a";
          else fill="#aabfb0";
        }else if(metric==="presence")fill="#397b5d";
        const rect=el(s,"rect",{x,y:y,width:14,height:14,rx:2,fill,stroke:"#cbd7ce",cursor:"pointer"});
        let timelineRows;
        if(mode==="sports")timelineRows=data.sportTimeline[name]||[];
        else{const sep=name.lastIndexOf(" — ");const sport=name.slice(0,sep),eventName=name.slice(sep+3);timelineRows=(data.eventTimeline.find(r=>r.sport===sport&&r.name===eventName)||{}).timeline||[];}
        const first=timelineRows.length?timelineRows[0].year:null;
        const last=timelineRows.length?timelineRows[timelineRows.length-1].year:null;
        let countryState="";
        if(country){
          const cs=medalState(cell.countries[country]);
          countryState=cs?.total>0
            ?`\nIzbrana država je osvojila ${cs.total} medalj.`
            :cs?.participated
              ?"\nIzbrana država je nastopila, a ni osvojila medalje."
              :" \nIzbrana država ni nastopila.";
        }
        el(rect,"title",{},`${name}\n${e.year} ${e.season==="Summer"?"poletne":"zimske"} igre\nPrisotnost: da\nVrednost: ${value||cell.athletes}\nPrvi zapis: ${first||"—"}\nZadnji zapis: ${last||"—"}${countryState}`);
        rect.onclick=()=>{
          state.year=String(e.year);state.editionKey=e.editionId;$("year-filter").value=state.year;
          if(mode==="sports"){state.sport=name;state.event="All";}else{const sep=name.lastIndexOf(" — ");state.sport=name.slice(0,sep);state.event=name.slice(sep+3);}
          syncSportControls();renderAll();
        };
      });
    });
  }

  function toggleCountry(name) {
    if(state.countries.includes(name))state.countries=state.countries.filter(n=>n!==name);
    else if(state.countries.length<5)state.countries.push(name);
    drawCountryPills();
    updateActiveFilters();
    updateGDPOnly();
    drawCountryTimeline($("country-timeline-chart"));
    drawCountrySport($("country-sport-chart"));
    drawCountryGdp($("country-gdp-chart"));
    drawCountryMedals($("country-medal-chart"));
  }

  function updateGDPOnly() {
    const chart=$("gdp-chart");
    if(chart.updateGDPHighlights)chart.updateGDPHighlights();
  }

  function drawCountryPills() {
    const root=$("country-pills");root.replaceChildren();
    state.countries.forEach((name,i)=>{
      const pill=document.createElement("span");pill.className="country-pill";
      pill.innerHTML=`<i style="background:${colors[i%colors.length]}"></i>${name}`;
      pill.onclick=()=>toggleCountry(name);root.appendChild(pill);
    });
  }

  function drawCountryTimeline(container) {
    if(!state.countries.length)return empty(container,"Dodaj eno ali več držav.");
    if(!window.d3)return empty(container,"Knjižnica D3 ni naložena.");
    const width=520,height=220,m={top:18,right:16,bottom:48,left:42};
    const s=d3Svg(container,width,height);
    const editions=data.editions.filter(e=>state.season==="All"||e.season===state.season).sort((a,b)=>a.year-b.year||a.season.localeCompare(b.season));
    const x=editionScale(editions,width,m);
    const series=state.countries.map(name=>({
      name,
      values:editions.map(e=>{
        const row=(data.countryTimeline[name]||[]).find(r=>r.editionId===e.editionId);
        return row?{editionId:e.editionId,year:e.year,season:e.season,total:row.total}:null;
      }),
    }));
    const all=series.flatMap(s=>s.values).filter(Boolean).map(d=>d.total);
    const y=d3.scaleLinear().domain([0,d3.max(all)||1]).nice().range([height-m.bottom,m.top]);
    s.append("g").attr("transform",`translate(0,${height-m.bottom})`).call(d3.axisBottom(x).tickFormat(id=>{
      const e=data.editions.find(v=>v.editionId===id);
      return e?String(e.year):"";
    }).tickValues(editions.filter((e,i)=>i===0||i===editions.length-1||i%Math.max(1,Math.ceil(editions.length/7))===0).map(e=>e.editionId)));
    s.append("g").attr("transform",`translate(${m.left},0)`).call(d3.axisLeft(y).ticks(5));
    s.append("text").attr("x",(m.left+width-m.right)/2).attr("y",height-5).attr("text-anchor","middle").attr("font-size",9).attr("fill",palette.text).text("Olimpijska izdaja (leto)");
    s.append("text").attr("x",12).attr("y",(m.top+height-m.bottom)/2).attr("text-anchor","middle").attr("font-size",9).attr("fill",palette.text).attr("transform",`rotate(-90 12 ${(m.top+height-m.bottom)/2})`).text("Število medalj");
    state.countries.forEach(name=>{
      const seriesRow=series.find(d=>d.name===name);
      s.append("path").datum(seriesRow.values).attr("fill","none").attr("stroke",countryColor(name)).attr("stroke-width",2.5)
        .attr("d",d3.line().x(d=>d?x(d.editionId):0).y(d=>d?y(d.total):0).defined(d=>d!=null));
      s.selectAll(`.country-point-${state.countries.indexOf(name)}`).data(seriesRow.values.filter(Boolean)).join("circle")
        .attr("cx",d=>x(d.editionId)).attr("cy",d=>y(d.total)).attr("r",3).attr("fill",countryColor(name))
        .append("title").text(d=>`${name}\n${d.year} ${d.season==="Summer"?"poletne":"zimske"} igre\n${d.total} medalj`);
    });
  }

  function drawCountrySport(container) {
    if(!state.countries.length)return empty(container,"Dodaj eno ali več držav.");
    const edition=editionForGdp();
    if(!edition)return empty(container,"Ni podatkov.");
    if(!window.d3)return empty(container,"Knjižnica D3 ni naložena.");
    const width=520,height=220,m={top:18,right:16,bottom:55,left:115};
    const s=d3Svg(container,width,height);
    const names=[...new Set(state.countries.flatMap(n=>edition.sports.map(s=>s.name)))].slice(0,8);
    const rows=names.map(name=>{
      const row={name};
      state.countries.forEach(country=>{
        const cs=medalState(edition.sportMatrix.find(s=>s.name===name)?.countries[country]);
        row[country]=cs?.total||0;
      });
      return row;
    }).sort((a,b)=>{
      const totalA=d3.sum(state.countries,n=>a[n]);
      const totalB=d3.sum(state.countries,n=>b[n]);
      return totalB-totalA||a.name.localeCompare(b.name,"sl");
    });
    const y=d3.scaleBand().domain(rows.map(d=>d.name)).range([m.top,height-m.bottom]).padding(.22);
    const sub=d3.scaleBand().domain(state.countries).range([0,y.bandwidth()]).padding(.08);
    const x=d3.scaleLinear().domain([0,d3.max(rows,d=>d3.max(state.countries,n=>d[n]))||1]).nice().range([m.left,width-m.right]);
    s.append("g").attr("transform",`translate(0,${height-m.bottom})`).call(d3.axisBottom(x).ticks(5));
    s.append("g").attr("transform",`translate(${m.left},0)`).call(d3.axisLeft(y).tickSize(0));
    s.append("text").attr("x",(m.left+width-m.right)/2).attr("y",height-5).attr("text-anchor","middle").attr("font-size",9).attr("fill",palette.text).text("Število medalj");
    state.countries.forEach(country=>{
      s.selectAll(`.sport-country-${state.countries.indexOf(country)}`).data(rows).join("rect")
        .attr("x",m.left)
        .attr("y",d=>y(d.name)+sub(country))
        .attr("width",d=>Math.max(0,x(d[country])-m.left))
        .attr("height",sub.bandwidth())
        .attr("fill",countryColor(country)).attr("rx",2)
        .append("title").text(d=>`${d.name}\n${country}: ${d[country]} medalj`);
    });
  }

  function drawCountryGdp(container) {
    if(!state.countries.length)return empty(container,"Dodaj eno ali več držav.");
    if(!window.d3)return empty(container,"Knjižnica D3 ni naložena.");
    const width=520,height=220,m={top:18,right:16,bottom:48,left:58};
    const s=d3Svg(container,width,height);
    const editions=data.editions.filter(e=>state.season==="All"||e.season===state.season).sort((a,b)=>a.year-b.year||a.season.localeCompare(b.season));
    const countryGdp=[];
    state.countries.forEach(name=>{
      editions.forEach(e=>{
        const point=e.gdpPoints.find(p=>p.name===name);
        countryGdp.push({name,editionId:e.editionId,year:e.year,season:e.season,gdp:point?point.gdp:null});
      });
    });
    if(!countryGdp.length)return empty(container,"Za izbrane države ni podatkov o BDP.");
    const valid=countryGdp.filter(d=>d.gdp>0);
    if(!valid.length)return empty(container,"Za izbrane države ni podatkov o BDP.");
    const x=editionScale(editions,width,m);
    const y=d3.scaleLog().domain(d3.extent(valid,d=>d.gdp)).nice().range([height-m.bottom,m.top]);
    s.append("g").attr("transform",`translate(0,${height-m.bottom})`).call(d3.axisBottom(x).tickFormat(id=>{
      const e=data.editions.find(v=>v.editionId===id);
      return e?String(e.year):"";
    }).tickValues(editions.filter((e,i)=>i===0||i===editions.length-1||i%Math.max(1,Math.ceil(editions.length/7))===0).map(e=>e.editionId)));
    s.append("g").attr("transform",`translate(${m.left},0)`).call(d3.axisLeft(y).ticks(5,d3.format(".2s")));
    s.append("text").attr("x",(m.left+width-m.right)/2).attr("y",height-5).attr("text-anchor","middle").attr("font-size",9).attr("fill",palette.text).text("Olimpijska izdaja (leto)");
    s.append("text").attr("x",12).attr("y",(m.top+height-m.bottom)/2).attr("text-anchor","middle").attr("font-size",9).attr("fill",palette.text).attr("transform",`rotate(-90 12 ${(m.top+height-m.bottom)/2})`).text("Nominalni BDP (tekoči USD)");
    state.countries.forEach(name=>{
      const rr=countryGdp.filter(p=>p.name===name);
      s.append("path").datum(rr).attr("fill","none").attr("stroke",countryColor(name)).attr("stroke-width",2)
        .attr("d",d3.line().x(d=>x(d.editionId)).y(d=>y(d.gdp)).defined(d=>d.gdp>0));
      s.selectAll(`.gdp-point-${state.countries.indexOf(name)}`).data(rr.filter(d=>d.gdp>0)).join("circle")
        .attr("cx",d=>x(d.editionId)).attr("cy",d=>y(d.gdp)).attr("r",2.5).attr("fill",countryColor(name))
        .append("title").text(d=>`${name}\n${d.year} ${d.season==="Summer"?"poletne":"zimske"} igre\n${nf.format(Math.round(d.gdp))} USD`);
    });
  }

  function drawCountryMedals(container) {
    if(!state.countries.length)return empty(container,"Dodaj eno ali več držav.");
    if(!window.d3)return empty(container,"Knjižnica D3 ni naložena.");
    const editions=editionsFiltered();
    const width=520,height=220,m={top:18,right:16,bottom:34,left:100};
    const s=d3Svg(container,width,height);
    const rows=state.countries.map(name=>{
      const totals={gold:0,silver:0,bronze:0};
      editions.forEach(e=>{const c=e.countries.find(v=>v.name===name);if(c){totals.gold+=c.gold;totals.silver+=c.silver;totals.bronze+=c.bronze;}});
      return {name,...totals};
    });
    const y=d3.scaleBand().domain(rows.map(d=>d.name)).range([m.top,height-m.bottom]).padding(.35);
    const x=d3.scaleLinear().domain([0,d3.max(rows,d=>d.gold+d.silver+d.bronze)||1]).nice().range([m.left,width-m.right]);
    s.append("g").attr("transform",`translate(0,${height-m.bottom})`).call(d3.axisBottom(x).ticks(5));
    s.append("g").attr("transform",`translate(${m.left},0)`).call(d3.axisLeft(y).tickSize(0));
    s.append("text").attr("x",(m.left+width-m.right)/2).attr("y",height-5).attr("text-anchor","middle").attr("font-size",9).attr("fill",palette.text).text("Število medalj v izbranem obdobju");
    const stack=d3.stack().keys(["gold","silver","bronze"]);
    s.selectAll("g.medal-type").data(stack(rows)).join("g").attr("fill",d=>d.key==="gold"?palette.gold:d.key==="silver"?palette.silver:palette.bronze)
      .selectAll("rect").data(d=>d.map(v=>({...v,medal:d.key,name:v.data.name}))).join("rect")
      .attr("x",d=>x(d[0])).attr("y",d=>y(d.name)).attr("width",d=>Math.max(0,x(d[1])-x(d[0]))).attr("height",y.bandwidth()).attr("rx",2)
      .append("title").text(d=>`${d.name}: ${d.data[d.medal]} ${d.medal==="gold"?"zlata":d.medal==="silver"?"srebrnih":"bronastih"} medalj`);
  }

  function syncSportControls() {
    const sport=$("gdp-sport-filter"),event=$("gdp-event-filter");
    if(sport)sport.value=state.sport;
    if(event){
      event.replaceChildren(new Option("Vse discipline","All"));
      if(state.sport!=="All"){
        const names=[...new Set(data.editions.flatMap(e=>e.events||[]).filter(e=>e.sport===state.sport).map(e=>e.name))].sort();
        names.forEach(n=>event.add(new Option(n,n)));
      }
      event.value=state.event;
    }
  }

  function updateTimeline() {
    const editions=data.editions.filter(e=>state.season==="All"||e.season===state.season);
    const slider=$("edition-timeline");
    slider.min=0;slider.max=Math.max(0,editions.length-1);
    let index=state.editionKey?editions.findIndex(e=>e.editionId===state.editionKey):-1;
    if(index<0)index=editions.findIndex(e=>String(e.year)==state.year);
    if(index<0&&state.year==="All")index=editions.length-1;
    slider.value=Math.max(0,index);
    $("timeline-year").textContent=index>=0&&editions[index]?String(editions[index].year):"Vsa leta";
  }

  function updateActiveFilters() {
    const items=[];
    if(state.season!=="All")items.push(state.season==="Summer"?"Poletne":"Zimske");
    if(state.year!=="All")items.push(`${state.year}`);
    if(state.sport!=="All")items.push(`Šport: ${state.sport}`);
    if(state.event!=="All")items.push(`Disciplina: ${state.event}`);
    if(state.countries.length)items.push(`Države: ${state.countries.join(", ")}`);
    items.push(`Medalje: ${state.medal==="total"?"vse":state.medal==="gold"?"zlata":state.medal==="silver"?"srebrna":"bronasta"}`);
    $("active-filters").innerHTML=items.map(v=>`<span class="active-filter">${v}</span>`).join("")+" <button id=\"reset-all\" class=\"text-button\" type=\"button\">Ponastavi</button>";
    $("reset-all").onclick=resetAll;
  }

  function renderLinkedHighlights() {
    updateGDPOnly();
  }

  function renderAll() {
    const selected=editionsFiltered(),summary=aggregate(selected),trend=allSeasonEditions();
    $("filter-summary").textContent=state.year==="All"?`Prikaz: ${selected.length} olimpijskih izdaj`:`Prikaz: ${state.year}`;
    $("stat-participants").textContent=nf.format(summary.participants);
    $("stat-medalists").textContent=nf.format(summary.medalistEntries);
    $("stat-sports").textContent=nf.format(summary.sports.size);
    $("stat-countries").textContent=nf.format(summary.countries.size);
    drawParticipation($("participation-chart"),trend);
    drawGender($("gender-chart"),summary);
    drawCountries($("country-chart"),summary);
    drawSports($("sport-chart"),summary);
    drawAges($("age-chart"),summary);
    drawGdp($("gdp-chart"));
    drawMatrix();
    drawCountryPills();
    drawCountryTimeline($("country-timeline-chart"));
    drawCountrySport($("country-sport-chart"));
    drawCountryGdp($("country-gdp-chart"));
    drawCountryMedals($("country-medal-chart"));
    updateTimeline();
    updateActiveFilters();
  }

  function resetAll() {
    state.season="All";state.year="All";state.editionKey=null;state.sport="All";state.event="All";state.medal="total";state.economic="gdp";state.countries=[];
    state.gdpScale="log";state.gdpSize="none";state.gdpTrend=false;
    $("season-filter").value="All";$("year-filter").value="All";fillYearOptions();
    $("gdp-medal-filter").value="total";$("gdp-economic-filter").value="gdp";$("gdp-sport-filter").value="All";$("gdp-scale-filter").value="log";$("gdp-size-filter").value="none";$("gdp-trend-toggle").checked=false;
    syncSportControls();renderAll();
  }

  function initControls() {
    const sports=[...new Set(data.editions.flatMap(e=>e.sports.map(s=>s.name)))].sort();
    $("gdp-sport-filter").replaceChildren(new Option("Vsi športi","All"));
    sports.forEach(s=>$("gdp-sport-filter").add(new Option(s,s)));
    const countries=[...new Set(Object.keys(data.countryTimeline))].sort((a,b)=>a.localeCompare(b,"sl"));
    $("country-options").replaceChildren();
    countries.forEach(n=>$("country-options").appendChild(new Option(n,n)));
    $("matrix-country").replaceChildren(new Option("Vse države",""));
    countries.forEach(n=>$("matrix-country").add(new Option(n,n)));
    $("season-filter").addEventListener("change",()=>{state.season=$("season-filter").value;fillYearOptions();state.year="All";state.editionKey=null;renderAll();});
    $("year-filter").addEventListener("change",()=>{
      state.year=$("year-filter").value;
      if(state.year==="All"){state.editionKey=null;}
      else{
        const editions=data.editions.filter(e=>String(e.year)==state.year&&(state.season==="All"||e.season===state.season));
        state.editionKey=editions.length===1?editions[0].editionId:null;
      }
      renderAll();
    });
    $("gdp-medal-filter").addEventListener("change",()=>{state.medal=$("gdp-medal-filter").value;renderAll();});
    $("gdp-economic-filter").addEventListener("change",()=>{state.economic=$("gdp-economic-filter").value;renderAll();});
    $("gdp-sport-filter").addEventListener("change",()=>{state.sport=$("gdp-sport-filter").value;state.event="All";syncSportControls();renderAll();});
    $("gdp-event-filter").addEventListener("change",()=>{state.event=$("gdp-event-filter").value;renderAll();});
    $("gdp-scale-filter").addEventListener("change",()=>{state.gdpScale=$("gdp-scale-filter").value;renderAll();});
    $("gdp-size-filter").addEventListener("change",()=>{state.gdpSize=$("gdp-size-filter").value;renderAll();});
    $("gdp-trend-toggle").addEventListener("change",()=>{state.gdpTrend=$("gdp-trend-toggle").checked;renderAll();});
    $("gdp-clear-selection").onclick=()=>{state.countries=[];renderAll();};
    $("country-clear-selection").onclick=()=>{state.countries=[];renderAll();};
    $("country-add").onclick=()=>{
      const name=$("country-search").value.trim();
      if(name&&data.countryTimeline[name]&&state.countries.length<5&&!state.countries.includes(name)){state.countries.push(name);$("country-search").value="";renderAll();}
    };
    $("country-search").addEventListener("keydown",e=>{if(e.key==="Enter")$("country-add").click();});
    $("matrix-mode").addEventListener("change",drawMatrix);
    $("matrix-country").addEventListener("change",drawMatrix);
    $("matrix-search").addEventListener("input",drawMatrix);
    $("matrix-sort").addEventListener("change",drawMatrix);
    $("matrix-metric").addEventListener("change",drawMatrix);
    $("edition-timeline").addEventListener("input",()=>{
      const editions=data.editions.filter(e=>state.season==="All"||e.season===state.season);
      const e=editions[Number($("edition-timeline").value)];if(e){state.year=String(e.year);state.editionKey=e.editionId;$("year-filter").value=state.year;renderAll();}
    });
    let timer=null;
    $("timeline-play").onclick=()=>{
      if(timer){clearInterval(timer);timer=null;$("timeline-play").textContent="Predvajaj";return;}
      $("timeline-play").textContent="Zaustavi";
      const currentEditions=data.editions.filter(e=>state.season==="All"||e.season===state.season);
      if(state.year==="All"){state.year=String(currentEditions[0].year);state.editionKey=currentEditions[0].editionId;}
      timer=setInterval(()=>{
        const editions=data.editions.filter(e=>state.season==="All"||e.season===state.season);
        let i=state.editionKey?editions.findIndex(e=>e.editionId===state.editionKey):-1;
        if(i<0)i=editions.findIndex(e=>String(e.year)==state.year);
        i=i<0?0:Math.min(editions.length-1,i+1);
        state.year=String(editions[i].year);state.editionKey=editions[i].editionId;$("year-filter").value=state.year;renderAll();
        if(i===editions.length-1){clearInterval(timer);timer=null;$("timeline-play").textContent="Predvajaj";}
      },650);
    };
  }

  initControls();
  fillYearOptions();
  syncSportControls();
  renderAll();
})();

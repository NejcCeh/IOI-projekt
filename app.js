(function () {
  "use strict";

  const data = window.OLYMPICS_DATA;
  const $ = id => document.getElementById(id);
  const nf = new Intl.NumberFormat("sl-SI");
  const colors = ["#397b5d", "#789eb0", "#d49b32", "#a66f83", "#6d7e52", "#7c70a1"];
  const c = {
    green:"#397b5d", greenLight:"#91b59a", gold:"#d49b32",
    silver:"#9da9a6", bronze:"#b86f4d", grid:"#e8ede8",
    text:"#718078", ink:"#26352d", blue:"#789eb0"
  };

  if (!data) {
    throw new Error("Podatkov ni mogoče naložiti.");
  }

  const state = {
    coordinated: new URLSearchParams(location.search).get("baseline") !== "1",
    season:"All", year:"All", editionKey:null,
    sport:"All", event:"All", medal:"total", economic:"gdp",
    countries:[], hover:null, scale:"log", bubble:"none",
    trend:false, mapMetric:"medals"
  };

  const selectedEditions = () => data.editions.filter(e =>
    (state.season === "All" || e.season === state.season) &&
    (state.year === "All" || String(e.year) === state.year)
  );

  const selectedEdition = () => {
    if (state.editionKey) {
      const match = data.editions.find(e => e.editionId === state.editionKey);
      if (match) return match;
    }
    if (state.year !== "All") {
      const match = data.editions.find(e =>
        String(e.year) === state.year &&
        (state.season === "All" || e.season === state.season)
      );
      if (match) return match;
    }
    const editions = data.editions.filter(e =>
      state.season === "All" || e.season === state.season
    );
    return editions[editions.length - 1];
  };

  const countryColor = name => {
    const i = state.countries.indexOf(name);
    return i >= 0 ? colors[i % colors.length] : c.blue;
  };

  const medalState = values => values ? {
    athletes:values[0], gold:values[1], silver:values[2],
    bronze:values[3], total:values[1] + values[2] + values[3],
    participated:true
  } : null;

  const svg = (container, width, height) => {
    container.replaceChildren();
    return d3.select(container).append("svg")
      .attr("viewBox", `0 0 ${width} ${height}`)
      .attr("role", "img");
  };

  const empty = (container, message) => {
    container.replaceChildren();
    const node = document.createElement("div");
    node.className = "chart-empty";
    node.textContent = message;
    container.appendChild(node);
  };

  const axes = (s, x, y, width, height, m, xLabel, yLabel) => {
    s.append("g").attr("transform", `translate(0,${height-m.bottom})`).call(d3.axisBottom(x));
    s.append("g").attr("transform", `translate(${m.left},0)`).call(d3.axisLeft(y));
    s.append("text")
      .attr("x", (m.left + width-m.right) / 2).attr("y", height-5)
      .attr("text-anchor", "middle").attr("fill", c.text).attr("font-size", 9)
      .text(xLabel);
    s.append("text")
      .attr("x", 12).attr("y", (m.top + height-m.bottom) / 2)
      .attr("text-anchor", "middle").attr("fill", c.text).attr("font-size", 9)
      .attr("transform", `rotate(-90 12 ${(m.top + height-m.bottom) / 2})`)
      .text(yLabel);
  };

  function aggregate(editions) {
    const out = {
      participants:0, medalists:0, men:0, women:0,
      countries:new Map(), sports:new Map(),
      age:data.ageGroups.map(() => 0)
    };
    editions.forEach(e => {
      out.participants += e.participants;
      out.medalists += e.medalistEntries;
      out.men += e.men;
      out.women += e.women;
      e.ageGroups.forEach((v,i) => out.age[i] += v);
      e.countries.forEach(row => {
        const r = out.countries.get(row.name) ||
          {name:row.name,gold:0,silver:0,bronze:0,total:0};
        r.gold += row.gold; r.silver += row.silver;
        r.bronze += row.bronze; r.total += row.total;
        out.countries.set(row.name,r);
      });
      e.sports.forEach(row =>
        out.sports.set(row.name,(out.sports.get(row.name) || 0) + row.total)
      );
    });
    return out;
  }

  function drawParticipation() {
    const editions = state.season === "All"
      ? data.editions
      : data.editions.filter(e => e.season === state.season);
    const rows = editions.slice().sort((a,b) => a.year-b.year || a.season.localeCompare(b.season));
    if (!rows.length) return empty($("participation-chart"), "Ni podatkov.");
    const width=760, height=250, m={top:18,right:18,bottom:38,left:48};
    const s=svg($("participation-chart"),width,height);
    const x=d3.scalePoint().domain(rows.map(e=>e.editionId)).range([m.left,width-m.right]);
    const y=d3.scaleLinear().domain([0,d3.max(rows,e=>e.participants)||1]).nice().range([height-m.bottom,m.top]);
    axes(s,x,y,width,height,m,"Olimpijska izdaja (leto in sezona)","Število različnih športnikov");
    ["Summer","Winter"].forEach(season => {
      const points=rows.filter(e=>e.season===season);
      s.append("path").datum(points).attr("fill","none")
        .attr("stroke",season==="Summer"?c.green:c.blue).attr("stroke-width",2.5)
        .attr("d",d3.line().x(e=>x(e.editionId)).y(e=>y(e.participants)));
      s.selectAll(`.${season}`).data(points).join("circle")
        .attr("cx",e=>x(e.editionId)).attr("cy",e=>y(e.participants)).attr("r",4)
        .attr("fill",e=>state.editionKey===e.editionId?c.gold:(season==="Summer"?c.green:c.blue))
        .append("title").text(e=>`${e.year} ${e.season==="Summer"?"poletne":"zimske"} igre\nŠportniki: ${nf.format(e.participants)}`);
    });
  }

  function drawGender(out) {
    if (!out.men && !out.women) return empty($("gender-chart"), "Ni podatkov o spolu.");
    const s=svg($("gender-chart"),360,240);
    const total=out.men+out.women;
    const rows=[
      {name:"Moški",value:out.men,color:c.blue},
      {name:"Ženske",value:out.women,color:c.green}
    ];
    const arc=d3.arc().innerRadius(48).outerRadius(78);
    s.selectAll("path").data(d3.pie().sort(null).value(d=>d.value)(rows)).join("path")
      .attr("transform","translate(180,115)").attr("d",arc).attr("fill",d=>d.data.color)
      .append("title").text(d=>`${d.data.name}: ${nf.format(d.data.value)} (${(d.data.value/total*100).toFixed(1)} %)`);
    s.append("text").attr("x",180).attr("y",112).attr("text-anchor","middle")
      .attr("fill",c.ink).attr("font-size",20).attr("font-weight",700)
      .text(`${(out.women/total*100).toFixed(1)} %`);
  }

  function drawCountries(out) {
    const rows=[...out.countries.values()].sort((a,b)=>b.total-a.total).slice(0,10);
    if (!rows.length) return empty($("country-chart"), "Ni medalj.");
    const width=520, height=28+rows.length*22, m={left:124,right:38,top:9,bottom:28};
    const s=svg($("country-chart"),width,height);
    const y=d3.scaleBand().domain(rows.map(d=>d.name)).range([m.top,height-m.bottom]).padding(.25);
    const x=d3.scaleLinear().domain([0,d3.max(rows,d=>d.total)||1]).nice().range([m.left,width-m.right]);
    axes(s,x,y,width,height,m,"Število medalj","");
    s.selectAll(".axis-y").remove();
    d3.stack().keys(["gold","silver","bronze"])(rows).forEach(layer => {
      s.selectAll(`.${layer.key}`).data(layer).join("rect")
        .attr("x",d=>x(d[0])).attr("y",d=>y(d.data.name))
        .attr("width",d=>x(d[1])-x(d[0])).attr("height",y.bandwidth())
        .attr("fill",layer.key==="gold"?c.gold:layer.key==="silver"?c.silver:c.bronze)
        .on("click",(event,d)=>toggleCountry(d.data.name))
        .append("title").text(d=>`${d.data.name}: ${d.data[layer.key]} medalj`);
    });
  }

  function drawSports(out) {
    const rows=[...out.sports].map(([name,total])=>({name,total}))
      .sort((a,b)=>b.total-a.total||a.name.localeCompare(b.name,"sl")).slice(0,10);
    if (!rows.length) return empty($("sport-chart"), "Ni športov.");
    const width=520,height=250,m={top:12,right:25,bottom:40,left:125};
    const s=svg($("sport-chart"),width,height);
    const y=d3.scaleBand().domain(rows.map(d=>d.name)).range([m.top,height-m.bottom]).padding(.25);
    const x=d3.scaleLinear().domain([0,d3.max(rows,d=>d.total)||1]).nice().range([m.left,width-m.right]);
    s.append("g").attr("transform",`translate(0,${height-m.bottom})`).call(d3.axisBottom(x).ticks(5));
    s.append("g").attr("transform",`translate(${m.left},0)`).call(d3.axisLeft(y).tickSize(0));
    s.selectAll("rect").data(rows).join("rect").attr("x",m.left).attr("y",d=>y(d.name))
      .attr("width",d=>x(d.total)-m.left).attr("height",y.bandwidth()).attr("rx",2)
      .attr("fill",(d,i)=>i===0?c.green:c.greenLight)
      .on("click",(event,d)=>{state.sport=d.name;state.event="All";syncSport();render();})
      .append("title").text(d=>`${d.name}: ${nf.format(d.total)} medalj`);
  }

  function drawAges(out) {
    if (!out.age.some(Boolean)) return empty($("age-chart"), "Ni podatkov o starosti.");
    const width=520,height=240,m={top:18,right:12,bottom:40,left:45};
    const s=svg($("age-chart"),width,height);
    const rows=data.ageGroups.map((name,i)=>({name,value:out.age[i]}));
    const x=d3.scaleBand().domain(rows.map(d=>d.name)).range([m.left,width-m.right]).padding(.25);
    const y=d3.scaleLinear().domain([0,d3.max(rows,d=>d.value)||1]).nice().range([height-m.bottom,m.top]);
    s.append("g").attr("transform",`translate(0,${height-m.bottom})`).call(d3.axisBottom(x));
    s.append("g").attr("transform",`translate(${m.left},0)`).call(d3.axisLeft(y).ticks(5));
    s.selectAll("rect").data(rows).join("rect").attr("x",d=>x(d.name)).attr("y",d=>y(d.value))
      .attr("width",x.bandwidth()).attr("height",d=>height-m.bottom-y(d.value))
      .attr("fill",(d,i)=>i===2||i===3?c.green:c.greenLight)
      .append("title").text(d=>`${d.name} let: ${nf.format(d.value)} nastopov`);
  }

  function gdpRows(edition) {
    if (!edition) return [];
    return edition.gdpPoints.map(p => {
      let medals=p.medals, athletes=p.athletes, status="participated";
      if (state.medal==="gold") medals=p.gold;
      if (state.medal==="silver") medals=p.silver;
      if (state.medal==="bronze") medals=p.bronze;
      if (state.medal==="perMillion") medals=p.medalsPerMillion;
      if (state.medal==="per100Athletes") medals=p.medalsPer100Athletes;

      if (state.sport !== "All") {
        const row=edition.sportMatrix.find(s=>s.name===state.sport);
        const cs=medalState(row?.countries[p.name]);
        if (!cs) { medals=null; status="missing"; }
        else {
          medals=state.medal==="gold"?cs.gold:state.medal==="silver"?cs.silver:
            state.medal==="bronze"?cs.bronze:cs.total;
          athletes=cs.athletes;
          if (state.medal==="perMillion") medals=p.population>0?medals/p.population*1000000:null;
          if (state.medal==="per100Athletes") medals=athletes>0?medals/athletes*100:null;
        }
      }
      if (state.event !== "All") {
        const row=edition.events.find(e=>e.name===state.event);
        const cs=medalState(row?.countries[p.name]);
        if (!cs) { medals=null; status="missing"; }
        else {
          medals=state.medal==="gold"?cs.gold:state.medal==="silver"?cs.silver:
            state.medal==="bronze"?cs.bronze:cs.total;
          athletes=cs.athletes;
          if (state.medal==="perMillion") medals=p.population>0?medals/p.population*1000000:null;
          if (state.medal==="per100Athletes") medals=athletes>0?medals/athletes*100:null;
        }
      }
      if (status==="participated" && medals===0) status="zero";
      const economic=state.economic==="gdpPerCapita"?p.gdpPerCapita:p.gdp;
      return economic>0 && medals!=null && Number.isFinite(medals)
        ? {...p,economic,medals,athletes,status} : null;
    }).filter(Boolean);
  }

  function drawGdp() {
    const edition=selectedEdition();
    const container=$("gdp-chart");
    if (!edition) return empty(container,"Za izbrano leto ni podatkov.");
    const rows=gdpRows(edition);
    if (!rows.length) return empty(container,"Za izbrano leto ni povezanih podatkov.");
    const width=760,height=320,m={top:18,right:22,bottom:48,left:56};
    const s=svg(container,width,height);
    const values=rows.map(d=>d.economic);
    const extent=d3.extent(values);
    const x=state.scale==="log"
      ?d3.scaleLog().domain([Math.max(.01,extent[0]),Math.max(extent[1],extent[0]*1.001)]).nice().range([m.left,width-m.right])
      :d3.scaleLinear().domain(extent).nice().range([m.left,width-m.right]);
    const y=d3.scaleLinear().domain([0,d3.max(rows,d=>d.medals)||1]).nice().range([height-m.bottom,m.top]);
    axes(s,x,y,width,height,m,
      state.economic==="gdpPerCapita"?"BDP na prebivalca (tekoči USD)":"BDP države (tekoči USD)",
      state.medal==="perMillion"?"Medalje na milijon prebivalcev":
        state.medal==="per100Athletes"?"Medalje na 100 športnikov":"Medalje");

    const maxSize=d3.max(rows,d=>state.bubble==="population"?d.population||0:
      state.bubble==="athletes"?d.athletes||0:1)||1;
    const radius=d3.scaleSqrt().domain([0,maxSize]).range([4.5,18]);
    const points=s.append("g").selectAll("circle").data(rows,d=>d.name).join("circle")
      .attr("cx",d=>x(d.economic)).attr("cy",d=>y(d.medals))
      .attr("r",d=>state.bubble==="none"?3.5:
        radius(state.bubble==="population"?d.population||0:d.athletes||0))
      .attr("fill",palettePoint).attr("opacity",.78)
      .style("cursor","pointer")
      .on("mouseenter",(event,d)=>{state.hover=d.name;highlightPoints(points);})
      .on("mouseleave",()=>{state.hover=null;highlightPoints(points);})
      .on("click",(event,d)=>toggleCountry(d.name));
    points.append("title").text(d=>`${d.name}\n${edition.year} ${edition.season}\nBDP: ${nf.format(d.gdp)} USD\nMedalje: ${nf.format(d.medals)}\nŠportniki: ${nf.format(d.athletes||0)}`);

    function palettePoint(d) {
      if (d.status==="zero") return c.silver;
      if (d.status==="missing") return c.grid;
      return c.blue;
    }
    function highlightPoints(selection) {
      selection.attr("fill",d=>state.countries.includes(d.name)?countryColor(d.name):
        state.hover===d.name?c.gold:palettePoint(d))
        .attr("stroke",d=>state.countries.includes(d.name)||state.hover===d.name?"#26352d":"#fff")
        .attr("stroke-width",d=>state.countries.includes(d.name)||state.hover===d.name?2:1);
    }
    container.highlightPoints=()=>highlightPoints(points);

    if (state.trend && rows.length>=2) {
      const pts=rows.map(d=>({
        x:state.scale==="log"?Math.log10(d.economic):d.economic,
        y:d.medals
      }));
      const mx=d3.mean(pts,d=>d.x), my=d3.mean(pts,d=>d.y);
      const vx=d3.sum(pts,d=>(d.x-mx)**2);
      const vy=d3.sum(pts,d=>(d.y-my)**2);
      const cov=d3.sum(pts,d=>(d.x-mx)*(d.y-my));
      if (vx>0 && vy>0) {
        const slope=cov/vx, intercept=my-slope*mx;
        const domain=x.domain();
        const leftX=state.scale==="log"?Math.log10(domain[0]):domain[0];
        const rightX=state.scale==="log"?Math.log10(domain[1]):domain[1];
        s.append("line").attr("x1",x(domain[0])).attr("y1",y(intercept+slope*leftX))
          .attr("x2",x(domain[1])).attr("y2",y(intercept+slope*rightX))
          .attr("stroke",c.green).attr("stroke-width",2);
        const corr=cov/Math.sqrt(vx*vy);
        $("gdp-meta").textContent=`Pearson r = ${corr.toFixed(2)} · n = ${pts.length}. Brez vzročnega sklepanja.`;
      } else {
        $("gdp-meta").textContent=`Regresija ni določljiva · n = ${pts.length}; podatki so konstantni.`;
      }
    } else {
      $("gdp-meta").textContent="";
    }
    s.append("g").call(d3.brush().extent([[m.left,m.top],[width-m.right,height-m.bottom]])
      .on("end",event=>{
        if (!event.selection) return;
        const [[x0,y0],[x1,y1]]=event.selection;
        const names=rows.filter(d=>x(d.economic)>=x0&&x(d.economic)<=x1&&
          y(d.medals)>=y0&&y(d.medals)<=y1).map(d=>d.name).slice(0,5);
        if (names.length) { state.countries=names; updateCountryViews(); }
      }));
  }

  function countryRows(edition) {
    return (edition?.gdpPoints || []).filter(p=>p.iso3);
  }

  function drawMap() {
    const edition=selectedEdition();
    if (!edition) return empty($("country-map"), "Ni podatkov.");
    d3.json("countries.geojson").then(geo=>{
      const container=$("country-map");
      const s=svg(container,760,380);
      const projection=d3.geoNaturalEarth1().fitExtent([[18,18],[742,362]],{type:"Sphere"});
      const path=d3.geoPath(projection);
      const rows=countryRows(edition).map(p=>{
        let value=p[state.mapMetric];
        if (state.mapMetric==="medals") value=p.medals;
        if (state.mapMetric==="medalsPerMillion") value=p.medalsPerMillion;
        if (state.mapMetric==="medalsPer100Athletes") value=p.medalsPer100Athletes;
        if (state.sport!=="All" && ["medals","medalsPerMillion","medalsPer100Athletes","athletes"].includes(state.mapMetric)) {
          const row=edition.sportMatrix.find(r=>r.name===state.sport);
          const cs=medalState(row?.countries[p.name]);
          if (!cs) value=null;
          else if (state.mapMetric==="athletes") value=cs.athletes;
          else {
            let medals=state.medal==="gold"?cs.gold:state.medal==="silver"?cs.silver:
              state.medal==="bronze"?cs.bronze:cs.total;
            value=state.mapMetric==="medals"?medals:
              state.mapMetric==="medalsPerMillion"?p.population>0?medals/p.population*1000000:null:
              cs.athletes>0?medals/cs.athletes*100:null;
          }
        }
        if (state.event!=="All" && ["medals","medalsPerMillion","medalsPer100Athletes","athletes"].includes(state.mapMetric)) {
          const row=edition.events.find(r=>r.name===state.event);
          const cs=medalState(row?.countries[p.name]);
          if (!cs) value=null;
          else if (state.mapMetric==="athletes") value=cs.athletes;
          else {
            let medals=state.medal==="gold"?cs.gold:state.medal==="silver"?cs.silver:
              state.medal==="bronze"?cs.bronze:cs.total;
            value=state.mapMetric==="medals"?medals:
              state.mapMetric==="medalsPerMillion"?p.population>0?medals/p.population*1000000:null:
              cs.athletes>0?medals/cs.athletes*100:null;
          }
        }
        return {...p,value:Number.isFinite(value)?value:null};
      }).filter(d=>d.iso3);
      const byCode=new Map(rows.map(d=>[d.iso3,d]));
      const max=d3.max(rows,d=>d.value)||1;
      const color=d3.scaleSequential(d3.interpolateBlues).domain([0,max]);
      s.append("path").datum({type:"Sphere"}).attr("d",path).attr("fill","#edf2ee").attr("stroke","#ccd7ce");
      s.append("g").selectAll("path").data(geo.features).join("path")
        .attr("d",path).attr("stroke","#fff").attr("stroke-width",".35")
        .attr("fill",feature=>{
          const row=byCode.get(feature.properties.ISO_A3||feature.properties.ADM0_A3);
          if (!row) return "#e8ece7";
          if (state.countries.includes(row.name)) return countryColor(row.name);
          return row.value>0?color(row.value):"#cbd7ce";
        })
        .style("cursor","pointer")
        .on("click",(event,feature)=>{
          const row=byCode.get(feature.properties.ISO_A3||feature.properties.ADM0_A3);
          if (row) toggleCountry(row.name);
        })
        .append("title").text(feature=>{
          const row=byCode.get(feature.properties.ISO_A3||feature.properties.ADM0_A3);
          return row?`${row.name}\n${edition.year}\nVrednost: ${nf.format(row.value||0)}`
            :`${feature.properties.ADMIN||feature.properties.NAME||"Država"}\nNi povezanih podatkov`;
        });
      $("country-map-meta").textContent=`Izdaja ${edition.year} ${edition.season==="Summer"?"poletne":"zimske"} igre · odtenki prikazujejo izbrano metrijo.`;
    }).catch(()=>empty($("country-map"),"Geografskih podatkov ni bilo mogoče naložiti."));
  }

  function drawMatrix() {
    const mode=$("matrix-mode").value;
    const metric=$("matrix-metric").value;
    const country=$("matrix-country").value;
    const search=$("matrix-search").value.trim().toLowerCase();
    const editions=selectedEditions();
    let names=mode==="sports"
      ?[...new Set(data.editions.flatMap(e=>e.sportMatrix.map(r=>r.name)))]
      :[...new Set(data.editions.flatMap(e=>e.events.map(r=>`${r.sport}\u001f${r.name}`)))];
    if (mode==="events" && state.sport!=="All")
      names=names.filter(n=>n.startsWith(`${state.sport}\u001f`));
    if (search) names=names.filter(n=>(mode==="sports"?n:n.split("\u001f")[1]).toLowerCase().includes(search));
    if (mode==="events") names=names.slice(0,30);
    names.sort((a,b)=>{
      const sort=$("matrix-sort").value;
      if (sort==="name") return a.localeCompare(b,"sl");
      if (sort==="medals") {
        const value=(n)=>editions.reduce((sum,e)=>{
          if (mode==="sports") {
            const r=e.sportMatrix.find(row=>row.name===n);
            return sum+(country?medalState(r?.countries[country])?.total||0:r?.medals||0);
          }
          const [sport,event]=n.split("\u001f");
          const r=e.events.find(row=>row.sport===sport&&row.name===event);
          return sum+(country?medalState(r?.countries[country])?.total||0:r?.medals||0);
        },0);
        return value(b)-value(a);
      }
      if (sort==="frequency") {
        const count=n=>editions.filter(e=>mode==="sports"
          ?e.sportMatrix.some(r=>r.name===n)
          :e.events.some(r=>`${r.sport}\u001f${r.name}`===n)).length;
        return count(b)-count(a)||a.localeCompare(b,"sl");
      }
      const first=n=>{
        const e=data.editions.find(row=>mode==="sports"
          ?row.sportMatrix.some(r=>r.name===n)
          :row.events.some(r=>`${r.sport}\u001f${r.name}`===n));
        return e?.year||9999;
      };
      return first(a)-first(b)||a.localeCompare(b,"sl");
    });

    const labelW=260,rowH=18,width=labelW+editions.length*17+20,height=28+names.length*rowH;
    const s=svg($("sports-matrix"),width,height);
    const y=d3.scaleBand().domain(names).range([26,26+names.length*rowH]).padding(.12);
    editions.forEach((e,i)=>{
      const x=labelW+8+i*17;
      s.append("text").attr("x",x).attr("y",14).attr("text-anchor","end")
        .attr("font-size",8).attr("fill",c.text)
        .attr("transform",`rotate(-60 ${x} 14)`)
        .text(`${e.year}${e.season==="Winter"?"Z":"P"}`)
        .on("click",()=>{state.year=String(e.year);state.editionKey=e.editionId;$("year-filter").value=state.year;render();});
    });
    const values=[];
    names.forEach(name=>{
      editions.forEach(e=>{
        let row=null;
        if (mode==="sports") row=e.sportMatrix.find(r=>r.name===name);
        else {
          const [sport,event]=name.split("\u001f");
          row=e.events.find(r=>r.sport===sport&&r.name===event);
        }
        if (!row) { values.push({name,edition:e,value:null,state:"absent"}); return; }
        const cs=country?medalState(row.countries[country]):null;
        let value=metric==="presence"?1:metric==="athletes"?row.athletes||0:
          metric==="medals"?country?(cs?.total||0):row.medals||0:
          mode==="sports"?row.events||0:0;
        values.push({name,edition:e,value,
          state:!country?"present":!cs?"nonparticipation":cs.total===0?"zero":"medal"});
      });
    });
    const x=d3.scalePoint().domain(editions.map(e=>e.editionId))
      .range([labelW+8,labelW+editions.length*17-9]);
    const color=d3.scaleSequential(d3.interpolateBlues).domain([0,d3.max(values,d=>d.value)||1]);
    s.selectAll("rect").data(values).join("rect")
      .attr("x",d=>x(d.edition.editionId)).attr("y",d=>y(d.name)+2)
      .attr("width",14).attr("height",y.bandwidth()-4).attr("rx",2)
      .attr("fill",d=>d.state==="absent"?"#f1f3ef":
        d.state==="nonparticipation"?"#aabfb0":
        d.state==="zero"?"#ded09a":
        d.state==="medal"?metric==="presence"?c.green:color(d.value):
        metric==="presence"?c.greenLight:color(d.value))
      .append("title").text(d=>`${d.name.replace("\u001f"," — ")}\n${d.edition.year} ${d.edition.season}\nVrednost: ${d.value==null?"—":nf.format(d.value)}`);

    s.selectAll("text.row").data(names).join("text").attr("class","row")
      .attr("x",labelW-8).attr("y",d=>y(d)+y.bandwidth()/2+3)
      .attr("text-anchor","end").attr("font-size",8).attr("fill",c.ink)
      .text(d=>mode==="sports"?d:d.split("\u001f")[1])
      .style("cursor","pointer")
      .on("click",(event,d)=>{
        if (mode==="sports") {state.sport=d;state.event="All";}
        else {const [sport,eventName]=d.split("\u001f");state.sport=sport;state.event=eventName;}
        syncSport();render();
      });
  }

  function countryTimeline(container) {
    if (!state.countries.length) return empty(container,"Dodaj eno ali več držav.");
    const editions=selectedEditions().slice().sort((a,b)=>a.year-b.year||a.season.localeCompare(b.season));
    const width=520,height=220,m={top:18,right:16,bottom:48,left:42};
    const s=svg(container,width,height);
    const x=d3.scalePoint().domain(editions.map(e=>e.editionId)).range([m.left,width-m.right]);
    const values=state.countries.flatMap(name=>(data.countryTimeline[name]||[])
      .filter(r=>editions.some(e=>e.editionId===r.editionId)).map(r=>r.total));
    const y=d3.scaleLinear().domain([0,d3.max(values)||1]).nice().range([height-m.bottom,m.top]);
    axes(s,x,y,width,height,m,"Olimpijska izdaja (leto)","Število medalj");
    state.countries.forEach(name=>{
      const byEdition=new Map((data.countryTimeline[name]||[])
        .map(r=>[r.editionId,r]));
      const points=editions.map(e=>byEdition.get(e.editionId)||null);
      s.append("path").datum(points).attr("fill","none").attr("stroke",countryColor(name))
        .attr("d",d3.line().x(d=>x(d.editionId)).y(d=>y(d.total)).defined(d=>d!=null));
      s.selectAll(`.${name}`).data(points.filter(Boolean)).join("circle")
        .attr("cx",d=>x(d.editionId)).attr("cy",d=>y(d.total)).attr("r",3)
        .attr("fill",countryColor(name))
        .append("title").text(d=>`${name}\n${d.year}: ${d.total} medalj`);
    });
  }

  function countrySport(container) {
    if (!state.countries.length) return empty(container,"Dodaj eno ali več držav.");
    const edition=selectedEdition();
    if (!edition) return empty(container,"Ni podatkov.");
    const rows=edition.sports.map(s=>({name:s.name,
      values:state.countries.map(name=>medalState(edition.sportMatrix.find(r=>r.name===s.name)?.countries[name])?.total||0)
    })).sort((a,b)=>d3.sum(b.values)-d3.sum(a.values)||a.name.localeCompare(b.name,"sl")).slice(0,8);
    const width=520,height=220,m={top:18,right:16,bottom:55,left:115};
    const s=svg(container,width,height);
    const y=d3.scaleBand().domain(rows.map(d=>d.name)).range([m.top,height-m.bottom]).padding(.22);
    const sub=d3.scaleBand().domain(state.countries).range([0,y.bandwidth()]).padding(.08);
    const x=d3.scaleLinear().domain([0,d3.max(rows,d=>d3.max(d.values))||1]).nice().range([m.left,width-m.right]);
    s.append("g").attr("transform",`translate(0,${height-m.bottom})`).call(d3.axisBottom(x).ticks(5));
    s.append("g").attr("transform",`translate(${m.left},0)`).call(d3.axisLeft(y).tickSize(0));
    rows.forEach(row=>state.countries.forEach((name,i)=>{
      s.append("rect").attr("x",m.left).attr("y",y(row.name)+sub(name))
        .attr("width",x(row.values[i])-m.left).attr("height",sub.bandwidth())
        .attr("fill",countryColor(name)).append("title").text(`${row.name}\n${name}: ${row.values[i]} medalj`);
    }));
  }

  function countryGdp(container) {
    if (!state.countries.length) return empty(container,"Dodaj eno ali več držav.");
    const editions=selectedEditions();
    const rows=state.countries.flatMap(name=>editions.map(e=>{
      const p=e.gdpPoints.find(r=>r.name===name);
      return p?{name,editionId:e.editionId,year:e.year,gdp:p.gdp}:null;
    }).filter(Boolean).filter(d=>d.gdp>0));
    if (!rows.length) return empty(container,"Za izbrane države ni podatkov o BDP.");
    const width=520,height=220,m={top:18,right:16,bottom:48,left:58};
    const s=svg(container,width,height);
    const x=d3.scalePoint().domain(editions.map(e=>e.editionId)).range([m.left,width-m.right]);
    const y=d3.scaleLog().domain(d3.extent(rows,d=>d.gdp)).nice().range([height-m.bottom,m.top]);
    axes(s,x,y,width,height,m,"Olimpijska izdaja (leto)","Nominalni BDP (tekoči USD)");
    state.countries.forEach(name=>{
      const byEdition=new Map(rows.filter(d=>d.name===name).map(d=>[d.editionId,d]));
      const points=editions.map(e=>byEdition.get(e.editionId)||null);
      s.append("path").datum(points).attr("fill","none").attr("stroke",countryColor(name))
        .attr("d",d3.line().x(d=>d&&x(d.editionId)).y(d=>d&&y(d.gdp)).defined(d=>d!=null));
      s.selectAll(`.gdp-${name}`).data(points.filter(Boolean)).join("circle")
        .attr("cx",d=>x(d.editionId)).attr("cy",d=>y(d.gdp)).attr("r",2.5)
        .attr("fill",countryColor(name))
        .append("title").text(d=>`${name}\n${d.year}: ${nf.format(Math.round(d.gdp))} USD`);
    });
  }

  function countryMedals(container) {
    if (!state.countries.length) return empty(container,"Dodaj eno ali več držav.");
    const editions=selectedEditions();
    const rows=state.countries.map(name=>{
      const totals={name,gold:0,silver:0,bronze:0};
      editions.forEach(e=>{
        const c=e.countries.find(r=>r.name===name);
        if (c) {totals.gold+=c.gold; totals.silver+=c.silver; totals.bronze+=c.bronze;}
      });
      return totals;
    });
    const width=520,height=220,m={top:18,right:16,bottom:34,left:100};
    const s=svg(container,width,height);
    const y=d3.scaleBand().domain(rows.map(d=>d.name)).range([m.top,height-m.bottom]).padding(.35);
    const x=d3.scaleLinear().domain([0,d3.max(rows,d=>d.gold+d.silver+d.bronze)||1]).nice().range([m.left,width-m.right]);
    s.append("g").attr("transform",`translate(0,${height-m.bottom})`).call(d3.axisBottom(x).ticks(5));
    s.append("g").attr("transform",`translate(${m.left},0)`).call(d3.axisLeft(y).tickSize(0));
    d3.stack().keys(["gold","silver","bronze"])(rows).forEach(layer=>{
      s.selectAll(`.${layer.key}`).data(layer).join("rect")
        .attr("x",d=>x(d[0])).attr("y",d=>y(d.data.name))
        .attr("width",d=>x(d[1])-x(d[0])).attr("height",y.bandwidth())
        .attr("fill",layer.key==="gold"?c.gold:layer.key==="silver"?c.silver:c.bronze)
        .append("title").text(d=>`${d.data.name}: ${d.data[layer.key]} medalj`);
    });
  }

  function toggleCountry(name) {
    if (state.countries.includes(name))
      state.countries=state.countries.filter(n=>n!==name);
    else if (state.countries.length<5) state.countries.push(name);
    updateCountryViews();
  }

  function updateCountryViews() {
    $("matrix-country").value=state.countries.length===1?state.countries[0]: "";
    drawCountryPills();
    updateFilters();
    if (state.coordinated) {
      countryTimeline($("country-timeline-chart"));
      countrySport($("country-sport-chart"));
      countryGdp($("country-gdp-chart"));
      countryMedals($("country-medal-chart"));
      drawMap();
    }
  }

  function drawCountryPills() {
    const root=$("country-pills");
    root.replaceChildren();
    state.countries.forEach(name=>{
      const pill=document.createElement("span");
      pill.className="country-pill";
      pill.innerHTML=`<i style="background:${countryColor(name)}"></i>${name}`;
      pill.onclick=()=>toggleCountry(name);
      root.appendChild(pill);
    });
  }

  function syncSport() {
    $("gdp-sport-filter").value=state.sport;
    const event=$("gdp-event-filter");
    event.replaceChildren(new Option("Vse discipline","All"));
    if (state.sport!=="All") {
      const names=[...new Set(data.editions.flatMap(e=>e.events)
        .filter(e=>e.sport===state.sport).map(e=>e.name))].sort();
      names.forEach(name=>event.add(new Option(name,name)));
    }
    event.value=state.event;
  }

  function fillYears() {
    const current=$("year-filter").value;
    const years=[...new Set(data.editions
      .filter(e=>state.season==="All"||e.season===state.season)
      .map(e=>e.year))].sort((a,b)=>a-b);
    $("year-filter").replaceChildren(new Option("Vsa leta","All"));
    years.forEach(year=>$("year-filter").add(new Option(String(year),String(year))));
    $("year-filter").value=years.includes(Number(current))?current:"All";
  }

  function updateTimeline() {
    const editions=selectedEditions();
    const slider=$("edition-timeline");
    slider.min=0; slider.max=Math.max(0,editions.length-1);
    let i=state.editionKey?editions.findIndex(e=>e.editionId===state.editionKey):-1;
    if (i<0&&state.year!=="All") i=editions.findIndex(e=>String(e.year)==state.year);
    if (i<0) i=editions.length-1;
    slider.value=Math.max(0,i);
    $("timeline-year").textContent=i>=0&&editions[i]?String(editions[i].year):"Vsa leta";
  }

  function updateFilters() {
    const items=[];
    if (state.season!=="All") items.push(state.season==="Summer"?"Poletne":"Zimske");
    if (state.year!=="All") items.push(state.year);
    if (state.sport!=="All") items.push(`Šport: ${state.sport}`);
    if (state.event!=="All") items.push(`Disciplina: ${state.event}`);
    if (state.countries.length) items.push(`Države: ${state.countries.join(", ")}`);
    items.push(`Medalje: ${state.medal==="total"?"vse":state.medal==="gold"?"zlata":state.medal==="silver"?"srebrna":"bronasta"}`);
    $("active-filters").innerHTML=items.map(v=>`<span class="active-filter">${v}</span>`).join("")+
      ' <button id="reset-all" class="text-button" type="button">Ponastavi</button>';
    $("reset-all").onclick=reset;
  }

  function render() {
    const editions=selectedEditions();
    const out=aggregate(editions);
    $("filter-summary").textContent=state.year==="All"
      ?`Prikaz: ${editions.length} olimpijskih izdaj`
      :`Prikaz: ${state.year}`;
    $("stat-participants").textContent=nf.format(out.participants);
    $("stat-medalists").textContent=nf.format(out.medalists);
    $("stat-sports").textContent=nf.format(out.sports.size);
    $("stat-countries").textContent=nf.format(out.countries.size);
    drawParticipation();
    drawGender(out);
    drawCountries(out);
    drawSports(out);
    drawAges(out);
    drawGdp();
    drawMatrix();
    drawCountryPills();
    updateCountryViews();
    updateTimeline();
    updateFilters();
  }

  function reset() {
    Object.assign(state,{
      season:"All",year:"All",editionKey:null,sport:"All",event:"All",
      medal:"total",economic:"gdp",countries:[],hover:null,scale:"log",
      bubble:"none",trend:false,mapMetric:"medals"
    });
    $("season-filter").value="All";
    $("year-filter").value="All";
    $("gdp-medal-filter").value="total";
    $("gdp-economic-filter").value="gdp";
    $("gdp-sport-filter").value="All";
    $("gdp-scale-filter").value="log";
    $("gdp-size-filter").value="none";
    $("gdp-trend-toggle").checked=false;
    $("map-metric").value="medals";
    $("matrix-country").value="";
    fillYears();
    syncSport();
    render();
  }

  function init() {
    const sports=[...new Set(data.editions.flatMap(e=>e.sports.map(s=>s.name)))].sort();
    const countries=[...new Set(Object.keys(data.countryTimeline))].sort((a,b)=>a.localeCompare(b,"sl"));
    $("gdp-sport-filter").replaceChildren(new Option("Vsi športi","All"));
    sports.forEach(s=>$("gdp-sport-filter").add(new Option(s,s)));
    $("country-options").replaceChildren();
    countries.forEach(n=>$("country-options").appendChild(new Option(n,n)));
    $("matrix-country").replaceChildren(new Option("Vse države",""));
    countries.forEach(n=>$("matrix-country").add(new Option(n,n)));

    $("season-filter").onchange=()=>{state.season=$("season-filter").value;fillYears();state.year="All";state.editionKey=null;render();};
    $("year-filter").onchange=()=>{
      state.year=$("year-filter").value;
      state.editionKey=null;
      if (state.year!=="All") {
        const editions=data.editions.filter(e=>String(e.year)==state.year&&
          (state.season==="All"||e.season===state.season));
        if (editions.length===1) state.editionKey=editions[0].editionId;
      }
      render();
    };
    $("gdp-medal-filter").onchange=()=>{state.medal=$("gdp-medal-filter").value;render();};
    $("gdp-economic-filter").onchange=()=>{state.economic=$("gdp-economic-filter").value;render();};
    $("gdp-sport-filter").onchange=()=>{state.sport=$("gdp-sport-filter").value;state.event="All";syncSport();render();};
    $("gdp-event-filter").onchange=()=>{state.event=$("gdp-event-filter").value;render();};
    $("gdp-scale-filter").onchange=()=>{state.scale=$("gdp-scale-filter").value;render();};
    $("gdp-size-filter").onchange=()=>{state.bubble=$("gdp-size-filter").value;render();};
    $("gdp-trend-toggle").onchange=()=>{state.trend=$("gdp-trend-toggle").checked;render();};
    $("gdp-clear-selection").onclick=()=>{state.countries=[];updateCountryViews();};
    $("country-clear-selection").onclick=()=>{state.countries=[];updateCountryViews();};
    $("country-add").onclick=()=>{
      const name=$("country-search").value.trim();
      if (name && data.countryTimeline[name] && state.countries.length<5 &&
          !state.countries.includes(name)) {
        state.countries.push(name);
        $("country-search").value="";
        updateCountryViews();
      }
    };
    $("country-search").onkeydown=e=>{if(e.key==="Enter")$("country-add").click();};
    $("matrix-mode").onchange=drawMatrix;
    $("matrix-country").onchange=()=>{state.countries=$("matrix-country").value?[$("matrix-country").value]:[];updateCountryViews();drawMatrix();};
    $("matrix-search").oninput=drawMatrix;
    $("matrix-sort").onchange=drawMatrix;
    $("matrix-metric").onchange=drawMatrix;
    $("map-metric").onchange=()=>{state.mapMetric=$("map-metric").value;drawMap();};
    $("edition-timeline").oninput=()=>{
      const editions=selectedEditions();
      const edition=editions[Number($("edition-timeline").value)];
      if (edition) {state.year=String(edition.year);state.editionKey=edition.editionId;$("year-filter").value=state.year;render();}
    };

    let timer=null;
    $("timeline-play").onclick=()=>{
      if (timer) {clearInterval(timer);timer=null;$("timeline-play").textContent="Predvajaj";return;}
      $("timeline-play").textContent="Zaustavi";
      const editions=selectedEditions();
      if (state.year==="All") {
        state.year=String(editions[0].year);
        state.editionKey=editions[0].editionId;
      }
      timer=setInterval(()=>{
        const current=selectedEditions();
        let i=current.findIndex(e=>e.editionId===state.editionKey);
        i=i<0?0:Math.min(current.length-1,i+1);
        state.year=String(current[i].year);
        state.editionKey=current[i].editionId;
        $("year-filter").value=state.year;
        render();
        if (i===current.length-1) {clearInterval(timer);timer=null;$("timeline-play").textContent="Predvajaj";}
      },650);
    };

    fillYears();
    syncSport();
    render();
  }

  init();
})();

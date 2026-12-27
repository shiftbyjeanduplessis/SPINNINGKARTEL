const cfg=window.SPINNING_CONFIG||{};
const API=cfg.apiBaseUrl||"https://kk-ebikes-api.onrender.com/spinning";
function readAdminToken(){
  try { const token=localStorage.getItem("sk_admin_token"); if(token) return token; } catch(e) {}
  try { return sessionStorage.getItem("sk_admin_token"); } catch(e) { return null; }
}
function clearAdminToken(){
  try { localStorage.removeItem("sk_admin_token"); } catch(e) {}
  try { sessionStorage.removeItem("sk_admin_token"); } catch(e) {}
}
const TOKEN=readAdminToken();

const $=s=>document.querySelector(s);
const qsa=s=>[...document.querySelectorAll(s)];
let state={classes:[],rotaClasses:[],rotaWeekOffset:0,history:[],weeklyClasses:[],bookingWeeks:[],ownerInsights:null,monthlyAnalytics:null,analyticsMonth:today().slice(0,7),payClasses:[],payWeekStart:null,payHistory:[],instructors:[],memberships:[],attendance:[],pay:[],events:[],webhookConfigured:false,eventTypes:[],bookingSyncReliable:false};

function esc(s){return String(s??"").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[m]));}
function toast(t){const e=$("#toast");e.textContent=t;e.classList.add("show");setTimeout(()=>e.classList.remove("show"),1900);}
function today(){return new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Johannesburg",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());}
function addDays(date,n){const d=new Date(date+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
function weekStart(date){const d=new Date(date+"T12:00:00Z");const dow=d.getUTCDay();d.setUTCDate(d.getUTCDate()-((dow+6)%7));return d.toISOString().slice(0,10);}
function scheduleWeekStart(date){const d=new Date(date+"T12:00:00Z");d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.toISOString().slice(0,10);}
function dateLabel(d){return new Date(d+"T12:00:00").toLocaleDateString("en-ZA",{weekday:"short",day:"numeric",month:"short"}).toUpperCase();}
function roleLabel(r){return r==="student"?"Student instructor":r==="guest"?"Guest instructor":"Main instructor";}
function money(v){return "R"+Number(v||0).toFixed(0);}

function commissionFor(riders){return Math.max(0,Number(riders||0)-5)*10;}

function shortWeekLabel(d){
  return new Date(d+"T12:00:00").toLocaleDateString("en-ZA",{day:"numeric",month:"short"});
}

function currentBookingWeek(){
  const date=today();
  return addDays(date,-new Date(date+"T12:00:00Z").getUTCDay());
}
function displayedBookingWeeks(){
  const allWeeks=state.bookingWeeks||[];
  const firstReal=allWeeks.findIndex(w=>Number(w.bookings||0)>0);
  const currentIndex=allWeeks.findIndex(w=>w.week_start===currentBookingWeek());
  const start=firstReal<0?Math.max(0,currentIndex):currentIndex<0?firstReal:Math.min(firstReal,currentIndex);
  return allWeeks.slice(start);
}
function renderWeeklyBookings(){
  const weeks=displayedBookingWeeks();
  const chart=$("#weeklyBookingChart");
  const summary=$("#weeklyBookingSummary");
  const label=$("#weeklyBookingLabel");

  if(label) label.textContent="Sunday–Saturday · booked seats by class date · net turnover by payment date (packages included)";

  const total=weeks.reduce((s,w)=>s+Number(w.bookings||0),0);
  const current=weeks.find(w=>w.week_start===currentBookingWeek())||null;
  const latest=Number(current?.bookings||0);
  // Studio's public classes run Mon–Sat; Sunday is the rollover day.
  const range=current?dateLabel(addDays(current.week_start,1))+' – '+dateLabel(addDays(current.week_start,6)):'';
  const daily=current?Array.from({length:6},(_,i)=>{
    const date=addDays(current.week_start,i+1);
    const count=(current.classes||[]).filter(c=>c.date===date).reduce((n,c)=>n+Number(c.booked||0),0);
    return ['Mon','Tue','Wed','Thu','Fri','Sat'][i]+' '+count;
  }).join(' · '):'';
  if(summary) summary.innerHTML=
    '<strong>'+latest+' booked seats · '+esc(range)+'</strong>'+
    '<span>'+esc(daily)+'</span>';

  if(!chart) return;
  if(!weeks.length){
    chart.innerHTML='<p class="muted">Bookings will appear here as the studio grows.</p>';
    return;
  }

  const max=Math.max(1,...weeks.map(w=>Number(w.bookings||0)));
  chart.style.setProperty("--week-columns",String(Math.ceil(weeks.length/2)));
  chart.innerHTML=weeks.map(w=>{
    const bookings=Number(w.bookings||0);
    const height=bookings>0?Math.max(3,Math.round(bookings/max*100)):0;
    const active=w.week_start===currentBookingWeek()?" current":w.week_start>currentBookingWeek()?" future":"";
    return '<div class="week-bar-item'+active+'" title="'+bookings+' bookings; net sales by payment date">'+
      '<div class="week-bar-value">'+bookings+'<span style="display:block;font-size:11px;font-weight:700;white-space:nowrap">'+(w.income==null?"R —":"R"+Number(w.income).toLocaleString("en-ZA",{maximumFractionDigits:2}))+'</span></div>'+
      '<div class="week-bar-track"><div class="week-bar-fill" style="height:'+height+'%"></div></div>'+
      '<strong>'+shortWeekLabel(w.week_start)+'</strong>'+
      '<span>'+(active===" current"?"NOW":active===" future"?"AHEAD":"WEEK")+'</span>'+
    '</div>';
  }).join("");
}

async function calculateLast30Bookings(){
  const button=$("#calculateLast30Bookings");
  const result=$("#last30BookingsResult");
  if(!button||!result)return;
  button.disabled=true;
  result.textContent="Calculating…";
  try {
    // Sum exactly the weekly bars displayed in the management graph.
    // Do not trim to an arbitrary rolling 30-day window.
    await refreshWeeklyBookings();
    const weeks=displayedBookingWeeks();
    const total=weeks.reduce((sum,w)=>sum+Number(w.bookings||0),0);
    result.textContent=total.toLocaleString("en-ZA")+" booked seats · all "+weeks.length+" displayed weeks";
  } catch(e) {
    result.textContent="Unable to calculate: "+(e.message||"please retry");
  } finally { button.disabled=false; }
}
$("#calculateLast30Bookings")?.addEventListener("click",calculateLast30Bookings);

async function refreshWeeklyBookings(){
  const data=await api("/api/admin/booking-weeks?weeks=16&through=2027-01-30");
  state.bookingWeeks=data.weeks||[];
  renderWeeklyBookings();
}

function pct(v){return Number(v||0).toFixed(0)+"%";}

function renderOwnerInsights(){
  const d=state.ownerInsights;
  const cards=$("#ownerInsightCards");
  const table=$("#instructorMonthTable");
  const title=$("#ownerInsightTitle");
  if(!cards||!table) return;
  if(!d){
    cards.innerHTML='<p class="muted">Loading insights…</p>';
    table.innerHTML="";
    return;
  }
  if(title) title.textContent=d.month_label||"This month";

  const busiest=d.busiest_class
    ? esc(d.busiest_class.day_label)+" "+esc(d.busiest_class.time)+" · "+Number(d.busiest_class.booked||0)+"/"+Number(d.busiest_class.capacity||16)
    : "No booking data yet";

  cards.innerHTML=
    '<article><span>AVG BOOKINGS / DAY</span><strong>'+Number(d.avg_bookings_per_day||0).toFixed(1)+'</strong><small>Days with bookings</small></article>'+
    '<article><span>AVG BOOKINGS / CLASS</span><strong>'+Number(d.avg_bookings_per_class||0).toFixed(1)+'</strong><small>Classes with bookings</small></article>'+
    '<article><span>OCCUPANCY</span><strong>'+pct(d.occupancy_pct)+'</strong><small>Across booked classes</small></article>'+
    '<article><span>BUSIEST CLASS</span><strong class="insight-text">'+busiest+'</strong><small>'+Number(d.total_bookings||0)+' booked seats this month</small></article>';

  const rows=Array.isArray(d.instructors)?d.instructors:[];
  table.innerHTML=rows.length
    ? '<div class="instructor-month-row header"><span>Instructor</span><span>Classes</span><span>Bookings</span><span>Avg / class</span><span>Occupancy</span><span>Riders</span><span>Pay to date</span></div>'+
      rows.map(r=>'<div class="instructor-month-row">'+
        '<strong>'+esc(r.name)+'</strong>'+
        '<span>'+Number(r.classes||0)+'</span>'+
        '<span>'+Number(r.bookings||0)+'</span>'+
        '<span>'+Number(r.avg_bookings_per_class||0).toFixed(1)+'</span>'+
        '<span>'+pct(r.occupancy_pct)+'</span>'+
        '<span>'+Number(r.riders||0)+'</span>'+
        '<strong>'+money(r.pay||0)+'</strong>'+
      '</div>').join("")
    : '<p class="muted">Instructor figures will appear once classes are assigned.</p>';
}

async function refreshOwnerInsights(){
  const d=await api("/api/admin/owner-insights");
  state.ownerInsights=d;
  renderOwnerInsights();
}

function shiftMonth(month,delta){
  const d=new Date(month+"-01T12:00:00Z");
  d.setUTCMonth(d.getUTCMonth()+delta);
  return d.toISOString().slice(0,7);
}

function chartValueLabel(v,opts){
  const n=Number(v||0);
  if(opts.percent) return n.toFixed(0)+"%";
  if(opts.decimals===1) return n.toFixed(1);
  return Math.round(n).toString();
}

function renderMonthBarChart(id,rows,key,opts={}){
  const el=$(id);
  if(!el) return;
  const data=(rows||[]).filter(r=>r!=null);
  if(!data.length){
    el.innerHTML='<p class="muted chart-empty">No data for this month yet.</p>';
    return;
  }
  const values=data.map(r=>Number(r[key]||0));
  const max=opts.max!=null?Number(opts.max):Math.max(1,...values);
  el.innerHTML='<div class="month-bars">'+data.map(r=>{
    const value=Number(r[key]||0);
    const height=max>0?Math.max(value>0?4:1,Math.min(100,value/max*100)):1;
    const label=opts.labelKey?r[opts.labelKey]:(r.date?String(Number(r.date.slice(-2))):"");
    const detail=(opts.tooltipPrefix||"")+chartValueLabel(value,opts)+(opts.tooltipSuffix||"");
    return '<div class="month-bar-item" title="'+esc((r.label||label)+" · "+detail)+'">'+
      '<div class="month-bar-value">'+chartValueLabel(value,opts)+'</div>'+
      '<div class="month-bar-track"><div class="month-bar-fill" style="height:'+height.toFixed(1)+'%"></div></div>'+
      '<strong>'+esc(label)+'</strong>'+
    '</div>';
  }).join("")+'</div>';
}

function renderMonthlyAnalytics(){
  const d=state.monthlyAnalytics;
  if(!d) return;

  const monthInput=$("#analyticsMonth");
  if(monthInput){
    monthInput.value=state.analyticsMonth;
    monthInput.max=today().slice(0,7);
  }
  const next=$("#analyticsNextMonth");
  if(next) next.disabled=state.analyticsMonth>=today().slice(0,7);

  $("#analyticsTotalBookings").textContent=Number(d.total_bookings||0);
  $("#analyticsOccupancy").textContent=pct(d.occupancy_pct);
  $("#analyticsAvgDay").textContent=Number(d.avg_bookings_per_day||0).toFixed(1);
  $("#analyticsAvgClass").textContent=Number(d.avg_bookings_per_class||0).toFixed(1);
  $("#analyticsRiders").textContent=Number(d.riders||0);
  $("#analyticsNoShows").textContent=Number(d.no_shows||0);
  $("#analyticsRangeLabel").textContent=(d.month_label||state.analyticsMonth)+" · "+Number(d.scheduled_classes||0)+" scheduled classes";
  $("#analyticsAttendanceNote").textContent=Number(d.closed_classes||0)+" closed classes · "+pct(d.attendance_rate_pct)+" attendance";

  renderMonthBarChart("#chartBookingsDay",d.daily,"bookings",{});
  renderMonthBarChart("#chartOccupancyDay",d.daily,"occupancy_pct",{percent:true,max:100});
  renderMonthBarChart("#chartAvgClassDay",d.daily,"avg_bookings_per_class",{decimals:1,max:12});
  renderMonthBarChart("#chartRidersDay",d.daily,"riders",{});
  renderMonthBarChart("#chartNoShowsDay",d.daily,"no_shows",{});
  renderMonthBarChart("#chartBookingsTime",d.by_time,"bookings",{labelKey:"time"});
}

async function refreshMonthlyAnalytics(){
  const d=await api("/api/admin/monthly-analytics?month="+encodeURIComponent(state.analyticsMonth));
  state.monthlyAnalytics=d;
  renderMonthlyAnalytics();
}

async function api(path,options={}){
  const headers={...(options.headers||{}),"authorization":"Bearer "+TOKEN};
  if(options.body && !headers["content-type"]) headers["content-type"]="application/json";
  const r=await fetch(API+path,{...options,headers,cache:"no-store"});
  if(r.status===401 || r.status===403){
    clearAdminToken();
    const next="management.html"+(requestedView()!=="today"?"?view="+encodeURIComponent(requestedView()):"");
    location.replace("login.html?next="+encodeURIComponent(next));
    throw new Error("Session expired");
  }
  const data=await r.json().catch(()=>({}));
  if(!r.ok) throw new Error(data.error||"Request failed");
  return data;
}

const ADMIN_VIEWS=new Set(["today","analytics","rota","attendance","memberships","instructors","integration"]);
function requestedView(){
  const v=new URLSearchParams(location.search).get("view");
  return ADMIN_VIEWS.has(v)?v:"today";
}
function showView(name){
  if(!ADMIN_VIEWS.has(name)) name="today";
  qsa(".view").forEach(v=>v.classList.toggle("active",v.dataset.page===name));
  qsa(".nav").forEach(v=>v.classList.toggle("active",v.dataset.view===name));
  const url=new URL(location.href);
  if(name==="today") url.searchParams.delete("view");
  else url.searchParams.set("view",name);
  history.replaceState(null,"",url.pathname+(url.searchParams.toString()?"?"+url.searchParams.toString():""));
}
qsa(".nav").forEach(n=>n.onclick=async()=>{
  showView(n.dataset.view);
  if(n.dataset.view==="analytics" && !state.monthlyAnalytics){
    try{await refreshMonthlyAnalytics();}catch(e){toast(e.message);}
  }
});
$("#logoutBtn").onclick=()=>{clearAdminToken();location.href="login.html";};
qsa("[data-open]").forEach(b=>b.onclick=()=>$("#"+b.dataset.open).showModal());
qsa("[data-close]").forEach(b=>b.onclick=()=>b.closest("dialog").close());

function classStatus(c){
  if(c.status==="full") return '<span class="badge full">FULL</span>';
  if(c.status==="almost_full") return '<span class="badge warning">ALMOST FULL</span>';
  return '<span class="badge available">OPEN</span>';
}

function renderToday(){
  const list=$("#todayClasses");
  const actions=state.memberships.filter(m=>m.payment_status==="failed"||m.payment_status==="cancelled"||(m.payment_status==="paid"&&m.booklink_package_status!=="active")).length;
  $("#metricMembershipActions").textContent=actions;

  if(!state.bookingSyncReliable){
    $("#metricClasses").textContent="—";
    $("#metricBookings").textContent="—";
    $("#metricUnassigned").textContent="—";
    if(list) list.innerHTML="";
    return;
  }

  const rows=state.classes.filter(c=>c.date===today());
  $("#metricClasses").textContent=rows.length;
  $("#metricBookings").textContent=rows.reduce((s,c)=>s+Number(c.booked||0),0);
  $("#metricUnassigned").textContent=rows.filter(c=>!c.instructor_id).length;
  if(list) list.innerHTML="";
}

function instructorOptions(selected){
  return '<option value="">Select instructor</option>'+state.instructors.filter(i=>i.active!==false).map(i=>'<option value="'+i.id+'" '+(i.id===selected?'selected':'')+'>'+esc(i.name)+'</option>').join("");
}

let rotaLoadSequence=0;
async function refreshRota(){
  const sequence=++rotaLoadSequence;
  const start=addDays(scheduleWeekStart(today()),state.rotaWeekOffset*7);
  const data=await api("/api/admin/classes?from="+encodeURIComponent(start)+"&days=7");
  if(sequence!==rotaLoadSequence) return;
  state.rotaClasses=data.classes||[];
  renderRota();
}

function renderRota(){
  const start=addDays(scheduleWeekStart(today()),state.rotaWeekOffset*7);
  const end=addDays(start,6);
  $("#rotaWeekLabel").textContent=dateLabel(start)+" — "+dateLabel(end);
  $("#rotaThisWeek").classList.toggle("active",state.rotaWeekOffset===0);
  $("#rotaNextWeek").classList.toggle("active",state.rotaWeekOffset===1);
  const groups=new Map();
  state.rotaClasses.forEach(c=>{
    if(!groups.has(c.date))groups.set(c.date,[]);
    groups.get(c.date).push(c);
  });

  $("#rotaList").innerHTML=[...groups.entries()].map(([date,items])=>
    '<section class="rota-day-card">'+
      '<div class="rota-day-head"><strong>'+dateLabel(date)+'</strong><span>'+items.length+' CLASS'+(items.length===1?'':'ES')+'</span></div>'+
      '<div class="rota-day-sessions">'+items.map(c=>
        '<article class="rota-session">'+
          '<div class="rota-session-top">'+
            '<strong class="rota-time">'+c.time+'</strong>'+
            '<span class="booklink-count">'+c.booked+' / '+c.capacity+' BOOKED</span>'+
          '</div>'+
          '<div class="rota-session-meta">'+classStatus(c)+'<span>MASTER SCHEDULE</span></div>'+
          '<label class="rota-picker"><span>Instructor</span><select class="rota-select" data-date="'+c.date+'" data-time="'+c.time+'" data-saved="'+esc(c.instructor_id||'')+'">'+instructorOptions(c.instructor_id)+'</select></label>'+
          '<span class="rota-save-status" role="status">'+(c.instructor_id?'SAVED IN MASTER':'NOT ASSIGNED')+'</span>'+
        '</article>'
      ).join("")+'</div>'+
    '</section>'
  ).join("")||'<p class="muted">No classes scheduled this week.</p>';

  // Save each selection independently. Never redraw the entire list while another
  // instructor dropdown is being edited, as that could silently discard changes.
  qsa(".rota-select").forEach(select=>{
    select.onchange=async()=>{
      const date=select.dataset.date;
      const time=select.dataset.time;
      const chosen=select.value||"";
      const previous=select.dataset.saved||"";
      const status=select.closest(".rota-session").querySelector(".rota-save-status");
      select.disabled=true;
      status.textContent="SAVING…";
      try{
        await api("/api/admin/rota",{
          method:"POST",
          body:JSON.stringify({assignments:[{date,time,instructor_id:chosen||null}]})
        });
        // Confirm the actual persisted master record before claiming it is live.
        const result=await api("/api/admin/classes?from="+encodeURIComponent(date)+"&days=1");
        const saved=(result.classes||[]).find(c=>c.date===date&&c.time===time);
        if(!saved||String(saved.instructor_id||"")!==chosen){
          throw new Error("Save could not be verified. Please try again.");
        }
        select.dataset.saved=chosen;
        status.textContent=chosen?"SAVED · LIVE":"UNASSIGNED · LIVE";
        const key=c=>c.date===date&&c.time===time;
        const idx=state.rotaClasses.findIndex(key);
        if(idx>=0) state.rotaClasses[idx]=saved;
        const idxToday=state.classes.findIndex(key);
        if(idxToday>=0) state.classes[idxToday]=saved;
        toast(chosen?"Instructor saved to master schedule.":"Instructor assignment cleared.");
      }catch(e){
        select.value=previous;
        status.textContent="NOT SAVED";
        toast(e.message);
      }finally{
        select.disabled=false;
      }
    };
  });
}
$("#rotaThisWeek").onclick=async()=>{
  state.rotaWeekOffset=0;
  try{await refreshRota();}catch(e){toast(e.message);}
};
$("#rotaNextWeek").onclick=async()=>{
  state.rotaWeekOffset=1;
  try{await refreshRota();}catch(e){toast(e.message);}
};

function attendanceMap(){return new Map(state.attendance.map(a=>[String(a.service_date).slice(0,10)+"|"+String(a.start_time).slice(0,5),a]));}

function renderAttendance(){
  const closed=attendanceMap();
  const t=today();
  const rows=state.payClasses.filter(c=>c.date<=t).sort((a,b)=>(b.date+b.time).localeCompare(a.date+a.time));
  $("#attendanceList").innerHTML=rows.length?rows.map(c=>{
    const key=c.date+"|"+c.time, a=closed.get(key);
    if(a){
      return '<div class="attendance-row closed">'+
        '<div><strong>'+dateLabel(c.date)+' · '+c.time+'</strong><span>'+esc(a.instructor_name||c.instructor)+'</span></div>'+
        '<div><strong>'+a.booked_count+'</strong><span>Booked</span></div>'+
        '<div><strong>'+a.attended_count+'</strong><span>Attended</span></div>'+
        '<div><strong>'+money(commissionFor(a.attended_count))+'</strong><span>Commission</span></div>'+
        '<span class="status-pill active">CLOSED</span>'+
      '</div>';
    }
    return '<div class="attendance-row">'+
      '<div><strong>'+dateLabel(c.date)+' · '+c.time+'</strong><span>'+esc(c.instructor)+'</span></div>'+
      '<div><strong>'+c.booked+'</strong><span>Booked</span></div>'+
      '<label>Actual riders<input class="attendance-input" data-key="'+key+'" type="number" min="0" max="'+c.capacity+'" value="'+c.booked+'"><span class="commission-preview" data-preview="'+key+'">Commission if closed: '+money(commissionFor(c.booked))+'</span></label>'+
      '<button class="mini primary close-class" data-date="'+c.date+'" data-time="'+c.time+'" data-instructor-id="'+esc(c.instructor_id||'')+'" '+(!c.instructor_id?'disabled title="Assign an instructor first"':'')+'>CLOSE CLASS</button>'+
    '</div>';
  }).join(""):'<p class="muted">No classes to close yet.</p>';

  qsa(".attendance-input").forEach(inp=>inp.oninput=()=>{
    const preview=document.querySelector('[data-preview="'+inp.dataset.key+'"]');
    if(preview) preview.textContent="Commission if closed: "+money(commissionFor(inp.value));
  });

  qsa(".close-class").forEach(b=>b.onclick=async()=>{
    const key=b.dataset.date+"|"+b.dataset.time;
    const inp=document.querySelector('.attendance-input[data-key="'+key+'"]');
    try{
      await api("/api/admin/attendance",{method:"POST",body:JSON.stringify({date:b.dataset.date,time:b.dataset.time,instructor_id:b.dataset.instructorId||null,attended_count:Number(inp.value||0)})});
      toast("Attendance closed.");
      await refreshAttendancePay();
    }catch(e){toast(e.message);}
  });
}

function renderPay(){
  const classes=state.pay.reduce((s,p)=>s+Number(p.classes||0),0);
  const booked=state.pay.reduce((s,p)=>s+Number(p.booked||0),0);
  const commission=state.pay.reduce((s,p)=>s+Number(p.commission||0),0);
  const total=state.pay.reduce((s,p)=>s+Number(p.total||0),0);
  const pending=state.pay.reduce((s,p)=>s+Number(p.pending_classes||0),0);
  const provisional=pending>0;

  $("#payTotals").innerHTML=
    '<article><span>CLASSES DONE</span><strong>'+classes+'</strong></article>'+
    '<article><span>PEOPLE BOOKED</span><strong>'+booked+'</strong></article>'+
    '<article><span>'+(provisional?'EST. COMMISSION':'COMMISSION')+'</span><strong>'+money(commission)+'</strong></article>'+
    '<article><span>'+(provisional?'EST. TOTAL PAYROLL':'TOTAL PAYROLL')+'</span><strong>'+money(total)+'</strong></article>';

  $("#paySummary").innerHTML=state.pay.length?state.pay.map(p=>'<article class="instructor-card pay-card">'+
    '<div class="pay-card-head"><div><strong>'+esc(p.name)+'</strong><span>'+roleLabel(p.role)+'</span></div><strong class="pay-card-total">'+money(p.total)+'</strong></div>'+
    '<div class="pay-week-metrics">'+
      '<div><span>Classes done</span><strong>'+Number(p.classes||0)+'</strong></div>'+
      '<div><span>People booked</span><strong>'+Number(p.booked||0)+'</strong></div>'+
    '</div>'+
    '<div class="pay-breakdown">'+
      '<div><span>Class pay</span><strong>'+money(p.class_pay)+'</strong></div>'+
      '<div><span>Commission earned</span><strong>'+money(p.commission)+'</strong></div>'+
      '<div class="pay-total-row"><span>Total earned</span><strong>'+money(p.total)+'</strong></div>'+
    '</div>'+
    '<span class="pay-rate-note">'+money(p.base_pay)+' / class · '+money(p.commission_rate)+' / rider above 5'+
      (Number(p.pending_classes||0)>0?' · '+Number(p.pending_classes||0)+' class'+(Number(p.pending_classes||0)===1?'':'es')+' awaiting attendance — commission estimated from bookings':' · attendance closed')+
    '</span>'+
  '</article>').join(""):'<p class="muted">No completed instructor classes for this week.</p>';
}

function renderPayHistory(){
  const current=weekStart(today());
  const rows=state.payHistory.filter(w=>w.week_start<current);
  $("#payHistory").innerHTML=rows.length?rows.map(w=>{
    const end=addDays(w.week_start,6);
    return '<button class="pay-history-row" type="button" data-week="'+w.week_start+'">'+
      '<div><strong>'+dateLabel(w.week_start)+' — '+dateLabel(end)+'</strong><span>'+w.classes+' classes · '+Number(w.booked||0)+' booked</span></div>'+
      '<div><span>Class pay</span><strong>'+money(w.class_pay)+'</strong></div>'+
      '<div><span>Commission</span><strong>'+money(w.commission)+'</strong></div>'+
      '<div><span>Total</span><strong>'+money(w.total)+'</strong></div>'+
    '</button>';
  }).join(""):'<p class="muted">No previous weekly payroll has been closed yet.</p>';

  qsa(".pay-history-row").forEach(b=>b.onclick=async()=>{
    state.payWeekStart=b.dataset.week;
    await refreshAttendancePay();
  });
}

function packageLabel(s){
  return s==="active"?"ACTIVE":s==="cancel_required"?"CANCEL REQUIRED":s==="cancelled"?"CANCELLED":s==="expired"?"EXPIRED":"NOT ISSUED";
}

function renderMemberships(){
  $("#membershipList").innerHTML=state.memberships.length?state.memberships.map(m=>'<article class="member-row live-member">'+
    '<div><strong>'+esc(m.client_name)+'</strong><span class="sub">'+esc(m.client_email||m.client_mobile||"No contact")+'</span></div>'+
    '<label>Payment<select class="member-payment" data-id="'+m.id+'">'+
      ['pending','paid','failed','cancelled'].map(x=>'<option '+(m.payment_status===x?'selected':'')+'>'+x+'</option>').join("")+
    '</select></label>'+
    '<label>Booklink package<select class="member-package" data-id="'+m.id+'">'+
      ['not_issued','active','cancel_required','cancelled','expired'].map(x=>'<option value="'+x+'" '+(m.booklink_package_status===x?'selected':'')+'>'+packageLabel(x)+'</option>').join("")+
    '</select></label>'+
    '<label>Package expiry<input class="member-expiry" data-id="'+m.id+'" type="date" value="'+(m.package_expires_on||"")+'"></label>'+
    '<button class="mini primary member-save" data-id="'+m.id+'">SAVE</button>'+
  '</article>').join(""):'<p class="muted">No Monthly Unlimited members yet.</p>';

  qsa(".member-save").forEach(b=>b.onclick=async()=>{
    const id=b.dataset.id;
    const payment=document.querySelector('.member-payment[data-id="'+id+'"]').value;
    const pack=document.querySelector('.member-package[data-id="'+id+'"]').value;
    const expiry=document.querySelector('.member-expiry[data-id="'+id+'"]').value||null;
    try{
      await api("/api/admin/memberships/"+id,{method:"PATCH",body:JSON.stringify({payment_status:payment,booklink_package_status:pack,package_expires_on:expiry})});
      toast("Membership updated.");
      await refreshMemberships();
    }catch(e){toast(e.message);}
  });
}

function renderInstructors(){
  $("#instructorList").innerHTML=state.instructors.length?state.instructors.map(i=>'<article class="instructor-card">'+
    '<strong>'+esc(i.name)+'</strong><span>'+roleLabel(i.role)+'</span>'+
    '<span>'+money(i.base_pay)+' base</span><span>'+money(i.commission_rate)+' / rider above 5</span>'+
  '</article>').join(""):'<p class="muted">No instructors added yet.</p>';
}

function renderWebhooks(){
  $("#webhookUrl").textContent=API+"/webhooks/booklink";
  if(!state.webhookConfigured){
    $("#webhookStatus").innerHTML='<strong class="warn-text">Signing secret is not configured.</strong>';
  }else if(!state.bookingSyncReliable){
    $("#webhookStatus").innerHTML='<strong class="warn-text">Class sync incomplete.</strong> No confirmed Booklink booking events have been received yet.';
  }else{
    $("#webhookStatus").innerHTML='<strong class="ok-text">Class enrollment sync active.</strong>';
  }
  $("#webhookEvents").innerHTML=state.events.length?state.events.map(e=>'<div class="event-row"><strong>'+esc(e.event_type)+'</strong><span>'+new Date(e.received_at).toLocaleString("en-ZA")+'</span><span>'+esc(e.process_note||"logged")+'</span></div>').join(""):'<p class="muted">No webhook deliveries received yet.</p>';
  $("#syncLabel").textContent=!state.webhookConfigured?"Booklink: setup pending":state.bookingSyncReliable?"Booklink: live sync active":"Booklink: live sync incomplete";
  renderToday();
}

async function refreshClasses(){
  const [future,past]=await Promise.all([
    api("/api/admin/classes?days=14"),
    api("/api/admin/classes?from="+addDays(today(),-7)+"&days=8")
  ]);
  state.classes=future.classes||[];
  state.history=past.classes||[];
  renderToday();renderAttendance();
  await refreshRota();
}

async function refreshMemberships(){
  state.memberships=(await api("/api/admin/memberships")).memberships||[];
  renderMemberships();renderToday();
}

async function refreshAttendancePay(){
  const from=state.payWeekStart||weekStart(today());
  const to=addDays(from,6);
  state.payWeekStart=from;
  const [classes,a,p,h]=await Promise.all([
    api("/api/admin/classes?from="+from+"&days=7"),
    api("/api/admin/attendance?from="+from+"&to="+to),
    api("/api/admin/pay?from="+from+"&to="+to),
    api("/api/admin/pay-history?weeks=10")
  ]);
  state.payClasses=classes.classes||[];
  state.attendance=a.attendance||[];
  state.pay=p.pay||[];
  state.payHistory=h.weeks||[];
  $("#payWeekLabel").textContent=dateLabel(from)+" — "+dateLabel(to);
  renderAttendance();renderPay();renderPayHistory();
}

async function refreshWebhooks(){
  const w=await api("/api/admin/webhooks");
  state.events=w.events||[];state.webhookConfigured=Boolean(w.configured);state.eventTypes=w.event_types||[];state.bookingSyncReliable=Boolean(w.booking_sync_reliable);renderWebhooks();
}

$("#instructorForm").onsubmit=async e=>{
  e.preventDefault();
  try{
    await api("/api/admin/instructors",{method:"POST",body:JSON.stringify({
      name:$("#instructorName").value.trim(),
      role:$("#instructorRole").value,
    })});
    e.target.reset();$("#instructorDialog").close();
    toast("Instructor added.");
    state.instructors=(await api("/api/admin/instructors")).instructors||[];
    renderInstructors();renderRota();renderToday();
  }catch(err){toast(err.message);}
};

$("#memberForm").onsubmit=async e=>{
  e.preventDefault();
  try{
    await api("/api/admin/memberships",{method:"POST",body:JSON.stringify({
      client_name:$("#memberName").value.trim(),
      client_email:$("#memberEmail").value.trim()||null,
      client_mobile:$("#memberMobile").value.trim()||null,
      payfast_reference:$("#memberPayfastRef").value.trim()||null
    })});
    e.target.reset();$("#memberDialog").close();toast("Member added.");await refreshMemberships();
  }catch(err){toast(err.message);}
};

$("#analyticsPrevMonth").onclick=async()=>{
  state.analyticsMonth=shiftMonth(state.analyticsMonth,-1);
  try{await refreshMonthlyAnalytics();}catch(e){toast(e.message);}
};
$("#analyticsNextMonth").onclick=async()=>{
  const next=shiftMonth(state.analyticsMonth,1);
  if(next>today().slice(0,7)) return;
  state.analyticsMonth=next;
  try{await refreshMonthlyAnalytics();}catch(e){toast(e.message);}
};
$("#analyticsMonth").onchange=async e=>{
  if(!e.target.value) return;
  const current=today().slice(0,7);
  state.analyticsMonth=e.target.value>current?current:e.target.value;
  try{await refreshMonthlyAnalytics();}catch(err){toast(err.message);}
};

$("#payPrevWeek").onclick=async()=>{state.payWeekStart=addDays(state.payWeekStart||weekStart(today()),-7);await refreshAttendancePay();};
$("#payThisWeek").onclick=async()=>{state.payWeekStart=weekStart(today());await refreshAttendancePay();};

function showStartupError(verified){
  const message=verified
    ?"Your login is still valid, but some management data could not load."
    :"Could not verify your saved session. Check the connection and try again.";
  if(!verified){
    // No management controls are displayed until the API confirms the session.
    document.body.innerHTML="";
  }
  document.body.classList.remove("admin-auth-locked");
  const panel=document.createElement("div");
  panel.setAttribute("role","alert");
  panel.style.cssText="position:fixed;z-index:9999;top:12px;left:12px;right:12px;margin:0 auto;max-width:440px;padding:20px;border-radius:12px;background:#111;color:#fff;border:1px solid #777;box-shadow:0 8px 30px #0008;font:16px system-ui,sans-serif";
  const heading=document.createElement("strong");
  heading.textContent="Connection problem";
  const detail=document.createElement("p");
  detail.textContent=message;
  const retry=document.createElement("button");
  retry.textContent="TRY AGAIN";
  retry.type="button";
  retry.style.cssText="padding:10px 20px;cursor:pointer";
  retry.onclick=()=>location.reload();
  panel.append(heading,detail,retry);
  document.body.appendChild(panel);
}

async function checkAdminSession(token){
  const controller=new AbortController();
  // A stalled mobile/API connection must never leave the management screen blank forever.
  const deadline=setTimeout(()=>controller.abort(),45000);
  try{
    return await fetch(API+"/api/admin/session",{
      headers:{"authorization":"Bearer "+token},
      cache:"no-store",
      signal:controller.signal
    });
  } finally {
    clearTimeout(deadline);
  }
}

function showBooklinkOverview(){
  document.body.classList.add("sk-read");
  const pages={today:"Owner report",analytics:"Monthly analytics",rota:"Classes & instructors",integration:"Booklink sync"};
  const main=$(".admin-main");
  $(".sidebar").innerHTML=Object.entries(pages).map(([key,title])=>'<button class="nav" data-view="'+key+'">'+title+'</button>').join("")+'<a class="nav" href="https://app.booklink.co.za" target="_blank" rel="noopener">Open Booklink ↗</a>';
  $("#syncLabel").textContent="Booklink · Read only";
  main.innerHTML=`
  <style>
  .sk-read .admin-shell{grid-template-columns:205px minmax(0,1fr)}
  .sk-read .admin-main{max-width:1170px;width:100%;margin:auto;margin-top:0}
  .sk-read .sidebar{min-width:0}
  .sk-read .view h1{font-size:clamp(28px,4vw,42px);letter-spacing:-.045em;margin:4px 0 16px;line-height:1.08}
  .sk-read .panel h2{font-size:21px;letter-spacing:-.035em;margin:0 0 4px}
  .sk-read .panel p,.sk-read .sk-note{font-size:13px;color:#605e59;margin:4px 0 12px;line-height:1.5}
  .sk-read .sk-meta,.sk-read .sk-row{display:flex;align-items:center;justify-content:space-between;gap:8px}
  .sk-read .sk-meta{margin:0 0 8px;font-size:12px;font-weight:700;color:#54514c}
  .sk-read .sk-meta button{border:1px solid var(--line);border-radius:20px;background:white;padding:8px 14px;font-weight:700;cursor:pointer;color:#155dc9}
  .sk-read .sk-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-bottom:14px}
  .sk-read .sk-stat{background:#141517;color:white;padding:clamp(12px,2vw,20px);border-radius:15px;display:grid;gap:6px}
  .sk-read .sk-stat:first-child{background:#105bdc}
  .sk-read .sk-stat span{font-weight:650;font-size:12px}
  .sk-read .sk-stat b{font-size:clamp(18px,5vw,34px);letter-spacing:-.04em;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
  .sk-read .sk-lines{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px;align-items:start}
  .sk-read .sk-graph{font-size:13px;font-variant-numeric:tabular-nums}
  .sk-read .sk-line{display:grid;grid-template-columns:1fr 54px minmax(100px,auto);gap:7px;padding:11px 0 5px;align-items:center}
  .sk-read .sk-line>*:nth-child(2),.sk-read .sk-line>*:nth-child(3){text-align:right}
  .sk-read .sk-line:first-child{color:#696863;font-size:11px;text-transform:uppercase;letter-spacing:.04em;border-bottom:1px solid var(--line)}
  .sk-read .sk-track{grid-column:1/-1;height:8px;background:#eceff4;border-radius:5px;overflow:hidden}
  .sk-read .sk-track i{display:block;height:100%;background:#88aeec;border-radius:5px}
  .sk-read .sk-line:nth-child(2) i{background:#176bff}
  .sk-read .sk-line:nth-child(2){color:#1056bc}
  .sk-read .sk-row{border-top:1px solid var(--line);padding:12px 0;font-size:14px;font-variant-numeric:tabular-nums}
  .sk-read .sk-row span{flex:1}
  .sk-read .sk-row small{font-weight:700;color:#2059a6}
  .sk-read .sk-list h3{font-size:13px;margin:20px 0 6px}
  .sk-read .sk-list a{font-weight:700;color:#165fc4}
  @media(max-width:940px){.sk-read .admin-shell,.sk-read .sk-lines{grid-template-columns:minmax(0,1fr)}.sk-read .sk-lines{gap:0}.sk-read .sidebar{flex-direction:row;overflow-x:auto}.sk-read .sidebar .nav{white-space:nowrap;flex-shrink:0}.sk-read .admin-main{padding:14px 12px 40px}.sk-read .sk-grid{gap:8px}.sk-read .sk-stat{padding:13px 10px}}
  </style>
  <div class="sk-meta"><span id="sk-stamp">Booklink · Read only</span><button id="sk-reload">Refresh ↻</button></div>
  <section class="view" data-page="today">
    <h1>Business performance</h1>
    <div class="sk-grid"><div class="sk-stat"><span>Net sales today</span><b id="sk-day">…</b></div><div class="sk-stat"><span>Month to date</span><b id="sk-month">…</b></div></div>
    <div class="sk-lines">
      <section class="panel"><h2>Weekly performance</h2><p>Sunday to Saturday · current week in progress</p><div class="sk-graph" id="sk-weeks">Loading weeks…</div></section>
      <section class="panel"><h2>Monthly totals</h2><p>Calendar months · current month to date</p><div class="sk-graph" id="sk-months">Loading months…</div></section>
    </div>
    <p class="sk-note">Bars show net sales by payment date. Rides count booked seats by class date, including advance bookings in the current week. A dash means Booklink has no usable figure.</p>
    <section class="panel"><h2>Next 7 days</h2><div id="sk-next" class="sk-list">Checking classes…</div></section>
  </section>
  <section class="view" data-page="analytics"><h1>Monthly analytics</h1><div id="sk-detail">Loading sales…</div></section>
  <section class="view" data-page="rota"><h1>Classes & instructors</h1><div class="panel sk-list" id="sk-schedule">Checking classes…</div></section>
  <section class="view" data-page="integration"><h1>Booklink sync</h1><div class="panel"><h2>Direct Booklink reports</h2><p id="sk-source">Checking connection…</p><p>The studio database is disconnected. Webhook storage, roster changes, attendance, payroll and membership records require that connection.</p><a href="https://app.booklink.co.za">Open Booklink ↗</a></div></section>
  <p class="sk-note">Read only · Reconnect the studio database for roster editing, attendance, pay and memberships.</p>`;
  showView(Object.hasOwn(pages,requestedView())?requestedView():"today");
  qsa(".nav[data-view]").forEach(n=>n.onclick=()=>{showView(n.dataset.view);window.scrollTo(0,0)});
  $("#sk-reload").onclick=()=>location.reload();
  document.body.classList.remove("admin-auth-locked");
  const cash=n=>Number.isFinite(n)?'R '+n.toLocaleString('en-ZA',{maximumFractionDigits:2,minimumFractionDigits:Number.isInteger(n)?0:2}):'—';
  const monthName=d=>new Date(d+'T12:00Z').toLocaleDateString('en-ZA',{month:'long',year:'numeric'});
  const graph=(rows,monthly)=>{
    const peak=Math.max(1,...rows.map(r=>Math.abs(r.sales?.net||0)));
    return '<div class="sk-line"><span>'+(monthly?'Month':'Week ending')+'</span><span>Rides</span><span>Net sales</span></div>'+[...rows].reverse().map(r=>{
      const net=r.sales?.net, label=monthly?monthName(r.start).split(' ')[0]:dateLabel(addDays(r.start,6)).replace(/^SAT,? /,'');
      return '<div class="sk-line"><b>'+esc(label)+'</b><span>'+esc(r.rides??'—')+'</span><b>'+cash(net)+'</b><div class="sk-track"><i style="width:'+Math.abs((net||0)*100/peak)+'%;'+(net<0?'background:#b52c20':'')+'"></i></div></div>';
    }).join('');
  };
  const line=(name,value)=>'<div class="sk-row"><span>'+esc(name)+'</span><b>'+esc(value)+'</b></div>';
  const sales=api('/api/admin/booklink-summary').then(s=>{
    $("#sk-day").textContent=cash(s.todayNet);$("#sk-month").textContent=cash(s.monthNet);
    return Number.isFinite(s.monthNet);
  }).catch(()=>{$("#sk-day").textContent=$("#sk-month").textContent="—";return false});
  api('/api/admin/booklink-trends').then(({weeks,months})=>{
    $("#sk-weeks").innerHTML=graph(weeks,false);
    $("#sk-months").innerHTML=graph(months,true);
    $("#sk-detail").innerHTML=[...months].reverse().map(m=>'<section class="panel"><h2>'+esc(monthName(m.start))+'</h2>'+line('Net sales',cash(m.sales?.net))+line('Single bookings',cash(m.sales?.bookings))+line('Packages',cash(m.sales?.packages))+line('Programmes',cash(m.sales?.programmes))+line('Refunds',cash(m.sales?.refunds))+line('Transactions',m.sales?.transactions??'—')+line('Booked rides',m.rides??'—')+'</section>').join('');
  }).catch(()=>{$("#sk-weeks").textContent=$("#sk-months").textContent=$("#sk-detail").textContent='Reports unavailable. Refresh to retry.'});
  const schedule=fetch(API+'/api/public/classes?days=15',{cache:'no-store',signal:AbortSignal.timeout(15000)}).then(r=>r.json()).then(({classes})=>{
    const future=classes.filter(c=>Date.parse(c.date+'T'+c.time+':00+02:00')>Date.now());
    function list(rows){
      let last='';
      return '<p>'+rows.length+' classes · '+rows.reduce((a,c)=>a+c.booked,0)+' booked seats</p>'+rows.map(c=>{
        const heading=c.date===last?'':'<h3>'+esc(dateLabel(c.date))+'</h3>';last=c.date;
        return heading+'<div class="sk-row"><b>'+esc(c.time)+'</b><span>'+esc(c.instructor||c.class_label)+'</span><small>'+esc(c.booked)+' / '+esc(c.capacity)+' booked</small></div>';
      }).join('')+'<a href="/instructors">Instructor schedule →</a>';
    }
    $("#sk-next").innerHTML=list(future.filter(c=>c.date<addDays(today(),7)));
    $("#sk-schedule").innerHTML=list(future);
    return true;
  }).catch(()=>{$("#sk-next").textContent=$("#sk-schedule").textContent='Class schedule unavailable.';return false});
  Promise.all([sales,schedule]).then(([a,b])=>{
    $("#sk-source").textContent='Monthly sales '+(a?'connected':'unavailable')+' · Schedule '+(b?'connected':'unavailable');
    $("#sk-stamp").textContent='Read only · Checked '+new Date().toLocaleTimeString('en-ZA',{hour:'2-digit',minute:'2-digit',timeZone:'Africa/Johannesburg'})+' SAST';
  });
}
async function boot(){
  const next="management.html"+(requestedView()!=="today"?"?view="+encodeURIComponent(requestedView()):"");
  if(!TOKEN){
    location.replace("login.html?next="+encodeURIComponent(next));
    return;
  }

  let verified=false;
  try{
    const auth=await checkAdminSession(TOKEN);
    if(auth.status===401 || auth.status===403){
      clearAdminToken();
      location.replace("login.html?next="+encodeURIComponent(next));
      return;
    }
    if(!auth.ok) throw new Error("Session service unavailable");
    const session=await auth.json();
    if(session.studioReady===false){showBooklinkOverview();return;}
    verified=true;
    window.dispatchEvent(new Event("studio-ready"));
    // Authentication is complete; transient data requests must not log out the user.
    showView(requestedView());
    document.body.classList.remove("admin-auth-locked");

    const health=await fetch(API+"/health",{cache:"no-store"});
    if(!health.ok) throw new Error("API offline");

    const [i,m]=await Promise.all([api("/api/admin/instructors"),api("/api/admin/memberships")]);
    state.instructors=i.instructors||[];state.memberships=m.memberships||[];
    renderInstructors();renderMemberships();
    await Promise.all([refreshClasses(),refreshWeeklyBookings(),refreshOwnerInsights(),refreshMonthlyAnalytics(),refreshAttendancePay(),refreshWebhooks()]);
  }catch(e){
    if(e.message==="Session expired") return;
    showStartupError(verified);
  }
}
boot();

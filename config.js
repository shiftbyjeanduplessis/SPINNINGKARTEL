window.SPINNING_CONFIG = {
  studioName: "Spinning Kartel",
  capacity: 16,
  physicalBikes: 16,
  dropInPrice: 90,
  weekdayTimes: ["05:30","08:00","17:00","18:00","19:00"],
  fridayTimes: ["05:30","08:00","17:00","18:00"],
  saturdayTimes: ["07:00","08:00"],
  urgencyThreshold: 0.75,
  onlineCutoffMinutes: 20,
  monthlyUnlimitedPrice: 650,
  monthlyUnlimitedCredits: 100,
  defaultInstructorBase: 200,
  defaultInstructorCommission: 10,
  booklinkPublicUrl: "https://bklnk.co.za/spinningkartel",
  apiBaseUrl: "https://kk-ebikes-api.onrender.com/spinning",
  liveBooklink: true
};

// Booklink session picker, 27 December 2026 SAST. Only used during outages.
window.studioTimetable = (() => {
  const rows=[];
  function day(date,times,names=[],left=[]){
    times.split(' ').forEach((time,i)=>rows.push({
      date,time,instructor:names[i],capacity:16,
      booked:left[i]==null?null:16-left[i],snapshot:true,
      class_label:date==='2027-01-03'?'Gospel Spin':date==='2026-12-31'&&time==='08:00'?'New Year’s Spin':undefined
    }));
  }
  const normal='05:30 08:00 17:00';
  day('2026-12-28',normal,['Demi','Tammy','Tammy'],[10,7,6]);
  day('2026-12-29',normal,['Robbie','Tammy','Tammy'],[9,14,7]);
  day('2026-12-30',normal,['Tammy','Tammy','Demi'],[15,8,5]);
  day('2026-12-31','05:30 08:00',['Robbie','Tammy'],[14,9]);
  day('2027-01-03','17:00',['Tammy'],[10]);
  for(const d of ['04','05','06','07'])day('2027-01-'+d,normal+' 18:00 19:00');
  day('2027-01-08',normal+' 18:00');
  day('2027-01-09','07:00 08:00');
  return rows;
})();

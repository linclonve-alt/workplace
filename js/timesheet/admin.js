// Admin dashboard. Reads every workers/{uid} document (Firestore rules decide who may).
let workers=[];
function render(){
  $('sum').textContent=''; $('rows').textContent='';
  const all=[]; let total=0, tCases=0, tTime=0, tDays=0;
  for(const w of workers){
    let cases=0,time=0,earn=0;
    const days=Object.entries(w.days||{});
    for(const [date,d] of days){cases+=d.cases;time+=worked(d);earn+=usd(d.cases);all.push({...d,date,name:w.name})}
    all.push({date:TRAINING.date,name:w.name,training:true});
    const php=earn*rate+TRAINING.php; total+=php; tCases+=cases; tTime+=time; tDays+=days.length;
    add($('sum'),[w.name,days.length,cases.toLocaleString(),hm(time),money(earn,'$'),money(TRAINING.php,'₱'),money(php,'₱')]);
  }
  add($('sum'),['All workers','','','','','',money(total,'₱')]).className='total';
  for(const d of all.sort((a,b)=>b.date.localeCompare(a.date)))
    add($('rows'),d.training?[nice(d.date),d.name,'Training pay','','','','','',money(TRAINING.php,'₱')]
      :[nice(d.date),d.name,d.in,d.breaks||'None',d.out,hm(worked(d)),d.cases,money(usd(d.cases),'$'),money(usd(d.cases)*rate,'₱')]).className=d.training?'training':'';
  // summary tiles (display only)
  $('sWorkers').textContent=workers.length;
  $('sCases').textContent=tCases.toLocaleString();
  $('sHours').textContent=hm(tTime);
  $('sTotal').textContent=money(total,'₱');
}
login();
auth.onAuthStateChanged(user=>{
  if(!user) return;
  $('who').textContent=user.email;
  db.collection('workers').onSnapshot(q=>{
    $('login').hidden=true; $('app').hidden=false;
    workers=q.docs.map(x=>x.data()); render();
  },e=>$('loginMsg').textContent='Not allowed. Log in with the admin email. '+e.message);
  $('loginMsg').textContent='';
});
getRate(render); setInterval(()=>getRate(render),600000);

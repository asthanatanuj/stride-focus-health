// The daily screen has two jobs: start focus and log a habit. Longer-term
// progress lives in Insights; competition lives in Circle.
export function todayView({score:s,record:r,league,leaders,timer,icon,esc,fmt,round,timerCard}) {
  const habits = [
    {key:'focus',icon:'focus',name:'Focus',detail:`${fmt(round(s.focusMinutes/60))} of 6 hours`,points:s.focus,cap:30,action:'focus',label:'Log focus time'},
    {key:'training',icon:'dumbbell',name:'Training',detail:r.plannedSplit+(s.workout?' · Complete':''),points:s.training,cap:25,action:'training',label:'Log training'},
    {key:'nutrition',icon:'food',name:'Nutrition',detail:`${fmt(s.actual.calories)} / ${fmt(r.targets.calories)} kcal`,points:s.nutrition,cap:25,action:'food',label:'Log a meal'},
    {key:'movement',icon:'steps',name:'Movement',detail:`${fmt(s.steps)} / 10,000 steps`,points:s.movement,cap:20,action:'steps',label:'Update steps'},
  ];
  const rank=leaders.find(p=>p.self)?.rank;
  return `<div class="today-layout">
    ${timerCard(timer)}
    <section class="daily-panel panel" aria-labelledby="daily-title">
      <div class="daily-heading"><h2 id="daily-title">Daily progress</h2><button class="daily-score" data-action="rules" aria-label="Scoring rules. ${fmt(s.base)} of 100 base points"><strong>${fmt(s.base)}</strong><span>/ 100</span></button></div>
      <div class="habit-list">${habits.map(h=>`<div class="habit-block ${h.points>=h.cap?'is-complete':''}"><div class="habit-row ${h.key}"><span class="habit-icon">${icon(h.icon)}</span><div class="habit-copy"><h3>${h.name}</h3><p>${esc(h.detail)}</p><div class="habit-track" role="progressbar" aria-label="${h.name} points" aria-valuenow="${h.points}" aria-valuemin="0" aria-valuemax="${h.cap}"><span style="width:${Math.min(100,h.points/h.cap*100)}%"></span></div></div><span class="habit-points">${fmt(h.points)}<small>/${h.cap}</small></span><button class="habit-add" data-action="${h.action}" aria-label="${h.label}">${icon(h.points>=h.cap?'check':'plus')}</button></div>${h.key==='nutrition'?`<details class="macro-disclosure"><summary>Macro totals</summary><div class="macro-totals">${[['Protein','protein'],['Carbs','carbs'],['Fat','fat']].map(([label,key])=>`<div><span>${label}</span><strong>${fmt(s.actual[key])}<small> / ${fmt(r.targets[key])} g</small></strong></div>`).join('')}</div></details>`:''}</div>`).join('')}</div>
      <div class="daily-footer"><button data-action="freeze" aria-label="${s.streak} day streak. View streaks and freezes">${icon('flame')}${s.streak} day streak</button><a href="#insights">View progress</a></div>
      ${s.bonus?`<p class="score-bonus">${fmt(s.total)} total points, including ${fmt(s.bonus)} streak bonus.</p>`:''}
    </section>
    ${league?`<a class="circle-strip" href="#leaderboard"><span class="circle-strip-icon">${icon('users')}</span><div><strong>${esc(league.name)}</strong><span>${league.member_count} ${league.member_count===1?'member':'members'}${rank?' · #'+rank+' in your circle':''}</span></div><span class="circle-strip-action">View circle</span></a>`:`<button class="circle-strip" data-action="leagues"><span class="circle-strip-icon">${icon('users')}</span><div><strong>A little accountability.</strong><span>Create a circle or join your friends.</span></div><span class="circle-strip-action">Find your circle</span></button>`}
  </div>`;
}

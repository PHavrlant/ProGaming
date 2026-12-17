import {companyStats} from './world.js';

const fmt=n=>Math.round(n).toLocaleString('cs-CZ');
const money=n=>fmt(n)+' Kč';
const score=n=>n===null?'—':n.toLocaleString('cs-CZ',{minimumFractionDigits:1,maximumFractionDigits:1})+' / 5';

// No animations: every snapshot displays actual server-side totals and the
// current day-to-date total, with an explicit partially completed day marker.
export function statisticsHtml(p,day){
 const stats=companyStats(p,day),today=stats.today,days=stats.days;
 const chartDays=days.length?days:[today];
 const max=Math.max(1,...chartDays.map(d=>d.visits));
 const bars=chartDays.map(d=>{
  const label='Den '+d.day+': '+fmt(d.visits)+' návštěv, '+money(d.revenue)+' tržby'+(d.day===day?' (probíhá)':'');
  const current=d.day===day;
  return '<div class="stat-day'+(current?' today':'')+'" title="'+label+'" role="listitem" aria-label="'+label+'"><b>'+fmt(d.visits)+'</b><div class="stat-bar-area"><i style="height:'+(d.visits/max*100).toFixed(2)+'%"></i></div><small>'+fmt(d.day)+'</small></div>';
 }).join('');
 const card=(label,value,extra='',cls='')=>'<div class="stat-card '+cls+'"><small>'+label+'</small><b>'+value+'</b>'+(extra?'<span>'+extra+'</span>':'')+'</div>';
 return '<section class="business-stats" aria-label="Statistiky podnikání"><div class="stat-grid">'+
 card('Celkové hodnocení',score(stats.average),stats.reviews?fmt(stats.reviews)+' hodnocení':'Zatím bez recenzí','stat-rating')+
 card('Návštěvy celkem',fmt(stats.visits),fmt(stats.active)+' aktivních turistů')+
 card('Dnešní návštěvy',fmt(today.visits))+
 card('Dnešní tržby',money(today.revenue))+
 card('Celkové tržby',money(stats.total),'','stat-revenue')+
 '</div><div class="stat-history"><div class="stat-history-title"><b>Návštěvnost</b><small>Posledních 7 dní</small></div><div class="stat-bars" role="list" aria-label="Počet návštěv za herní den">'+bars+'</div><div class="stat-chart-key"><span>Herní den</span><span><i></i> Dnes</span></div></div></section>';
}

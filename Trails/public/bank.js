// Fictional game bank: fixed total interest (not compound), no hidden fees.
// All cash and repayment decisions are server-side.
export const LOAN_AMOUNTS=Object.freeze([1000,2500,5000]);
export const LOAN_INTEREST=.12;
export const LOAN_DAYS=8;
export function newBank(){return {loan:null,borrowed:0,repaid:0,interestPaid:0,completed:0};}
const ensure=p=>p.bank??=newBank();
export function loanTerms(amount){
 const interest=Math.round(amount*LOAN_INTEREST),total=amount+interest;
 return {principal:amount,interest,total,days:LOAN_DAYS,installment:Math.ceil(total/LOAN_DAYS)};
}
export function scheduledDebt(loan,day){
 return Math.max(0,Math.ceil(loan.total*Math.max(0,Math.min(loan.days,day-loan.issuedDay))/loan.days)-loan.paid);
}
export function loanRemaining(loan){return loan?Math.max(0,loan.total-loan.paid):0;}
export function loanStatus(p,day){
 const loan=p.bank?.loan;
 if(!loan)return null;
 const remaining=loanRemaining(loan),due=scheduledDebt(loan,day),next=day<loan.issuedDay+loan.days?scheduledDebt(loan,day+1):due;
 return {...loan,remaining,due,next,until:loan.issuedDay+loan.days};
}
function pay(p,bank,amount){
 const loan=bank.loan;
 if(!loan||amount<=0)return 0;
 const payment=Math.min(amount,p.cash,loanRemaining(loan));
 if(payment<=0)return 0;
 p.cash-=payment;loan.paid+=payment;bank.repaid+=payment;
 if(loanRemaining(loan)===0){bank.interestPaid+=loan.interest;bank.completed++;bank.loan=null;}
 return payment;
}
export function bankAction(s,p,a){
 const bank=ensure(p);
 if(a.kind==='bankBorrow'){
  if(bank.loan)throw Error('Nejdřív splať stávající úvěr.');
  if(!LOAN_AMOUNTS.includes(a.amount))throw Error('Neplatná výše úvěru.');
  const terms=loanTerms(a.amount);
  bank.loan={...terms,issuedDay:s.day,paid:0};
  bank.borrowed+=a.amount;p.cash+=a.amount;
  // Principal is financing, never rental revenue or a career achievement.
  return;
 }
 if(a.kind==='bankRepay'){
  if(!bank.loan)throw Error('Nemáš žádný úvěr.');
  if(![250,1000,'all'].includes(a.amount))throw Error('Neplatná splátka.');
  const amount=a.amount==='all'?loanRemaining(bank.loan):Math.min(a.amount,loanRemaining(bank.loan));
  if(p.cash<amount)throw Error('Nedostatek peněz na tuto splátku.');
  const payment=pay(p,bank,amount);
  p.periodIncome=(p.periodIncome||0)-payment;
  return;
 }
 throw Error('Neznámá bankovní akce.');
}
// Scheduled installments are collected at the start of each new game day,
// after ordinary operating costs. Missing money remains due; cash never
// becomes negative and overdue debt never compounds.
export function collectLoan(p,day){
 const bank=p.bank;
 if(!bank?.loan)return 0;
 return pay(p,bank,scheduledDebt(bank.loan,day));
}

const money=v=>Math.round(v).toLocaleString('cs-CZ')+' Kč';
export function bankHtml(p,day){
 const bank=p.bank||newBank(),active=loanStatus(p,day);
 let html='<article class="manage-card manage-summary"><div class="manage-row"><b>Hotovost</b><strong>'+money(p.cash)+'</strong></div><div class="manage-row"><span>Zbývající dluh</span><b>'+money(active?.remaining||0)+'</b></div></article>';
 if(!active){
  html+='<div class="panel-title">Nový úvěr</div><div class="guide">Pevný úrok '+Math.round(LOAN_INTEREST*100)+' % z půjčené částky za celou dobu '+LOAN_DAYS+' herních dnů. Bez dalšího úročení. Vždy jeden úvěr najednou.</div>';
  for(const amount of LOAN_AMOUNTS){
   const t=loanTerms(amount);
   html+='<article class="manage-card"><div class="manage-row"><b>'+money(amount)+'</b><strong>Úrok '+money(t.interest)+'</strong></div><small>Celkem vrátíš '+money(t.total)+' · přibližně '+money(t.installment)+' denně</small><button class="manage-action" data-management-action="bankBorrow" data-amount="'+amount+'">Vypůjčit '+money(amount)+'</button></article>';
  }
 }else{
  const fraction=Math.max(0,Math.min(100,active.paid/active.total*100));
  html+='<article class="manage-card"><div class="manage-row"><b>Aktivní úvěr '+money(active.principal)+'</b><small>Úrok '+money(active.interest)+'</small></div><div class="manage-row"><span>Splaceno</span><b>'+money(active.paid)+' / '+money(active.total)+'</b></div><div class="manage-progress"><i style="width:'+Math.round(fraction)+'%"></i></div><small>Plánované splacení do dne '+active.until+'.</small><div class="manage-row"><span>Po splatnosti</span><b class="'+(active.due?'manage-warning':'')+'">'+money(active.due)+'</b></div><div class="manage-row"><span>Do příštího dne k úhradě</span><b>'+money(active.next)+'</b></div><small>Splátky se odečítají automaticky na začátku dne. Při nedostatku peněz se nedoplatek přenese.</small></article><div class="panel-title">Mimořádná splátka</div>';
  for(const amount of [250,1000,'all']){
   const value=amount==='all'?active.remaining:Math.min(amount,active.remaining);
   if(amount!== 'all'&&value===active.remaining)continue;
   html+='<button class="manage-card manage-action" data-management-action="bankRepay" data-amount="'+amount+'" '+(p.cash<value?'disabled':'')+'><span>'+(amount==='all'?'Doplatit celý úvěr':'Uhradit část')+'</span><b>'+money(value)+'</b></button>';
  }
  html+='<div class="guide">Předčasná splátka sníží zbývající dluh; pevný sjednaný úrok se nemění.</div>';
 }
 if(bank.borrowed)html+='<article class="manage-card"><small>Dosud vypůjčeno: '+money(bank.borrowed)+' · splaceno: '+money(bank.repaid)+'</small><small>Ukončené úvěry: '+bank.completed+' · uhrazený úrok za ukončené úvěry: '+money(bank.interestPaid)+'</small></article>';
 return html;
}

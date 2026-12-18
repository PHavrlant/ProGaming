import {MIN_RENT_PRICE,MAX_RENT_PRICE,rentalProducts,rentalPrice} from './world.js';

export const PRICE_STEP=10;
export const RATE_NAMES={boat:'Řeka',lake:'Jezero',bike:'Kola',ski:'Lyže',expedition:'Expedice',zipline:'Zipline',downhill:'Downhill'};

export function priceDraft(state,building){
 return Object.fromEntries(rentalProducts(building.type).map(type=>[type,rentalPrice(state,type,building.id)]));
}
export function stepRentalPrice(price,direction){
 return Math.max(MIN_RENT_PRICE,Math.min(MAX_RENT_PRICE,price+Math.sign(direction)*PRICE_STEP));
}
export function priceSteppersHtml(prices){
 return Object.entries(prices).map(([type,price])=>{
  const label=RATE_NAMES[type];
  return '<div class="price-field"><span id="rate-label-'+type+'">'+label+' / osoba</span><div class="price-stepper" role="group" aria-labelledby="rate-label-'+type+'">'+
   '<button type="button" class="price-step" data-rate="'+type+'" data-direction="-1" aria-label="Snížit cenu: '+label+'"'+(price<=MIN_RENT_PRICE?' disabled':'')+'>−</button>'+
   '<output class="price-value" data-price-value="'+type+'" aria-live="polite">'+price.toLocaleString('cs-CZ')+' Kč</output>'+
   '<button type="button" class="price-step" data-rate="'+type+'" data-direction="1" aria-label="Zvýšit cenu: '+label+'"'+(price>=MAX_RENT_PRICE?' disabled':'')+'>+</button></div></div>';
 }).join('');
}

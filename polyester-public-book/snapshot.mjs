// Independent Polyester public book sample. No credentials or mutation methods.
const SCALE = 10n ** 9n;
function units(s) {
  if (typeof s !== 'string' || !/^\d{1,30}(?:\.\d{1,9})?$/.test(s)) throw new Error('Invalid decimal');
  const [i,f=''] = s.split('.');
  return BigInt(i)*SCALE + BigInt(f.padEnd(9,'0'));
}
function fmt(n) {
  return String(n/SCALE)+'.'+String(n%SCALE).padStart(9,'0');
}
function side(rows, desc) {
  if (!Array.isArray(rows)) throw new Error('Missing side');
  let prev;
  return rows.map(({price,qty})=>{
    const p=units(price), q=units(qty);
    if (!p || !q || (prev!==undefined && (desc ? p>=prev : p<=prev))) throw new Error('Invalid level order or size');
    prev=p; return [p,q];
  });
}
function quote(rows, size) {
  let remaining=size, cost=0n;
  for(const [p,q] of rows) { const d=q<remaining?q:remaining; cost+=p*d; remaining-=d; if(!remaining) return fmt(cost/size); }
  return null;
}
export function analyze(book, sizeText) {
  const size=units(sizeText); if(!size) throw new Error('Size must be positive');
  if(book.available===false) return {state:'unavailable'};
  if(book.available!==true) throw new Error('Missing book availability');
  const b=side(book.bids,true), a=side(book.asks,false);
  if(!b.length || !a.length) return {state:'one-sided-or-empty'};
  if(a[0][0]<=b[0][0]) return {state:'locked-or-crossed'};
  return {state:'two-sided',bookSeq:String(book.bookSeq),bestBid:fmt(b[0][0]),bestAsk:fmt(a[0][0]),
    spread:fmt(a[0][0]-b[0][0]),baseSize:sizeText,
    buyDepthVwapTruncated:quote(a,size),sellDepthVwapTruncated:quote(b,size)};
}
export async function readSnapshot(client, symbol, size) {
  await client.catalog.ensureReady();
  const symbolId=client.catalog.market.requireSymbolIdByPairSymbol(symbol);
  const book=await client.orderbook.get({symbolId,depth:20});
  if (book.symbolId!==symbolId) throw new Error('Unexpected market');
  return {symbol,symbolId,bookEpoch:book.bookEpoch??null,asOfMs:book.ts??null,...analyze(book,size)};
}

import {analyze,readSnapshot} from './snapshot.mjs';
const b={available:true,bookSeq:"8",bids:[{price:"99.123456789",qty:"1"},{price:"98",qty:"2"}],asks:[{price:"100.123456789",qty:"1"},{price:"101",qty:"2"}]};
const eq=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b)) throw Error(JSON.stringify({actual:a,expected:b}));};
const rejects=(f)=>{try{f();}catch{return;}throw Error('expected rejection');};
let count=0;
for(const test of [
()=>eq(analyze(b,"2").spread,"1.000000000"),
()=>eq(analyze(b,"2").buyDepthVwapTruncated,"100.561728394"),
()=>eq(analyze(b,"2").sellDepthVwapTruncated,"98.561728394"),
()=>eq(analyze(b,"4").buyDepthVwapTruncated,null),
()=>eq(analyze({...b,available:false},"1").state,"unavailable"),
()=>eq(analyze({...b,asks:[]},"1").state,"one-sided-or-empty"),
()=>eq(analyze({...b,asks:[{price:"99",qty:"1"}]},"1").state,"locked-or-crossed"),
()=>rejects(()=>analyze({...b,bids:[...b.bids].reverse()},"1")),
()=>rejects(()=>analyze(b,"0")),
()=>rejects(()=>analyze(b,"1e-4")),
()=>rejects(()=>analyze(b,"0.1234567891")),
()=>rejects(()=>analyze({...b,available:undefined},"1")),
]) {test();count++;}
const fake={catalog:{ensureReady:async()=>{},market:{requireSymbolIdByPairSymbol:s=>s==="BTC-USDT"?17:0}},orderbook:{get:async q=>{eq(q,{symbolId:17,depth:20});return {...b,symbolId:17};}}};
eq((await readSnapshot(fake,"BTC-USDT","2")).symbolId,17);count++;
fake.orderbook.get=async()=>({...b,symbolId:18});
try {await readSnapshot(fake,"BTC-USDT","2"); throw Error("expected binding rejection");} catch(e){eq(e.message,"Unexpected market");}count++;
console.log(count+' fixture and fake-SDK checks passed');

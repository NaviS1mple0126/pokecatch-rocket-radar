// Capability verification for a future content-addressed game build. A known version is the
// offline fast path. For a new version the only permissible source is this page's ALREADY
// loaded, same-origin bundle: never fetch over the network, evaluate it, or touch a save.
(function(root){
'use strict';
const refs=['c66a5bfb29','9cd34683c1'],origins=['https://pokecatch-online.app','https://pokecatch-online.netlify.app','https://pokecatch-online.pages.dev'];
// v0.6.35 仅核实培育屋能力；不将新构建自动视为交易、糖果或其他原生权限已适配。
const currentBuild='cd5ebdd3b7';
const currentPins={
 special:['Rs.SPECIALS=function(){','Rs.KALOS={','af5258275cf5b13e5325fd51111b6b49c4b550307ffa3801d4d3358a14499377'],
 forms:['Rs.FORMS=function(){','Rs.CONFIG={','4d9433743e519eb10e0fe5116e5e275cb5e72bbebb4fb00de70f1a42ccde2521'],
 pension:['PENSION:{',',BERRY_BADGES:','b4771e60877611d67457a1525e0757d3d22c555d9a1500b28be6aa9066ca94eb'],
 root:['function Qa(h){let he=Ss.get(h);','const Is=h=>ca(h)?0:','f87a3a11172a14af8eaa85eb21e9a257e7e8b1683fc066f3be3a3903d2d47c70'],
 family:['Object.values(a.PENSION.LAYS||{})','+a.DUP_XP_MARGIN)','18118fa3e75ce3bbda712c8ceea7591c4eb5dc8e1b8e0fb38f62f4e0272f6f2a'],
 roster:['{kanto2:"johto"}','?.KALOS_PREVIEW)||','46b81ca36660d70a796290e57e773353d915c849dbedd35be015dfc53ca702ba'],
 breeder:['=a.PENSION,','=a.ONLINE_TRADE;','57b72e1d27fed91f65e0bdedb915e2f87333347249383080f93323c76174cc0d'],
 local:['get eggServer(){',',async eggOpen(','cee09619acca1dd29b60a4ed16f47b8176888801bc3722a1adc168512fa21082'],
 nurse:['.pension().mons.every(','NURSE_EGGS:','210729168340cb56a2356120b247290a02a0d52305ab96c18b14fa3a82125be4'],
 paddingChapter:['','','3ca6603d727d095ae2b4020badf3e79361c4572cddb7cfa53fc606de979cf473'],
 paddingScreen:['goChapter(s){','goLeague(s,oe){','af9b0715e61c779e988abf65e6965562570e5cb746c7bf46b871f758f60fea4a'],
 clock:["Rs.Clock=function(){","Rs.DayFile=","241cbc429f3d7f56b8bc988a888b13915a8cca13f864870829d79eea32d0ffca"],
 tradeConfig:["WORLD_TRADE:{",",MARKET:{","f9b4ef90777d5c3a25bf42b1d6c309638fb154a24df39fbddc4ebded91c2931a"],
 market:["Rs.WorldTrade={","Rs.MarketFx=function(){","8d43c3af43628f1a5e5c2b646fc716ea59156a7ad9ac71fdce9076f376014d1f"],
 match:["?.ON&&t.WorldTrade||null,",".worldOuts:[]","f738d514abbe72f0e71f453c85cc9cb9b63b73f2c63500344add93e78e6638d0"],
 create:[".SHINY_TICK_FIRST",".roll>=Math.min(.95,","8a67ebbc1334cc66c8d27600ab46d9d67bb7352a75fc42327a4649edcc294316"],
 settle:[".roll>=Math.min(.95,","\"world-back\"","7fca23bd3893968b536d098a00ffb6ff3ea574c6759df9edb475245056cbf154"],
 withdraw:["\"world-withdraw\"","\"world-withdraw\"","eeefd9f4f3916742a1dd47316fd50bf17af602b73b279fd4624598932fc0fa37"],
 climate:[".SHINY_GOLDEN?.includes(",".SHINY_GOLDEN?.includes(","7f687b1fb6cb29ada514caac4adafa1994230a5a28d6d43ef3431200234643db"],
 demand:["function(){const a=()=>t.CONFIG.WORLD_TRADE,",".SHINY_WAIT/1.2/","0f9a9aae6c6d254fca9aef1eb42badcb224a67950c56614b88d485ee4f171408"],
 ask:[".roll>=Math.min(.95,",".roll>=Math.min(.95,","fbabbb063841ece508043a271aa1ac4846ef86f5562e4eea452e13412f85555f"],
 growthSave:["function Ot(h){const he=_t=>{try{return ","function Ct(){return l=Pe(),ze(),l}","faeaad712f45d86fe8ca8148a9e56888b2aab2dddecc525dfde9e2bcca2e81ef"],
 growthSaveGetters:[".Game={get S(){return l},get savedAt()","reset:Ct,sandbox:Ie,","65de0e863ab71fc328f2eb6eb829d49117745ca421fbd74c8470dbf3db7e216c"],
 growthRoster:["Bo=h=>{const he=typeof h==\"string\"&&h[1]===\":\"","function pi(h,{home:","c188cdde0976a9c7d52aaebd8f766732c957dc8980e3d45890cf21d4a9315dec"],
 growthFactory:["uid:\"c:\"","const Xt=()=>$(),Rt=N=>n().get(N)","ef03d2423ef9b902d8a83c8b3c54fca918089d1644bac9ed8d17d4a222e56acd"],
 growthTower:["uid:\"t:\"","function W(xt,aa){const Da=new Set(xt.log","bf67e2fa19616177de57b609cdc11d5c9bcbe71d1da3f37fbed22f619b72aca5"],
 growthAdventure:["function bn(d){const S=G(),We=S.tower?null:",".Adventure={ensure:U,questStarts:it,","10fd87f511f9357c8df3d22b316aeddb03df28fad5bf3c3494983cc47c55e53d"],
 growthRefresh:["function De(){a(\"#money\").textContent=ot()?","function Ue(ua){Rs.scrollTo","34316899c691e4e94323e85f372a4c4d0770ad512e878971b8a281cda9708f57"],
 growthUI:["function fe(ie,lt,ea=!1){const Ht=i.getMon(ie)","const Ur=r(\".dc-buddy\",_n)","48a7a9197127cc8a88c0dc4ad8da36881468dbb620e7cf4c20455341ba9dc427"],
 tasteConfig:["TASTES:{MAX:",",CANDY_RUN:{MORE:","31ac1ea693b34e77551db79c595b66b322317b7191adaf116c7302836f0b1458"],
 tasteRules:["=t.CONFIG.TASTES",".SaveWire=function(){","b423602c15561329400f5584fee6f966d3ea932d4d81538560b9ae3a893e637a"],
 tasteNative:["const Es=()=>!!t.STORY.regionUnlocked(\"unova\",","const Jn=132,Vn=a.PENSION","45d9cebcbf31257790460a1bb469f5e315b80ede821a0a2f94675e637d6316ea"],
 tasteRoll:["xi=(h,he,pt=0)=>Fi(","function Vi(){const h=ws()","f2ab4f4ce2ee37d239cc26dc0af74acd6bcc2aa7932c7037511ca630ee83d212"],
 tasteTowerConfig:["TOWER:{","TASTES:{MAX:","8b0202c878b1645fb20dcfb78c08d1b00dcc2f671bf606c0219f93a63f097624"],
 evoConfig:["FLIP_EVOLUTIONS:",",WEATHER:{SLOT_MS:","7798288369acc8dc688be755de42ed11a902718931f8e617deb6a6f8d7ede535"],
 evoCatalog:[".EVOLUTIONS={","},Rs.MOVES=","ae8aa4fbc72c8afca0b80697b00a0ce22639b447f6463d26f9891caa9ad9e32a"],
 evoTime:[".DAYTIME=function(){","}}}(),Rs.WEATHER=function(){","0314218e399b2b0bff88590db52d243801d1ce2f5676b0737af237ca97cf606b"],
 evoRules:["const Oo=h=>{if(qn)return h();","function Ia(h,he){const pt={levels:0,evolve:null}","8ca5523e3ca2946660df70ccae79673f5574fd601bb41f87f4449cb48f71966d"],
 evoDex:["Xa=h=>{const he=new Set(a.ONLINE_TRADE?.QUEST||[])","function Ua(h){if(ps!==va()","c03b4b3dbdd4ea09768e9d42d08ed9ff300093e8225deb2820609e2dac2c7a54"],
 evoReached:["$i=h=>(h=t.FORMS?.baseOf(h)","function ki(h){for(h=t.FORMS?.baseOf(h)","2fe3698f052ee80a38ac8203f97368a636435036663000a10260c146783171d0"],
 evoShop:["xe=h=>a.EXP_CANDIES[h.id]","function ga(h){const he=t.STORY","43b7329087279a0224ecea8f97aa724ec5f3d8a425be280f936a03f82ccb669b"],
 candyLimits:["MAX_LEVEL:100,LEVEL_CAP_MARGIN:","TIME_WEIGHTS:","06e9b3a17a09263f155173273d86d7b8068ffef8aa13c0183111ce6de07d32ac"],
 candyXPConfig:["XP_GROWTH_FROM:","DUP_XP_MARGIN:","747d767cb85ec25c632a2b667df1b85ead0861cee7892ecf158909c67081e3e5"],
 candyItems:["EXP_CANDIES:{","SHOP_QTY:","c6ad79636c431ecf511e144aeda9f4edd792c4e888a64eab5e2c5459b5d6ec41"],
 candyRank:["RANK_XP:","MILESTONES:","437555a1e7c6f95a1ffeec7e20cae7270ca68da30b34bc8b706a063865e953fb"],
 candyCurve:["Math.floor(.8*Math.pow(","a.OFFLINE_MAX_LEVELS:1/0","1dc5852dee8f28b4b574ae4db1e2f03ad8bdc071ebc15ceeeca17db1fbbdc73c"],
 candyNative:["a.EXP_CANDY_MULT??1","===\"rare-candy\"){","bcaf51450510e5f4717bab7bde8afc1cf5e6dd9a3e03082f414fd7e0790bd298"],
 candyRegion:["levelCap(a)","gymTeam(a","5572bb33391e8647ea00b27417fa0eb9bc35a37b4f09e9f3126d056a42f2bb0d"]
};
// Each profile authorizes only the listed abilities. A future bundle inherits a profile
// only if every relevant source section is byte-identical, independently of unrelated code.
const currentNeeds={egg:['special','forms','pension','root','family','roster','breeder','local','nurse'],padding:['paddingChapter','paddingScreen'],
 trade:['clock','market','climate','match','ask'],timing:['clock','market','climate','demand','match','create','tradeConfig'],
 withdraw:['clock','market','climate','match','ask','tradeConfig','settle','withdraw'],growth:["candyLimits","candyXPConfig","candyItems","candyRank","candyCurve","candyNative","candyRegion","growthSave","growthSaveGetters","growthRoster","growthFactory","growthTower","growthAdventure","growthRefresh","growthUI"],nature:["growthRoster","growthFactory","growthTower","growthAdventure","growthSave","growthSaveGetters","tasteConfig","tasteRules","tasteNative","tasteRoll","tasteTowerConfig","growthUI"],evolution:["growthRoster","evoConfig","evoCatalog","evoTime","evoRules","evoDex","evoReached","evoShop","forms","candyRegion"],candy:["candyLimits","candyXPConfig","candyItems","candyRank","candyCurve","candyNative","candyRegion"]};
const olderPins={
 paddingChapter:['','','35b2e4081bbc1a4c5a1668340815604f2dfd8c3c50637855c72e5c3c96379654'],
 paddingScreen:['goChapter(s){','goLeague(s,oe){','91cd0deb88cd969e0da5c2ba9e68b284236399fbf4e63016275c1ba0a513ff3b'],
 growthSave:["function Le(m){const xe=Xt=>{try{return ","function sa(){return p=De(),Oe(),p}","0257471a2d302bc000458a961caab5f0cc69ef4fad0587244d664ff65bfd4403"],
 growthSaveGetters:[".Game={get S(){return p},get savedAt()","reset:sa,sandbox:Re,","cb41244500ea23b0ff0a99a4acf4005db64b50552a4292cefcce34057394d10c"],
 growthRoster:["ur=m=>String(m).startsWith(\"t:\")","function br(m,{home:","b5789663fb341b0f2fcdf244361638932364c0251633c062e8c4da8f21f9a22b"],
 growthFactory:["uid:\"c:\"","const ya=()=>C(),At=T=>r().get(T)","3b0176fa2eb4517b64ba0575bd962d84db3bc064760ab68218805a9bcda2e2fb"],
 growthTower:["uid:\"t:\"","function Y($t,na){const xa=new Set($t.log","63f80f8d39151005f55645ada4e953e4ded46e9e282ab87d4a691b1abd62ecba"],
 growthAdventure:["function Cs(c){const w=z(),Ve=w.tower?null:",".Adventure={ensure:Rt,questStarts:fe,","11855a5af025f577a1c4a349b12b228fb6194909dffab3492ded9ee3857c0a8e"],
 growthRefresh:["function De(){a(\"#money\").textContent=tt()?","function ze(Ct){Ce!==Ct","a4dd1c4f12782e7eeee38008a9b3b8b5b34c483fe6760085a4bdea2bfd9c3fcd"],
 growthUI:["function co(he,qe,Ht=!1){const Et=i.getMon(he)","const fa=o(\".dc-buddy\",Eo)","2d6b536cfbf08c6a1a84de6ff75ce5b86948c09dbe19277e589ef6d302975ac0"],
 tasteConfig:["TASTES:{MAX:",",CANDY_RUN:{MORE:","31ac1ea693b34e77551db79c595b66b322317b7191adaf116c7302836f0b1458"],
 tasteRules:["=t.CONFIG.TASTES",".SaveWire=function(){","555fbe5ebed294572dca2356dc1095397ccf9b60ee11238862e3ca8cee756949"],
 tasteNative:["const Dn=()=>!!t.STORY.regionUnlocked(\"unova\",","const n=132,O=a.PENSION","4179c4938c8b51ed056ea8ef87c2f7cc9bb22d3050e3e15e76807aa511f32c78"],
 tasteRoll:["lo=(m,xe,ft=0)=>Io(","function Vn(){const m=ie()","144d66226c4041e0de12ef5c5361c1c879ec32ee63c5039a1ab4c3e1c33c2682"],
 tasteTowerConfig:["TOWER:{","TASTES:{MAX:","8b0202c878b1645fb20dcfb78c08d1b00dcc2f671bf606c0219f93a63f097624"],
 evoConfig:["FLIP_EVOLUTIONS:",",WEATHER:{SLOT_MS:","7798288369acc8dc688be755de42ed11a902718931f8e617deb6a6f8d7ede535"],
 evoCatalog:[".EVOLUTIONS={","},t.MOVES=","ae8aa4fbc72c8afca0b80697b00a0ce22639b447f6463d26f9891caa9ad9e32a"],
 evoTime:[".DAYTIME=function(){","}}}(),t.WEATHER=function(){","78e275404f16fa0052fc1168a339e483440f211bc49de6daf6cce7d23efa4279"],
 evoRules:["const Uo=m=>{if(Mo)return m();","function ue(m,xe){const ft={levels:0,evolve:null}","fc8309671f217619e76cbbf5309e57b33b0f02b642532d8a237da3353636d0fd"],
 evoDex:["Ra=m=>{const xe=new Set(a.ONLINE_TRADE?.QUEST||[])","function Kt(m){if(ps!==Ma()","0bd0407de550093d0b4117880b7ca2f5039c4656a7164013fa22b1ba9e5c36f5"],
 evoReached:["Ci=m=>(m=t.FORMS?.baseOf(m)","function Ai(m){for(m=t.FORMS?.baseOf(m)","b7b3e0c6b9326a032ba818cc517960a5e925cac5f7b2b993530241c241af4c3c"],
 evoShop:["kt=m=>a.EXP_CANDIES[m.id]","function Vt(m){const xe=t.STORY","7ae7f6e84239885a66e36a44b1970f016691c4297a346507d1d04c9100545197"],
 candyLimits:["MAX_LEVEL:100,LEVEL_CAP_MARGIN:","TIME_WEIGHTS:","06e9b3a17a09263f155173273d86d7b8068ffef8aa13c0183111ce6de07d32ac"],
 candyXPConfig:["XP_GROWTH_FROM:","DUP_XP_MARGIN:","747d767cb85ec25c632a2b667df1b85ead0861cee7892ecf158909c67081e3e5"],
 candyItems:["EXP_CANDIES:{","SHOP_QTY:","c6ad79636c431ecf511e144aeda9f4edd792c4e888a64eab5e2c5459b5d6ec41"],
 candyRank:["RANK_XP:","MILESTONES:","437555a1e7c6f95a1ffeec7e20cae7270ca68da30b34bc8b706a063865e953fb"],
 candyCurve:["Math.floor(.8*Math.pow(","a.OFFLINE_MAX_LEVELS:1/0","2156ede2dd9970ed3b145b763309f44f8f04f5b1add568c8d586de43fe6ce422"],
 candyNative:["a.EXP_CANDY_MULT??1","===\"rare-candy\"){","1fdb3785128cf21247a5274a3c0499c152b27e971f12a85c0e2beac593fdc9ac"],
 candyRegion:["levelCap(a)","gymTeam(a","e27c3248c06aa02283140d8d053c0e1a81aade906c42c317f9389f112061eec0"],
 forms:["t.FORMS=function(){","t.CONFIG={","3081bfdb02aee52ef3b1823d5567474589c13ce253617926b57c4f06042cf0e5"]
};
const olderNeeds={padding:['paddingChapter','paddingScreen'],growth:["candyLimits","candyXPConfig","candyItems","candyRank","candyCurve","candyNative","candyRegion","growthSave","growthSaveGetters","growthRoster","growthFactory","growthTower","growthAdventure","growthRefresh","growthUI"],nature:["growthRoster","growthFactory","growthTower","growthAdventure","growthSave","growthSaveGetters","tasteConfig","tasteRules","tasteNative","tasteRoll","tasteTowerConfig","growthUI"],evolution:["growthRoster","evoConfig","evoCatalog","evoTime","evoRules","evoDex","evoReached","evoShop","forms","candyRegion"]};
const nextBuild='60316f0bbb';
const nextPins={...currentPins,
 special:[...currentPins.special.slice(0,2),'713a65dda7161ed034c5ce7223e942807d491510339a057bff5041d40c336668'],
 forms:[...currentPins.forms.slice(0,2),'8e3d87b82f01639f54322b3805d7c004272e097658f7a7e4f0616ab5f28ed841'],
 pension:[...currentPins.pension.slice(0,2),'b4771e60877611d67457a1525e0757d3d22c555d9a1500b28be6aa9066ca94eb'],
 root:["function Qa(h){let me=Ss.get(h);","const Is=h=>ca(h)?0:","ff70158107e02c20b0848dd5e8c3088f2904f05e395522828e4f365027e2969e"],
 family:[...currentPins.family.slice(0,2),'ef848bf54e7f30ec49596e288f43842bcec667b48b7142a5a1234105d7af1aa0'],
 roster:[...currentPins.roster.slice(0,2),'760f67b3b700f195e9266f7ae19ea2f797c9e78e89dea27b4ab7e2949b6befc9'],
 breeder:[...currentPins.breeder.slice(0,2),'d9393705839b1cd21ecfc9dc2e59b87dbab875601a3f3bd45ff36e19b1e634dd'],
 local:[...currentPins.local.slice(0,2),'6a9e60f87975e40f017f20f44f143b5caf5a09b718971322100647306fe69d66'],
 nurse:[...currentPins.nurse.slice(0,2),'3b2ad6b4e3f82b7286742984553410f0348fd591e6fb8fa965d9366aefd458af'],
 paddingChapter:[...currentPins.paddingChapter.slice(0,2),'5f0b7b16fe161ac33596552bf010b8ad70490876ba7bcbb5971cd325ff90a8c4'],
 paddingScreen:[...currentPins.paddingScreen.slice(0,2),'7b528f1b8ce91e20f9dd4faa59ea92955a0d993df4a2e2ea19f26273e64daf88'],
 clock:[...currentPins.clock.slice(0,2),'428a1fd4cccf7c55b31fbf5cbef3b81505d4629fdec8e32738918bab3576d175'],
 tradeConfig:[...currentPins.tradeConfig.slice(0,2),'f9b4ef90777d5c3a25bf42b1d6c309638fb154a24df39fbddc4ebded91c2931a'],
 market:[...currentPins.market.slice(0,2),'c5dbb8ac93af988f054fa52a75fbf866752aba451d24bc34999331b81b4e435e'],
 match:[...currentPins.match.slice(0,2),'423ac6ed05fa97e30962195a7d46ea996da7492ba526fe7c6878bcbbd640be21'],
 create:[...currentPins.create.slice(0,2),'f15f5e07aa0fd4b513c8098e7f3679706a3b39212386070ab57ccdbaa4ecbea3'],
 settle:[...currentPins.settle.slice(0,2),'8353d5d9ca1cd6ec8268023f4e1c86460d522c642600809a01a54d3eaa058c78'],
 withdraw:[...currentPins.withdraw.slice(0,2),'f482b45dbf038548f725f17021c39369e3af97ff715d59a36e3afe16813fcf36'],
 climate:[...currentPins.climate.slice(0,2),'b035e9e358b883788c5cb86f88547b03e9646576cae66b4f5383a309baa90209'],
 demand:[...currentPins.demand.slice(0,2),'5e03f11a4af23dbaef53306bfd4b09c7622d2c601914421192039a94c3706f31'],
 ask:[...currentPins.ask.slice(0,2),'ef3b149e799608f3a3e6df2fe3510682b8970e9e4bfbef3e2d7d78cb5b5614eb'],
 candyLimits:[...currentPins.candyLimits.slice(0,2),'06e9b3a17a09263f155173273d86d7b8068ffef8aa13c0183111ce6de07d32ac'],
 candyXPConfig:[...currentPins.candyXPConfig.slice(0,2),'747d767cb85ec25c632a2b667df1b85ead0861cee7892ecf158909c67081e3e5'],
 candyItems:[...currentPins.candyItems.slice(0,2),'c6ad79636c431ecf511e144aeda9f4edd792c4e888a64eab5e2c5459b5d6ec41'],
 candyRank:[...currentPins.candyRank.slice(0,2),'437555a1e7c6f95a1ffeec7e20cae7270ca68da30b34bc8b706a063865e953fb'],
 candyCurve:[...currentPins.candyCurve.slice(0,2),'e876ef2bb0fb8470a2c043e24cebde49c676a3c6160ed019da4bb314951b8220'],
 candyNative:[...currentPins.candyNative.slice(0,2),'dcd5042aa1dcc2e2486bed7df40b37ff97368fc6e5421636a8e641beedac70c8'],
 candyRegion:[...currentPins.candyRegion.slice(0,2),'5572bb33391e8647ea00b27417fa0eb9bc35a37b4f09e9f3126d056a42f2bb0d'],
 growthSave:["function Pt(h){const me=jt=>{try{return ","function Ct(){return l=Pe(),ze(),l}","ad77075f7409fc23c0b09b5e04778be2415e0a03c1f4981c9e75292a8ce80225"],
 growthSaveGetters:[".Game={get S(){return l},get savedAt()","reset:Ct,sandbox:Ie,","f15393b970b585cbfd79ef6b31945bb92bd612c60057fbb4863b4d606390ede0"],
 growthRoster:["Bo=h=>{const me=typeof h==\"string\"&&h[1]===\":\"","function pi(h,{home:","069413b2892eceac7d3fcac59cf18a44d623d3a3511babc5e542e6336ce5cfc4"],
 growthFactory:["uid:\"c:\"","const Xt=()=>$(),Et=N=>n().get(N)","c0349b4439d8d3eb6ff970ef81a229428b7d884876d6a048cf0e0f6c09508bf7"],
 growthTower:["uid:\"t:\"","function W(xt,aa){const Da=new Set(xt.log","e23efb7e3c35c4ff62801e2104684c67d4ff702d57143b9b045281c22d101d08"],
 growthAdventure:["function bn(d){const S=G(),We=S.tower?null:",".Adventure={ensure:U,questStarts:lt,","77c3b5cb88f7a91425fcfd9e7120388255a8ac41b177e772ee9f6c06b121e9dc"],
 growthRefresh:["function Le(){a(\"#money\").textContent=nt()?","function Ue(ua){Rs.scrollTo","f28652e675eda1eac508b2e0004e3e6715106bba3395a6b627c8d8d918349a6e"],
 growthUI:["function fe(ie,it,ea=!1){const Ht=i.getMon(ie)","const Hr=r(\".dc-buddy\",_n)","9cd35f07c87ccfcaf6b67dfc27edd5771b76ab731dfc24f461efa57861674354"],
 tasteConfig:["TASTES:{MAX:",",CANDY_RUN:{MORE:","31ac1ea693b34e77551db79c595b66b322317b7191adaf116c7302836f0b1458"],
 tasteRules:["=t.CONFIG.TASTES",".SaveWire=function(){","cdc17fb3b1f79fc6474f0a691142c8b9bd9fe828a37cbc06bd66529a387e35c7"],
 tasteNative:["const Es=()=>!!t.STORY.regionUnlocked(\"unova\",","const Zn=132,Jn=a.PENSION","2157e6088f49fc455ed5e9a4c38fc3a17c3996a786f3d878d0a610cfe4b1ccc2"],
 tasteRoll:["hi=(h,me,pt=0)=>Di(","function Wi(){const h=vs()","66186f28e9186c2614c2760e42c6bd6fe993c4f0b93fbc716e36e4c0af91234e"],
 tasteTowerConfig:["TOWER:{","TASTES:{MAX:","8b0202c878b1645fb20dcfb78c08d1b00dcc2f671bf606c0219f93a63f097624"],
 evoConfig:["FLIP_EVOLUTIONS:",",WEATHER:{SLOT_MS:","7798288369acc8dc688be755de42ed11a902718931f8e617deb6a6f8d7ede535"],
 evoCatalog:[".EVOLUTIONS={","},Rs.MOVES=","ae8aa4fbc72c8afca0b80697b00a0ce22639b447f6463d26f9891caa9ad9e32a"],
 evoTime:[".DAYTIME=function(){","}}}(),Rs.WEATHER=function(){","778374d0578f31f61fa719a7981d2ffb3bbe582bd6e3f48c4912ef320c87bec3"],
 evoRules:["const Oo=h=>{if(qn)return h();","function Ia(h,me){const pt={levels:0,evolve:null}","31e1ef634cd04b6a6440755024936a95fd67e1d4bb0aa3832166e95c4771f9ab"],
 evoDex:["Xa=h=>{const me=new Set(a.ONLINE_TRADE?.QUEST||[])","function Ua(h){if(ps!==va()","95c30d9d33a692d2bc15f41a779e14d4ae584a0440699514d88464c567cd3cc9"],
 evoReached:["Si=h=>(h=t.FORMS?.baseOf(h)","function bi(h){for(h=t.FORMS?.baseOf(h)","3e40a02f38c639fa714df8a7b60f907c4310bdcda9288d11a5f4b884b57656cc"],
 evoShop:["xe=h=>a.EXP_CANDIES[h.id]","function ga(h){const me=t.STORY","43b7329087279a0224ecea8f97aa724ec5f3d8a425be280f936a03f82ccb669b"]
};
// 443 仅在逐项核实现有 48 个原生规则片段一致后登记，保留真实弹窗、结算与执行保护。
const latestBuild='443c0fff1a';
const latestPins={
 special:["Es.SPECIALS=function(){","Es.KALOS={","c5c95037df4008131d65a76ef364370c69c0175781afc07cfb9f316161d77152"],
 forms:["Es.FORMS=function(){","Es.CONFIG={","527caf473e25b7f25c05534b1e10d40a1ada95e8d79e767808e2861932f614b2"],
 pension:["PENSION:{",",BERRY_BADGES:","b4771e60877611d67457a1525e0757d3d22c555d9a1500b28be6aa9066ca94eb"],
 root:["function Qa(h){let me=Ss.get(h);","const Is=h=>ca(h)?0:","ff70158107e02c20b0848dd5e8c3088f2904f05e395522828e4f365027e2969e"],
 family:["Object.values(a.PENSION.LAYS||{})","+a.DUP_XP_MARGIN)","a2d194ed2950deb0983a53d5bb492c58cf4e93b829eded0512adfdfc1f71b701"],
 roster:["{kanto2:\"johto\"}","?.KALOS_PREVIEW)||","1d31faa270186921761c05cf48f7faf599a8933b0fb3f6cef48423bac7bc082c"],
 breeder:["=a.PENSION,","=a.ONLINE_TRADE;","8d86024d9f840e185c482031d8c23a703a7b24e8b1caa06e1d10af46922bf914"],
 local:["get eggServer(){",",async eggOpen(","d239890e2070197a234cd55dd83e217f06ff6286454f5b696525ba46afc175c3"],
 nurse:[".pension().mons.every(","NURSE_EGGS:","0864010baafe79175d532845254281121c1359e01119b413cdb7629d7ce454bd"],
 paddingChapter:["","","3f4e5884352ff4794c2898b7b2c3e6c516de9af5a0904d45e5916dd1b217e22f"],
 paddingScreen:["goChapter(s){","goLeague(s,oe){","cf7931128277b82a96f01f061de656f72f64cad153a1eb891cd5652cece137af"],
 clock:["Es.Clock=function(){","Es.DayFile=","0411451bca4bc9a3ff353f4aed17df86951396905c29e6c06bb602c1879670ab"],
 tradeConfig:["WORLD_TRADE:{",",MARKET:{","f9b4ef90777d5c3a25bf42b1d6c309638fb154a24df39fbddc4ebded91c2931a"],
 market:["Es.WorldTrade={","Es.MarketFx=function(){","957677706e1a85e31d90392b24898589554f93770a5b9b00c12473bad3b13ee6"],
 match:["?.ON&&t.WorldTrade||null,",".worldOuts:[]","6c08afcbe4616782e56def54b9b4992271316d87266aef92943ce18d2e46d2e8"],
 create:[".SHINY_TICK_FIRST",".roll>=Math.min(.95,","20361f8574f0c7c01cf30fa369f48990171fbf5f27b068bcc05fbbf51cb2a094"],
 settle:[".roll>=Math.min(.95,","\"world-back\"","a25a785bed480579732514a3bcca6cb472734e538d774326299e9e1956e51af5"],
 withdraw:["\"world-withdraw\"","\"world-withdraw\"","16a85e9ebd745c15fd9f4a03f4cfe1fec85c5ceb39816c49be3e4960b53c5915"],
 climate:[".SHINY_GOLDEN?.includes(",".SHINY_GOLDEN?.includes(","6931f5928de369f68b44077a241e0d7e99ae6dd90d6008175eb58f07cebac02d"],
 demand:["function(){const a=()=>t.CONFIG.WORLD_TRADE,",".SHINY_WAIT/1.2/","eced1a15983d0471de6e62a403e9d1c41bd30245b25169981a1bdcefd2393430"],
 ask:[".roll>=Math.min(.95,",".roll>=Math.min(.95,","fbabbb063841ece508043a271aa1ac4846ef86f5562e4eea452e13412f85555f"],
 growthSave:["function Ot(h){const me=jt=>{try{return ","function Tt(){return l=Pe(),_e(),l}","051e510235da506679b3c3f7121a8a1144c2e1a6964ed81a0b2e540eea458558"],
 growthSaveGetters:[".Game={get S(){return l},get savedAt()","reset:Tt,sandbox:Ie,","00dbeb73c98576a46a360eff5d93326a50c5bd34a26ed8e6d9485786c496e21a"],
 growthRoster:["Bo=h=>{const me=typeof h==\"string\"&&h[1]===\":\"","function pi(h,{home:","c87a6232efade0e5ec5b2f2be9bec4d222209a5f78acea906b882ef2c9fdbd21"],
 growthFactory:["uid:\"c:\"","const Xt=()=>R(),Rt=N=>n().get(N)","a1a074d69f7cdd017a1e34baaddaf7b485703a3cc7e49df156994673143634b9"],
 growthTower:["uid:\"t:\"","function W(xt,aa){const Da=new Set(xt.log","9d799c24d3647e9e140ddee4ac0ea97b24a8cba0bc2d627a5a4a2c7ad4f9ea1b"],
 growthAdventure:["function bn(d){const S=G(),We=S.tower?null:",".Adventure={ensure:U,questStarts:ct,","6262eb8359aa8054c75b0f95ce47e49e3ccea7ba5b4bf24cf8e030827a528854"],
 growthRefresh:["function Le(){a(\"#money\").textContent=ot()?","function Ue(ua){Es.scrollTo","b43ce8b88c943f8117f4bd6d2a3018066e684c742f7c63d4a5b7080198e79712"],
 growthUI:["function fe(ie,lt,ta=!1){const Ht=i.getMon(ie)","const Ur=r(\".dc-buddy\",_n)","6426b7f37e09f787fea6791fb6e5578231b240bb829d10cbc3088485ee931039"],
 tasteConfig:["TASTES:{MAX:",",CANDY_RUN:{MORE:","31ac1ea693b34e77551db79c595b66b322317b7191adaf116c7302836f0b1458"],
 tasteRules:["=t.CONFIG.TASTES",".SaveWire=function(){","ba1ce06cb55dfbe9685b3764418cd61bee80c708f52247f81adcc67f6527997f"],
 tasteNative:["const Rs=()=>!!t.STORY.regionUnlocked(\"unova\",","const Jn=132,Kn=a.PENSION","b67a7d304b55897d730a8818fbf74249ec86f3552b57ef684421f0ba4813f55e"],
 tasteRoll:["xi=(h,me,pt=0)=>Fi(","function Ki(){const h=xs()","fe9488e090df516ae45a15d13a7b87e54d9c1d046fa2c1ec8f9041f3cb991d35"],
 tasteTowerConfig:["TOWER:{","TASTES:{MAX:","8b0202c878b1645fb20dcfb78c08d1b00dcc2f671bf606c0219f93a63f097624"],
 evoConfig:["FLIP_EVOLUTIONS:",",WEATHER:{SLOT_MS:","7798288369acc8dc688be755de42ed11a902718931f8e617deb6a6f8d7ede535"],
 evoCatalog:[".EVOLUTIONS={","},Es.MOVES=","ae8aa4fbc72c8afca0b80697b00a0ce22639b447f6463d26f9891caa9ad9e32a"],
 evoTime:[".DAYTIME=function(){","}}}(),Es.WEATHER=function(){","e760ae9906c016342ec2a703cffccafa4fc3342b95b49f4e7f50e227cb7e2aaa"],
 evoRules:["const Oo=h=>{if(qn)return h();","function Ia(h,me){const pt={levels:0,evolve:null}","43f0eac9b78bcddcd9096cb8264c22653af209364415d1367ec329d7f428ade4"],
 evoDex:["Xa=h=>{const me=new Set(a.ONLINE_TRADE?.QUEST||[])","function Ua(h){if(ps!==va()","95c30d9d33a692d2bc15f41a779e14d4ae584a0440699514d88464c567cd3cc9"],
 evoReached:["$i=h=>(h=t.FORMS?.baseOf(h)","function ki(h){for(h=t.FORMS?.baseOf(h)","ad9813934b6fa377bb239d14f4480a3309568c5b3c5d676e01e5d734824c53d7"],
 evoShop:["xe=h=>a.EXP_CANDIES[h.id]","function ga(h){const me=t.STORY","43b7329087279a0224ecea8f97aa724ec5f3d8a425be280f936a03f82ccb669b"],
 candyLimits:["MAX_LEVEL:100,LEVEL_CAP_MARGIN:","TIME_WEIGHTS:","06e9b3a17a09263f155173273d86d7b8068ffef8aa13c0183111ce6de07d32ac"],
 candyXPConfig:["XP_GROWTH_FROM:","DUP_XP_MARGIN:","747d767cb85ec25c632a2b667df1b85ead0861cee7892ecf158909c67081e3e5"],
 candyItems:["EXP_CANDIES:{","SHOP_QTY:","c6ad79636c431ecf511e144aeda9f4edd792c4e888a64eab5e2c5459b5d6ec41"],
 candyRank:["RANK_XP:","MILESTONES:","437555a1e7c6f95a1ffeec7e20cae7270ca68da30b34bc8b706a063865e953fb"],
 candyCurve:["Math.floor(.8*Math.pow(","a.OFFLINE_MAX_LEVELS:1/0","c2a3ada6ba3e944d89bab1033c7b4281dedde62a4415c6ffdeffe311aecfece6"],
 candyNative:["a.EXP_CANDY_MULT??1","===\"rare-candy\"){","3c7ff28290675292f3d0669addc793408c746ca77daa7b976dc9d93f6c65f604"],
 candyRegion:["levelCap(a)","gymTeam(a","5572bb33391e8647ea00b27417fa0eb9bc35a37b4f09e9f3126d056a42f2bb0d"]
};
const updatePins={
 special:["Os.SPECIALS=function(){","Os.KALOS={","1b26b5485433cbfa20915977202e8e356d98c88f5f3955c7db955cad3d1546fe"],
 forms:["Os.FORMS=function(){","Os.CONFIG={","ec4f12a6b5c3b2585423acb7f33fb31f97c0712f4391555ded4bf16d5480e659"],
 pension:["PENSION:{",",BERRY_BADGES:","b4771e60877611d67457a1525e0757d3d22c555d9a1500b28be6aa9066ca94eb"],
 root:["function ha(u){let oe=Pa.get(u);","const ds=u=>Gt(u)?0:","fc69bbb3a9eb3151927eb22a3d4d4ed8be8fcc8d4d098231dad2dc285caf8309"],
 family:["Object.values(a.PENSION.LAYS||{})","+a.DUP_XP_MARGIN)","53586e901c69ce84e2d3fff62fd8f241211defc21a406a4dd4c2bec644ede1c1"],
 roster:["{kanto2:\"johto\"}","?.KALOS_PREVIEW)||","475918d9f1499c75792c40916d8c72b929156e488d3c9972cfac928212b9a459"],
 breeder:["=a.PENSION,","=a.ONLINE_TRADE;","22df06caa04f514e3dc60c38fd8a1b3e96210cc5303e4f0c146f2372e5820656"],
 local:["get eggServer(){",",async eggOpen(","fbc2985a1f65261aada11e4112ea8e9b09e541d552930b84f58381364e3d90d8"],
 nurse:[".pension().mons.every(","NURSE_EGGS:","a35f677bec3693c9c2a92e79ac3dbb745ef4f79d937a683fe14d84d2e7f92eab"],
 paddingChapter:["","","c3e56065c7a22bc81dd80ef1154d33a71cd3d8c288a41e7e29fd37f35b57a438"],
 paddingScreen:["goChapter(n){","goLeague(n,se){","570ed5689153afea37a50c75302455f0ca3a7e2d57afee90bc7c3061c241701d"],
 clock:["Os.Clock=function(){","Os.DayFile=","dd42967809c5d11ae6e82fcddcead72fc6599c10f79dc0c66b56a9171922a334"],
 tradeConfig:["WORLD_TRADE:{",",MARKET:{","f9b4ef90777d5c3a25bf42b1d6c309638fb154a24df39fbddc4ebded91c2931a"],
 market:["Os.WorldTrade={","Os.MarketFx=function(){","ad424cdd7cd5f7989066679ad4cbbd64483e38aeb963386e6a8d5f19458c9ebe"],
 match:["?.ON&&t.WorldTrade||null,",".worldOuts:[]","8f5945b59373bc70bf21ddae439354b27838069c3c477c5261e48a786941320b"],
 create:[".SHINY_TICK_FIRST",".roll>=Math.min(.95,","8a8799c149f9dab465dd43427083d16a38de5026d01e4e494fd7a0dd37a552ff"],
 settle:[".roll>=Math.min(.95,","\"world-back\"","7c26b28bfa02d74ae78864ba26cc32bd061a2998136b6dcf1b3f0bd895e0278a"],
 withdraw:["\"world-withdraw\"","\"world-withdraw\"","f5abb420ebad21ed6ffa9b2dcef91165128344a26d0fc7514cf233dc6e07bc80"],
 climate:[".SHINY_GOLDEN?.includes(",".SHINY_GOLDEN?.includes(","4dda0498b7065ed9dd0ba58cdbef1342bcf8825e59470130e99093d8253633ee"],
 demand:["function(){const a=()=>t.CONFIG.WORLD_TRADE,",".SHINY_WAIT/1.2/","4c1ab18ed5f087181b2bd21f9de6e9e02a48dc07f8b6a8fcec40d131a7002b2d"],
 ask:[".roll>=Math.min(.95,",".roll>=Math.min(.95,","48a357362e8d030258a3e2d6eb08dd1f30f2eaa99aa7cecabc9c5b680b49cbe7"],
 growthSave:["function At(u){const oe=Rt=>{try{return ","function Dt(){return i=Ae(),Le(),i}","9f0872b91fd5ff49308db69cb53df35005f4750d4478fbf0c6819b2d5ef41edf"],
 growthSaveGetters:[".Game={get S(){return i},get savedAt()","reset:Dt,sandbox:Ce,","a815cc67e17ab7b74abcd1912f59b6a8e6b85fb64264dac6596646b4c9ecb871"],
 growthRoster:["Wo=u=>{const oe=typeof u==\"string\"&&u[1]===\":\"","function ii(u,{home:","96e7d4afe0609b52ede65a54b3657005c1584e93028a76dc4d50b3d94ac12b84"],
 growthFactory:["uid:\"c:\"","const Ht=()=>N(),Pt=q=>s().get(q)","9de13ddc9645b2aec24e3b1639c00122e4be1d3fb4ec77aa506a530372b210f6"],
 growthTower:["uid:\"t:\"","function X($t,ia){const Aa=new Set($t.log","aac356410ad2d0c2ee1df83cc7067d19a7194388a5d13c563b3270b4473d2008"],
 growthAdventure:["function yn(d){const S=z(),Ke=S.tower?null:",".Adventure={ensure:B,questStarts:lt,","08efe451af5e6b66ff1ee998a148b818fe566f4e265a5b988613b07fc2ac8ea0"],
 growthRefresh:["function i(){a(\"#money\").textContent=ge()?","function Q(Te){Os.scrollTo","3a50ee956929d72f280a583bd8efcbb17a6757762975b2e7692b7e181ca9f9c9"],
 growthUI:["function va(le,dt,ra=!1){const Vt=r.getMon(le)","const si=o(\".dc-buddy\",Xn)","b76652cfccaa9f5b9065eefe85acdc8e30a9c9b443cbf067f5ee18d10b8f798a"],
 tasteConfig:["TASTES:{MAX:",",CANDY_RUN:{MORE:","31ac1ea693b34e77551db79c595b66b322317b7191adaf116c7302836f0b1458"],
 tasteRules:["=t.CONFIG.TASTES",".SaveWire=function(){","3308e768c3e02005e8568b81a50af52c977f8e555568f94206d2e512038f5e72"],
 tasteNative:["const Ns=()=>!!t.STORY.regionUnlocked(\"unova\",","const gs=132,tn=a.PENSION","815fbdb1dc219d6d51fc7bcae9cdbf826edc192eccffea6823fece08c69306db"],
 tasteRoll:["zi=(u,oe,Ze=0)=>Si(","function ki(){const u=Sn()","dfbb512cfa19efb1f882b77e36cc4bffcc69319a4966c3a2deadb97ccdd14129"],
 tasteTowerConfig:["TOWER:{","TASTES:{MAX:","8b0202c878b1645fb20dcfb78c08d1b00dcc2f671bf606c0219f93a63f097624"],
 evoConfig:["FLIP_EVOLUTIONS:",",WEATHER:{SLOT_MS:","7798288369acc8dc688be755de42ed11a902718931f8e617deb6a6f8d7ede535"],
 evoCatalog:[".EVOLUTIONS={","},Os.MOVES=","ae8aa4fbc72c8afca0b80697b00a0ce22639b447f6463d26f9891caa9ad9e32a"],
 evoTime:[".DAYTIME=function(){","}}}(),Os.WEATHER=function(){","ee9853e60cedcc210ee11040580751b44c47951f21f237996764a5940e86bb26"],
 evoRules:["const _o=u=>{if(Lo)return u();","function fa(u,oe){const Ze={levels:0,evolve:null}","8387a21ac6e2efbf2a5495e80dead1f74f774d8737be0bfb3d17871e444b1c08"],
 evoDex:["Va=u=>{const oe=new Set(a.ONLINE_TRADE?.QUEST||[])","function Ks(u){if(fs!==ba()","cf81e7f7c48274c45d7a11959138f85111bf2099f0153b47b7f5d7b09e515195"],
 evoReached:["Hr=u=>(u=t.FORMS?.baseOf(u)","function ur(u){for(u=t.FORMS?.baseOf(u)","855c11e9494b9c2631f1b6e5f8156adc8a625c5a6c42ab91ffda7a4fe87c8e7d"],
 evoShop:["ie=u=>a.EXP_CANDIES[u.id]","function gt(u){const oe=t.STORY","e62229630f26cd83648ae0ae7bce2abdde1ab2ee8a494f7e9bd038ca042b6e98"],
 candyLimits:["MAX_LEVEL:100,LEVEL_CAP_MARGIN:","TIME_WEIGHTS:","06e9b3a17a09263f155173273d86d7b8068ffef8aa13c0183111ce6de07d32ac"],
 candyXPConfig:["XP_GROWTH_FROM:","DUP_XP_MARGIN:","747d767cb85ec25c632a2b667df1b85ead0861cee7892ecf158909c67081e3e5"],
 candyItems:["EXP_CANDIES:{","SHOP_QTY:","c6ad79636c431ecf511e144aeda9f4edd792c4e888a64eab5e2c5459b5d6ec41"],
 candyRank:["RANK_XP:","MILESTONES:","437555a1e7c6f95a1ffeec7e20cae7270ca68da30b34bc8b706a063865e953fb"],
 candyCurve:["Math.floor(.8*Math.pow(","a.OFFLINE_MAX_LEVELS:1/0","9e77f70967c858f97f4e8eed9f10ab9420f37b84e0e2f0065d84a96d3f6d1220"],
 candyNative:["a.EXP_CANDY_MULT??1","===\"rare-candy\"){","e0383a50170df1375ff6d79bb20531dbe314d3ba77466811b0388deae0f9b9a9"],
 candyRegion:["levelCap(a)","gymTeam(a","f24bcf045a5e72ccd66025478f3754118a3eeea006382b09653037006ac87198"]
};
const pins353={
 special:["As.SPECIALS=function(){","As.KALOS={","eaee3320a8b29bf10648350dc86da17ff9be9b5d19d828ac294de62ad0823f1c"],
 forms:["As.FORMS=function(){","As.CONFIG={","a5e813bf6310e2929588b452b5b6ae3c7f69aa5e0bc1ac98919ac013e2119965"],
 pension:["PENSION:{",",BERRY_BADGES:","b4771e60877611d67457a1525e0757d3d22c555d9a1500b28be6aa9066ca94eb"],
 root:["function ga(d){let K=Pa.get(d);","const us=d=>Ut(d)?0:","f75b8b1570f011e28ee9aa883a541935884c64e13497fd85f99ae0432ff8ce69"],
 family:["Object.values(a.PENSION.LAYS||{})","+a.DUP_XP_MARGIN)","e6c1358656278824ffae7426b437b4c137348e1910b7dc33ea61196a93dedb40"],
 roster:["{kanto2:\"johto\"}","?.KALOS_PREVIEW)||","e823ac56514661d2b9c5d5f60a697a91771366c8ea1da569b6b2caca6cc0ff58"],
 breeder:["=a.PENSION,","=a.ONLINE_TRADE;","2d90b555ab52a4099db7db7985b81c1d6edf0d37f8b847e0b0886392511950b8"],
 local:["get eggServer(){",",async eggOpen(","779896174bb0b672402472fbfdc92277d72b553ec4704cfec99fe8de35c9037c"],
 nurse:[".pension().mons.every(","NURSE_EGGS:","7d6314f029ed7c47e2a0a112b4f9d2dcd30875d4f6b5604c9d5d9fff68c6734f"],
 paddingChapter:["","","f684c65b44d8d3c00f6d0becc5d38945ecc680349bd78a44b3c90d82aff4a706"],
 paddingScreen:["goChapter(n){","goLeague(n,ne){","570ed5689153afea37a50c75302455f0ca3a7e2d57afee90bc7c3061c241701d"],
 clock:["As.Clock=function(){","As.DayFile=","752fbc8463dd025756888d77d5b8779044008dfc03a2e4477d74fcc2d947959d"],
 tradeConfig:["WORLD_TRADE:{",",MARKET:{","f9b4ef90777d5c3a25bf42b1d6c309638fb154a24df39fbddc4ebded91c2931a"],
 market:["As.WorldTrade={","As.MarketFx=function(){","f225018344db1afbd81db0061f4ea5b41473d92abafbea531e26bbc6ca4b03c9"],
 match:["?.ON&&t.WorldTrade||null,",".worldOuts:[]","9566c31b4eeaa40b60fd32cb73ecb6943dcda57cf325e26a787e4b91099528a3"],
 create:[".SHINY_TICK_FIRST",".roll>=Math.min(.95,","dbe1a5731ac59fdbc2a693655540a4843b85ab96817abff00e3ab7879437f952"],
 settle:[".roll>=Math.min(.95,","\"world-back\"","06f4e861d22612c1c1d7a5f871d13216c1e4b0522869b940aa0bf9b6a42744cf"],
 withdraw:["\"world-withdraw\"","\"world-withdraw\"","c7476d6ad0bb0aae8fe5e70a53b83b14a8347f912fd7618ece357858c60f0dd2"],
 climate:[".SHINY_GOLDEN?.includes(",".SHINY_GOLDEN?.includes(","6e516c1ae3b88116e927ff968238deb574a8c914d201c27e6247bec61e0dd063"],
 demand:["function(){const a=()=>t.CONFIG.WORLD_TRADE,",".SHINY_WAIT/1.2/","dda0f465f98fc0ae6052e241abdc1671c948a86d42fd978c2cce511fe9318661"],
 ask:[".roll>=Math.min(.95,",".roll>=Math.min(.95,","98a79cbd7f88133f40860ed88ad8bba2eb224565d6fdc42a87b477bf7871c30f"],
 growthSave:["function Tt(d){const K=gt=>{try{return ","function Nt(){return i=Ae(),De(),i}","78526f2d734820984a8dc42feaf8107b7e462c317698d3a3cdd791a144360f2f"],
 growthSaveGetters:[".Game={get S(){return i},get savedAt()","reset:Nt,sandbox:Le,","77683c0ab7b976523b94dbd44484d2420671c79e52e1b92d892e45f4de86e16c"],
 growthRoster:["Yo=d=>{const K=typeof d==\"string\"&&d[1]===\":\"","function jr(d,{home:","73ba6cfd60e9488bcbdb4a049982cf22d83a88f9bad484d939fd861b2b052ab9"],
 growthFactory:["uid:\"c:\"","const Ht=()=>N(),Ot=q=>s().get(q)","16869c79a6c317f7a656712a4b66ae17fcb566408e3dc143814fce5288e7c0c7"],
 growthTower:["uid:\"t:\"","function U(St,ra){const Ca=new Set(St.log","f51670ae07fbbc1012d090f938b60442798e5d9cc0ab9e325eafedd779305451"],
 growthAdventure:["function mn(u){const S=z(),Je=S.tower?null:",".Adventure={ensure:j,questStarts:lt,","fefc5581f84a81747612f8a6bd43d74b2047f4be9ddc63fdff8b2521b1de079d"],
 growthRefresh:["function i(){a(\"#money\").textContent=ge()?","function Q(Ce){As.scrollTo","64d981cd237bf3dc74c33218da4603299ee0a6ffb61030de9ee82103ae7f8064"],
 growthUI:["function Ma(oe,ct,oa=!1){const Vt=r.getMon(oe)","const Nr=o(\".dc-buddy\",Vn)","c1fbd1bcafa8f70dcbc72c0cbf49d02d167ffe187dc9884ef57645f34893d695"],
 tasteConfig:["TASTES:{MAX:",",CANDY_RUN:{MORE:","31ac1ea693b34e77551db79c595b66b322317b7191adaf116c7302836f0b1458"],
 tasteRules:["=t.CONFIG.TASTES",".SaveWire=function(){","a41fbbbb4c85e82dd7dc7b79930c81f545ab78d361b5f3f06765ae9c2e783218"],
 tasteNative:["const Ks=()=>!!t.STORY.regionUnlocked(\"unova\",","const ks=132,Ns=a.PENSION","4ff414d9b15b5ef9bd0d45b55f082af8c575e3c11706d9669f5090ed090ec167"],
 tasteRoll:["qi=(d,K,Fe=0)=>Wr(","function wi(){const d=kn()","b80f8d0576837c5c01f90166179d677be47704fe68746c02ec72e0ec5ed88bf1"],
 tasteTowerConfig:["TOWER:{","TASTES:{MAX:","8b0202c878b1645fb20dcfb78c08d1b00dcc2f671bf606c0219f93a63f097624"],
 evoConfig:["FLIP_EVOLUTIONS:",",WEATHER:{SLOT_MS:","7798288369acc8dc688be755de42ed11a902718931f8e617deb6a6f8d7ede535"],
 evoCatalog:[".EVOLUTIONS={","},As.MOVES=","ae8aa4fbc72c8afca0b80697b00a0ce22639b447f6463d26f9891caa9ad9e32a"],
 evoTime:[".DAYTIME=function(){","}}}(),As.WEATHER=function(){","9fb32454a638714084464f53efb1d85b73208fdc44b7e79bff833d12523f0dfc"],
 evoRules:["const Io=d=>{if(No)return d();","function pa(d,K){const Fe={levels:0,evolve:null}","d1dd7ceabd6cade69171fd794993bb16be5cab592c60636d229ee0a97b3f750d"],
 evoDex:["Va=d=>{const K=new Set(a.ONLINE_TRADE?.QUEST||[])","function Rs(d){if(fs!==va()","614fefd69dc869bb96a4d461627ddaa7dfec23026aad562c703fed5f14f46063"],
 evoReached:["ar=d=>(d=t.FORMS?.baseOf(d)","function tr(d){for(d=t.FORMS?.baseOf(d)","46a181f38a753114955a91f5808692306f4610952e60156a54597014c854bee8"],
 evoShop:["p=d=>a.EXP_CANDIES[d.id]","function $t(d){const K=t.STORY","0047ff4808fa8d676651431e44862aadbf596e5709da61d45f47e93a075727c7"],
 candyLimits:["MAX_LEVEL:100,LEVEL_CAP_MARGIN:","TIME_WEIGHTS:","06e9b3a17a09263f155173273d86d7b8068ffef8aa13c0183111ce6de07d32ac"],
 candyXPConfig:["XP_GROWTH_FROM:","DUP_XP_MARGIN:","747d767cb85ec25c632a2b667df1b85ead0861cee7892ecf158909c67081e3e5"],
 candyItems:["EXP_CANDIES:{","SHOP_QTY:","c6ad79636c431ecf511e144aeda9f4edd792c4e888a64eab5e2c5459b5d6ec41"],
 candyRank:["RANK_XP:","MILESTONES:","437555a1e7c6f95a1ffeec7e20cae7270ca68da30b34bc8b706a063865e953fb"],
 candyCurve:["Math.floor(.8*Math.pow(","a.OFFLINE_MAX_LEVELS:1/0","6dfafbdf8824c3631488f105b54bdc2d9d3f6b2ac2e5029b9c021ce25b4d283b"],
 candyNative:["a.EXP_CANDY_MULT??1","===\"rare-candy\"){","74b35f492c15a18ae9d4beddfafc56a2544fc60d19e9b9dee77cda13cf49612c"],
 candyRegion:["levelCap(a)","gymTeam(a","0764c87baa438f94b0281208a92634253ee74ba526caab78836e8a830dccca0c"]
};
const extraProfiles={'a8d6877e98':{pins:pins353,needs:currentNeeds},'a01ad7ce1a':{pins:updatePins,needs:currentNeeds},'9cd34683c1':{pins:olderPins,needs:olderNeeds},[currentBuild]:{pins:currentPins,needs:currentNeeds},[nextBuild]:{pins:nextPins,needs:currentNeeds},[latestBuild]:{pins:latestPins,needs:currentNeeds}};
const spans={"special":["t.SPECIALS=function(){","t.KALOS={"],
"forms":["t.FORMS=function(){","t.CONFIG={"],
"pension":["PENSION:{",",BERRY_BADGES:"],
"family":["Object.values(a.PENSION.LAYS||{})","+a.DUP_XP_MARGIN)"],
"roster":["{kanto2:\"johto\"}","?.KALOS_PREVIEW)||"],
"breeder":["=a.PENSION,","=a.ONLINE_TRADE;"],
"local":["get eggServer(){",",async eggOpen("],
"clock":["t.Clock=function(){","t.DayFile="],
"tradeConfig":["WORLD_TRADE:{",",MARKET:{"],
"market":["t.WorldTrade={","t.MarketFx=function(){"],
"match":["?.ON&&t.WorldTrade||null,",".worldOuts:[]"],
"create":[".SHINY_TICK_FIRST",".roll>=Math.min(.95,"],
"settle":[".roll>=Math.min(.95,","\"world-back\""],
"withdraw":["\"world-withdraw\"","\"world-withdraw\""],
"climate":[".SHINY_GOLDEN?.includes(",".SHINY_GOLDEN?.includes("],
"demand":["function(){const a=()=>t.CONFIG.WORLD_TRADE,",".SHINY_WAIT/1.2/"],
"ask":[".roll>=Math.min(.95,",".roll>=Math.min(.95,"],
"nurse":[".pension().mons.every(","NURSE_EGGS:"],
"candyLimits":["MAX_LEVEL:100,LEVEL_CAP_MARGIN:","TIME_WEIGHTS:"],"candyXPConfig":["XP_GROWTH_FROM:","DUP_XP_MARGIN:"],"candyItems":["EXP_CANDIES:{","SHOP_QTY:"],"candyRank":["RANK_XP:","MILESTONES:"],"candyCurve":["Math.floor(.8*Math.pow(","a.OFFLINE_MAX_LEVELS:1/0"],"candyNative":["a.EXP_CANDY_MULT??1","===\"rare-candy\"){"],"candyRegion":["levelCap(a)","gymTeam(a"]};
// Wider than just exported signatures: includes the private layer/egg producer, hatch, family
// helpers, and actual matcher, native order projection, fee and cancellation logic. If the
// minifier renames variables, conservatively report unknown rather than guess equivalence.
const pins={"special":["6a9fbdb2a524363439d6a3dea3ec1e3dfc0025ac473f68fead0fc281b3d25100","921cae3485a110b02999ce76fcb103d655519b5f29f5ee8156b8908ac4fcda62"],
"forms":["22277c4f86b497042057f6e506b0ec4695251704bd6062363b27871f3392fa16","3081bfdb02aee52ef3b1823d5567474589c13ce253617926b57c4f06042cf0e5"],
"pension":["fa13c51b5d079a03d3f9eab6104f55ffaeed4bb3e0a24d459e92fef91d5750c8","b4771e60877611d67457a1525e0757d3d22c555d9a1500b28be6aa9066ca94eb"],
"family":["d3aae54d510d8001cbadd527da4ddb9f1b6f59711ca5d9a41f4247a696bef19e","c9a27d1bbc3adb38308b758f13f9d13d419b63a4526beb976202246ba4c13bb2"],
"roster":["8f3230e4f8840829eaf3503bb091e455731a4b1d8a42041e501be91f2da7fe9d","0c3edbc9be16e3a5b388f630570c6ef17d330cfca1efda0e93739440ed04fb0b"],
"breeder":["e359c98d4d836620b36992bf004c7b85253867166f8eb8e463f40e8a38ad7813","2f81a6ee611208cdbfba3b17f609974efd91fdb6203e273c1932c3dbeffb0215"],
"local":["63f1250874d214cae0c79289003179ba1dd226dc72b308565a533ee17b8e079a","f8b0ed46e490931b49ca820ce07f36109355ded4212faca31975a19d00124fed"],
"clock":["7c831d85172f2adfbecc3c93f47fa5f45041a77775981b3549a6f8780a4258f5","7ab79d743c82fe017c46c2173ee5c58e07c3ec1e9cbb43817691fe0f6c2adc76"],
"tradeConfig":["d45aa7e230cfe160e550694a3b7a790727b9618d341d09c5f728660967eef140","02e38b6efe94de8bb21e65984fb6587a81d3d65a586b15a2d5e7406c75c4a760"],
"market":["d916b8ce2ca514069986af5333ecb42d847e57dac4faa74ce9193ff8ba426680","51c8bee8b808b37068dfceab84b79b3c6593b16ea1156070c730d44f4ae28345"],
"match":["0530df99f9ced09026333e6a7367c6c4e073d9fcfce956db72fccc90bae7ce0e","ddb6076b48aa2e4959effae400aa55e4660862748da3d18ff14a3ace65dc343a"],
"create":["5c9229e33af30aede619b747b439fcac51c90210951d3375f92430b5f5fe697a","986b6ee8c4750048915011214455e30565d6bc7eb53815508451c5558ee3efde"],
"settle":["c07e4e3700c8e29d25d62bd17b742df1dc3efb183d176575c18e9395b9992133","1228fb7422d36bd5fa1a5860b5197233b449a5d37476745c1c96d6dc681daf5a"],
"withdraw":["73d50fa04182f00ea72fca3a78f4301ad90e9a8f29be8019c1d5d4d2e2003076","cd306ad76cbb7ca1c144cff0d472813af9dbcbb6e704ada983eb3a6596477b4e"],
"climate":["b27909efe15599978877b3e6c2686e30895af83e1d8527dd42d2effcb4a85621","17afc6390f6e2891764621bf4c3115ea69bb4701ce4b9794770e6031bdf5fadb"],
"demand":["6dc3c1febbb31fe2b35cb8bf7f5f5496fec00ee02b740b77975f40cc10ec1eed","a60e59e072c31241c2b0a0f92408c916e1cd3b6e5ecebe2915789e14bcf0f962"],
"ask":["a9059b05125e260c4eef4a58db68c36e12aeec9233f09163481b9d8d35c6881e","1fd12cc32ca03a86d85e7a96b9ae4c744661fca11c73c05aa0876349761ba7e8"],
"nurse":["d41e397ec7087d1e1712709e83983502558a8d809f4fec917140d5e53a09c7d3","609b00da46bbd50c85cef25c62a14c771beb524b1ae28d33c3b626318f7c78a4"],
"candyLimits":["06e9b3a17a09263f155173273d86d7b8068ffef8aa13c0183111ce6de07d32ac","06e9b3a17a09263f155173273d86d7b8068ffef8aa13c0183111ce6de07d32ac"],"candyXPConfig":["747d767cb85ec25c632a2b667df1b85ead0861cee7892ecf158909c67081e3e5","747d767cb85ec25c632a2b667df1b85ead0861cee7892ecf158909c67081e3e5"],"candyItems":["c6ad79636c431ecf511e144aeda9f4edd792c4e888a64eab5e2c5459b5d6ec41","c6ad79636c431ecf511e144aeda9f4edd792c4e888a64eab5e2c5459b5d6ec41"],"candyRank":["7cdc97197cdef7c45c26106cff69060e54f87168b9b3c4bb6d3359feeabde06e","437555a1e7c6f95a1ffeec7e20cae7270ca68da30b34bc8b706a063865e953fb"],"candyCurve":["8cae509d996d4ccd3fbd77716421b20eb76e0d4910c7d8b8f71f330dde3ddaea","2156ede2dd9970ed3b145b763309f44f8f04f5b1add568c8d586de43fe6ce422"],"candyNative":["4e02de5889f4268525386748398eac0bb3e3f232f53bd28a1ca4f5d1fcf8bc4b","1fdb3785128cf21247a5274a3c0499c152b27e971f12a85c0e2beac593fdc9ac"],"candyRegion":["5b2a1f6bd801db762e3d6040d000d6623dfa62c674be094ce304319720fc4162","e27c3248c06aa02283140d8d053c0e1a81aade906c42c317f9389f112061eec0"]};
const needs={egg:['family','roster','breeder','pension','forms','special','nurse','local'],
 trade:['clock','market','climate','match','ask'],timing:['clock','market','climate','demand','match','create','tradeConfig'],
 withdraw:['clock','market','climate','match','ask','tradeConfig','settle','withdraw'],
 candy:["candyLimits","candyXPConfig","candyItems","candyRank","candyCurve","candyNative","candyRegion"]};
const hex=buf=>Array.from(new Uint8Array(buf),n=>n.toString(16).padStart(2,'0')).join('');
function section(source,key,markers=spans[key]){
 if(key==='paddingChapter'){
  const matches=[...source.matchAll(/setChapter:([\w$]+),simulate:[\w$]+,buildChapter:([\w$]+),/g)];
  if(matches.length!==1)return null;
  const [_,set,build]=matches[0],setAt=source.indexOf('function '+set+'(');
  if(setAt<0)return null;
  const start=source.indexOf('function '+build+'(',Math.max(0,setAt-6000)),resetAt=source.indexOf('function ',setAt+9),end=source.indexOf('function ',resetAt+9);
  if(start<0||start>=setAt||resetAt<=setAt||end<=resetAt||end-start>6000)return null;
  return source.slice(start,end);
 }
 const [first,last]=markers;let a=source.indexOf(first),b=source.indexOf(last);
 if(a<0||b<a||source.indexOf(first,a+1)>=0||source.indexOf(last,b+1)>=0)return null;
 if(key==='match'){const start=source.lastIndexOf('const{$:',a);if(start<0||a-start>1000)return null;a=start;}
 if(key==='create'){a=source.lastIndexOf('function ',a);b=source.indexOf('async function ',b);}
 if(key==='settle'){a=source.indexOf('async function ',a);b=source.indexOf('function ',b);}
 if(key==='withdraw'){a=source.lastIndexOf('async function ',a);b=source.indexOf('async function ',b);}
 if(key==='ask'){a=source.lastIndexOf('const ',a);b=source.indexOf('async function ',b);}
 if(key==='climate'){for(let i=0;i<3;i++)a=source.lastIndexOf('function ',a-1);b=source.indexOf('function ',b);}
 if(key==='demand'){b=source.indexOf('>>>0}',b);if(b<0)return null;b+=5;}
 if(key==='candyCurve'){a=source.lastIndexOf('const ',a);b=source.indexOf('function ',b);if(b<0)return null;b=source.indexOf('function ',b+9);}
 if(key==='candyNative'){for(let i=0;i<3;i++)a=source.lastIndexOf('function ',a-1);b=source.indexOf('function ',b);}
 if(key==='nurse'){const end=source.indexOf('});function ',a);if(end>=0&&end<b)b=end;}
 if(a<0||b<=a||b-a>128*1024)return null;
 return source.slice(a,b);
}
const MAX=12*1024*1024;
// v0.6.354 的战斗及捕获结算已变化，仅登记该构建，不让旧版局部签名继承新执行权限。
const reviewed354='a1d85fb417e219a91033558c1585adf8fa86c87c79a43aa329e50549142d033f';
const build354=reviewed354.slice(0,10);
const profileHas=(version,cap)=>version===build354&&Object.hasOwn(currentNeeds,cap)||refs.includes(version)&&Object.hasOwn(needs,cap)||Object.hasOwn(extraProfiles[version]?.needs||{},cap);
const exactProfile=version=>version===build354||refs.includes(version)||Object.hasOwn(extraProfiles,version);
// 仅共享从已核实原始字节得到的静态结论；运行对象、账户、失败状态及授权留在各自 bind。
const staticJobs=new Map(),rulesRevision='static-r4';
async function inspect(bytes,build,onPartial,strict=false,expectedSha=null,onDigest=null){
 if(!/^[a-f0-9]{10}$/.test(build)||!bytes?.byteLength||bytes.byteLength>MAX)return {};
 // 固定输入，避免计算摘要后调用者改变原 Uint8Array。
 const input=Uint8Array.from(new Uint8Array(bytes.buffer||bytes,bytes.byteOffset||0,bytes.byteLength));
 const hash=async x=>hex(await root.crypto.subtle.digest('SHA-256',x)),sha=await hash(input);
 if(!sha.startsWith(build)||expectedSha&&sha!==expectedSha){if(strict)throw Object.assign(Error('缓存摘要与当前构建不一致'),{code:'PCG_STALE_SOURCE'});return {};}
 if(onDigest)onDigest(sha);const key=rulesRevision+':'+sha;
 let job=staticJobs.get(key);
 const copy=p=>JSON.parse(JSON.stringify(p)),notify=(fn,value)=>{try{fn(copy(value));}catch{/* 诊断订阅不能影响规则核验。 */}};
 if(!job){
  // 不逐出进行中的工作，避免慢轮次反复排队。达到并发上限时不启动新的规则核验。
  if(staticJobs.size>=3){const old=[...staticJobs].find(([,x])=>x.done);if(old)staticJobs.delete(old[0]);else throw Object.assign(Error('本机规则核验队列繁忙'),{code:'PCG_VERIFY_BUSY'});}
  job={listeners:new Set(),partial:null,done:false};staticJobs.set(key,job);
  job.result=inspectSource(input,sha,hash,p=>{
   job.partial=Object.freeze({...p});for(const fn of job.listeners)notify(fn,p);
  }).then(p=>{job.done=true;return Object.freeze({...p});},err=>{staticJobs.delete(key);throw err;}).finally(()=>job.listeners.clear());
 }
 if(typeof onPartial==='function'){
  if(!job.done)job.listeners.add(onPartial);if(job.partial)notify(onPartial,job.partial);
 }
 const result=await job.result;
 // bind 会按当前游戏对象撤销本地项目，不得让撤销或外部修改跨 bind 传播。
 return copy(result);
}
async function inspectSource(bytes,sha,hash,onPartial){
 const source=new TextDecoder('utf-8',{fatal:true}).decode(bytes),enc=new TextEncoder();
 // 独立读取先于写入规则处理；探测器失败不撤销其他已经核实的能力。
 const probe=fn=>{try{return fn();}catch{return null;}};
 const early={};let baseProfiles={};
 const merged=()=>{const result={...baseProfiles,...early};if(baseProfiles.padding){result.padding=baseProfiles.padding;if(baseProfiles.paddingPath)result.paddingPath=baseProfiles.paddingPath;}if(result.trade)delete result.tradeRead;if(result.egg)result.eggRead=result.egg;return result;};
 const publishAll=()=>onPartial({...(!early.eggRead&&baseProfiles.egg?{egg:baseProfiles.egg,eggRead:baseProfiles.egg}:{}),...(!early.tradeRead&&baseProfiles.trade?{trade:baseProfiles.trade}:{}),...early});
 const legend=probe(()=>root.PCG_NATIVE_LEGEND_DEPART?.sourceProof(source,sha));if(legend)early.legendDepart=legend;const berry=probe(()=>root.PCG_BERRY_NATIVE?.sourceProof(source,sha));if(berry)early.berryRenew=berry;
 const owned=probe(()=>root.PCG_NATIVE_CAPABILITIES?.ownedProof(source));if(owned)early.ownedRoster=owned;
 const xp=probe(()=>root.PCG_NATIVE_CAPABILITIES?.xpProof(source));if(xp)early.xpRead=xp;
 const candy640=probe(()=>root.PCG_NATIVE_CAPABILITIES?.candy640Proof?.(source,sha));if(candy640&&owned&&xp){early.candy640=candy640;early.candy=sha.slice(0,10);early.candyUse=early.candy;early.growth=early.candy;}
 const nature640=probe(()=>root.PCG_NATIVE_CAPABILITIES?.nature640Proof?.(source,sha));if(nature640&&owned){early.nature640=nature640;early.nature='nature-640-local-v1';}
 const purchase640=probe(()=>root.PCG_NATIVE_EXECUTION_COMPAT?.purchase640Proof?.(source,sha));if(purchase640&&nature640&&owned){early.naturePurchaseLocal=purchase640;early.naturePurchase640=true;}
 const eggOutcome=probe(()=>root.PCG_NATIVE_PREDICTION_CONTRACT?.eggOutcome(source));if(eggOutcome)early.eggOutcome=eggOutcome;if(Object.keys(early).length)publishAll();
 const roadRng=probe(()=>root.PCG_NATIVE_PREDICTION_CONTRACT?.roadRng?.(source,true));if(roadRng)early.roadRngRead=roadRng;
 early.roadRate=probe(()=>root.PCG_NATIVE_PREDICTION_CONTRACT?.roadRateSource?.(source))||false;
 const stageContract=root.PCG_NATIVE_PREDICTION_CONTRACT?.stageSource;if(stageContract)early.roadStage=probe(()=>stageContract(source,true))||false;
 const nativeHabitat=root.PCG_NATIVE_PREDICTION_CONTRACT?.habitatSource;if(Object.keys(early).length)publishAll();
 const readEgg=probe(()=>root.PCG_NATIVE_PREDICTION_CONTRACT?.egg?.(source));if(eggOutcome&&readEgg){early.eggRead=readEgg;publishAll();}
 const trade=root.PCG_NATIVE_TRADE_CONTRACT,padding=root.PCG_NATIVE_PADDING_CONTRACT;
 const nativePadding=probe(()=>padding?.scoped?.(source));if(nativePadding){early.padding='native-padding-entry-v1';early.paddingPath=nativePadding;publishAll();}
 const readTrade=probe(()=>trade?.forecast?.(source));if(readTrade){early.tradeRead=readTrade;publishAll();}
 // 每条故障支线只重试自身一次，已发表的其它能力不受影响；迟到结果不能补授权限。
 async function attempt(run){
  let open=true,timer=null;
  const publish=(k,v)=>{if(open&&(v||v===false)){early[k]=v;publishAll();}};
  const job=Promise.resolve().then(()=>run(publish)).then(value=>({ok:true,value}),()=>({ok:false}));
  try{return await (typeof root.setTimeout==='function'&&typeof root.clearTimeout==='function'
   ?Promise.race([job,new Promise(resolve=>{timer=root.setTimeout(()=>resolve({ok:false}),60000);})]):job);}
  finally{open=false;if(timer!==null)root.clearTimeout(timer);}
 }
 const boundedValue=async (run,retry=false)=>{let r=await attempt(run);if(!r.ok&&retry)r=await attempt(run);return r.ok?r.value:null;};
 const lane=async (run,retry=false)=>{let r=await attempt(run);if(!r.ok&&retry)await attempt(run);};
 const cosmeticJob=padding?.cosmeticProfile?boundedValue(()=>padding.cosmeticProfile(source),true):Promise.resolve(null);
 const lanes=Promise.all([lane(async put=>{
   if(!eggOutcome?.supportRate)return;
   const modernNursery=await root.PCG_NATIVE_NURSERY_GUEST?.compatibleSource?.(source,sha,hash);
   if(modernNursery){put('nurseryGuest',modernNursery.guest);if(modernNursery.read&&modernNursery.wish){put('nurserySupportRead',modernNursery.read);put('nurseryWishRuntime',modernNursery.wish);}if(modernNursery.collect)put('nurseryExecute','nursery-collect-640-v1');}
  },true),
  lane(async put=>{if(nativeHabitat)put('roadHabitat',await nativeHabitat(source,hash)||false);},true),
  lane(async put=>{if(!legend)put('legendDepart',await root.PCG_NATIVE_LEGEND_DEPART?.adaptiveProof?.(source,hash));}),
  lane(async put=>{
   if(!nativePadding)return;
   const projected=await padding?.quietProfile?.(source,nativePadding);
   const path=(projected||sha==='6dc1e3bcd9477f01dd188061a403e3ed79e237fbc571fe642c99ec2cfa0d425e'||sha==='b24eef46296f786b553799317c35bab96ca95d9cb3f69efde312d363ecf2bde9'||sha==='f69a4c4cb9f1f9c219c236d05f53e88977d3eb1d6f316399520e4f836f592e47'||sha==='5af94fde344872f0a30bde49125fdb702b36acd4be675f5190cf3ba27773d36e'||await cosmeticJob)&&padding?.quietProof?.(source,nativePadding);
   if(path)put('roadQuiet',Object.freeze({...path,extraPages:!!projected}));
  }),
  lane(async put=>put('paddingSpeed',nativePadding&&await padding?.speed?.(source,nativePadding,sha))),
  lane(async put=>put('evolutionSimpleRead',await root.PCG_NATIVE_EXECUTION_COMPAT?.evolutionModules?.(source,{
   onCandyGame:profileHas(sha.slice(0,10),'growth')?null:async(g,d,f)=>put('candyLocal',await root.PCG_NATIVE_EXECUTION_COMPAT?.candyLocal?.(source,g,d,f)),
   onBerryGame:berry?null:async(g,d,f)=>put('berryRenew',await root.PCG_BERRY_NATIVE?.adaptiveProof?.(source,g,d,f)),
   onNursery:v=>put('nurseryLocal',v),onNature:v=>put('natureLocal',v),onNaturePurchase:v=>put('naturePurchaseLocal',v)
  })))
 ]);
 // 独立静态标记与上述能力支线并行；此处只提前发表已有独立读取，不提前授予旧写合同。
 const actual={};for(const k of Object.keys(spans)){const part=probe(()=>section(source,k));actual[k]=part===null?null:await hash(enc.encode(part)).catch(()=>null);}
 const profiles=Object.fromEntries(Object.entries(needs).map(([cap,keys])=>[cap,refs.find((_,i)=>keys.every(k=>actual[k]===pins[k][i]))||null]));
 for(const [version,profile] of Object.entries(extraProfiles)){
  const checked={};
  for(const [cap,keys] of Object.entries(profile.needs)){
   if(profiles[cap])continue;let match=true;
   for(const k of keys){if(!Object.hasOwn(checked,k)){const markers=profile.pins[k],part=probe(()=>section(source,k,markers));
      checked[k]=part!==null&&await hash(enc.encode(part)).catch(()=>null)===markers[2];}
    if(!checked[k]){match=false;break;}}
   profiles[cap]=match?version:null;
  }
 }
 profiles.padding=nativePadding?'native-padding-entry-v1':null;if(nativePadding)profiles.paddingPath=nativePadding;
 const required=new Set([...Object.keys(needs),...Object.keys(currentNeeds),'tradeExecute','naturePurchase']);
 const inherit=profile=>{if(exactProfile(profile)){
  for(const cap of required)if((!profiles[cap]||cap==='padding'&&profiles.padding==='native-padding-entry-v1')&&profileHas(profile,cap))profiles[cap]=profile;
  profiles.tradeExecute||=profile;
  if(profileHas(profile,'nature'))profiles.naturePurchase||=profile;
  if(profileHas(profile,'egg'))profiles.nurseryExecute||=profile;
 }};
 const verifyPaddingPath=()=>{if(profiles.padding&&!profiles.paddingPath){const path=probe(()=>padding?.extract?.(source));if(path)profiles.paddingPath=path;else profiles.padding=null;}};
 if(sha===reviewed354)inherit(build354);verifyPaddingPath();baseProfiles=profiles;publishAll();
 const finishing=[
  (trade?.execution?boundedValue(()=>trade.execution(source,hash)):Promise.resolve(null)).then(execution=>{if(exactProfile(execution)){profiles.tradeExecute=execution;}}),
  profiles.timing||!trade?.timing?Promise.resolve():boundedValue(()=>trade.timing(source,hash)).then(timing=>{if(profileHas(timing,'timing')){profiles.timing=timing;}}),
  cosmeticJob.then(cosmetic=>{inherit(cosmetic);verifyPaddingPath();}),
  [...required].some(cap=>!profiles[cap])&&root.PCG_NATIVE_EXECUTION_COMPAT?.inspect?boundedValue(()=>root.PCG_NATIVE_EXECUTION_COMPAT.inspect(source,sha)).then(equivalent=>{inherit(equivalent);verifyPaddingPath();}):Promise.resolve()
 ];
 await Promise.all([lanes,...finishing]);
 const result=merged();onPartial(result);return result;
}
async function cachedBytes(env,url,mirror=false){
 // only-if-cached cannot fall back to network. With a controlling Service Worker it could
 // still be intercepted, so use only an explicit local Cache Storage hit in that situation.
 let r;
 if(env.caches?.match)try{r=await env.caches.match(url,{ignoreVary:true});}catch{/* Cache Storage unavailable */}
 if(!r&&!mirror&&!env.navigator?.serviceWorker?.controller&&env.fetch)
  try{r=await env.fetch(url,{mode:'same-origin',cache:'only-if-cached',redirect:'error',credentials:'same-origin'});}catch{return null;}
 return responseBytes(r,url);}
async function responseBytes(r,url){
 if(!r||r.status===504)return null;
 if(!r.ok||r.status!==200||r.url!==url||r.redirected||Number(r.headers?.get?.('content-length'))>MAX)throw Error('游戏脚本响应不匹配');
 const reader=r.body?.getReader();if(!reader)throw Error('游戏脚本缺少正文');const chunks=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;
   if(!value?.byteLength||(size+=value.byteLength)>MAX){await reader.cancel();throw Error('游戏脚本长度异常');}chunks.push(value);}}
 finally{reader.releaseLock();}
 if(size===0)throw Error('游戏脚本缺少正文');const data=new Uint8Array(size);let offset=0;for(const chunk of chunks){data.set(chunk,offset);offset+=chunk.length;}return data;
}
// 仅匿名恢复当前脚本的公开字节。跨域只允许官方镜像访问主站，且另须完整 SHA。
async function publicBytes(env,url,refresh,cross=false){
 if(typeof env.fetch!=='function'||typeof env.AbortController!=='function'||!env.setTimeout||!env.clearTimeout||env.navigator?.onLine===false)return null;
 const abort=new env.AbortController();let timer=null;
 try{const timeout=new Promise(resolve=>{timer=env.setTimeout(()=>{abort.abort();resolve(null);},30000);});
  const load=(async()=>{const r=await env.fetch(url,{mode:cross?'cors':'same-origin',cache:refresh?'reload':'default',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',signal:abort.signal});return r?.ok?responseBytes(r,url):null;})();
  return await Promise.race([load,timeout]);}
 catch(error){if(/响应不匹配|缺少正文|长度异常|摘要与当前构建不一致/.test(String(error?.message)))throw error;return null;}
 finally{if(timer!==null)env.clearTimeout(timer);}}
function bind(url,ns){
 let parsed;try{parsed=new URL(url);}catch{return ()=>null;}
 const build=/^\/bundle\/app\.([a-f0-9]{10})\.js$/.exec(parsed.pathname)?.[1];
 // 官方 boot 首次加载失败时以 ?r=BUILD 重试；只接纳实际 boot 的十位标识，不传任意查询参数。
 const bootRetry=/^\?r=[a-f0-9]{10}$/.test(parsed.search)&&parsed.search==='?r='+root.BUILD;
 const page=root.location?.origin,mirror=parsed.origin!==page;if(!build||!origins.includes(page)||!origins.includes(parsed.origin)||mirror&&parsed.origin!==origins[0]||parsed.search&&!bootRetry||parsed.username||parsed.password||parsed.hash||parsed.href!==url)return ()=>null;
 const tag=root.document?.currentScript,expectedSha=root.PCG_NATIVE_CAPABILITIES?.reviewedBundleSha?.(build,tag?.src===url?tag:null);if(mirror&&(!expectedSha||!/^[a-f0-9]{64}$/.test(expectedSha)||!expectedSha.startsWith(build))){const snapshot=()=>({build,phase:'mirror-proof',source:null,capabilities:[]});return Object.freeze(Object.assign(()=>null,{reason:()=>'镜像缺少此原包的完整摘要，请在游戏官网打开',snapshot,recheck:snapshot}));}
 let mirrorReady=!mirror,verifiedSha=null;
 let profiles=null,localRoad=null,started=false,finished=false,disposed=false,epoch=0,problem=null;const requested=new Set(),verifiedAt=new Map();const seen=new Map(),changed=new Set(),missing=new Set();
 const supported=cap=>['legendDepart','berryRenew','roadQuiet','paddingSpeed','evolutionSimpleRead','roadRngRead','eggOutcome','xpRead','candyUse','nurseryExecute','nurseryGuest','ownedRoster','eggRead','tradeExecute','naturePurchase'].includes(cap)||Object.hasOwn(needs,cap)||Object.values(extraProfiles).some(p=>Object.hasOwn(p.needs,cap));
 const reviewed=cap=>['legendDepart','berryRenew','roadQuiet','paddingSpeed','evolutionSimpleRead','roadRngRead','eggOutcome','nurseryGuest'].includes(cap)?false:cap==='xpRead'?profileHas(build,'growth'):cap==='nurseryExecute'?profileHas(build,'egg'):cap==='candyUse'?profileHas(build,'candy'):cap==='ownedRoster'?profileHas(build,'growth'):cap==='tradeExecute'?exactProfile(build):profileHas(build,cap==='eggRead'?'egg':cap==='naturePurchase'?'nature':cap);
 const roadProfile=key=>profiles&&Object.hasOwn(profiles,key)?profiles[key]:localRoad?.[key];
 const activeProfile=cap=>(cap==='roadRngRead'?roadProfile(cap):profiles?.[cap])||(['candy','growth'].includes(cap)&&profileHas(profiles?.candyLocal?.profile,cap)?profiles.candyLocal.profile:null)||(cap==='trade'?profiles?.tradeRead?.profile:cap==='nurseryExecute'?profiles?.nurseryLocal:cap==='nature'?profiles?.natureLocal:cap==='naturePurchase'?profiles?.naturePurchaseLocal:null);
 const disputed=new Set(),observations=root.PCG_NATIVE_CAPABILITIES?.marketObservations();
 const reason=cap=>disputed.has(cap)?'确定性撮合与游戏回读不符，相关动作已暂停':disposed?'页面已卸载，旧核验不能授权':changed.has(cap)?'游戏运行模块已变化，刷新后重新核实':missing.has(cap)?'等待原生功能初始化或接口核实':reviewed(cap)?null:activeProfile(cap)?null:problem||(finished?'本功能的游戏规则未通过核验，暂时停用':started?'正在本机核实此版本的游戏规则':'等待核实此版本的游戏规则');
 // 初次加载可能早于游戏缓存落盘。前三次自动复查，之后按需重查，所有能力共用一次读取。
 let retryAt=0,manualRetryAt=0,misses=0,retryTimer=null,waitKind=null,staleSource=false,sourceKind=null;
 function cancelRetry(){
  if(retryTimer!==null)root.clearTimeout(retryTimer);
  retryTimer=null;
 }
 function retry(kind,reason,round){
  waitKind=kind;problem=reason+(misses<3?'，稍后自动复查':'，稍后打开功能或手动复查');
   retryAt=Date.now()+[5000,30000,120000,300000][Math.min(misses++,3)];
   started=false;
   if(misses<=3&&root.setTimeout&&root.clearTimeout){
    retryTimer=root.setTimeout(()=>{
     retryTimer=null;
     if(!disposed&&round===epoch&&!started&&!finished)void verifyLocal();
    },retryAt-Date.now());
   }
 }
 async function verifyLocal(){
  cancelRetry();
  const round=++epoch;started=true;waitKind=null;problem=null;captureEpoch();
  if(!root.crypto?.subtle){profiles={};finished=true;problem='浏览器无法验证本机游戏规则';return;}
  const current=()=>!disposed&&round===epoch,drop=()=>{localRoad=null;if(profiles?.paddingSpeed?.functions)delete profiles.paddingSpeed;};
  const scan=async (bytes,kind)=>{try{const result=await inspect(bytes,build,p=>{if(current()){mirrorReady=true;profiles=p;}},true,expectedSha,sha=>{if(current()){verifiedSha=sha;sourceKind=kind;}});if(current()){mirrorReady=true;profiles=result;problem=null;sourceKind=kind;finished=true;}return true;}
   catch(error){if(!current())return true;if(error?.code==='PCG_STALE_SOURCE'){staleSource=true;problem=error.message;drop();return false;}
    if(error?.code==='PCG_VERIFY_BUSY')retry('busy','本机正在核验其他构建',round);else{profiles||={};problem='本机游戏规则核验失败，相关功能暂时停用';finished=true;}return true;}};
  let bytes,timer=null;try{const load=cachedBytes(root,url,mirror);bytes=await (root.setTimeout&&root.clearTimeout?Promise.race([load,new Promise(resolve=>{timer=root.setTimeout(()=>resolve(null),5000);})]):load);}catch{if(current()){problem='本机游戏缓存响应异常';staleSource=true;}}finally{if(timer!==null)root.clearTimeout(timer);}
  if(!current())return;
  if(bytes){drop();if(await scan(bytes,'cache')||!current())return;}
  // 空缓存可以保留独立核实的只读参考；坏缓存绝不能被解释为同版本，也不能永久堵住重查。
  if(!mirror&&!staleSource&&!problem){
   if(!localRoad)localRoad=root.PCG_NATIVE_PREDICTION_CONTRACT?.reviewedRoad?.(build)||null;
   if(root.PCG_NATIVE_PADDING_CONTRACT?.reviewedSpeedBuild?.(build)&&!profiles?.paddingSpeed){const speed=await root.PCG_NATIVE_PADDING_CONTRACT?.cachedSpeedFallback?.(ns,build);if(!current())return;if(speed)profiles={...profiles,paddingSpeed:speed};}
  }else drop();
  // 主站 CORS 不可读时可向镜像当前域请求同路径；两者都必须通过同一完整 SHA，绝不使用代理。
  try{bytes=await publicBytes(root,url,staleSource,mirror);if(!bytes&&current()&&mirror)bytes=await publicBytes(root,page+parsed.pathname+parsed.search,true);}catch(error){if(current()){problem=error.message;staleSource=true;drop();}bytes=null;}
  if(!current())return;if(bytes){drop();if(await scan(bytes,staleSource?'revalidated':'public')||!current())return;}
  retry('cache',problem||'等待本机缓存或公开游戏脚本恢复',round);
 }
 // 单轮核验跨异步读取期间冻结已初始化的接口身份；缺失接口可以首次初始化，已出现的不可偷偷换包。
 const epochRefs=new Map();
 function references(cap){
  const g=ns.Game,m=ns.WorldTrade,c=ns.CONFIG;
  return cap==='nurseryGuest'?[g,c?.PENSION,g?.toPension,g?.fromPension,g?.pensionTick,g?.feedDittoBerry,g?.usePensionBerry,g?.supportBlock,g?.supportHeld,g?.save,g?.writeSave,ns.FORMS,ns.FORMS?.single]:cap==='legendDepart'?(root.PCG_NATIVE_LEGEND_DEPART?.refs(ns)||[]):cap==='berryRenew'?(root.PCG_BERRY_NATIVE?.refs(ns)||[]):cap==='roadQuiet'?[...root.PCG_NATIVE_PADDING_CONTRACT.references(ns),Object.getOwnPropertyDescriptor(ns.App||{},'current')?.get]:cap==='paddingSpeed'?[ns.Perf,ns.Perf?.get,ns.Perf?.set,ns.Perf?.on,ns.Perf?.ANIM,ns.App,ns.App?.show,Object.getOwnPropertyDescriptor(ns.App||{},'current')?.get]:cap==='roadRngRead'?[g,c,g?.fixedRoll,g?.nextWild,g?.shinyRate,g?.shinyDone,Object.getOwnPropertyDescriptor(g||{},'S')?.get]:cap==='eggOutcome'?[g,g?.fixedRoll,g?.eggRate,g?.hatchEgg,ns.CONFIG,ns.CONFIG?.PENSION,ns.FORMS,ns.FORMS?.LIST,ns.FORMS?.hatchForm,ns.FORMS?.femaleHere,ns.SPECIALS,Object.getOwnPropertyDescriptor(g||{},'S')?.get]:cap==='xpRead'?[g,g?.xpForNext,g?.rankOf,g?.currentRegion,Object.getOwnPropertyDescriptor(g||{},'S')?.get,ns.STORY,ns.STORY?.regionOf,ns.STORY?.CHAPTERS,ns.STORY?.REGIONS,c,c?.UNDERGROUND,c?.REGION_XP,c?.PACE,Object.getOwnPropertyDescriptor(c||{},'CHAPTER_TIME_RATIO')?.get]:cap==='nurseryExecute'?[g,c?.PENSION,g?.getMon,g?.save,g?.toPension??false,g?.fromPension??false,g?.hatchEgg??false,g?.openEgg??false,g?.feedDittoBerry??false,g?.usePensionBerry??false,g?.pensionTick??false,ns.Cloud,ns.App]:cap==='ownedRoster'?[g,g?.getMon,g?.itemCount,Object.getOwnPropertyDescriptor(g||{},'S')?.get]:cap==='padding'?[ns.Adventure,ns.Adventure?.setChapter,ns.Adventure?.buildChapter,ns.Screens?.adventure,ns.Screens?.adventure?.goChapter,ns.Screens?.adventure?.restartChapter,g,g?.healTeam,g?.save,ns.STORY,ns.STORY?.CHAPTERS]:
    ['egg','eggRead'].includes(cap)?[g,c?.PENSION,ns.FORMS,ns.SPECIALS,ns.Cloud,g?.pensionTick,g?.hatchEgg,g?.eggRate,g?.fixedRoll,g?.canLay,g?.pensionLayers,g?.isDup,...(cap==='eggRead'?[g?.famHead??false,g?.regOf??false,ns.FORMS?.LIST??false,ns.FORMS?.hatchForm??false,ns.FORMS?.femaleHere??false,Object.getOwnPropertyDescriptor(g||{},'S')?.get??false]:[])]:
    cap==='growth'?[g,c?.EXP_CANDIES,c?.UNDERGROUND,ns.STORY,ns.App,ns.Screens?.adventure,ns.Screens?.bloc,ns.CandyRun,ns.Tower,g?.getMon,g?.bagOk,g?.useItem,g?.expCandyXp,g?.xpForNext,g?.capFor,g?.capped,g?.rankOf,g?.itemCount,g?.currentRegion,g?.save,g?.holdSave,g?.writeSave,g?.stampMoney,g?.moneyHeld,g?.coinsHeld,g?.itemsHeld,ns.App?.refresh,ns.App?.refreshHeader]:
    cap==='nature'?[g,c?.TASTES,ns.TASTES,ns.FORMS,ns.STORY,ns.App,g?.getMon,g?.bagOk,g?.tastesOpen,g?.itemCount,g?.fixedRoll,g?.feedTaste,g?.useMystery,ns.TASTES?.feed,ns.TASTES?.draw,ns.App?.show]:
    cap==='naturePurchase'?[g,c?.TOWER,c?.TOWER?.SHOP,ns.Tower,ns.Screens?.tower,ns.App,ns.STORY,ns.UI,g?.withWallet,g?.addItem,g?.keyHeld,g?.save,g?.regionDone,ns.Tower?.bpOut,ns.Tower?.top,ns.Tower?.catchUp,ns.Tower?.unlocked,ns.Tower?.weekKey,ns.Screens?.tower?.render,ns.STORY?.regionUnlocked,ns.App?.show,ns.App?.refresh,ns.UI?.fmt]:
    cap==='evolutionSimpleRead'?[g,g?.getMon,g?.rankOf,g?.levelEvolution,g?.itemEvolutions,g?.itemCount,g?.bagOk,g?.evoBlocked,g?.evoScan,g?.inSandbox,g?.reached,g?.fixedRoll,g?.DEX,ns.POKEDEX,ns.EVOLUTIONS,ns.FORMS,ns.FORMS?.LIST,ns.FORMS?.baseOf,ns.FORMS?.femaleHere,ns.FORMS?.vivillonHere,ns.DAYTIME,ns.DAYTIME?.matches,ns.STORY,ns.STORY?.REGIONS,c,c?.TIME_EVOLUTIONS,c?.FLIP_EVOLUTIONS,Object.getOwnPropertyDescriptor(g||{},'S')?.get]:
    cap==='evolution'?[g,c?.TIME_EVOLUTIONS,ns.EVOLUTIONS,ns.FORMS,ns.DAYTIME,ns.STORY,g?.getMon,g?.rankOf,g?.evoScan,g?.levelEvolution,g?.itemEvolutions,g?.itemCount,g?.bagOk,g?.shinyDexIds,g?.shinyGot,g?.evoBlocked,g?.reached,g?.capFor,g?.shopUnlocked,g?.shopPrice,ns.FORMS?.baseOf,ns.DAYTIME?.matches,g?.DEX??false,g?.inSandbox??false,ns.STORY?.REGIONS??false,ns.STORY?.regionUnlocked??false,ns.FORMS?.LIST??false,c?.SHOP??false,c?.FLIP_EVOLUTIONS??false,ns.TabLock??false,ns.Clock??false,Object.getOwnPropertyDescriptor(g||{},'S')?.get??false]:
    cap==='tradeExecute'?[g,m,c?.WORLD_TRADE,c?.ONLINE_TRADE,ns.Screens?.trade,ns.App,ns.App?.show,ns.Clock,ns.Clock?.steady??false,
      g?.getMon,g?.tradeFee,g?.tradeBlock,g?.tradePreview,g?.questTrade,g?.shinyTradeOk,g?.reached,g?.normalCaught??false,g?.tierIndex,g?.regOf,g?.groupOf,g?.onSideWild,g?.walletMoney,g?.takeOutMon,g?.putInMon,g?.save,m?.board,m?.caps,m?.tier,m?.speed,m?.mood]:
    cap==='candy'?[g,c?.EXP_CANDIES,c?.UNDERGROUND,ns.STORY,g?.getMon,g?.bagOk,g?.useItem,g?.expCandyXp,g?.xpForNext,g?.capFor,g?.capped,g?.rankOf,g?.itemCount,g?.currentRegion]:[m,c?.WORLD_TRADE,ns.Screens?.trade,ns.Clock,m?.speed,m?.mood,...(cap==='trade'?[m?.moodLevel??false,ns.Clock?.steady??false]:[]),...(cap==='timing'?[m?.delayMin,m?.shinyDemand,m?.moodLevel]:[]),...(cap==='withdraw'?[g,g?.walletMoney,g?.tierIndex]:[])];
 }
 function captureEpoch(){
  for(const cap of Object.keys(root.PCG_NATIVE_CAPABILITIES?.registry||{})){
   if(cap==='candyUse')continue;
   try{if(!epochRefs.has(cap)&&!seen.has(cap))epochRefs.set(cap,references(cap));}catch{/* 缺少完整引用时仍在运行调用时失败关闭。 */}
  }
 }
 function staleEpoch(cap){
  const before=epochRefs.get(cap);
  if(!before)return false;
  try{const now=references(cap);return before.some((v,i)=>v!=null&&v!==false&&now[i]!==v);}
  catch{return true;}
 }
 const resolve=(cap,current,observe=false)=>{
  if(disposed||ns!==current||!supported(cap))return null;
  if(!observe)requested.add(cap);if(!mirrorReady){if(!observe&&!finished&&!started&&Date.now()>=retryAt)void verifyLocal();return null;}if(disputed.has(cap)||changed.has(cap)||growthGate?.supports(cap)&&(staleSource&&!sourceKind||finished&&!!problem))return null;
  if(root.PCG_NATIVE_CAPABILITIES?.rollout?.[cap]===false)return null;
  if(staleEpoch(cap)){changed.add(cap);return null;}
  // 只有实际消费入口使用此组合判定；浏览和预算仍可单独使用。两种证据必须来自同一已审查语义。
  if(cap==='candyUse'){if(disputed.has('growth')||changed.has('growth')||root.PCG_NATIVE_CAPABILITIES?.rollout?.growth===false||staleEpoch('growth'))return null;const curve=resolve('candy',current,observe);if(!curve)return null;
   const pass=reviewed(cap)&&refs.includes(build)||resolve('growth',current,observe)===curve;
   if(pass&&!verifiedAt.has(cap))verifiedAt.set(cap,Date.now());return pass?curve:null;
  }
  const known=reviewed(cap);
  // 同一实际运行实例已经完成的独立静态证据不因重新载入存档而失效。
  if(!known&&!observe&&!finished&&!started&&Date.now()>=retryAt)void verifyLocal();
  if(!known&&!activeProfile(cap))return null;
  // Scope is the captured namespace and actual module instances, NOT the user's save or
  // calendar. A replaced native module/function invalidates authorization for this document.
  try{const g=ns.Game,m=ns.WorldTrade,c=ns.CONFIG;
   if(cap==='roadRngRead'){
    const live=references(cap);if(live.some(x=>x==null)){missing.add(cap);return null;}
    if(!root.PCG_NATIVE_PREDICTION_CONTRACT?.roadRngRuntime?.(ns,roadProfile('roadRngRead'))){
     if(seen.has(cap))changed.add(cap);else missing.add(cap);return null;
    }
   }
   if(['candy','candyUse','growth'].includes(cap)&&profiles?.candy640&&!root.PCG_NATIVE_CAPABILITIES?.candy640Runtime?.(ns,profiles.candy640,profiles.ownedRoster,profiles.xpRead)){missing.add(cap);return null;}
   if(['candy','growth'].includes(cap)&&!known&&!profiles?.[cap]&&!root.PCG_NATIVE_EXECUTION_COMPAT?.candyLocalRuntime(ns,profiles?.candyLocal)){if(seen.has(cap))changed.add(cap);else missing.add(cap);return null;}
   if(cap==='legendDepart'&&!root.PCG_NATIVE_LEGEND_DEPART?.runtime(ns,profiles?.legendDepart,verifiedSha)){missing.add(cap);return null;}
   if(cap==='berryRenew'&&!root.PCG_BERRY_NATIVE?.runtime(ns,profiles?.berryRenew)){missing.add(cap);return null;}
   if(cap==='roadQuiet'&&(!root.PCG_NATIVE_PADDING_CONTRACT?.quietRuntime(ns,profiles.roadQuiet)||profiles.roadQuiet?.stageChanged&&!roadStage())){missing.add(cap);return null;}
   if(cap==='paddingSpeed'&&!root.PCG_NATIVE_PADDING_CONTRACT?.speedRuntime(ns,profiles.paddingSpeed)){missing.add(cap);return null;}
   if(cap==='evolutionSimpleRead'&&!root.PCG_NATIVE_EXECUTION_COMPAT?.evolutionRuntime(ns,profiles.evolutionSimpleRead)){missing.add(cap);return null;}
   if(cap==='nurseryGuest'&&!root.PCG_NATIVE_NURSERY_GUEST?.runtime?.(ns,profiles.nurseryGuest)){missing.add(cap);return null;}
   if(cap==='nurseryExecute'&&profiles?.nurseryExecute==='nursery-collect-640-v1'&&(!root.PCG_NATIVE_PREDICTION_CONTRACT?.eggOutcomeRuntime(ns,profiles.eggOutcome)||!root.PCG_NATIVE_EXECUTION_COMPAT?.saveHooks(g)||g.inSandbox?.()!==false||!ns.SaveWire?.unpack||c.PENSION.SUPPORT!==2)){missing.add(cap);return null;}
   if(cap==='nurseryExecute'&&!known&&!profiles.nurseryExecute&&!root.PCG_NATIVE_EXECUTION_COMPAT?.nurseryLocalRuntime(ns,profiles.nurseryLocal)){missing.add(cap);return null;}
   if(cap==='nature'&&profiles?.nature640&&!root.PCG_NATIVE_CAPABILITIES?.nature640Runtime?.(ns,profiles.nature640,profiles.ownedRoster)){missing.add(cap);return null;}
   if(cap==='nature'&&!known&&!profiles.nature&&!root.PCG_NATIVE_EXECUTION_COMPAT?.natureLocalRuntime(ns,profiles.natureLocal)){missing.add(cap);return null;}
   if(cap==='naturePurchase'&&!known&&!profiles.naturePurchase&&!root.PCG_NATIVE_EXECUTION_COMPAT?.naturePurchaseRuntime(ns,profiles.naturePurchaseLocal)){missing.add(cap);return null;}
   if(cap==='eggOutcome'&&!root.PCG_NATIVE_PREDICTION_CONTRACT?.eggOutcomeRuntime(ns,profiles.eggOutcome)){missing.add(cap);return null;}
   if(cap==='xpRead'&&!known&&!seen.has(cap)&&!root.PCG_NATIVE_CAPABILITIES?.xpRuntime(ns,profiles.xpRead)){missing.add(cap);return null;}
   if(cap==='ownedRoster'&&!known&&!seen.has(cap)&&!root.PCG_NATIVE_CAPABILITIES?.ownedRuntime(ns,profiles.ownedRoster)){missing.add(cap);return null;}
   if(cap==='eggRead'&&!known&&typeof profiles.eggRead==='object'&&(!root.PCG_NATIVE_PREDICTION_CONTRACT?.eggOutcomeRuntime(ns,profiles.eggOutcome)||Object.entries(profiles.eggRead||{}).some(([k,n])=>typeof g?.[k]!=='function'||g[k].name!==n))){missing.add(cap);return null;}
   if(cap==='trade'&&!known&&!profiles.trade&&root.PCG_NATIVE_TRADE_CONTRACT?.runtime(ns,profiles.tradeRead)!==true){missing.add(cap);return null;}
   const values=cap==='padding'&&!known?(seen.has(cap)?root.PCG_NATIVE_PADDING_CONTRACT?.references(ns):root.PCG_NATIVE_PADDING_CONTRACT?.runtime(ns,profiles.paddingPath)):references(cap);
   if(!Array.isArray(values)||values.some(x=>x==null)){missing.add(cap);return null;}missing.delete(cap);
   const old=seen.get(cap);if(old&&old.some((v,i)=>v!==values[i])){changed.add(cap);if(profiles)profiles[cap]=null;return null;}
   if(!old){epochRefs.delete(cap);seen.set(cap,values);}if(!verifiedAt.has(cap))verifiedAt.set(cap,Date.now());return known?build:cap==='nurseryGuest'?'nursery-guest-640-v1':cap==='legendDepart'?'native-legend-depart-v1':cap==='berryRenew'?'native-berry-renew-v1':cap==='naturePurchase'&&!profiles?.naturePurchase&&profiles?.naturePurchaseLocal?(profiles.naturePurchase640?'nature-640-local-v1':'nature-local-v1'):cap==='nature'&&!profiles?.nature&&profiles?.natureLocal?'nature-local-v1':cap==='nurseryExecute'&&!profiles?.nurseryExecute&&profiles?.nurseryLocal?'nursery-local-v1':cap==='roadQuiet'?'native-road-quiet-v1':cap==='paddingSpeed'?'padding-speed-v1':cap==='evolutionSimpleRead'?'evolution-simple-v1':cap==='roadRngRead'?'road-rng-v1':cap==='eggOutcome'?'egg-outcome-v1':cap==='xpRead'?'xp-read-v1':cap==='ownedRoster'?'owned-read-v1':cap==='eggRead'&&typeof profiles[cap]==='object'?'native-read-v1':activeProfile(cap);
  }catch{missing.add(cap);return null;}
 };
 const blocked=cap=>disposed||!mirrorReady||staleSource&&!sourceKind||finished&&!!problem||disputed.has(cap)||changed.has(cap)||root.PCG_NATIVE_CAPABILITIES?.rollout?.[cap]===false;
 const growthGate=root.PCG_NATIVE_EXECUTION_COMPAT?.createGrowthGate?.({blocked,rejected:k=>profiles?.[k]===false,stale:staleEpoch,hasStatic:k=>reviewed(k)||activeProfile(k)||seen.has(k),verify:(k,observe)=>resolve(k,ns,observe),revoke:k=>changed.add(k),getRefs:k=>k==='taste'?root.PCG_NATIVE_PREDICTION_CONTRACT?.tasteFeedRefs?.(ns):root.PCG_NATIVE_EXECUTION_COMPAT?.growthRefs?.(ns,k),observed:k=>root.PCG_NATIVE_EXECUTION_COMPAT?.growthObserved?.(ns,k)||k==='nature'&&root.PCG_NATIVE_PREDICTION_CONTRACT?.tasteFeedObserved?.(ns)});
 const snapshot=()=>{
  const capabilities=Object.entries(root.PCG_NATIVE_CAPABILITIES?.registry||{}).map(([capability,meta])=>{
   const relevant=requested.has(capability)||disputed.has(capability)||growthGate?.used(capability);
   if(!disposed&&!relevant)return {capability,state:'idle',reason:'本页尚未使用此功能',nextStep:null,verifiedAt:null,build};
   const dependency=capability==='candyUse'?['candy',...(reviewed(capability)&&refs.includes(build)?[]:['growth'])]:capability==='naturePurchase'?['nature']:[];
   const staticProof=resolve(capability,ns,true),modern=capability==='eggRead'&&!blocked(capability)&&ns.CONFIG?.PENSION?.SUPPORT===2&&resolve('nurseryGuest',ns,true)&&resolve('eggOutcome',ns,true);
   const local=growthGate?.observed(capability);
   const invalid=blocked(capability)||dependency.some(blocked),proof=!invalid&&(staticProof||modern||local),why=reason(capability);
   if(local&&proof&&!verifiedAt.has(capability))verifiedAt.set(capability,Date.now());if(modern&&proof&&!verifiedAt.has(capability))verifiedAt.set(capability,Math.max(verifiedAt.get('nurseryGuest')||0,verifiedAt.get('eggOutcome')||0));
   const environment=changed.has(capability)||dependency.some(k=>changed.has(k)),waiting=missing.has(capability)||dependency.some(k=>missing.has(k));
   const state=proof?'verified':invalid||environment?'paused':waiting?'waiting':waitKind&&!started?waitKind:started&&!finished?'checking':finished?'paused':'pending';
   const nextStep=proof?meta.nextStep:state==='paused'?'保持暂停，核对规则或刷新游戏':state==='waiting'?'等待原生模块就绪，再复查当前操作':(state==='cache'||state==='busy')&&misses>3?'打开功能时复查，或稍后点击重新核验':'等候本机证据';
   const access=!proof?null:meta.kind==='read'?'read':capability==='naturePurchase'&&local?'in-place':capability==='naturePurchase'&&['nature-local-v1','nature-640-local-v1'].includes(proof)?(root.PCG_NATIVE_EXECUTION_COMPAT?.naturePurchaseBackground(ns)?'in-place':'open-shop'):['candyUse','nature','nurseryExecute','roadQuiet','berryRenew'].includes(capability)?'in-place':null;
   return {capability,state,access,reason:proof?(modern?'新版辅助位与蛋序预测合同已核实；特殊自动催果等现场另行核对':'规则和当前接口已核实'):why||dependency.map(reason).find(Boolean)||'等待原生证据',nextStep,verifiedAt:proof?verifiedAt.get(capability)??null:null,build};
  });
  const phase=disposed?'disposed':finished?'complete':started?'checking':waitKind||'idle';
  return {build,capabilities,phase,source:disposed?null:sourceKind};
 };
 // 静态证明可以共享；旧账户的时间、观察、回调和操作授权不可继承。运行模块失配不能靠切号解除。
 const scopeChanged=()=>{
  if(disposed)return;cancelRetry();epoch++;requested.clear();verifiedAt.clear();observations?.reset();
  if(!finished){started=false;misses=0;retryAt=0;manualRetryAt=0;waitKind=null;problem=null;}
 };
 const dispose=()=>{disposed=true;root.removeEventListener?.('online',wake);root.document?.removeEventListener?.('visibilitychange',wake);cancelRetry();epoch++;profiles=null;localRoad=null;observations?.reset();seen.clear();epochRefs.clear();verifiedAt.clear();};
 const wake=()=>{if(stopped()||root.document?.hidden||waitKind!=='cache'||Date.now()<manualRetryAt)return;manualRetryAt=Date.now()+5000;void verifyLocal();};
 const stopped=()=>disposed||finished||started;root.addEventListener?.('online',wake);root.document?.addEventListener?.('visibilitychange',wake);
 // 手动复查只唤醒等待缓存的轮次；不能抹掉真实失配或解锁变动过的接口。
 const recheck=()=>{const now=Date.now();if(!disposed&&!finished&&!started&&misses>0&&(now>=retryAt||waitKind==='cache'&&now>=manualRetryAt)){manualRetryAt=now+1500;void verifyLocal();}return snapshot();};
 const observeTrade=(account,raw,views,cfg)=>{
  if(disposed||!observations)return false;
  if(!account){observations.reset();return false;}
  if(!resolve('trade',ns)||!observations.read(account,build,raw,views,cfg))return false;
  for(const cap of ['trade','timing','withdraw','tradeExecute'])disputed.add(cap);
  return true;
 };
 // 同一页面从已验原包单独核对。只附带形态权重，不为进图/投球授予权限。
 const stageRefs={};const roadStage=()=>{
  const config=ns.CONFIG;if(!config)return null;
  if(!disposed&&!started&&!finished&&Date.now()>=retryAt)void verifyLocal();
  if(!mirrorReady)return null;if(!stageRefs.config&&ns.Adventure?.step&&ns.Adventure?.tick)Object.assign(stageRefs,{config,adventure:ns.Adventure,step:ns.Adventure.step,tick:ns.Adventure.tick});
  if(disposed||config!==stageRefs.config||ns.Adventure!==stageRefs.adventure||ns.Adventure?.step!==stageRefs.step||ns.Adventure?.tick!==stageRefs.tick)return null;
  const P=root.PCG_NATIVE_PREDICTION_CONTRACT,p=roadProfile('roadStage'),w=P?.readStage(config,'ordinary-family-stage-v1');
  if(!w||p===false)return null;
  if(p)return P.boundStage(ns.Adventure,p)?w:null;
  // 本机原包暂缺/尚在读取 != 已发现规则变化。基线三个数完全一致时保留原来的
  // 只读预测，并显式标注是随包参考，绝不视作已核实或授权新动作。
  return w[0]===70&&w[1]===25&&w[2]===5&&!(finished&&!problem)&&P.baselineStage(ns.Adventure)?'baseline':null;
 };
 const roadRate=()=>{
  const config=ns.CONFIG;if(typeof config?.SHINY_RATE!=='number')return undefined;
  if(!disposed&&!started&&!finished&&Date.now()>=retryAt)void verifyLocal();
  if(!mirrorReady)return null;const p=roadProfile('roadRate');
  if(disposed||stageRefs.config&&config!==stageRefs.config||stageRefs.adventure&&ns.Adventure!==stageRefs.adventure||stageRefs.step&&ns.Adventure?.step!==stageRefs.step||stageRefs.tick&&ns.Adventure?.tick!==stageRefs.tick)return null;
  if(p&&resolve('roadRngRead',ns))return root.PCG_NATIVE_PREDICTION_CONTRACT.roadRateRead(ns,p);
  // 缺少缓存只保留旧数值的参考；规则明确不匹配不能继续旧预测。
  return config.SHINY_RATE===1/2048&&p!==false&&!(finished&&!problem)&&root.PCG_NATIVE_PREDICTION_CONTRACT.baselineStage(ns.Adventure)?'baseline':null;
 };
 const habitatReader=root.PCG_NATIVE_PREDICTION_CONTRACT?.createHabitatReader?.();
 const roadHabitat=(force=true)=>{if(disposed||!mirrorReady||!habitatReader||!ns.HABITATS)return undefined;return habitatReader.read(ns,roadProfile('roadHabitat'),force);};
 const nurserySupportRead=demand=>root.PCG_NATIVE_NURSERY_GUEST?.supportRead?.({allowed:!disposed&&mirrorReady&&!changed.has('eggOutcome')&&!disputed.has('eggOutcome'),demand,resolve:()=>resolve('eggOutcome',ns),proof:()=>root.PCG_NATIVE_NURSERY_GUEST?.wishRuntime(ns,profiles?.nurseryWishRuntime,demand===true)?profiles?.nurserySupportRead:null,old:seen.get('eggOutcome'),missing:missing.has('eggOutcome'),references:()=>references('eggOutcome')})??null;
 return Object.freeze(Object.assign(resolve,{nurserySupportRead,allowLive:cap=>growthGate?.allowLive(cap)===true,reason,snapshot,recheck,dispose,scopeChanged,observeTrade,roadStage,roadRate,roadHabitat,gameSource(){if(disposed)return null;if(!verifiedSha&&!expectedSha&&!started&&!finished&&Date.now()>=retryAt)void verifyLocal();return {url,sha:expectedSha||verifiedSha||null};}}));
}
root.PCG_GAME_COMPAT=Object.freeze({bind,inspect});
})(typeof globalThis==='undefined'?this:globalThis);
// Read-only adapter for the verified native breeder. No game state, roll inputs or receipts
// are persisted. Never call tick/lay/open/hatch; server outcomes stay unknown until confirmed.
(function(root){
'use strict';
const builds=new Set(['c66a5bfb29','9cd34683c1','cd5ebdd3b7','60316f0bbb','443c0fff1a','a01ad7ce1a','a8d6877e98','a1d85fb417']), nn=n=>Number.isSafeInteger(n)&&n>=0, id=n=>nn(n)&&n>0,
 uid=s=>typeof s==='string'&&s.length>0&&s.length<=128, prob=n=>Number.isFinite(n)&&n>=0&&n<=1,
 bad=(reason,eggId=null)=>({known:false,eggId,familyKey:null,owned:null,cap:null,remaining:null,reason}),
 unknown=(reason,base={})=>({known:false,reason,source:'unknown',eggIndex:null,actualParentKnown:false,actualParentUid:null,boostQueued:null,berryStock:null,opportunities:[],eggs:[],watchedUids:[],ownedMatches:[],ownedMatchesKnown:false,...base});
function locks(c){const a=c?.config?.PENSION?.SHINY_LOCK;return a===undefined&&c?.expectedBuild==='c66a5bfb29'||Array.isArray(a)&&a.length<=256&&a.every(id);}
const exactExecute=c=>builds.has(c?.expectedBuild);
const supportPension=c=>c?.config?.PENSION?.SUPPORT===2&&c.config.PENSION.SLOTS===4&&Array.isArray(c.config.PENSION.SUPPORTS?.eggs?.v);
// 新版辅助、双胞胎和孵化回执尚未完成原生写链校验；只恢复现有蛋只读结果，不沿用旧执行权限。
const canExecute=c=>!supportPension(c)&&(exactExecute(c)||c?.nativeLocalExecution===true);
const canReadFamily=c=>exactExecute(c)||c?.readFamily===true;
const canPredict=c=>!supportPension(c)&&(exactExecute(c)||c?.readPrediction===true);
function common(c){
 const p=c?.save?.pension;
 if(!c||!locks(c)||c.game?.S!==c.save||!Array.isArray(c.save?.mons)||!Array.isArray(p?.mons)||!Array.isArray(p.eggs)||p.eggs.length>4)return false;
 return supportPension(c)?p.mons.every(x=>uid(x?.mon?.uid))&&p.mons.filter(x=>!x.sup).length<=4&&p.mons.filter(x=>x.sup&&!x.lay).length<=2&&p.mons.filter(x=>x.lay).length<=1:p.mons.length<=4;
}
// canLay may bootstrap mega inventory for Audino. Never let a read initialize that ledger.
function canInspect(c,m){
 const base=c.forms?.baseOf?.(m.id)??m.id;
 return base!==531||!!(c.save.mega?.g&&c.save.mega?.s);
}
function species(c,m){const cfg=c.config.PENSION;if(!cfg.LAYS||!id(m?.id))return null;
 const e=cfg.LAYS[m.id]??c.forms.eggOf(m.id)??c.game.famHead(m.id);return id(e)&&c.game.DEX?.[e]?e:null;}
function spiky(c,m,e){const rule=c.config.PENSION.SPIKY_PICHU;return rule&&rule.egg===e&&rule.parents?.includes(m.id)&&rule.rate>0?rule:null;}
function stable(c,e){return Array.isArray(c.forms.LIST)&&!c.forms.LIST.some(f=>f?.base===e&&(f.female||f.weather?.length));}
// Full native regional shiny pool includes held and escrow Pokémon. Count legal identical
// offspring by appending to a detached pool, not by mutating ownedMons or merely counting dex slots.
// 同一次同步投影共享原生地区索引。不会跨账号、存档或时刻缓存。
function familyPoolReader(g){
 const regions=new Map();return (home,head)=>{
  if(!regions.has(home)){const raw=g.famPool(home,true),byRoot=Array.isArray(raw)?new Map():null;
   if(byRoot)for(const mon of raw){const root=g.famRoot(mon.id);if(!byRoot.has(root))byRoot.set(root,[]);byRoot.get(root).push(mon);}
   regions.set(home,byRoot);}
  return regions.get(home)?.get(head)||(regions.get(home)?[]:null);
 };
}
function family(c,m,exactEggId,readPool){
 try{
 if(!common(c)||!canReadFamily(c))return bad(c?.compatReason||'当前游戏版本或培育屋状态未核实');
 if(!uid(m?.uid)||m.lent||!id(m.id)||m.id===c.game.DITTO)return bad('原生亲代不可用');
 const g=c.game,usual=species(c,m);if(!usual||!canInspect(c,m)||g.canLay(m)!==true)return bad('亲代当前不可产蛋',usual);
 const alt=spiky(c,m,usual),e=exactEggId??usual;
 if(!id(e)||e!==usual&&e!==alt?.form||exactEggId==null&&alt)return bad('实际蛋种待确认',usual);
 if(c.config.PENSION.SHINY_LOCK?.includes(e))return bad('游戏限定该蛋种不能自然产出异色',e);
 if(!stable(c,e)||!g.DEX[e]||c.specials?.noShiny?.(e)!==false||g.DEX[e].unique||g.DEX[e].legendary||g.DEX[e].mythical)return bad('孵化形态或异色资格待确认',e);
 const orig=g.homeKey(g.regOf(m)),home=g.homeKey(c.forms.regionOf(e)||orig);
 if(!uid(orig)||!uid(home)||!uid(g.groupOf(home))||g.groupOf(orig)!==g.groupOf(home))return bad('地区归属待确认',e);
 const head=g.famRoot(e),raw=readPool?null:g.famPool(home,true);
 const pool=readPool?readPool(home,head):Array.isArray(raw)?raw.filter(x=>g.famRoot(x.id)===head):null;
 if(!Array.isArray(pool)||!id(head))return bad('家族库存不可读',e);
 if(pool.length>128||pool.some(x=>x.shiny!==true||!uid(x.uid))||new Set(pool.map(x=>x.uid)).size!==pool.length)return bad('家族个体身份不完整',e);
 const shadow=pool.map(x=>({id:x.id,reg:x.reg,uid:x.uid,shiny:x.shiny}));
 const each={id:e,reg:home,shiny:true},origCount=pool.length,places=g.famPlaces(e),free=g.famFree(e,shadow);
 if(!Array.isArray(places)||!places.every(id)||!nn(free)||free>places.length+1||places.length>128)return bad('家族容量未核实',e);
 const cfg=c.config.PENSION;
 if(cfg.ONE_ONLY!=null&&!Array.isArray(cfg.ONE_ONLY))return bad('特殊家族容量待确认',e);
 const special=Object.values(cfg.LAYS).includes(e)||cfg.ONE_ONLY?.includes(e)===true;
 let remaining=0;
 for(let i=0;i<=places.length+2;i++){
  const same=shadow.some(x=>x.id===e),before=g.unplaced(e,shadow),after=g.unplaced(e,[...shadow,each]);
  if(!nn(before)||!nn(after)||after<before)return bad('家族名额判断异常',e);
  const duplicate=same&&(special||after!==before);
  if(i===0&&(g.isDup(each,home)!==duplicate||home!==orig&&g.isDup(each,orig)!==duplicate))return bad('原生重复判断不一致',e);
  if(duplicate)return {known:true,eggId:e,familyKey:JSON.stringify([g.groupOf(home),head]),owned:origCount,ownedUids:pool.map(x=>x.uid),cap:origCount+remaining,remaining,reason:null};
  shadow.push(each);remaining++;
 }
 return bad('未能验证家族上限',e);
 }catch{return bad('家族容量暂不可读');}
}
function eggRow(c,e,local,time){
 if(!uid(e?.uid)||!id(e.id)||!c.game.DEX?.[e.id]||!nn(e.laidAt)||!nn(e.hatchAt)||e.hatchAt<e.laidAt)return null;
 const ready=nn(time)&&time>=e.hatchAt,verifiedFamily=canReadFamily(c),exactForm=verifiedFamily&&stable(c,e.id);let state='unknown';
 // A shiny-locked species ignores even an old server 'so'. Native explicit gift
 // shininess wins over that lock; malformed evidence is never promoted to a shiny.
 if(c.config.PENSION.SHINY_LOCK?.includes(e.id))state=!('shiny' in e)||e.shiny===false?'ordinary':e.shiny===true?'shiny':'unknown';
 else if(e.so===0||e.so===1)state=e.so?'shiny':'ordinary';
 else if(!('so' in e)&&typeof e.shiny==='boolean')state=e.shiny?'shiny':'ordinary';
 else if(local&&!('so' in e)&&!('shiny' in e)&&nn(e.k)){
  const roll=c.game.fixedRoll('egg',e.k,0),rate=c.game.eggRate(e);
  if(prob(roll)&&roll<1&&prob(rate))state=roll<rate?'predicted-shiny':'predicted-ordinary';
 }else if(c.readEggOutcome===true&&c.config?.SOLO===true&&c.cloud?.eggServer===false&&!('so' in e)&&!('shiny' in e)&&nn(e.k)&&Array.isArray(c.forms?.LIST)&&!c.forms.LIST.some(f=>f?.base===e.id||f?.id===e.id)&&e.id!==666&&e.id<=721&&!c.game.DEX[e.id].legendary&&!c.game.DEX[e.id].mythical&&!c.game.DEX[e.id].unique){
  // 独立合同仅覆盖已有蛋的判定；不参与亲代、家族、自动收蛋或未来预测。
  const result=root.PCG_NATIVE_PREDICTION_CONTRACT?.eggOutcomeRead(c.save,c.config,e);
  const roll=c.game.fixedRoll('egg',e.k,0),rate=c.game.eggRate(e);
  if((result===true||result===false)&&prob(roll)&&roll<1&&prob(rate)&&result===(roll<rate))state=result?'predicted-shiny':'predicted-ordinary';
 }
 if(['shiny','predicted-shiny'].includes(state)&&verifiedFamily&&(!exactForm||c.specials?.noShiny?.(e.id)!==false))state='unknown';
 let familyKey=null;
 if(exactForm){try{
  // Missing region of a gift may depend on a story chapter: do not assign today's region.
  const region=c.forms.regionOf(e.id)||e.reg,head=c.game.famRoot(e.id);
  if(uid(region)&&id(head)){const home=c.game.homeKey(region),side=uid(home)&&c.game.groupOf(home);if(uid(side))familyKey=JSON.stringify([side,head]);}
 }catch{/* missing native region or family evidence */}}
 // 双胞胎仍只占一个蛋位：与原生首次孵化的解构相同，第二枚独立 UID/k，继承亲代及辅助效果但不继承第一枚用果/服务器结果。
 let twin=null;
 if(supportPension(c)&&c.readEggOutcome===true&&e.two&&typeof e.two==='object'&&!Array.isArray(e.two)&&uid(e.two.uid)&&e.two.uid!==e.uid&&nn(e.two.k)&&e.two.k!==e.k&&!e.two.two){
   const {two,so,sg,sig,bx,...rest}=e;
   twin=eggRow(c,{...rest,id:e.id,...two},local,time);
 }
 return {uid:e.uid,familyKey,confirmed:state==='shiny'||state==='ordinary',deterministic:state.startsWith('predicted-'),id:e.id,parentUid:uid(e.pa?.uid)?e.pa.uid:null,eggIndex:nn(e.k)?e.k:null,shinyState:state,exactForm,ready,...(e.two?{twin:twin?{...twin}:null}:{})};
}
function ownedWatch(save,watch=[]){
 if(!Array.isArray(watch)||watch.length>128||watch.some(u=>!uid(u))||new Set(watch).size!==watch.length)return {ownedMatches:[],ownedMatchesKnown:false};
 if(!watch.length)return {watchedUids:[],ownedMatches:[],ownedMatchesKnown:true};
 const away=new Set(),slots=save.under?.slots??[];
 if(!Array.isArray(slots)||slots.some(s=>s?.mons!=null&&!Array.isArray(s.mons))||['mktOut','worldOuts'].some(k=>save[k]!=null&&!Array.isArray(save[k])))return {ownedMatches:[],ownedMatchesKnown:false};
 for(const x of [save.tradeOut,save.tradeIn,...save.mktOut||[],...save.worldOuts||[]])if(uid(x?.mon?.uid))away.add(x.mon.uid);
 const wanted=new Set(watch),seen=new Map();for(const m of [...save.mons,...save.pension.mons.map(x=>x.mon),...slots.flatMap(s=>s?.mons||[])]){
  const u=typeof m==='string'?m:m?.uid;if(wanted.has(u)){if(seen.has(u))seen.set(u,null);else seen.set(u,m);}
 }
 const ownedMatches=[];let exact=!watch.some(u=>away.has(u));
 for(const [u,m] of seen){
  if(!id(m?.id)||m.lent||typeof m.shiny!=='boolean'||/^(?:t|c|f):/.test(u)||away.has(u)){exact=false;continue;}
  if(m.shiny===true)ownedMatches.push({uid:u,id:m.id,shiny:true});
 }
 // An ambiguous watched identity is not evidence of absence or duplicate-to-XP.
 return {ownedMatches,ownedMatchesKnown:exact,watchedUids:exact?watch.slice():[]};
}
function berryStock(c){
 try{const n=c.game.itemCount('belue-berry'),raw=c.save.items?.['belue-berry']??0;
 return c.save.items&&nn(raw)&&nn(n)&&n===raw?n:null;}catch{return null;}
}
const modernForecast=(c,horizon,candidate=null,helperHints=false)=>root.PCG_NATIVE_NURSERY_GUEST?.forecast(c,horizon,{supportPension,canInspect,species,spiky,candidate,helperHints})??{known:false,reason:'新版未来蛋接口待核实',rows:[]};
function project(c){
 try{
 if(!common(c)||!uid(c.scope))return unknown(c?.compatReason||'当前游戏版本或培育屋状态未核实');
 const {save,game:g}=c,p=save.pension,local=c.config?.SOLO===true&&c.cloud?.eggServer===false,
 next=nn(p.laid)?p.laid:null,queue=p.bx??0,gifts=p.wait??[],parents=c.parentUids;
 const time=c.clockSure===true?g.time():null,eggs=p.eggs.map(e=>eggRow(c,e,local&&canPredict(c),time));
 if(eggs.some(e=>!e)||new Set(eggs.flatMap(e=>[e.uid,...(e.twin?[e.twin.uid]:[])])).size!==eggs.length+eggs.filter(e=>e.twin).length)return unknown('蛋位或双胞胎记录不完整');
 const base={...ownedWatch(save,c.watchUids),executionVerified:canExecute(c),eggIndex:next,boostQueued:nn(queue)&&queue<=4?queue:null,berryStock:berryStock(c),eggs,opportunities:[],source:local?'native-local':'native-unconfirmed'};
 if(!Array.isArray(parents)||parents.length>128||parents.some(x=>!uid(x))||new Set(parents).size!==parents.length)return unknown('繁育名单身份冲突',base);
 const seated=new Set(p.mons.map(x=>x?.mon?.uid)),roster=new Map(),selected=new Set(parents);
 for(const m of [...save.mons,...p.mons.map(x=>x?.mon)])if(selected.has(m?.uid))roster.set(m.uid,roster.has(m.uid)?null:m);
 const capacities=new Map(),readPool=familyPoolReader(g),capacityFor=(m,e)=>{
  // Memo exists for one frozen reading only; never reuse across native save changes.
  const key=JSON.stringify([m.id,m.shiny===true,g.regOf(m),e]);
  if(!capacities.has(key))capacities.set(key,family(c,m,e,readPool));return {...capacities.get(key)};
 };
 let draw,kindDraw;
 
 let reason=!canPredict(c)?(c.compatReason||'下一枚蛋的原生预测合同待核实'):!local?'异色由游戏确认，暂不能预判':next==null?'等待真实产蛋序号':!Array.isArray(gifts)||gifts.length?'前方有待入槽的赠礼蛋':base.boostQueued==null?'已喂靛莓果队列不明':null;
 if(!reason&&(save.trainer?.id==null||save.trainer?.since==null))reason='账号身份未核实';
 if(!reason&&eggs.some(e=>e.eggIndex!=null&&e.eggIndex>=next))reason='蛋序号与现有蛋不一致';
 // Counterfactual parent outcomes do not imply that the current roster will select that parent.
 // Prerequisite helpers run only when the pension already exists; order is exactly native layer order.
 base.actualParentKnown=false;base.actualParentUid=null;
 if(!reason&&canReadFamily(c)&&p.mons.every(x=>uid(x?.mon?.uid)&&canInspect(c,x.mon))&&typeof g.pensionLayers==='function'&&typeof g.pensionDitto==='function'){
  const ditto=g.pensionDitto(),layers=g.pensionLayers();
  if(ditto&&ditto.id===g.DITTO&&p.mons.some(x=>x.mon===ditto)&&Array.isArray(layers)&&layers.length>0&&layers.length<4&&layers.every(x=>p.mons.includes(x))&&new Set(layers.map(x=>x.mon.uid)).size===layers.length&&layers.every(x=>x.mon!==ditto)){
   const r=g.fixedRoll('egg',next,1);
   if(prob(r)&&r<1){base.actualParentKnown=true;base.actualParentUid=layers[Math.floor(r*layers.length)].mon.uid;}
  }
 }
 if(supportPension(c)&&c.modernVerified===true){
  const nextView=modernForecast(c,2);
  const actual=nextView.known?nextView.rows[0].opportunities[0]:null;base.actualParentKnown=!!actual;base.actualParentUid=actual?.uid??null;
  let known=!!actual;
  for(const u of parents){const m=roster.get(u);if(!m)continue;const forecast=u===actual?.uid?nextView:modernForecast(c,2,m),option=forecast.rows[0]?.opportunities[0],capacity=capacityFor(m,option?.eggId);
   if(option){const pair=forecast.rows[1]?.twin===true?forecast.rows[1].opportunities[0]:null;known=true;base.opportunities.push({...option,capacity,eventShinyCount:Number(option.shiny)+Number(pair?.shiny===true),eventTwin:!!pair,seated:seated.has(u),selectedNow:u===actual?.uid,conditional:u!==actual?.uid});}
   else base.opportunities.push({uid:u,eggId:capacity.eggId,shiny:null,withBerry:null,classification:'unknown',deterministic:false,capacity,seated:seated.has(u),selectedNow:false,reason:forecast.reason||'辅助百变怪或候选亲代待核实'});}
  return {...base,known,reason:known?null:nextView.reason,modernForecast:true,modernKey:nextView.layoutKey??null,spiky:root.PCG_NATIVE_NURSERY_GUEST?.spikyState(c,roster,base.opportunities,m=>modernForecast(c,2,m))||[]};
 }
 const cfg=c.config.PENSION;
 if(!reason&&(cfg.SHINY_BERRY!=='belue-berry'||cfg.SHINY_BERRY_MULT!==2||cfg.SHINY_BERRY_MAX!==4))reason='游戏喂果规则已变化';
 for(const u of parents){
  const row={uid:u,eggId:null,shiny:null,withBerry:null,classification:'unknown',deterministic:false,seated:seated.has(u),selectedNow:base.actualParentKnown?base.actualParentUid===u:null,capacity:bad('亲代不在可用库存'),reason};
  base.opportunities.push(row);
  try{
   const m=roster.get(u);
   if(!canReadFamily(c)){row.reason='亲代家族接口待核实';continue;}
   if(!m){row.reason='亲代不在当前背包或培育屋';row.capacity=bad(row.reason);continue;}
   if(!id(m?.id)||m.lent||m.id===g.DITTO||!canInspect(c,m)||g.canLay(m)!==true){row.reason='亲代当前不可产蛋';row.capacity=bad(row.reason);continue;}
   const regular=species(c,m),alt=spiky(c,m,regular);
   row.eggId=regular;row.capacity=capacityFor(m);
   if(reason)continue;
   if(!regular){row.reason='无原生蛋种';continue;}
   if(alt){const r=kindDraw??=g.fixedRoll('egg',next,2);if(!prob(r)||r===1||!prob(alt.rate)){row.reason='特殊蛋种待确认';continue;}row.eggId=r<alt.rate?alt.form:regular;row.capacity=capacityFor(m,row.eggId);}
   if(!row.capacity.known){row.reason=row.capacity.reason;continue;}
   const spec={id:row.eggId,reg:g.regOf(m),...(m.shiny?{sp:2}:{})},
   a=g.eggRate(spec),b=g.eggRate({...spec,bx:1}),r=draw??=g.fixedRoll('egg',next,0);
   if(!prob(a)||!prob(b)||!prob(r)||r===1||b<a){row.reason='异色规则暂不可读';continue;}
   const natural=r<a,boosted=r<b;Object.assign(row,{shiny:queue?boosted:natural,withBerry:boosted,deterministic:true,
    classification:natural?'natural':boosted?(queue?'preloaded':'berry-only'):'ordinary',reason:null});
  }catch{row.reason='亲代或原生规则不可读';}
 }
 return {...base,known:!reason,reason};
 }catch{return unknown('培育状态暂不可读');}
}
// Folded table only. Every row assumes one ordinary production event, the same
// available parents and no newly queued fruit/gift. Nothing here participates in routing.
function future(c,horizon=12,observed=null){
 const failure=(reason,observed={})=>({known:false,reason,source:observed.source??'unknown',
  eggIndex:observed.eggIndex??null,boostQueued:observed.boostQueued??null,horizon:nn(horizon)&&horizon<=12?horizon:0,conditional:true,rows:[]});
 if(supportPension(c))return modernForecast(c,horizon,null,true);
 if(!nn(horizon)||horizon<1||horizon>12)return failure('旧版培育屋预览最多 12 枚蛋');
 try{
  const current=observed||project({...c,watchUids:[]});
  if(current.known!==true||current.source!=='native-local'||!nn(current.eggIndex)||!nn(current.boostQueued)||
     !nn(current.eggIndex+(horizon-1)))return failure(current.reason||'原生未来预测待确认',current);
  const {game:g,save}=c,selected=new Set(c.parentUids),roster=new Map();
  for(const m of [...save.mons,...save.pension.mons.map(x=>x?.mon)])if(selected.has(m?.uid))roster.set(m.uid,roster.has(m.uid)?null:m);
  const prepared=new Map(),forms=new Map(),readPool=familyPoolReader(g);
  for(const row of current.opportunities){
   const m=roster.get(row.uid);if(!m||!id(m.id)||m.lent){prepared.set(row.uid,null);continue;}
   try{
    if(!canInspect(c,m)||m.id===g.DITTO||g.canLay(m)!==true)continue;
    const usual=species(c,m),alt=spiky(c,m,usual),reg=g.regOf(m);
    if(!id(usual)||!uid(reg)||alt&&(!id(alt.form)||!prob(alt.rate)))continue;
    const variants=new Map();
    for(const e of new Set(alt?[usual,alt.form]:[usual])){
     const key=JSON.stringify([m.id,m.shiny===true,reg,e]);
     if(!forms.has(key)){
      const cap=row.eggId===e&&row.capacity.known?row.capacity:family(c,m,e,readPool);
      let normal=null,boosted=null;
      if(cap.known){
       const spec={id:e,reg,...(m.shiny?{sp:2}:{})},a=g.eggRate(spec),b=g.eggRate({...spec,bx:1});
       if(prob(a)&&prob(b)&&b>=a){normal=a;boosted=b;}
      }
      forms.set(key,{normal,boosted,reason:cap.known?'异色规则暂不可读':cap.reason});
     }
     variants.set(e,forms.get(key));
    }
    prepared.set(row.uid,{usual,alt:alt?{form:alt.form,rate:alt.rate}:null,variants});
   }catch{/* missing read remains unknown */}
  }
  const compact=({uid,eggId,shiny,withBerry,classification,deterministic,reason})=>({uid,eggId,shiny,withBerry,classification,deterministic,reason});
  const rows=[{eggIndex:current.eggIndex,offset:0,boostQueued:current.boostQueued,opportunities:current.opportunities.map(compact)}];
  const hasAlternate=[...prepared.values()].some(p=>p?.alt),hasParent=[...prepared.values()].some(Boolean);
  for(let offset=1;offset<horizon;offset++){
   const index=current.eggIndex+offset,queued=Math.max(0,current.boostQueued-offset),
     roll=hasParent?g.fixedRoll('egg',index,0):null,kindRoll=hasAlternate?g.fixedRoll('egg',index,2):null;
   const opportunities=current.opportunities.map(o=>{
    const row={uid:o.uid,eggId:o.eggId??null,shiny:null,withBerry:null,classification:'unknown',deterministic:false,reason:o.reason||'亲代当前不可预判'};
    const p=prepared.get(o.uid);if(!p)return row;
    if(p.alt&&(!prob(kindRoll)||kindRoll===1))return {...row,reason:'特殊蛋种待确认'};
    row.eggId=p.alt&&kindRoll<p.alt.rate?p.alt.form:p.usual;
    const v=p.variants.get(row.eggId);
    if(v?.normal==null||v.boosted==null||!prob(roll)||roll===1)return {...row,reason:v?.reason||'异色规则暂不可读'};
    const natural=roll<v.normal,boosted=roll<v.boosted;
    return {...row,shiny:queued?boosted:natural,withBerry:boosted,classification:natural?'natural':boosted?(queued?'preloaded':'berry-only'):'ordinary',deterministic:true,reason:null};
   });
   rows.push({eggIndex:index,offset,boostQueued:queued,opportunities});
  }
  return {known:true,reason:null,source:current.source,eggIndex:current.eggIndex,boostQueued:current.boostQueued,horizon,conditional:true,rows};
 }catch{return failure('未来蛋预览暂不可读');}
}
function bridges(c,current){
 if(supportPension(c)&&current?.modernForecast===true&&current.known===true&&current.source==='native-local'&&current.boostQueued===0&&nn(current.eggIndex)){
  const out=[],mons=[...c.save.mons,...c.save.pension.mons.map(x=>x.mon)];for(const o of current.opportunities.filter(o=>o.deterministic===true&&o.eventShinyCount===0&&o.capacity?.known&&o.capacity.remaining>0)){
   const mon=mons.find(m=>m.uid===o.uid),next=mon&&modernForecast(c,12,mon);if(!next?.known||next.eggIndex!==current.eggIndex)continue;
   let natural=null,berry=null;for(const r of next.rows.slice(1)){const x=r.opportunities[0];if(r.offset===1&&r.twin)continue;if(!x?.deterministic||x.uid!==o.uid||x.eggId!==o.eggId)break;
    if(x.shiny){natural=r.offset;break;}if(!r.twin&&x.withBerry&&berry===null)berry=r.offset;}
   if(natural!==null||berry!==null)out.push({uid:o.uid,eggId:o.eggId,eggIndex:current.eggIndex,natural,berry});
  }return out;
 }
 if(current?.executionVerified===false||current?.known!==true||current.source!=='native-local'||current.boostQueued!==0||!nn(current.eggIndex))return [];
 // Preview only candidates with proven remaining family capacity and a non-shiny current egg.
 const candidates=current.opportunities.filter(o=>o.deterministic===true&&o.shiny===false&&o.capacity?.known===true&&o.capacity.remaining>0);
 if(!candidates.length)return [];
 const next=future({...c,parentUids:candidates.map(o=>o.uid)},12,{...current,opportunities:candidates});
 if(next.known!==true||next.eggIndex!==current.eggIndex)return [];
 const out=[];
 for(const o of candidates){
  let natural=null,berry=null;
  for(const r of next.rows.slice(1)){
   const x=r.opportunities.find(p=>p.uid===o.uid);
   if(x?.deterministic!==true||x.eggId!==o.eggId)break;
   if(x.shiny===true){natural=r.offset;break;}
   if(x.withBerry===true&&berry===null)berry=r.offset;
  }
  if(natural!==null||berry!==null)out.push({uid:o.uid,eggId:o.eggId,eggIndex:current.eggIndex,natural,berry});
 }
 return out;
}
const api=Object.freeze({project,family,familyPoolReader,future,bridges});root.PCG_NURSERY_TARGET_PREDICTION=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis==='undefined'?this:globalThis);

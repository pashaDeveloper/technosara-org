const Edition = require('../models/edition.model');
const Game = require('../models/game.model');
const { suggestTitles } = require('./storeDescriptions.service');
const { catalogProducts, bundledIds } = require('./xboxDownloads.service');
const { inferredSony, sonyPage } = require('./consoleDlc.service');
const steam = require('./steamDlc.service');
const { translatePersian } = require('./translation.service');

const clean = value => String(value || '').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
const key = value => clean(value).toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
function parse(value) {
  const name = clean(value).replace(/[™®©]/g,'').replace(/\s+(?:for )?PS[45](?:\s*(?:&|and|\/)\s*PS[45])?$/i,'');
  const match = name.match(/\b((?:digital )?(?:standard|gold|ultimate|deluxe|premium|complete|definitive|collector'?s|legendary|special|platinum|anniversary|game of the year|goty|director'?s cut|enhanced)(?: edition)?)$/i);
  const root = match ? name.slice(0,match.index).replace(/[\s:–-]+$/, "") : name;
  return { root, base:key(root), edition_type:match?.[1] || 'Standard' };
}
function link(provider,id) {
  if(provider==='xbox' && /^[A-Z0-9]{12}$/.test(id)) return 'https://www.xbox.com/en-US/games/store/game/'+id;
  if(provider==='sony' && /^[A-Z]{2}\d{4}-[A-Z0-9_-]{10,50}$/.test(id)) return 'https://store.playstation.com/en-us/product/'+id;
  if(provider==='steam' && /^(?:sub\/)?\d{1,12}$/.test(id)) return 'https://store.steampowered.com/'+(id.includes('/')?'':'app/')+id+'/';
}
function normalize(row) {
  if (!row) return null;
  const provider = row.provider, product_id = clean(row.product_id), name = clean(row.name).slice(0,250);
  const store_url = link(provider,product_id);
  if (!store_url || !name) return null;
  const strings = values => Array.isArray(values) ? [...new Set(values.map(clean).filter(Boolean))].slice(0,100).map(s=>s.slice(0,250)) : [];
  return { provider, product_id, name, store_url, slug:(provider+'-'+product_id.replace('/','-')).toLowerCase(),
    edition_type:parse(name).edition_type, description:clean(row.description).slice(0,4000),
    platforms:strings(row.platforms), included:strings(row.included),
    release_date:Number.isFinite(Date.parse(row.release_date)) ? new Date(typeof row.release_date==='string' && /^[A-Z][a-z]{2} \d+, \d{4}$/.test(row.release_date) ? row.release_date+' UTC' : row.release_date) : null,
    cover:/^https:\/\/(?:[\w-]+\.)*(?:s-microsoft\.com|xboxlive\.com|microsoft\.com|playstation\.com|steamstatic\.com|akamaihd\.net)\//i.test(row.cover) ? row.cover : '' };
}
async function discover({title,xboxProductId,stores},fetcher=fetch) {
  title = clean(title).slice(0,150);
  const errors = new Set(), rows = new Map(), translations = new Map();
  const attempt = (provider,fn)=>Promise.resolve().then(fn).catch(()=>{errors.add(provider);return []});
  const readXbox = ids=>catalogProducts(ids,'GB',fetcher);
  const [selected] = link('xbox',xboxProductId || '') ? await attempt('xbox',()=>readXbox([xboxProductId])) : [];
  title = selected?.LocalizedProperties?.[0]?.ProductTitle || title;
  const {base,root} = parse(title);
  const matches = name=>base && parse(name).base===base;
  const add = row=>{
    if(!matches(row.name)) return;
    const item = normalize(row);
    if(item) rows.set(item.slug,item);
  };
  if(typeof stores==='string') { try { stores=JSON.parse(stores); } catch { stores=[]; } }
  const sources = [...(Array.isArray(stores)?stores.slice(0,20):[]),...await attempt('search',()=>suggestTitles(root || title,fetcher,{includeSteam:true}))];
  const ids = re=>[...new Set(sources.filter(s=>s?.url && (!s.title || matches(s.title) || stores?.includes(s))).map(s=>String(s.url).match(re)?.[1]).filter(Boolean))];
  const xbox = ids(/xbox\.com\/.*\/([a-z0-9]{12})(?:[/?#]|$)/i).map(id=>id.toUpperCase());
  if(selected) xbox.unshift(selected.ProductId);
  const sonyIds = ids(/playstation\.com\/(?:[\w-]+\/)?((?:product|concept)\/[\w-]+)/i).slice(0,3);
  if(!sonyIds.length && root) sonyIds.push(null);
  await Promise.all([
    attempt('xbox',async()=>{
      if(!xbox.length) return;
      const games = (await readXbox([...new Set(xbox)].slice(0,12))).filter(p=>matches(p.LocalizedProperties?.[0]?.ProductTitle));
      const children = [...new Set(games.flatMap(bundledIds))].slice(0,100);
      const names = new Map();
      for(let i=0;i<children.length;i+=20) for(const p of await attempt('xbox',()=>readXbox(children.slice(i,i+20)))) names.set(p.ProductId,p.LocalizedProperties?.[0]?.ProductTitle);
      for(const p of games) {
        const l=p.LocalizedProperties[0], images=l.Images || [];
        const uri=(images.find(x=>x.ImagePurpose==='Poster') || images[0])?.Uri || '';
        add({provider:'xbox',product_id:p.ProductId,name:l.ProductTitle,description:l.ShortDescription || l.ProductDescription,
          cover:uri.replace(/^\/\//,'https://'),platforms:p.Properties?.XboxConsoleGenCompatible?.length?p.Properties.XboxConsoleGenCompatible.map(g=>({ConsoleGen9:'Xbox Series X|S',ConsoleGen8:'Xbox One'}[g] || g)):['Xbox'],
          release_date:p.MarketProperties?.[0]?.OriginalReleaseDate || p.DisplaySkuAvailabilities?.[0]?.Sku?.Properties?.OriginalReleaseDate,
          included:bundledIds(p).map(id=>names.get(id)).filter(t=>t && key(t)!==base)});
      }
    }),
    ...ids(/steampowered\.com\/app\/(\d+)/i).slice(0,3).map(id=>attempt('steam',async()=>{
      const app=await steam.details(id,fetcher);
      if(app.type!=='game'||!matches(app.name)) return;
      const common={provider:'steam',cover:app.header_image,platforms:Object.keys(app.platforms || {}).filter(k=>app.platforms[k])};
      add({...common,name:app.name,product_id:id,description:app.short_description,release_date:app.release_date?.date});
      const subs=(app.package_groups || []).flatMap(g=>g.subs || []).filter(s=>matches(clean(s.option_text).replace(/\s+-\s+[^-]*$/,''))).slice(0,8);
      await Promise.all(subs.map(s=>attempt('steam',async()=>{
        const sub=String(s.packageid);
        if(!/^\d+$/.test(sub)) return;
        const pack=(await steam.read('packagedetails?packageids='+sub,fetcher))[sub]?.data;
        if(!pack?.apps?.some(a=>String(a.id)===id) || key(pack.name)===key(app.name)) return;
        add({...common,product_id:'sub/'+sub,name:pack.name,cover:pack.header_image || common.cover,
          release_date:pack.release_date?.date,included:pack.apps.filter(a=>String(a.id)!==id).map(a=>a.name)});
      })));
    })),
    ...sonyIds.map(id=>attempt('sony',async()=>{
      const source=id ? {id,url:'https://store.playstation.com/en-us/'+id} : await inferredSony(root,fetcher).catch(e=>{if(e.status!==404) throw e;});
      if(!source) return;
      const page=await sonyPage(source,fetcher);
      for(const p of Object.values(page.data).filter(p=>p.__typename==='Product' && p.name)) {
        add({provider:'sony',product_id:p.id,name:p.name,platforms:p.platforms,release_date:p.releaseDate,
          description:p.descriptions?.find(d=>d.type==='SHORT')?.value || p.descriptions?.[0]?.value,
          cover:p.boxArt?.url || p.media?.find(m=>m.role==='MASTER')?.url});
      }
    }))
  ]);
  const items=[...rows.values()];
  await Promise.all(items.map(async row=>{
    const text=row.description.slice(0,650);
    if(!text) return;
    if(!translations.has(text)) translations.set(text,attempt('translation',()=>translatePersian(text,fetcher,{sourceLanguage:'en',targetLanguage:'fa',longText:true})));
    row.description=(await translations.get(text)).translation || text;
  }));
  return {items,errors:[...errors]};
}
const handler = fn=>async(req,res,next)=>{try {res.json({data:await fn(req)});} catch(e){next(e);}};
module.exports={discover,parse,normalize,
  search:handler(req=>discover(req.body)),
  list:handler(req=>Edition.find({game_id:req.params.id}).lean()),
  save:handler(async req=>{
    const {items, visibility = []}=req.body;
    if(!Array.isArray(visibility) || visibility.length>500 || visibility.some(v =>
      typeof v?.id !== 'string' || !/^[a-f0-9]{24}$/i.test(v.id) || typeof v.visible !== 'boolean'
    )) throw Object.assign(new Error('وضعیت نمایش نسخه نامعتبر است'),{status:400});
    if(!Array.isArray(items)||(!items.length && !visibility.length)||items.length>50 || !await Game.exists({_id:req.params.id})) throw Object.assign(new Error('بازی یا نسخه نامعتبر است'),{status:400});
    const rows=items.map(normalize);
    if(rows.includes(null)) throw Object.assign(new Error('شناسه نسخه نامعتبر است'),{status:400});
    for(const row of rows) await Edition.updateOne({game_id:req.params.id,slug:row.slug},{$set:{...row,isDeleted:false}},{upsert:true,runValidators:true});
    for(const visible of [true,false]) {
      const ids=visibility.filter(v=>v.visible===visible).map(v=>v.id);
      if(ids.length) await Edition.updateMany({game_id:req.params.id,_id:{$in:ids},isDeleted:false},
        {$set:{show_in_comparison:visible}});
    }
    return rows;
  })
};

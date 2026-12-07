import { HOURS, GITES, MAX_DAILY_SLOTS } from './bookingRules.mjs';
const validDate = value => typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value;
export function registerBookings(app, db) {
  const prefix='/make-server-2b20b999';
  async function loadRules() {
    const {data,error}=await db().from('kv_store_66cb1054').select('value').eq('key','cms:published').maybeSingle();
    if(error)throw error;
    const rules=data?.value?.content?.bookingRules;
    if(!rules)return {wellnessHours:HOURS,wellnessDailyHours:MAX_DAILY_SLOTS};
    if(!Array.isArray(rules.wellnessHours)||!rules.wellnessHours.length||rules.wellnessHours.length>24||new Set(rules.wellnessHours).size!==rules.wellnessHours.length||rules.wellnessHours.some(hour=>!Number.isInteger(hour)||hour<0||hour>23)||!Number.isInteger(rules.wellnessDailyHours)||rules.wellnessDailyHours<1||rules.wellnessDailyHours>rules.wellnessHours.length)throw Error('Règles invalides');
    // Closed midday slots remain unavailable even if an older CMS document lists them.
    const wellnessHours=rules.wellnessHours.filter(hour=>![12,13,14].includes(hour));
    if(!wellnessHours.length)throw Error('Aucun créneau disponible');
    return {wellnessHours,wellnessDailyHours:rules.wellnessDailyHours};
  }
  app.get(`${prefix}/bookings`, async c=>{
    try {
      const bookings=[];let expected;
      for(let offset=0;offset<50000;offset+=500) {
        const {data,error,count}=await db().from('kv_store_2b20b999').select('key,value',{count:'exact'}).like('key','booking:%').order('key').range(offset,offset+499);
        if(error||!Array.isArray(data)||count===null||expected!==undefined&&expected!==count)throw Error('Calendar incomplete');
        expected=count;bookings.push(...data.map(row=>row.value));
        if(bookings.length===count) {
          const active=bookings.filter(row=>!['cancelled','rejected'].includes(row.status));
          if(active.some(row=>!validDate(row.date)||!Number.isInteger(row.hour)||row.hour<0||row.hour>23))throw Error('Invalid calendar');
          // Occupancy only: customer identities are never exposed publicly.
          return c.json({bookings:active.map(row=>({date:row.date,hour:row.hour}))});
        }
        if(data.length!==500)throw Error('Calendar incomplete');
      }
      throw Error('Calendar too large');
    } catch { return c.json({error:'Calendrier indisponible. Réessayez plus tard.'},503); }
  });
  async function create(c,batch) {
    try {
      const raw=await c.req.text();if(raw.length>4000)return c.json({error:'Demande trop volumineuse'},413);
      let body;try{body=JSON.parse(raw);}catch{return c.json({error:'Demande invalide'},400);}
      const {date,gite,clientName,clientEmail}=body,slots=batch?body.slots:[body.hour];
      const rules=await loadRules();
      if(!validDate(date)||!Object.hasOwn(GITES,gite)||typeof clientName!=='string'||!clientName.trim()||clientName.length>150||typeof clientEmail!=='string'||clientEmail.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(clientEmail)||!Array.isArray(slots)||slots.length<1||slots.length>24||new Set(slots).size!==slots.length||!slots.every(hour=>Number.isInteger(hour)&&rules.wellnessHours.includes(hour)))return c.json({error:'Date, créneaux ou coordonnées invalides'},400);
      if(slots.length>rules.wellnessDailyHours)return c.json({error:`Maximum ${rules.wellnessDailyHours} heure(s) de réservation par jour et par gîte.`},400);
      if(date < new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris'}).format(new Date()))return c.json({error:'La date de réservation est passée.'},400);
      // Civil date as used by the actual deployed calendar; never shift existing bookings.
      const bookings=slots.map(hour=>({id:crypto.randomUUID(),date,hour,gite,clientName:clientName.trim(),clientEmail:clientEmail.trim(),status:'accepted',createdAt:new Date().toISOString()}));
      const {data,error}=await db().rpc('soulor_create_wellness_group',{p_bookings:bookings});
      if(error)throw error;
      if(!data?.success)return c.json({error:data?.code==='daily_limit'?`Ce gîte a déjà atteint sa limite de ${rules.wellnessDailyHours} heure(s) pour cette journée.`:'Un créneau vient d’être réservé. Actualisez le calendrier.'},409);
      return c.json({success:true});
    } catch { return c.json({error:'Impossible d’enregistrer la réservation. Actualisez avant de réessayer.'},503); }
  }
  app.post(`${prefix}/bookings/batch`,c=>create(c,true));
  // Compatibility with already-open older clients, without allowing overwrites by caller-supplied IDs.
  app.post(`${prefix}/bookings`,c=>create(c,false));
}

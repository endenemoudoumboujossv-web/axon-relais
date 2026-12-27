(function(){
  'use strict';
  const KEY='aintdoc_phase1_v1';
  const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
  const blank=()=>({entries:[],invoices:[],folders:[],purchases:[]});
  let state=blank();
  try{const raw=localStorage.getItem(KEY);if(raw)state=Object.assign(blank(),JSON.parse(raw));}catch(e){}
  const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(state))}catch(e){}};
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money=(n,c)=>n?Number(n).toLocaleString('fr-FR')+' '+(c||''):'montant non renseigné';
  const today=()=>new Date().toISOString().slice(0,10);
  const uid=()=>Math.random().toString(36).slice(2,10)+Date.now().toString(36);
  const toast=(t)=>{const el=$('#toast');el.textContent=t;el.classList.add('show');setTimeout(()=>el.classList.remove('show'),1800)};
  const copy=async(t)=>{try{await navigator.clipboard.writeText(t);toast('Copié')}catch(e){const ta=document.createElement('textarea');ta.value=t;document.body.appendChild(ta);ta.select();document.execCommand('copy');ta.remove();toast('Copié')}};
  const curr=n=>'/agent/current/generated/aindoc-site/'+n;

  // Navigation
  $$('.tab').forEach(t=>t.addEventListener('click',()=>{
    $$('.tab').forEach(x=>x.classList.toggle('active',x===t));
    $$('.view').forEach(v=>v.classList.toggle('active',v.id==='view-'+t.dataset.view));
  }));

  // Entries
  const classify=e=>({prouve:!!(e.proof&&e.party&&e.amount&&e.due),declare:!e.proof,manque:!!e.missing});
  function entryHtml(e){
    const c=classify(e); const tags=[];
    if(c.prouve)tags.push('<span class="tag ok">preuve saisie</span>');
    if(!e.proof)tags.push('<span class="tag warn">déclaré seulement</span>');
    if(e.missing)tags.push('<span class="tag bad">manque : '+esc(e.missing)+'</span>');
    return `<div class="item"><div class="item-top"><strong>${esc(e.party||'Sans nom')} · ${esc(e.type)}</strong><span class="tag">${esc(e.due||'sans date')}</span></div><div class="small">${esc(typeLabel(e.type))} · ${esc(money(e.amount,e.currency))}${e.proof?' · preuve : '+esc(e.proof):''}</div>${e.note?'<div class="small" style="margin-top:5px">'+esc(e.note)+'</div>':''}<div style="margin-top:7px">${tags.join(' ')}</div></div>`;
  }
  function typeLabel(t){return ({commande:'Commande',promesse:'Promesse de paiement',facture:'Facture',document:'Document'}[t]||t)}
  function renderToday(){
    const entries=state.entries.slice().reverse();
    const p=entries.filter(e=>classify(e).prouve), d=entries.filter(e=>classify(e).declare&&!e.missing), m=entries.filter(e=>e.missing);
    $('#colProof').innerHTML=p.length?p.map(entryHtml).join(''):'<p class="empty">Aucune preuve saisie.</p>';
    $('#colDeclared').innerHTML=d.length?d.map(entryHtml).join(''):'<p class="empty">Rien de simplement déclaré.</p>';
    $('#colMissing').innerHTML=m.length?m.map(e=>`<div class="item"><strong>${esc(e.party||'Sans nom')}</strong><div class="small">${esc(e.missing)}</div></div>`).join(''):'<p class="empty">Aucun document manquant.</p>';
    $('#dayMeta').textContent=`${entries.length} élément${entries.length>1?'s':''} enregistré${entries.length>1?'s':''}. Dernière mise à jour : ${new Date().toLocaleString('fr-FR')}.`;
  }
  $('#entryForm').addEventListener('submit',ev=>{
    ev.preventDefault();
    const e={id:uid(),type:$('#eType').value,party:$('#eParty').value.trim(),amount:$('#eAmount').value.replace(/[^0-9.,-]/g,'').replace(',','.'),currency:$('#eCurrency').value,due:$('#eDue').value,proof:$('#eProof').value.trim(),missing:$('#eMissing').value.trim(),note:$('#eNote').value.trim(),createdAt:new Date().toISOString()};
    if(!e.party)return toast('Indiquez qui est concerné');
    if(e.amount&&Number(e.amount)<=0)return toast('Le montant doit être positif');
    state.entries.push(e);save();renderToday();renderMorning();renderRegister();ev.target.reset();$('#eCurrency').value='FCFA';toast('Ajouté à la fiche du jour');
  });

  // Morning
  function morningActions(){
    const list=[]; const t=today();
    state.entries.forEach(e=>{
      if(e.amount&&e.due&&e.due<=t&&e.type!=='document')list.push({kind:'Relancer / encaisser',label:`${e.party} · ${money(e.amount,e.currency)}`,entry:e,why:e.due<t?'échéance dépassée':'échéance aujourd’hui'});
      if(e.missing)list.push({kind:'Envoyer le document',label:`${e.party} · ${e.missing}`,entry:e,why:'pièce manquante'});
      if(!e.due&&e.party)list.push({kind:'Fixer une date',label:`${e.party} · ${e.type}`,entry:e,why:'aucune échéance'});
    });
    return list.slice(0,3);
  }
  function msgFor(a){
    if(!a)return 'Aucune action pour le moment. Ajoutez un élément dans le rituel du soir.';
    const e=a.entry; const amt=e.amount?money(e.amount,e.currency):'';
    if(a.kind==='Envoyer le document')return `Bonjour ${e.party},\n\nPour compléter votre dossier, il me manque : ${e.missing}.\nPouvez-vous me l’envoyer aujourd’hui ?\n\nMerci.`;
    if(a.kind==='Fixer une date')return `Bonjour ${e.party},\n\nNous avons parlé de : ${e.note||typeLabel(e.type)}.\nPouvez-vous me confirmer la date et le montant ?\n\nMerci.`;
    return `Bonjour ${e.party},\n\nJe me permets un rappel concernant ${amt||typeLabel(e.type)}${e.due?', prévu le '+e.due:''}.\nPouvez-vous me confirmer la date de règlement ?\n\nMerci.`;
  }
  function renderMorning(){
    const actions=morningActions(); const box=$('#morningActions');
    if(!actions.length){box.innerHTML='<p class="empty">Rien d’urgent. Ajoutez une promesse ou une échéance.</p>'}
    else box.innerHTML=actions.map((a,i)=>`<div class="action"><strong>${i+1}. ${esc(a.kind)}</strong><div>${esc(a.label)}</div><div class="small">${esc(a.why)}</div></div>`).join('');
    const sel=$('#msgSelect');sel.innerHTML=actions.length?actions.map((a,i)=>`<option value="${i}">${esc(a.kind)} — ${esc(a.entry.party)}</option>`).join(''):'<option value="">Aucune action</option>';
    sel.onchange=()=>{const a=actions[Number(sel.value)];$('#msgBox').textContent=msgFor(a)};
    $('#msgBox').textContent=msgFor(actions[0]);
  }
  $('#refreshMorning').addEventListener('click',()=>{renderMorning();toast('Actions recalculées')});
  $('#copyMsg').addEventListener('click',()=>copy($('#msgBox').textContent));

  // Invoice
  $('#invoiceForm').addEventListener('submit',ev=>{
    ev.preventDefault();const inv={id:uid(),number:$('#iNumber').value.trim()||'SANS-NUMÉRO',date:$('#iDate').value||today(),client:$('#iClient').value.trim(),amount:$('#iAmount').value,currency:$('#iCur').value,desc:$('#iDesc').value.trim()};
    if(!inv.client)return toast('Indiquez le client');
    const txt=`FICHE FACTURE — AintDoc\nNuméro : ${inv.number}\nDate : ${inv.date}\nClient : ${inv.client}\nMontant : ${money(inv.amount,inv.currency)}\nObjet : ${inv.desc||'non renseigné'}\n\nMention : fiche de préparation, à recopier dans votre outil de facturation. Aucune valeur fiscale automatique.`;
    $('#invoiceResult').textContent=txt;state.invoices.push(inv);save();renderRegister();toast('Fiche facture générée');
  });
  $('#copyInvoice').addEventListener('click',()=>copy($('#invoiceResult').textContent));

  // Folder
  const DOCS=['Pièce d’identité','Justificatif d’activité','Relevé ou preuve de revenus','Factures ou devis','Plan d’utilisation du financement','Attestation ou garantie demandée'];
  $('#dChecks').innerHTML=DOCS.map((d,i)=>`<label><input type="checkbox" value="${esc(d)}">${esc(d)}</label>`).join('');
  function renderFolder(f){
    if(!f){$('#folderBar').style.width='0%';$('#folderSummary').textContent='0 %';$('#folderResult').textContent='Aucun dossier enregistré.';return}
    const pct=f.checked?.length?Math.round(f.checked.length/DOCS.length*100):0;
    $('#folderBar').style.width=pct+'%';$('#folderSummary').textContent=`${pct} % — ${f.checked.length}/${DOCS.length} pièces réunies`;
    const missing=DOCS.filter(d=>!f.checked.includes(d));
    $('#folderResult').textContent=`DOSSIER — ${f.name}\nMontant demandé : ${money(f.amount,f.currency)}\nDate cible : ${f.deadline||'non renseignée'}\n\nPièces réunies :\n${f.checked.length?f.checked.map(x=>'✓ '+x).join('\n'):'aucune'}\n\nPièces manquantes :\n${missing.length?missing.map(x=>'• '+x).join('\n'):'aucune'}\n\nAucune promesse d’obtention de financement.`;
  }
  $('#folderForm').addEventListener('submit',ev=>{
    ev.preventDefault();const f={id:uid(),name:$('#dName').value.trim(),amount:$('#dAmount').value,currency:$('#dCur').value,deadline:$('#dDeadline').value,checked:$$('#dChecks input:checked').map(x=>x.value)};
    if(!f.name)return toast('Nommez le dossier');state.folders.push(f);save();renderFolder(f);renderRegister();toast('Dossier enregistré');
  });

  // Purchase
  $('#purchaseForm').addEventListener('submit',ev=>{
    ev.preventDefault();const p={id:uid(),need:$('#pNeed').value.trim(),budget:$('#pBudget').value,currency:$('#pCur').value,deadline:$('#pDeadline').value,supplier:$('#pSupplier').value.trim()};
    if(!p.need)return toast('Indiquez le besoin');
    const txt=`DEMANDE D’ACHAT — AintDoc\nBesoin : ${p.need}\nBudget déclaré : ${money(p.budget,p.currency)} (non vérifié)\nDélai souhaité : ${p.deadline||'non renseigné'}\nFournisseur envisagé : ${p.supplier||'non renseigné'}\n\nMerci d’indiquer : prix unitaire, délai, frais de livraison et conditions de paiement.`;
    $('#purchaseResult').textContent=txt;state.purchases.push(p);save();renderRegister();toast('Demande générée');
  });
  $('#copyPurchase').addEventListener('click',()=>copy($('#purchaseResult').textContent));

  // Register
  function renderRegister(){
    const {entries,invoices,folders,purchases}=state;
    $('#registerList').innerHTML=`<div class="grid3" style="margin-bottom:12px"><div class="mini card"><strong>${entries.length}</strong><div class="small">éléments Preuve</div></div><div class="mini card"><strong>${invoices.length}</strong><div class="small">fiches facture</div></div><div class="mini card"><strong>${folders.length}</strong><div class="small">dossiers</div></div></div>
    ${entries.length?'<h3>Preuve</h3>'+entries.slice().reverse().map(e=>`<div class="item"><div class="item-top"><strong>${esc(e.party||'Sans nom')}</strong><span class="tag">${esc(e.due||'sans date')}</span></div><div class="small">${esc(typeLabel(e.type))} · ${esc(money(e.amount,e.currency))} ${e.missing?'· manque : '+esc(e.missing):''}</div><div class="row" style="margin-top:7px"><button class="btn danger" data-del="${e.id}" type="button">Supprimer</button></div></div>`).join(''):'<p class="empty">Aucun élément Preuve.</p>'}
    ${purchases.length?'<h3 style="margin-top:18px">Demandes d’achat</h3>'+purchases.slice().reverse().map(p=>`<div class="item"><strong>${esc(p.need)}</strong><div class="small">${esc(money(p.budget,p.currency))} · ${esc(p.deadline||'sans délai')} · ${esc(p.supplier||'fournisseur non renseigné')}</div></div>`).join(''):''}`;
    $$('#registerList [data-del]').forEach(b=>b.onclick=()=>{state.entries=state.entries.filter(e=>e.id!==b.dataset.del);save();renderToday();renderMorning();renderRegister();toast('Élément supprimé')});
  }
  $('#exportData').addEventListener('click',()=>{const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='aintdoc-registre.json';a.click();URL.revokeObjectURL(a.href);toast('Export JSON prêt')});
  $('#clearData').addEventListener('click',()=>{if(confirm('Effacer tout le registre local AintDoc ?')){state=blank();save();renderToday();renderMorning();renderRegister();toast('Registre effacé')}});


  // ---- Devises monde ----
  const GROUPS = {
    'Afrique': [['XAF','FCFA CEMAC'],['XOF','FCFA UEMOA'],['NGN','Naira nigérian'],['ZAR','Rand sud-africain'],['KES','Shilling kényan'],['GHS','Cedi ghanéen'],['EGP','Livre égyptienne'],['MAD','Dirham marocain'],['DZD','Dinar algérien'],['TND','Dinar tunisien'],['ETB','Birr éthiopien'],['TZS','Shilling tanzanien'],['UGX','Shilling ougandais'],['RWF','Franc rwandais'],['CDF','Franc congolais'],['AOA','Kwanza angolais'],['MZN','Metical mozambicain'],['ZMW','Kwacha zambien'],['BWP','Pula botswanais'],['MUR','Roupie mauricienne'],['MGA','Ariary malgache']],
    'Asie & Moyen-Orient': [['CNY','Yuan chinois'],['JPY','Yen japonais'],['INR','Roupie indienne'],['KRW','Won sud-coréen'],['SGD','Dollar de Singapour'],['HKD','Dollar de Hong Kong'],['TWD','Dollar taïwanais'],['THB','Baht thaïlandais'],['VND','Dong vietnamien'],['IDR','Roupie indonésienne'],['MYR','Ringgit malaisien'],['PHP','Peso philippin'],['PKR','Roupie pakistanaise'],['BDT','Taka bangladais'],['LKR','Roupie srilankaise'],['AED','Dirham des Émirats'],['SAR','Riyal saoudien'],['QAR','Riyal qatari'],['KWD','Dinar koweïtien'],['TRY','Livre turque'],['ILS','Shekel israélien']],
    'Océanie': [['AUD','Dollar australien'],['NZD','Dollar néo-zélandais'],['FJD','Dollar fidjien'],['PGK','Kina papouane'],['WST','Tala samoan'],['TOP','Pa’anga tongan'],['VUV','Vatu vanuatuan'],['SBD','Dollar des Îles Salomon'],['XPF','Franc pacifique']],
    'Amérique du Nord': [['USD','Dollar américain'],['CAD','Dollar canadien'],['MXN','Peso mexicain'],['GTQ','Quetzal guatémaltèque'],['HNL','Lempira hondurien'],['NIO','Córdoba nicaraguayen'],['CRC','Colón costaricien'],['PAB','Balboa panaméen'],['DOP','Peso dominicain'],['JMD','Dollar jamaïcain'],['TTD','Dollar de Trinité'],['BSD','Dollar bahaméen'],['BBD','Dollar barbadien'],['BZD','Dollar bélizien'],['CUP','Peso cubain'],['HTG','Gourde haïtienne']],
    'Amérique du Sud': [['BRL','Real brésilien'],['ARS','Peso argentin'],['CLP','Peso chilien'],['COP','Peso colombien'],['PEN','Sol péruvien'],['UYU','Peso uruguayen'],['PYG','Guaraní paraguayen'],['BOB','Boliviano'],['VES','Bolívar vénézuélien'],['GYD','Dollar guyanais'],['SRD','Dollar surinamais']],
    'Europe': [['EUR','Euro'],['GBP','Livre sterling'],['CHF','Franc suisse'],['SEK','Couronne suédoise'],['NOK','Couronne norvégienne'],['DKK','Couronne danoise'],['PLN','Zloty polonais'],['CZK','Couronne tchèque'],['HUF','Forint hongrois'],['RON','Leu roumain'],['BGN','Lev bulgare'],['UAH','Hryvnia ukrainienne'],['ISK','Couronne islandaise']]
  };
  const FXKEY='aintdoc_fx_v1';
  let fxRates=null,fxMeta=null,fxManualRate=null;
  function populateCurrencies(){
    const selects=['#fxFrom','#fxTo','#eCurrency','#iCur','#dCur','#pCur'];
    selects.forEach(sel=>{const el=$(sel);if(!el)return;const current=el.value;el.innerHTML='';Object.entries(GROUPS).forEach(([g,list])=>{const og=document.createElement('optgroup');og.label=g;list.forEach(([code,label])=>{const o=document.createElement('option');o.value=code;o.textContent=code+' — '+label;og.appendChild(o)});el.appendChild(og)});if(current&&[...el.options].some(o=>o.value===current))el.value=current;});
    if($('#fxFrom'))$('#fxFrom').value='EUR';if($('#fxTo'))$('#fxTo').value='USD';if($('#eCurrency'))$('#eCurrency').value='XAF';if($('#iCur'))$('#iCur').value='EUR';if($('#dCur'))$('#dCur').value='XAF';if($('#pCur'))$('#pCur').value='XAF';
  }
  function applyRates(d,fromCache){fxRates=d.rates;fxMeta={updated:d.time_last_update_utc||d.updated||'',provider:d.provider||'cache local',count:Object.keys(d.rates).length};if(!fromCache){try{localStorage.setItem(FXKEY,JSON.stringify({rates:d.rates,meta:fxMeta,fetchedAt:Date.now()}))}catch(e){}}const s=$('#fxStatus');if(s)s.textContent='Taux du '+fxMeta.updated+' · '+fxMeta.count+' devises · source : '+fxMeta.provider+(fromCache?' (cache local)':'');convertFx();}
  async function loadRates(force){
    const s=$('#fxStatus');
    if(!force){try{const raw=localStorage.getItem(FXKEY);if(raw){const c=JSON.parse(raw);if(c&&c.rates&&Date.now()-c.fetchedAt<86400000){applyRates({rates:c.rates,time_last_update_utc:c.meta.updated,provider:c.meta.provider},true);return}}}catch(e){}}
    if(s)s.textContent='Chargement des taux en ligne…';
    try{const r=await fetch('https://open.er-api.com/v6/latest/EUR');const d=await r.json();if(d.result!=='success'||!d.rates)throw new Error('bad');applyRates(d,false);}catch(e){if(s)s.textContent='Taux en ligne indisponibles. Utilisez le taux manuel de secours.';if(fxRates)convertFx();}
  }
  function convertFx(manual){
    const amount=Number(String($('#fxAmount').value).replace(',','.'));const from=$('#fxFrom').value,to=$('#fxTo').value,proj=$('#fxProject').value.trim();
    if(!amount||amount<=0)return $('#fxResult').textContent='Saisissez un montant positif.';
    let rate=null,note='';
    if(manual&&manual>0){rate=manual;note='Taux manuel saisi · conversion indicative';}
    else if(fxRates&&fxRates[from]&&fxRates[to]){rate=fxRates[to]/fxRates[from];note='Taux du '+fxMeta.updated+' · source : '+fxMeta.provider;}
    else return $('#fxResult').textContent='Taux indisponible. Saisissez le taux manuel ou actualisez.';
    const out=amount*rate;
    $('#fxResult').textContent=(proj?'PROJET : '+proj+'\n':'')+amount.toLocaleString('fr-FR')+' '+from+' = '+out.toLocaleString('fr-FR',{maximumFractionDigits:4})+' '+to+'\nTaux : 1 '+from+' = '+rate.toLocaleString('fr-FR',{maximumFractionDigits:6})+' '+to+'\n'+note+'\n\nConversion indicative, hors frais bancaires. AintDoc ne réalise aucune opération de change et ne détient aucun fonds.';
  }
  function initFx(){
    populateCurrencies();
    const f=$('#fxForm');if(f)f.addEventListener('submit',e=>{e.preventDefault();fxManualRate=null;convertFx();});
    const r=$('#fxRefresh');if(r)r.addEventListener('click',()=>{fxManualRate=null;loadRates(true);});
    const m=$('#fxManualBtn');if(m)m.addEventListener('click',()=>{fxManualRate=Number(String($('#fxManual').value).replace(',','.'));convertFx(fxManualRate);});
    const c=$('#fxCopy');if(c)c.addEventListener('click',()=>copy($('#fxResult').textContent));
    loadRates(false);
  }

  // Init
  initFx();
  renderToday();renderMorning();renderRegister();renderFolder(state.folders[state.folders.length-1]);
  // Default date labels
  const now=new Date();const local=new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10);
  if($('#iDate'))$('#iDate').value=local;
})();

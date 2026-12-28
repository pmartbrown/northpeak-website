/* Loan recovery package builder. Vanilla JS, no dependencies. */
(function(){
  // Drop the live Calendly / Cal.com / Google Calendar intake URL here when it arrives.
  // Example: var INTAKE_BOOKING_URL = "https://cal.com/northpeak/intake";
  var INTAKE_BOOKING_URL = "";

  var root=document.body;
  if(!root.classList.contains('lender'))return;

  function stayOnLoanRecoveryTop(e){
    e.preventDefault();
    var reduce=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({top:0,behavior:reduce?'auto':'smooth'});
    if(history.replaceState)history.replaceState(null,'',location.pathname+location.search);
  }
  var logo=document.querySelector('.lr-logo');
  if(logo)logo.addEventListener('click',stayOnLoanRecoveryTop);
  document.querySelectorAll('.lr-header nav a[href="/loan-recovery/"]').forEach(function(a){
    a.addEventListener('click',stayOnLoanRecoveryTop);
  });

  var API_BASE='https://northpeak-forms.aged-field-fe53.workers.dev';
  var SUBMIT_PATH='/api/submissions';
  var TURNSTILE_SITEKEY='0x4AAAAAAHFMHBPH1vXYSbMX';
  var TURNSTILE_SRC='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  var turnstileLoading=null;
  function loadTurnstile(){
    if(window.turnstile&&typeof window.turnstile.render==='function')return Promise.resolve();
    if(turnstileLoading)return turnstileLoading;
    turnstileLoading=new Promise(function(resolve,reject){
      function ready(){return !!(window.turnstile&&typeof window.turnstile.render==='function')}
      function waitReady(){
        var n=0;
        (function tick(){
          if(ready()){resolve();return}
          if(++n>100){reject(new Error('turnstile'));return}
          setTimeout(tick,50);
        })();
      }
      var existing=document.querySelector('script[data-np-turnstile]');
      if(existing){
        if(ready()){resolve();return}
        existing.addEventListener('load',waitReady);
        existing.addEventListener('error',reject);
        return;
      }
      var s=document.createElement('script');
      s.src=TURNSTILE_SRC;
      s.async=true;
      s.defer=true;
      s.setAttribute('data-np-turnstile','1');
      s.onload=waitReady;
      s.onerror=reject;
      document.head.appendChild(s);
    });
    return turnstileLoading;
  }
  function resetTurnstile(form){
    form._npTurnstileToken='';
    if(window.turnstile&&form._npTurnstileId!=null){
      try{window.turnstile.reset(form._npTurnstileId)}catch(e){}
    }
  }
  function mountTurnstile(form){
    if(!form)return;
    var wrap=form.querySelector('.np-turnstile');
    if(!wrap){
      wrap=document.createElement('div');
      wrap.className='np-turnstile';
      wrap.style.margin='.85rem 0 .35rem';
      var err=form.querySelector('.err');
      var actions=form.querySelector('.lr-form-actions');
      var btn=form.querySelector('[type=submit]');
      if(err)form.insertBefore(wrap,err);
      else if(actions)form.insertBefore(wrap,actions);
      else if(btn)form.insertBefore(wrap,btn);
      else form.appendChild(wrap);
      var errEl=form.querySelector('.err');
      if(errEl&&wrap.parentNode)wrap.parentNode.insertBefore(errEl,wrap.nextSibling);
    }
    form._npTurnstileToken=form._npTurnstileToken||'';
    loadTurnstile().then(function(){
      if(form._npTurnstileId!=null)return;
      form._npTurnstileId=window.turnstile.render(wrap,{
        sitekey:TURNSTILE_SITEKEY,
        theme:'auto',
        callback:function(token){form._npTurnstileToken=token||''},
        'expired-callback':function(){form._npTurnstileToken=''},
        'error-callback':function(){form._npTurnstileToken=''}
      });
    }).catch(function(){});
  }

  var state={core:null,strategy:false,addons:{}};
  var tray=document.getElementById('lr-tray');
  var traySel=document.getElementById('lr-tray-sel');
  var trayTotal=document.getElementById('lr-tray-total');
  var live=document.getElementById('lr-live-summary');
  var bookTotal=document.getElementById('lr-book-total');
  var bookNotes=document.getElementById('lr-book-notes');
  var emailBtn=document.getElementById('lr-email-btn');
  var bookBtn=document.getElementById('lr-book-btn');
  var bookLive=document.getElementById('lr-booking-live');
  var bookEmail=document.getElementById('lr-booking-email');
  var embed=document.getElementById('lr-book-embed');
  var copyBtn=document.getElementById('lr-copy');
  var copyStatus=document.getElementById('lr-copy-status');
  var formSel=document.getElementById('lr-form-selection');
  var demandExtra=document.querySelector('[data-demand-extra]');
  var demandOut=document.getElementById('lr-demand-extra-out');
  var strategyCard=document.getElementById('strategy-session');
  var titleAmt=document.getElementById('lr-title-amt');
  var titleMod=document.getElementById('lr-title-mod');
  var titleName=document.getElementById('lr-title-name');
  var titleCopy=document.getElementById('lr-title-copy');
  var bgAmt=document.getElementById('lr-bg-amt');
  var bgMod=document.getElementById('lr-bg-mod');
  var bgNote=document.getElementById('lr-bg-note');
  var docAmt=document.getElementById('lr-doc-amt');
  var docMod=document.getElementById('lr-doc-mod');
  var docNote=document.getElementById('lr-doc-note');
  var filterNote=document.getElementById('lr-addon-filter-note');
  var titleIncluded=document.getElementById('lr-title-included');
  var bgIncluded=document.getElementById('lr-bg-included');
  var docIncluded=document.getElementById('lr-doc-included');
  var userTier={background:'basic',docprep:'customized',recording:'erecording',litigation:'handoff'};
  var BG_NOTE_DEFAULT='Basic dropped from $280. Basic is already included in Essential, Plus, and Full; the standalone option is for a la carte buyers.';
  var DOC_NOTE_DEFAULT='Demand letters, notices of default, and payoff statements are already covered by those add-ons. Use this for customized agreements or complex recorded instruments.';

  function money(n){return '$'+Number(n).toLocaleString('en-US')}
  function headerOffset(){
    var header=document.querySelector('.lr-header');
    return (header?Math.ceil(header.getBoundingClientRect().height):84)+12;
  }
  function scrollToId(id){
    var el=document.getElementById(id);if(!el)return;
    var top=el.getBoundingClientRect().top+window.pageYOffset-headerOffset();
    window.scrollTo({top:Math.max(0,top),behavior:'smooth'});
  }
  function coreCard(id){return document.querySelector('.lr-core[data-core="'+id+'"]')}
  function addonEl(id){return document.querySelector('[data-addon="'+id+'"]')}
  function selectedTier(card){
    if(!card)return null;
    return card.querySelector('.lr-pill.is-on:not([hidden])')||card.querySelector('.lr-pill:not([hidden])');
  }
  function packageName(){
    if(state.core==='essential')return 'Essential';
    if(state.core==='plus')return 'Plus';
    if(state.core==='full')return 'Full';
    return '';
  }
  function pillPriceText(pill){
    if(!pill)return '';
    var price=pill.getAttribute('data-price')||'0';
    return '$'+price+(pill.getAttribute('data-plus')==='1'?'+':'');
  }
  function setActivePill(card,tier){
    if(!card)return;
    var pills=card.querySelectorAll('.lr-pill');
    var chosen=null;
    pills.forEach(function(p){
      if(!chosen&&!p.hidden&&p.getAttribute('data-tier')===tier)chosen=p;
    });
    if(!chosen){
      pills.forEach(function(p){if(!chosen&&!p.hidden)chosen=p});
    }
    pills.forEach(function(p){p.classList.toggle('is-on',p===chosen)});
  }
  function setPillHidden(card,tier,hide){
    if(!card)return;
    var pill=card.querySelector('.lr-pill[data-tier="'+tier+'"]');
    if(!pill)return;
    pill.hidden=!!hide;
    pill.setAttribute('aria-hidden',hide?'true':'false');
  }
  function deselectAddon(id){
    if(!state.addons[id])return;
    state.addons[id]=false;
    var el=addonEl(id);
    if(el){
      el.classList.remove('is-selected');
      el.setAttribute('aria-checked','false');
    }
  }
  function setAddonHidden(id,hide){
    var el=addonEl(id);
    if(!el)return;
    el.hidden=!!hide;
    if(hide)deselectAddon(id);
  }
  function setIncludedBadge(el,show){
    if(el)el.hidden=!show;
  }
  function refreshTierCard(card,amtEl,modEl,modText){
    var pill=selectedTier(card);
    if(amtEl)amtEl.textContent=pillPriceText(pill);
    if(modEl&&modText)modEl.textContent=modText;
  }
  function extraCount(){
    return Math.max(0,Math.min(20,parseInt((demandExtra&&demandExtra.value)||'0',10)||0));
  }
  function setExtra(n){
    n=Math.max(0,Math.min(20,n));
    if(demandExtra)demandExtra.value=String(n);
    if(demandOut)demandOut.textContent=String(n);
    if(n>0)setAddon('demand',true);else renderSummary();
  }
  function hasCorePackage(){
    return !!(state.core&&state.core!=='skip');
  }
  function titlePrice(){
    return hasCorePackage()?100:150;
  }
  function refreshTitleCard(){
    var packaged=hasCorePackage();
    if(titleName)titleName.textContent=packaged?'Extra / Refreshed Title & Lien Check':'Title & Lien Position Check';
    if(titleAmt)titleAmt.textContent=packaged?'$100':'$150';
    if(titleMod)titleMod.textContent=packaged?'$100 Extra / Refreshed Title & Lien Check':'$150 standalone · $100 when added to a package';
    if(titleCopy)titleCopy.textContent=packaged
      ?'Your selected package already includes 1 title & lien check — add this only for an extra property or later refresh.'
      :'Review of available records to identify lien position and senior encumbrances. When a core package is selected, this add-on covers an extra property, extra county, or refresh at $100. Standalone is $150.';
    setIncludedBadge(titleIncluded,packaged);
  }
  function applyAddonFilters(){
    var packaged=hasCorePackage();
    var core=packaged?state.core:null;
    var hideDemand=core==='plus'||core==='full';
    var hideWatch=core==='plus'||core==='full';
    var hidePayoff=core==='full';
    var bg=addonEl('background');
    var doc=addonEl('docprep');
    var bgWasBasic=!!(bg&&bg.querySelector('.lr-pill.is-on[data-tier="basic"]'));
    var docWasCustom=!!(doc&&doc.querySelector('.lr-pill.is-on[data-tier="customized"]'));

    setPillHidden(bg,'basic',packaged);
    setPillHidden(doc,'customized',core==='full');

    if(packaged){
      var bgWant=userTier.background==='basic'?'expanded':userTier.background;
      setActivePill(bg,bgWant);
      if(bgWasBasic)deselectAddon('background');
    }else{
      setActivePill(bg,userTier.background||'basic');
    }

    if(core==='full'){
      var docWant=userTier.docprep==='customized'?'complex':userTier.docprep;
      setActivePill(doc,docWant);
      if(docWasCustom)deselectAddon('docprep');
    }else{
      setActivePill(doc,userTier.docprep||'customized');
    }

    setAddonHidden('demand',hideDemand);
    setAddonHidden('watch',hideWatch);
    setAddonHidden('payoff',hidePayoff);
    if(hideDemand){
      if(demandExtra)demandExtra.value='0';
      if(demandOut)demandOut.textContent='0';
    }

    refreshTitleCard();
    if(packaged){
      refreshTierCard(bg,bgAmt,bgMod,'Expanded $450 · Comprehensive $650+');
      if(bgNote)bgNote.textContent='Basic is included in '+packageName()+' — upgrade to Expanded or Comprehensive.';
    }else{
      refreshTierCard(bg,bgAmt,bgMod,'Standalone Basic $195 · Expanded $450 · Comprehensive $650+');
      if(bgNote)bgNote.textContent=BG_NOTE_DEFAULT;
    }
    setIncludedBadge(bgIncluded,packaged);
    if(core==='full'){
      refreshTierCard(doc,docAmt,docMod,'Complex / Recorded Instrument $650+');
      if(docNote)docNote.textContent='Customized Agreement is included in Full — Complex / Recorded Instrument remains available.';
    }else{
      refreshTierCard(doc,docAmt,docMod,'Customized Agreement $450 · Complex / Recorded Instrument $650+');
      if(docNote)docNote.textContent=DOC_NOTE_DEFAULT;
    }
    setIncludedBadge(docIncluded,core==='full');
    if(filterNote)filterNote.hidden=!packaged;
  }
  function addonInfo(id){
    var el=addonEl(id);if(!el)return null;
    var name=el.getAttribute('data-name')||id;
    var hourly=el.getAttribute('data-hourly')==='1';
    var plus=el.getAttribute('data-plus')==='1';
    var quoted=el.getAttribute('data-quoted')==='1';
    var flags=(el.getAttribute('data-flags')||'').split(/\s+/).filter(Boolean);
    var price=parseInt(el.getAttribute('data-price')||'0',10)||0;
    var label=name;
    if(el.getAttribute('data-tiered')==='1'){
      var pill=selectedTier(el);
      if(pill){
        price=parseInt(pill.getAttribute('data-price')||'0',10)||0;
        plus=pill.getAttribute('data-plus')==='1';
        quoted=pill.getAttribute('data-quoted')==='1';
        label=name+' — '+(pill.getAttribute('data-label')||pill.textContent);
      }
    }
    if(id==='demand'){
      var extra=extraCount();
      price=299+(extra*99);
      if(extra)label=name+' (+'+extra+' extra notice'+(extra===1?'':'s')+')';
    }
    if(id==='title'){
      price=titlePrice();
      label=hasCorePackage()?'Extra / Refreshed Title & Lien Check':'Standalone Title / Lien Position Check';
    }
    return {id:id,name:name,label:label,price:price,plus:plus,quoted:quoted,hourly:hourly,flags:flags};
  }
  function strategyInfo(){
    if(!state.strategy||!strategyCard)return null;
    return {
      id:'strategy',
      name:strategyCard.getAttribute('data-name')||'45-Min Strategy Session & Written Action Plan',
      price:parseInt(strategyCard.getAttribute('data-price')||'495',10)||495
    };
  }
  function selection(){
    var core=null;
    if(state.core&&state.core!=='skip'){
      var card=coreCard(state.core);
      if(card)core={id:state.core,name:card.getAttribute('data-name'),price:parseInt(card.getAttribute('data-price')||'0',10)||0,flags:(card.getAttribute('data-flags')||'').split(/\s+/).filter(Boolean)};
    }
    var strategy=strategyInfo();
    var addons=Object.keys(state.addons).filter(function(id){return state.addons[id]}).map(addonInfo).filter(Boolean);
    var total=0,plus=false,quoted=false,contingency=false,county=false,hourly=false;
    if(core){total+=core.price;if(core.flags.indexOf('contingency')>=0)contingency=true}
    if(strategy)total+=strategy.price;
    addons.forEach(function(a){
      if(a.hourly){hourly=true;return}
      total+=a.price;if(a.plus)plus=true;if(a.quoted)quoted=true;
      if(a.flags.indexOf('county')>=0)county=true;
    });
    return {core:core,skip:state.core==='skip',strategy:strategy,addons:addons,total:total,plus:plus,quoted:quoted,contingency:contingency,county:county,hourly:hourly};
  }
  function notes(sel){
    var n=[];
    if(sel.contingency)n.push('+ contingency');
    if(sel.county)n.push('+ county/filing fees');
    if(sel.quoted||sel.hourly||sel.plus)n.push('quoted after intake');
    return n;
  }
  function totalLine(sel){
    if(!sel.core&&!sel.skip&&!sel.strategy&&!sel.addons.length)return 'Estimated upfront: —';
    var line='Estimated upfront: '+money(sel.total)+(sel.plus||sel.quoted?'+':'');
    var n=notes(sel);if(n.length)line+=' ('+n.join(', ')+')';
    if(sel.hourly)line+=' · hourly work quoted after intake';
    return line;
  }
  function fieldVal(id){
    var el=document.getElementById(id);
    return el?String(el.value||'').trim():'';
  }
  function hasSelection(sel){
    return !!(sel.core||sel.skip||sel.strategy||sel.addons.length);
  }
  function summaryText(){
    var sel=selection();
    var lines=['North Peak Recovery — loan recovery selection',''];
    var name=fieldVal('l-n');
    var email=fieldVal('l-e');
    var phone=fieldVal('l-p');
    var company=fieldVal('l-co');
    var st=document.getElementById('l-st');
    var stateName=st&&st.value?st.options[st.selectedIndex].text:'';
    var bal=fieldVal('l-a');
    var status=fieldVal('l-s');
    var details=fieldVal('l-d');
    if(name)lines.push('Name: '+name);
    if(company)lines.push('Company: '+company);
    if(email)lines.push('Email: '+email);
    if(phone)lines.push('Phone: '+phone);
    if(stateName)lines.push('Property state: '+stateName);
    if(bal)lines.push('Approx. balance: '+bal);
    if(status)lines.push('Loan status: '+status);
    if(details)lines.push('Notes: '+details);
    if(name||company||email||phone||stateName||bal||status||details)lines.push('');
    if(sel.core)lines.push('Core package: '+sel.core.name+' ('+money(sel.core.price)+(sel.contingency?' upfront + contingency':'')+')');
    else if(sel.skip)lines.push('Core package: Add-ons / hourly only (skipped core package)');
    else lines.push('Core package: none selected');
    if(sel.strategy)lines.push('Strategy session: '+sel.strategy.name+' ('+money(sel.strategy.price)+' flat)'+(sel.core?' · added alongside package':' · advice-only booking'));
    else lines.push('Strategy session: none');
    if(sel.addons.length){
      lines.push('Add-ons:');
      sel.addons.forEach(function(a){lines.push('- '+a.label+(a.hourly?'':' ('+money(a.price)+(a.plus?'+':'')+')'))});
    }else lines.push('Add-ons: none');
    lines.push(totalLine(sel));
    if(sel.strategy)lines.push('After payment: book a 15-min free prep call so our team can prepare for your full Strategy Session.');
    else if(kickoffRequested())lines.push('Also requested: free 15-minute intake call.');
    lines.push('');
    lines.push('Free initial intake consult. Written agreement before any paid work begins.');
    lines.push('North Peak Recovery is not a law firm and does not provide legal advice, court filings, or legal representation.');
    return lines.join('\n');
  }
  function bookingHref(text){
    if(!INTAKE_BOOKING_URL)return '';
    var url=INTAKE_BOOKING_URL;
    var join=url.indexOf('?')>=0?'&':'?';
    return url+join+'notes='+encodeURIComponent(text||summaryText());
  }
  function mailHref(text){
    return 'mailto:paul@northpeakrecovery.com?subject='+encodeURIComponent('Loan recovery intake — package selection')+'&body='+encodeURIComponent(text||summaryText());
  }
  function applyBookingLinks(){
    var text=summaryText();
    var booked=bookingHref(text);
    var mail=mailHref(text);
    document.querySelectorAll('.lr-book-link').forEach(function(a){
      if(booked){
        a.setAttribute('href',booked);
        a.setAttribute('target','_blank');
        a.setAttribute('rel','noopener');
      }else if(a.getAttribute('data-fallback')==='mail'){
        a.setAttribute('href',mail);
        a.removeAttribute('target');
      }else{
        a.setAttribute('href',a.getAttribute('data-anchor')||'#book-intake-call');
        a.removeAttribute('target');
      }
    });
    if(emailBtn)emailBtn.setAttribute('href',mail);
    if(bookBtn&&booked)bookBtn.setAttribute('href',booked);
    if(INTAKE_BOOKING_URL&&embed&&!embed.dataset.ready){
      embed.hidden=false;
      embed.innerHTML='<iframe title="Pick a time for your free 15-minute intake call" src="'+INTAKE_BOOKING_URL.replace(/"/g,'')+'" loading="lazy"></iframe>';
      embed.dataset.ready='1';
    }
  }
  function renderSummary(){
    var sel=selection();
    refreshTitleCard();
    var bg=addonEl('background');
    var doc=addonEl('docprep');
    if(hasCorePackage())refreshTierCard(bg,bgAmt,bgMod,'Expanded $450 · Comprehensive $650+');
    else refreshTierCard(bg,bgAmt,bgMod,'Standalone Basic $195 · Expanded $450 · Comprehensive $650+');
    if(state.core==='full')refreshTierCard(doc,docAmt,docMod,'Complex / Recorded Instrument $650+');
    else refreshTierCard(doc,docAmt,docMod,'Customized Agreement $450 · Complex / Recorded Instrument $650+');
    var html='';
    if(!hasSelection(sel)){
      html='<p class="lr-sum-empty">No package selected yet. You can still book a free 15-minute intake call.</p>';
    }else{
      if(sel.core)html+='<div class="lr-sum-row"><span>'+sel.core.name+'</span><span>'+money(sel.core.price)+(sel.contingency?' + cont.':'')+'</span></div>';
      else if(sel.skip)html+='<div class="lr-sum-row"><span>Add-ons / hourly only</span><span>—</span></div>';
      if(sel.strategy)html+='<div class="lr-sum-row"><span>'+sel.strategy.name+(sel.core?' · with package':' · advice only')+'</span><span>'+money(sel.strategy.price)+'</span></div>';
      sel.addons.forEach(function(a){
        html+='<div class="lr-sum-row"><span>'+a.label+'</span><span>'+(a.hourly?'Hourly':money(a.price)+(a.plus?'+':''))+'</span></div>';
      });
    }
    if(live)live.innerHTML=html;
    var tot=totalLine(sel);
    if(bookTotal)bookTotal.textContent=tot;
    if(bookNotes){
      var n=notes(sel);
      bookNotes.textContent=n.length?n.join(' · '):'Public rates. Nothing is charged on this page.';
    }
    if(traySel){
      var bits=[];
      if(sel.core)bits.push(sel.core.name);
      else if(sel.skip)bits.push('Add-ons / hourly only');
      if(sel.strategy)bits.push('Strategy Session');
      if(sel.addons.length)bits.push(sel.addons.length+' add-on'+(sel.addons.length===1?'':'s'));
      traySel.textContent=bits.length?bits.join(' + '):'No package selected yet';
    }
    if(trayTotal)trayTotal.textContent=tot;
    if(tray)tray.hidden=!hasSelection(sel);
    document.body.classList.toggle('lr-tray-on',!!(tray&&!tray.hidden));
    var text=summaryText();
    if(formSel)formSel.value=text;
    applyBookingLinks();
  }
  function setCore(id,scroll){
    if(state.core===id)state.core=null;else state.core=id;
    document.querySelectorAll('.lr-core').forEach(function(card){
      var on=card.getAttribute('data-core')===state.core;
      card.classList.toggle('is-selected',on);
      var btn=card.querySelector('.lr-select');
      if(btn){
        btn.setAttribute('aria-pressed',on?'true':'false');
        btn.textContent=on?'Selected':('Select '+card.getAttribute('data-name'));
      }
    });
    document.querySelectorAll('[data-select-core]').forEach(function(btn){
      if(btn.classList.contains('lr-select'))return;
      var on=btn.getAttribute('data-select-core')===state.core;
      btn.classList.toggle('is-selected',on);
      btn.setAttribute('aria-pressed',on?'true':'false');
    });
    applyAddonFilters();
    renderSummary();
    if(scroll)scrollToId('core-packages');
  }
  function setStrategy(on,scroll){
    state.strategy=!!on;
    if(strategyCard)strategyCard.classList.toggle('is-selected',state.strategy);
    document.querySelectorAll('[data-select-strategy]').forEach(function(btn){
      btn.classList.toggle('is-selected',state.strategy);
      btn.setAttribute('aria-pressed',state.strategy?'true':'false');
      if(btn.classList.contains('lr-strategy-select'))btn.textContent=state.strategy?'Selected':'Select Strategy Session';
    });
    renderSummary();
    if(scroll)scrollToId('strategy-session');
  }
  function setAddon(id,on){
    var el=addonEl(id);
    if(el&&el.hidden)on=false;
    state.addons[id]=!!on;
    if(el){
      el.classList.toggle('is-selected',!!on);
      el.setAttribute('aria-checked',on?'true':'false');
    }
    renderSummary();
  }
  function toggleAddon(id){
    var el=addonEl(id);
    if(el&&el.hidden)return;
    setAddon(id,!state.addons[id]);
  }
  function isStopTarget(t){
    return !!(t.closest('[data-stop], details, summary, a, button, input, select, textarea, label'));
  }

  document.querySelectorAll('[data-select-core]').forEach(function(btn){
    btn.addEventListener('click',function(e){
      e.preventDefault();
      var id=btn.getAttribute('data-select-core');
      var fromMatch=btn.classList.contains('lr-match')||btn.classList.contains('lr-match-main')||btn.classList.contains('lr-match-alt');
      if(fromMatch){state.core=null;setCore(id,true);return}
      setCore(id,false);
    });
  });
  document.querySelectorAll('[data-select-strategy]').forEach(function(btn){
    btn.addEventListener('click',function(e){
      e.preventDefault();
      var fromMatch=btn.classList.contains('lr-match-alt');
      if(fromMatch){setStrategy(true,true);return}
      setStrategy(!state.strategy,false);
    });
  });
  document.querySelectorAll('.lr-addon, .lr-mini').forEach(function(card){
    card.setAttribute('role','checkbox');
    card.setAttribute('tabindex','0');
    card.setAttribute('aria-checked','false');
    card.addEventListener('click',function(e){
      if(isStopTarget(e.target) && !e.target.classList.contains('lr-check'))return;
      toggleAddon(card.getAttribute('data-addon'));
    });
    card.addEventListener('keydown',function(e){
      if(e.key===' '||e.key==='Enter'){
        if(e.target!==card)return;
        e.preventDefault();
        toggleAddon(card.getAttribute('data-addon'));
      }
    });
  });
  document.querySelectorAll('.lr-pill').forEach(function(pill){
    pill.addEventListener('click',function(e){
      e.preventDefault();
      e.stopPropagation();
      var card=pill.closest('.lr-addon');if(!card||pill.hidden)return;
      var addonId=card.getAttribute('data-addon');
      userTier[addonId]=pill.getAttribute('data-tier');
      card.querySelectorAll('.lr-pill').forEach(function(p){p.classList.toggle('is-on',p===pill)});
      setAddon(addonId,true);
    });
  });
  document.querySelectorAll('[data-step]').forEach(function(btn){
    btn.addEventListener('click',function(e){
      e.preventDefault();
      e.stopPropagation();
      setExtra(extraCount()+(parseInt(btn.getAttribute('data-step'),10)||0));
    });
  });
  ['l-n','l-e','l-p','l-co','l-st','l-a','l-s','l-d'].forEach(function(id){
    var el=document.getElementById(id);if(!el)return;
    el.addEventListener('input',renderSummary);
    el.addEventListener('change',renderSummary);
  });
  if(copyBtn)copyBtn.addEventListener('click',function(){
    var text=summaryText();
    function done(){if(copyStatus)copyStatus.textContent='Selection summary copied.'}
    if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(text).then(done).catch(function(){fallback()});
    else fallback();
    function fallback(){
      var ta=document.createElement('textarea');ta.value=text;document.body.appendChild(ta);ta.select();
      try{document.execCommand('copy');done()}catch(e){if(copyStatus)copyStatus.textContent='Copy failed. Select the summary text instead.'}
      ta.remove();
    }
  });
  document.querySelectorAll('a[href="#book-intake-call"],a[href="#package-builder"]').forEach(function(a){
    a.addEventListener('click',function(e){
      if(INTAKE_BOOKING_URL && a.classList.contains('lr-book-link'))return;
      var id=a.getAttribute('href').slice(1);
      if(!document.getElementById(id))return;
      e.preventDefault();renderSummary();scrollToId(id);
    });
  });

  var form=document.querySelector('form.lead');
  if(form){
    try{mountTurnstile(form)}catch(e){}
    form.addEventListener('submit',function(e){
      e.preventDefault();
      var err=form.querySelector('.err');if(err)err.textContent='';
      renderSummary();
      if(!form.checkValidity()){form.reportValidity();return}
      var token=form._npTurnstileToken||'';
      if(!token){
        if(err)err.textContent='Please complete the quick security check above and try again.';
        return;
      }
      var btn=form.querySelector('[type=submit]');
      var btnText=btn?btn.textContent:'Schedule 15 Min Free Call';
      if(btn){btn.disabled=true;btn.textContent='Sending…'}
      var fd=new FormData(form);
      fd.append('source','northpeak');
      fd.append('page',location.pathname);
      fd.append('turnstileToken',token);
      fetch(API_BASE+SUBMIT_PATH,{method:'POST',body:fd,credentials:'same-origin'}).then(function(r){
        return r.json().then(function(d){return {ok:r.ok,data:d||{}}}).catch(function(){return {ok:r.ok,data:{}}});
      }).then(function(res){
        resetTurnstile(form);
        if(!res.ok){
          var msg=(res.data&&typeof res.data.error==='string'&&res.data.error)?res.data.error:'Something went wrong sending this. Please try again, or email paul@northpeakrecovery.com.';
          throw msg;
        }
        var t=document.createElement('div');t.className='thanks';t.setAttribute('role','status');t.tabIndex=-1;
        var extra=INTAKE_BOOKING_URL?'<p><a class="lr-btn lr-btn-book lr-book-link" data-fallback="mail" href="'+bookingHref()+'">Book a free 15-minute intake call</a></p>':'<p><a class="lr-btn lr-btn-book" href="'+mailHref()+'">Email this selection to our team</a></p>';
        t.innerHTML='<h3>Thank you. Our team has your selection.</h3><p>Our team will review the loan notes and follow up about the free 15-minute intake call. A written agreement is required before any paid work begins.</p>'+extra;
        form.replaceWith(t);t.focus();
        applyBookingLinks();
      }).catch(function(msg){
        resetTurnstile(form);
        if(btn){btn.disabled=false;btn.textContent=btnText}
        if(err)err.textContent=(typeof msg==='string'&&msg)?msg:'Something went wrong sending this. Please try again, or email paul@northpeakrecovery.com.';
      });
    });
  }

  if(INTAKE_BOOKING_URL){
    if(bookLive)bookLive.hidden=false;
    if(bookEmail)bookEmail.hidden=true;
  }else{
    if(bookLive)bookLive.hidden=true;
    if(bookEmail)bookEmail.hidden=false;
  }

  // ---- Square checkout, pre-filled links, paid banner (Dec 2026) ----
  var CHECKOUT_PATH='/api/checkout';
  var payBtn=document.getElementById('lr-pay-btn');
  var payNote=document.getElementById('lr-pay-note');
  var trayPay=document.getElementById('lr-tray-pay');
  var trayCall=document.getElementById('lr-tray-call');
  var callBtn=document.getElementById('lr-call-btn');
  var kickoffWrap=document.getElementById('lr-kickoff-wrap');
  var kickoffCall=document.getElementById('lr-kickoff-call');
  var strategyPrepNote=document.getElementById('lr-strategy-prep-note');
  var formCard=document.getElementById('intake');
  var copyLinkBtn=document.getElementById('lr-copy-link');
  var copyLinkStatus=document.getElementById('lr-copy-link-status');
  var paidBanner=document.getElementById('lr-paid-banner');
  var paidBannerInner=document.getElementById('lr-paid-banner-inner');
  var payBusy=false;

  function kickoffRequested(){
    return !!(kickoffCall&&kickoffCall.checked&&!state.strategy);
  }
  function prefersReducedMotion(){
    return !!(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  function clearFormPath(){
    if(formCard){
      formCard.classList.remove('is-pay-path','is-call-path');
    }
    if(payBtn)payBtn.classList.remove('is-focus-target');
    if(callBtn)callBtn.classList.remove('is-focus-target');
  }
  function focusSoon(el){
    if(!el)return;
    setTimeout(function(){
      try{el.focus({preventScroll:true})}catch(e){try{el.focus()}catch(err){}}
    },prefersReducedMotion()?0:280);
  }
  function prefillCallNotes(kind){
    var notes=document.getElementById('l-d');
    if(!notes)return;
    var current=String(notes.value||'').trim();
    if(kind==='strategy-prep'){
      var prep='Strategy Session 15-min prep call — please schedule so our team can prepare for your full Strategy Session.';
      if(!current)notes.value=prep;
      else if(current.indexOf('Strategy Session 15-min prep call')<0)notes.value=current+'\n'+prep;
    }else if(kind==='kickoff'){
      var kick='Please schedule a free 15-minute intake call.';
      if(!current)notes.value=kick;
      else if(current.indexOf('free 15-minute intake call')<0)notes.value=current+'\n'+kick;
    }
  }
  function openCallScheduling(kind){
    if(kind)prefillCallNotes(kind);
    renderSummary();
    if(INTAKE_BOOKING_URL){
      window.open(bookingHref(summaryText()),'_blank','noopener');
      return;
    }
    focusCallPath();
  }
  function focusPayPath(){
    renderSummary();
    clearFormPath();
    if(formCard)formCard.classList.add('is-pay-path');
    if(payBtn)payBtn.classList.add('is-focus-target');
    scrollToId('book-intake-call');
    var nameEl=document.getElementById('l-n');
    if(nameEl&&!String(nameEl.value||'').trim())focusSoon(nameEl);
    else if(payBtn&&!payBtn.disabled)focusSoon(payBtn);
    else focusSoon(nameEl||payBtn);
  }
  function focusCallPath(){
    renderSummary();
    clearFormPath();
    if(formCard)formCard.classList.add('is-call-path');
    if(callBtn)callBtn.classList.add('is-focus-target');
    scrollToId('book-intake-call');
    var nameEl=document.getElementById('l-n');
    if(nameEl&&!String(nameEl.value||'').trim())focusSoon(nameEl);
    else focusSoon(callBtn||nameEl);
  }
  function updateCallPayUi(){
    var strategyOn=!!state.strategy;
    if(strategyPrepNote)strategyPrepNote.hidden=!strategyOn;
    if(kickoffWrap)kickoffWrap.hidden=strategyOn;
    if(strategyOn&&kickoffCall)kickoffCall.checked=false;
  }
  function paidCallHref(kind){
    if(!INTAKE_BOOKING_URL)return '';
    var extra=kind==='strategy-prep'
      ?'Strategy Session 15-min prep call — please schedule so our team can prepare for your full Strategy Session.'
      :'Please schedule a free 15-minute intake call.';
    return bookingHref(extra);
  }
  function renderPaidBanner(){
    if(!paidBanner||!paidBannerInner)return;
    var q=new URLSearchParams(location.search);
    if(q.get('paid')!=='1')return;
    var strategyPaid=q.get('strategy')==='1';
    paidBanner.hidden=false;
    paidBanner.classList.toggle('is-strategy',strategyPaid);
    var thanks='<p><strong>Payment received — thank you!</strong> Our team has your order details and will follow up shortly with your written agreement and next steps. Questions? Email <a href="mailto:paul@northpeakrecovery.com">paul@northpeakrecovery.com</a>.</p>';
    if(strategyPaid){
      var href=paidCallHref('strategy-prep');
      var cta=href
        ?'<a class="lr-btn lr-btn-pay" href="'+href.replace(/"/g,'')+'" target="_blank" rel="noopener">Book Your 15-Min Prep Call</a>'
        :'<button type="button" class="lr-btn lr-btn-pay" id="lr-paid-call" data-call-kind="strategy-prep">Book Your 15-Min Prep Call</button>';
      paidBannerInner.innerHTML='<p><strong>Payment received — thank you!</strong> Your next step is to book your initial 15-minute free intake call so our team can prepare for your full Strategy Session.</p><div class="lr-paid-actions">'+cta+'</div><p>Questions? Email <a href="mailto:paul@northpeakrecovery.com">paul@northpeakrecovery.com</a>.</p>';
    }else{
      var kickHref=paidCallHref('kickoff');
      var kickCta=kickHref
        ?'<a class="lr-btn lr-btn-call" href="'+kickHref.replace(/"/g,'')+'" target="_blank" rel="noopener">Schedule 15 Min Free Call</a>'
        :'<button type="button" class="lr-btn lr-btn-call" id="lr-paid-call" data-call-kind="kickoff">Schedule 15 Min Free Call</button>';
      paidBannerInner.innerHTML=thanks+'<div class="lr-paid-actions">'+kickCta+'</div>';
    }
    var paidCall=document.getElementById('lr-paid-call');
    if(paidCall)paidCall.addEventListener('click',function(){
      openCallScheduling(paidCall.getAttribute('data-call-kind')||'');
    });
    try{paidBanner.focus({preventScroll:true})}catch(e){}
  }

  function addonToken(id){
    var el=addonEl(id);
    if(id==='demand'){var n=extraCount();return n>0?'demand:'+n:'demand'}
    if(el&&el.getAttribute('data-tiered')==='1'){
      var pill=selectedTier(el);
      var tier=pill?pill.getAttribute('data-tier'):'';
      return tier?id+':'+tier:id;
    }
    return id;
  }
  function selectionParams(){
    var sel=selection();
    var params=[];
    if(sel.core)params.push('pkg='+encodeURIComponent(sel.core.id));
    else if(sel.strategy&&!sel.addons.length)params.push('pkg=strategy');
    else if(sel.skip||sel.addons.length||sel.strategy)params.push('pkg=none');
    var adds=sel.addons.map(function(a){return addonToken(a.id)});
    if(sel.strategy&&!(params[0]==='pkg=strategy'))adds.unshift('strategy');
    if(adds.length)params.push('addons='+adds.map(encodeURIComponent).join(','));
    return params;
  }
  function selectionLink(){
    var params=selectionParams();
    return location.origin+'/loan-recovery/'+(params.length?'?'+params.join('&'):'')+'#book-intake-call';
  }
  function checkoutPayload(form){
    var sel=selection();
    var fd=new FormData(form);
    var adds=sel.addons.map(function(a){
      var t=addonToken(a.id);
      var parts=t.split(':');
      var o={id:parts[0]};
      if(parts[1]){if(/^\d+$/.test(parts[1]))o.extra=parseInt(parts[1],10);else o.tier=parts[1]}
      return o;
    });
    return {
      name:String(fd.get('name')||'').trim(),
      email:String(fd.get('email')||'').trim(),
      phone:String(fd.get('phone')||'').trim(),
      company:String(fd.get('company')||''),
      lending_entity:String(fd.get('lending_entity')||'').trim(),
      state:String(fd.get('state')||''),
      balance:String(fd.get('balance')||'').trim(),
      loan_status:String(fd.get('loan_status')||''),
      notes:String(fd.get('details')||'').trim(),
      consent:fd.get('consent')==='yes'?'yes':'',
      packageId:sel.core?sel.core.id:'none',
      strategy:!!sel.strategy,
      kickoff_call:kickoffRequested()?'yes':'',
      addons:adds
    };
  }
  function needsQuote(sel){
    return !!(sel.plus||sel.quoted||sel.hourly||sel.county);
  }
  function payState(sel){
    var label='Pay Now & Start';
    var trayLabel='Pay Now & Start';
    var note='';
    var enabled=false;
    if(!hasSelection(sel)||(!sel.core&&!sel.strategy&&!sel.addons.length)){
      note='Choose a package or fixed-price add-on to pay online, or schedule a free 15-min call.';
    }else if(needsQuote(sel)){
      label='Pay Now & Start — quote needed';
      trayLabel='Quote required';
      note='Your selection includes quoted, “+”, or hourly items that need a quick review first. Use “Schedule 15 Min Free Call” and we’ll confirm the exact price before any payment.';
    }else if(!(sel.total>0)){
      note='Choose a package or fixed-price add-on to pay online.';
    }else{
      enabled=true;
      label='Pay Now & Start ('+money(sel.total)+')';
      trayLabel=label;
      if(sel.contingency)note='You pay the $699 upfront fee only. The Full package contingency is never charged upfront.';
      if(sel.strategy)note=(note?note+' ':'')+'After payment, book your initial 15-minute free intake call so our team can prepare for your full Strategy Session.';
    }
    return {label:label,trayLabel:trayLabel,note:note,enabled:enabled};
  }
  function updatePay(){
    var sel=selection();
    var info=payState(sel);
    updateCallPayUi();
    if(payBtn){
      payBtn.textContent=payBusy?'Opening secure checkout…':info.label;
      payBtn.disabled=payBusy||!info.enabled;
      payBtn.setAttribute('aria-disabled',payBtn.disabled?'true':'false');
    }
    if(trayPay){
      trayPay.textContent=payBusy?'Opening secure checkout…':info.trayLabel;
      trayPay.disabled=payBusy||!info.enabled;
      trayPay.setAttribute('aria-disabled',trayPay.disabled?'true':'false');
    }
    if(payNote){
      if(info.note){payNote.textContent=info.note;payNote.hidden=false}else{payNote.textContent='';payNote.hidden=true}
    }
  }
  var baseRenderSummary=renderSummary;
  renderSummary=function(){baseRenderSummary();updatePay()};

  if(payBtn)payBtn.addEventListener('click',function(){
    var form=document.querySelector('form.lead');
    if(!form||payBusy)return;
    var err=form.querySelector('.err');if(err)err.textContent='';
    renderSummary();
    if(payBtn.disabled)return;
    if(!form.checkValidity()){form.reportValidity();return}
    payBusy=true;updatePay();
    fetch(API_BASE+CHECKOUT_PATH,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(checkoutPayload(form)),credentials:'same-origin'})
      .then(function(r){return r.json().then(function(d){return {ok:r.ok,d:d}}).catch(function(){return {ok:false,d:{}}})})
      .then(function(res){
        if(res.ok&&res.d&&res.d.checkoutUrl){window.location.href=res.d.checkoutUrl;return}
        throw res.d||{};
      }).catch(function(d){
        payBusy=false;updatePay();
        var msg=(d&&d.message)||'Something went wrong starting secure checkout. Please try again, or email paul@northpeakrecovery.com.';
        if(d&&d.error==='invalid'&&d.fields)msg='Please check your name, email, phone, and the consent box, then try again.';
        if(err)err.textContent=msg;
      });
  });

  function copyText(text,done,fail){
    if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(text).then(done).catch(function(){fallbackCopy(text,done,fail)});return}
    fallbackCopy(text,done,fail);
  }
  function fallbackCopy(text,done,fail){
    var ta=document.createElement('textarea');ta.value=text;ta.setAttribute('readonly','');ta.style.position='fixed';ta.style.opacity='0';
    document.body.appendChild(ta);ta.select();
    var ok=false;try{ok=document.execCommand('copy')}catch(e){}
    ta.remove();
    if(ok)done();else fail();
  }
  if(copyLinkBtn)copyLinkBtn.addEventListener('click',function(){
    var link=selectionLink();
    copyText(link,function(){
      if(copyLinkStatus)copyLinkStatus.textContent='Link copied!';
      setTimeout(function(){if(copyLinkStatus&&copyLinkStatus.textContent==='Link copied!')copyLinkStatus.textContent=''},2500);
    },function(){
      if(copyLinkStatus)copyLinkStatus.textContent='Copy failed. Link: '+link;
    });
  });

  function applyUrlSelection(){
    var q=new URLSearchParams(location.search);
    if(q.get('paid')==='1')renderPaidBanner();
    var pkg=(q.get('pkg')||'').toLowerCase();
    var adds=(q.get('addons')||'').split(',').map(function(s){return s.trim().toLowerCase()}).filter(Boolean);
    if(!pkg&&!adds.length)return false;
    if(pkg==='essential'||pkg==='plus'||pkg==='full'||pkg==='skip'||pkg==='none'){
      state.core=null;setCore(pkg==='none'?'skip':pkg,false);
    }else if(pkg==='strategy'){
      setStrategy(true,false);
    }
    adds.forEach(function(tok){
      var parts=tok.split(':');
      var id=parts[0];
      if(id==='strategy'){setStrategy(true,false);return}
      var el=addonEl(id);if(!el)return;
      if(parts[1]&&id==='demand'&&/^\d+$/.test(parts[1])){
        var n=Math.max(0,Math.min(20,parseInt(parts[1],10)||0));
        if(demandExtra)demandExtra.value=String(n);
        if(demandOut)demandOut.textContent=String(n);
      }else if(parts[1]&&el.getAttribute('data-tiered')==='1'){
        var pill=el.querySelector('.lr-pill[data-tier="'+parts[1].replace(/[^a-z0-9-]/g,'')+'"]');
        if(pill&&!pill.hidden){
          userTier[id]=parts[1];
          el.querySelectorAll('.lr-pill').forEach(function(p){p.classList.toggle('is-on',p===pill)});
        }
      }
      setAddon(id,true);
    });
    applyAddonFilters();
    renderSummary();
    return true;
  }

  if(trayPay)trayPay.addEventListener('click',function(){
    focusPayPath();
  });
  if(trayCall)trayCall.addEventListener('click',function(){
    focusCallPath();
  });
  if(kickoffCall)kickoffCall.addEventListener('change',renderSummary);
  if(callBtn)callBtn.addEventListener('click',function(){clearFormPath()});
  if(payBtn)payBtn.addEventListener('click',function(){clearFormPath()});

  if(demandOut)demandOut.textContent=String(extraCount());
  applyAddonFilters();
  renderSummary();
  if(applyUrlSelection()&&location.hash!=='#book-intake-call'&&new URLSearchParams(location.search).get('paid')!=='1'){scrollToId('book-intake-call')}
  else if(new URLSearchParams(location.search).get('paid')==='1')renderPaidBanner();
})();

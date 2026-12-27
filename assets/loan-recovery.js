/* Loan recovery package builder. Vanilla JS, no dependencies. */
(function(){
  // Drop Keefer's live Calendly / Cal.com / Google Calendar URL here when it arrives.
  // Example: var KEEFER_BOOKING_URL = "https://cal.com/keefer/intake";
  var KEEFER_BOOKING_URL = "";

  var root=document.body;
  if(!root.classList.contains('lender'))return;

  var API_BASE='https://northpeak-forms.aged-field-fe53.workers.dev';
  var SUBMIT_PATH='/api/submissions';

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
    return card.querySelector('.lr-pill.is-on')||card.querySelector('.lr-pill');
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
    if(titleAmt)titleAmt.textContent=packaged?'$100':'$150';
    if(titleMod)titleMod.textContent=packaged?'$100 added to package · extra property, county, or refresh':'$150 standalone · $100 when added to a package';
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
      label=hasCorePackage()?'Title & Lien Position Check (added to package)':'Standalone Title / Lien Position Check';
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
    lines.push('');
    lines.push('Free initial intake consult. Written agreement before any paid work begins.');
    lines.push('North Peak Recovery is not a law firm and does not provide legal advice, court filings, or legal representation.');
    return lines.join('\n');
  }
  function bookingHref(text){
    if(!KEEFER_BOOKING_URL)return '';
    var url=KEEFER_BOOKING_URL;
    var join=url.indexOf('?')>=0?'&':'?';
    return url+join+'notes='+encodeURIComponent(text||summaryText());
  }
  function mailHref(text){
    return 'mailto:keefer@northpeakrecovery.com?subject='+encodeURIComponent('Loan recovery file review — package selection')+'&body='+encodeURIComponent(text||summaryText());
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
        a.setAttribute('href',a.getAttribute('data-anchor')||'#book-with-keefer');
        a.removeAttribute('target');
      }
    });
    if(emailBtn)emailBtn.setAttribute('href',mail);
    if(bookBtn&&booked)bookBtn.setAttribute('href',booked);
    if(KEEFER_BOOKING_URL&&embed&&!embed.dataset.ready){
      embed.hidden=false;
      embed.innerHTML='<iframe title="Pick a time with Keefer" src="'+KEEFER_BOOKING_URL.replace(/"/g,'')+'" loading="lazy"></iframe>';
      embed.dataset.ready='1';
    }
  }
  function renderSummary(){
    var sel=selection();
    refreshTitleCard();
    var html='';
    if(!hasSelection(sel)){
      html='<p class="lr-sum-empty">No package selected yet. You can still book a free file review.</p>';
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
    state.addons[id]=!!on;
    var el=addonEl(id);
    if(el){
      el.classList.toggle('is-selected',!!on);
      el.setAttribute('aria-checked',on?'true':'false');
    }
    renderSummary();
  }
  function toggleAddon(id){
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
      var card=pill.closest('.lr-addon');if(!card)return;
      card.querySelectorAll('.lr-pill').forEach(function(p){p.classList.toggle('is-on',p===pill)});
      setAddon(card.getAttribute('data-addon'),true);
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
  var trayCta=document.getElementById('lr-tray-cta');
  if(trayCta)trayCta.addEventListener('click',function(e){
    if(KEEFER_BOOKING_URL)return;
    e.preventDefault();renderSummary();scrollToId('book-with-keefer');
  });
  document.querySelectorAll('a[href="#book-with-keefer"],a[href="#package-builder"]').forEach(function(a){
    a.addEventListener('click',function(e){
      if(KEEFER_BOOKING_URL && a.classList.contains('lr-book-link'))return;
      var id=a.getAttribute('href').slice(1);
      if(!document.getElementById(id))return;
      e.preventDefault();renderSummary();scrollToId(id);
    });
  });

  var form=document.querySelector('form.lead');
  if(form){
    form.addEventListener('submit',function(e){
      e.preventDefault();
      var err=form.querySelector('.err');if(err)err.textContent='';
      renderSummary();
      if(!form.checkValidity()){form.reportValidity();return}
      var btn=form.querySelector('[type=submit]');
      var btnText=btn?btn.textContent:'Send Selection & Book Call with Keefer';
      if(btn){btn.disabled=true;btn.textContent='Sending…'}
      var fd=new FormData(form);
      fd.append('source','northpeak');
      fd.append('page',location.pathname);
      fetch(API_BASE+SUBMIT_PATH,{method:'POST',body:fd,credentials:'same-origin'}).then(function(r){
        return {ok:r.ok};
      }).then(function(res){
        if(!res.ok)throw 0;
        var t=document.createElement('div');t.className='thanks';t.setAttribute('role','status');t.tabIndex=-1;
        var extra=KEEFER_BOOKING_URL?'<p><a class="lr-btn lr-btn-book lr-book-link" data-fallback="mail" href="'+bookingHref()+'">Book a time with Keefer</a></p>':'<p><a class="lr-btn lr-btn-book" href="'+mailHref()+'">Email this selection to Keefer</a></p>';
        t.innerHTML='<h3>Thank you. Keefer has your selection.</h3><p>He will review the file notes and follow up about the free 15-minute intake call. A written agreement is required before any paid work begins.</p>'+extra;
        form.replaceWith(t);t.focus();
        applyBookingLinks();
      }).catch(function(){
        if(btn){btn.disabled=false;btn.textContent=btnText}
        if(err)err.textContent='Something went wrong sending this. Please try again, or email keefer@northpeakrecovery.com.';
      });
    });
  }

  if(KEEFER_BOOKING_URL){
    if(bookLive)bookLive.hidden=false;
    if(bookEmail)bookEmail.hidden=true;
  }else{
    if(bookLive)bookLive.hidden=true;
    if(bookEmail)bookEmail.hidden=false;
  }
  if(demandOut)demandOut.textContent=String(extraCount());
  renderSummary();
})();

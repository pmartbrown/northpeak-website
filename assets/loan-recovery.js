/* Loan recovery package builder. Vanilla JS, no dependencies. */
(function(){
  // Drop Keefer's live Calendly / Cal.com / Google Calendar URL here when it arrives.
  // Example: var KEEFER_BOOKING_URL = "https://cal.com/keefer/intake";
  var KEEFER_BOOKING_URL = "";

  var root=document.body;
  if(!root.classList.contains('lender'))return;

  var state={core:null,addons:{}};
  var tray=document.getElementById('lr-tray');
  var traySel=document.getElementById('lr-tray-sel');
  var trayTotal=document.getElementById('lr-tray-total');
  var live=document.getElementById('lr-live-summary');
  var bookTotal=document.getElementById('lr-book-total');
  var emailBtn=document.getElementById('lr-email-btn');
  var bookBtn=document.getElementById('lr-book-btn');
  var bookLive=document.getElementById('lr-booking-live');
  var bookEmail=document.getElementById('lr-booking-email');
  var embed=document.getElementById('lr-book-embed');
  var copyBtn=document.getElementById('lr-copy');
  var copyStatus=document.getElementById('lr-copy-status');
  var formSel=document.getElementById('lr-form-selection');
  var demandExtra=document.querySelector('[data-demand-extra]');

  function money(n){return '$'+Number(n).toLocaleString('en-US')}
  function scrollToId(id){
    var el=document.getElementById(id);if(!el)return;
    el.scrollIntoView({behavior:'smooth',block:'start'});
  }
  function coreCard(id){return document.querySelector('.lr-core[data-core="'+id+'"]')}
  function addonEl(id){return document.querySelector('[data-addon="'+id+'"]')}
  function selectedTier(card){
    if(!card)return null;
    return card.querySelector('.lr-pill.is-on')||card.querySelector('.lr-pill');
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
      var extra=Math.max(0,parseInt((demandExtra&&demandExtra.value)||'0',10)||0);
      price=299+(extra*99);
      if(extra)label=name+' (+'+extra+' extra notice'+(extra===1?'':'s')+')';
    }
    return {id:id,name:name,label:label,price:price,plus:plus,quoted:quoted,hourly:hourly,flags:flags};
  }
  function selection(){
    var core=null;
    if(state.core&&state.core!=='skip'){
      var card=coreCard(state.core);
      if(card)core={id:state.core,name:card.getAttribute('data-name'),price:parseInt(card.getAttribute('data-price')||'0',10)||0,flags:(card.getAttribute('data-flags')||'').split(/\s+/).filter(Boolean)};
    }
    var addons=Object.keys(state.addons).filter(function(id){return state.addons[id]}).map(addonInfo).filter(Boolean);
    var total=0,plus=false,quoted=false,contingency=false,county=false,hourly=false;
    if(core){total+=core.price;if(core.flags.indexOf('contingency')>=0)contingency=true}
    addons.forEach(function(a){
      if(a.hourly){hourly=true;return}
      total+=a.price;if(a.plus)plus=true;if(a.quoted)quoted=true;
      if(a.flags.indexOf('county')>=0)county=true;
    });
    return {core:core,skip:state.core==='skip',addons:addons,total:total,plus:plus,quoted:quoted,contingency:contingency,county:county,hourly:hourly};
  }
  function notes(sel){
    var n=[];
    if(sel.contingency)n.push('+ contingency');
    if(sel.county)n.push('+ county/filing fees');
    if(sel.quoted||sel.hourly||sel.plus)n.push('quoted after intake');
    return n;
  }
  function totalLine(sel){
    if(!sel.core&&!sel.skip&&!sel.addons.length)return 'Estimated upfront: —';
    var line='Estimated upfront: '+money(sel.total)+(sel.plus||sel.quoted?'+':'');
    var n=notes(sel);if(n.length)line+=' ('+n.join(', ')+')';
    if(sel.hourly)line+=' · hourly work quoted after intake';
    return line;
  }
  function summaryText(){
    var sel=selection();
    var lines=['North Peak Recovery — loan recovery selection',''];
    var name=(document.getElementById('lr-name')||{}).value||'';
    var contact=(document.getElementById('lr-contact')||{}).value||'';
    var st=document.getElementById('lr-state');
    var stateName=st&&st.value?st.options[st.selectedIndex].text:'';
    var sit=(document.getElementById('lr-situation')||{}).value||'';
    if(name)lines.push('Name: '+name);
    if(contact)lines.push('Email or phone: '+contact);
    if(stateName)lines.push('Property state: '+stateName);
    if(sit)lines.push('Loan balance / situation: '+sit);
    if(name||contact||stateName||sit)lines.push('');
    if(sel.core)lines.push('Core package: '+sel.core.name+' ('+money(sel.core.price)+(sel.contingency?' upfront + contingency':'')+')');
    else if(sel.skip)lines.push('Core package: Add-ons / hourly only (skipped core package)');
    else lines.push('Core package: none selected');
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
  function renderSummary(){
    var sel=selection();
    var html='';
    if(sel.core)html+='<p><strong>Core package:</strong> '+sel.core.name+'</p>';
    else if(sel.skip)html+='<p><strong>Core package:</strong> Add-ons / hourly only</p>';
    else html+='<p>No package selected yet. You can still book a free file review.</p>';
    if(sel.addons.length){
      html+='<p><strong>Add-ons:</strong></p><ul>'+sel.addons.map(function(a){return '<li>'+a.label+'</li>'}).join('')+'</ul>';
    }
    if(live)live.innerHTML=html;
    var tot=totalLine(sel);
    if(bookTotal)bookTotal.textContent=tot;
    if(traySel){
      if(sel.core)traySel.textContent=sel.core.name+(sel.addons.length?' + '+sel.addons.length+' add-on'+(sel.addons.length===1?'':'s'):'');
      else if(sel.skip)traySel.textContent='Add-ons / hourly only'+(sel.addons.length?' · '+sel.addons.length+' selected':'');
      else if(sel.addons.length)traySel.textContent=sel.addons.length+' add-on'+(sel.addons.length===1?'':'s')+' selected';
      else traySel.textContent='No package selected yet';
    }
    if(trayTotal)trayTotal.textContent=tot;
    if(tray)tray.hidden=!(sel.core||sel.skip||sel.addons.length);
    document.body.classList.toggle('lr-tray-on',!!(tray&&!tray.hidden));
    var text=summaryText();
    if(formSel)formSel.value=text;
    var details=document.getElementById('l-d');
    if(details&&!details.dataset.touched){
      details.value=text;
    }
    var mail='mailto:keefer@northpeakrecovery.com?subject='+encodeURIComponent('Loan recovery file review — package selection')+'&body='+encodeURIComponent(text);
    if(emailBtn)emailBtn.setAttribute('href',mail);
    if(KEEFER_BOOKING_URL){
      var url=KEEFER_BOOKING_URL;
      var join=url.indexOf('?')>=0?'&':'?';
      var booked=url+join+'notes='+encodeURIComponent(text);
      if(bookBtn)bookBtn.setAttribute('href',booked);
      if(embed&&!embed.dataset.ready){
        embed.hidden=false;
        embed.innerHTML='<iframe title="Pick a time with Keefer" src="'+url.replace(/"/g,'')+'" loading="lazy"></iframe>';
        embed.dataset.ready='1';
      }
    }
  }
  function setCore(id,scroll){
    if(state.core===id)state.core=null;else state.core=id;
    document.querySelectorAll('.lr-core').forEach(function(card){
      var on=card.getAttribute('data-core')===state.core;
      card.classList.toggle('is-selected',on);
      var btn=card.querySelector('.lr-select');
      if(btn){btn.setAttribute('aria-pressed',on?'true':'false');btn.textContent=on?'Selected':'Select This Package'}
    });
    document.querySelectorAll('[data-select-core]').forEach(function(btn){
      if(btn.classList.contains('lr-select'))return;
      var on=btn.getAttribute('data-select-core')===state.core;
      btn.classList.toggle('is-selected',on);
      btn.setAttribute('aria-pressed',on?'true':'false');
    });
    renderSummary();
    if(scroll)scrollToId('package-builder');
  }
  function setAddon(id,on){
    state.addons[id]=!!on;
    var el=addonEl(id);if(el)el.classList.toggle('is-selected',!!on);
    var box=document.querySelector('[data-addon-check="'+id+'"]');
    if(box)box.checked=!!on;
    renderSummary();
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
  document.querySelectorAll('[data-addon-check]').forEach(function(box){
    box.addEventListener('change',function(){setAddon(box.getAttribute('data-addon-check'),box.checked)});
  });
  document.querySelectorAll('.lr-pill').forEach(function(pill){
    pill.addEventListener('click',function(){
      var card=pill.closest('.lr-addon');if(!card)return;
      card.querySelectorAll('.lr-pill').forEach(function(p){p.classList.toggle('is-on',p===pill)});
      setAddon(card.getAttribute('data-addon'),true);
    });
  });
  if(demandExtra)demandExtra.addEventListener('input',function(){
    if((parseInt(demandExtra.value,10)||0)>0)setAddon('demand',true);else renderSummary();
  });
  ['lr-name','lr-contact','lr-state','lr-situation'].forEach(function(id){
    var el=document.getElementById(id);if(el)el.addEventListener('input',renderSummary);
    if(el)el.addEventListener('change',renderSummary);
  });
  var details=document.getElementById('l-d');
  if(details)details.addEventListener('input',function(){details.dataset.touched='1'});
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
  if(trayCta)trayCta.addEventListener('click',function(e){e.preventDefault();renderSummary();scrollToId('book-with-keefer')});
  document.querySelectorAll('a[href="#book-with-keefer"],a[href="#package-builder"]').forEach(function(a){
    a.addEventListener('click',function(e){
      var id=a.getAttribute('href').slice(1);
      if(!document.getElementById(id))return;
      e.preventDefault();renderSummary();scrollToId(id);
    });
  });

  if(KEEFER_BOOKING_URL){
    if(bookLive)bookLive.hidden=false;
    if(bookEmail)bookEmail.hidden=true;
  }else{
    if(bookLive)bookLive.hidden=true;
    if(bookEmail)bookEmail.hidden=false;
  }
  renderSummary();
})();

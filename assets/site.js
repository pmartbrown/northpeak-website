/* North Peak Recovery: shared JS (forms + map modal). */
var NP_CONFIG={
  API_BASE:'https://northpeak-forms.aged-field-fe53.workers.dev',
  SUBMIT_PATH:'/api/submissions',
  SOURCE:'northpeak',
  LIVE_SUBMIT:true,
  TURNSTILE_SITEKEY:'0x4AAAAAAHFMHBPH1vXYSbMX'
};
var NP_TURNSTILE_SRC='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
var npTurnstileLoading=null;
function npFormPayload(form,token){
  var fd=new FormData(form);
  var body={};
  fd.forEach(function(v,k){
    if(Object.prototype.hasOwnProperty.call(body,k)){
      if(!Array.isArray(body[k]))body[k]=[body[k]];
      body[k].push(v);
    }else body[k]=v;
  });
  body.source=NP_CONFIG.SOURCE;
  body.page=location.pathname;
  if(token)body.turnstileToken=token;
  return body;
}
NP_CONFIG.submit=function(form,token){
  return fetch(NP_CONFIG.API_BASE+NP_CONFIG.SUBMIT_PATH,{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify(npFormPayload(form,token)),
    credentials:'same-origin'
  }).then(function(r){
    return r.json().then(function(d){return {ok:r.ok,status:r.status,data:d||{}}}).catch(function(){return {ok:r.ok,status:r.status,data:{}}});
  });
};
function npPhoneValue(form){
  var phone=form.querySelector('[name=phone]');
  return phone?String(phone.value||'').trim():'';
}
function npSyncConsent(form){
  var consent=form.querySelector('[name=consent]');
  var hint=form.querySelector('.consent-hint');
  if(!consent)return;
  var needed=!!npPhoneValue(form);
  if(form.querySelector('[name=form][value="c"], [name=form][value=c]'))return;
  consent.required=needed;
  if(hint)hint.hidden=!needed;
  if(!needed)consent.setCustomValidity('');
}
function npAddHoneypot(form){
  if(form.querySelector('[name=company]'))return;
  var wrap=document.createElement('div');
  wrap.className='hp';
  wrap.setAttribute('aria-hidden','true');
  wrap.innerHTML='<label>Company<input type="text" name="company" tabindex="-1" autocomplete="off"></label>';
  form.insertBefore(wrap,form.firstChild);
}
function npLoadTurnstile(){
  if(window.turnstile&&typeof window.turnstile.render==='function')return Promise.resolve();
  if(npTurnstileLoading)return npTurnstileLoading;
  npTurnstileLoading=new Promise(function(resolve,reject){
    function ready(){
      return !!(window.turnstile&&typeof window.turnstile.render==='function');
    }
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
    s.src=NP_TURNSTILE_SRC;
    s.async=true;
    s.defer=true;
    s.setAttribute('data-np-turnstile','1');
    s.onload=waitReady;
    s.onerror=reject;
    document.head.appendChild(s);
  });
  return npTurnstileLoading;
}
function npResetTurnstile(form){
  form._npTurnstileToken='';
  if(window.turnstile&&form._npTurnstileId!=null){
    try{window.turnstile.reset(form._npTurnstileId)}catch(e){}
  }
}
function npMountTurnstile(form){
  if(!form)return;
  var wrap=form.querySelector('.np-turnstile');
  if(!wrap){
    wrap=document.createElement('div');
    wrap.className='np-turnstile';
    wrap.style.margin='.85rem 0 .35rem';
    var btn=form.querySelector('[type=submit]');
    var err=form.querySelector('.err');
    var target=btn;
    if(err&&btn&&(err.compareDocumentPosition(btn)&Node.DOCUMENT_POSITION_FOLLOWING))target=err;
    if(target){
      var anchor=target;
      while(anchor.parentNode&&anchor.parentNode!==form)anchor=anchor.parentNode;
      if(anchor.parentNode===form)form.insertBefore(wrap,anchor);
      else target.parentNode.insertBefore(wrap,target);
    }else form.appendChild(wrap);
    var errEl=form.querySelector('.err');
    if(errEl&&wrap.parentNode)wrap.parentNode.insertBefore(errEl,wrap.nextSibling);
  }
  form._npTurnstileToken=form._npTurnstileToken||'';
  npLoadTurnstile().then(function(){
    if(form._npTurnstileId!=null)return;
    form._npTurnstileId=window.turnstile.render(wrap,{
      sitekey:NP_CONFIG.TURNSTILE_SITEKEY,
      theme:'auto',
      callback:function(token){form._npTurnstileToken=token||''},
      'expired-callback':function(){form._npTurnstileToken=''},
      'error-callback':function(){form._npTurnstileToken=''}
    });
  }).catch(function(){});
}
function npWire(form){
  npAddHoneypot(form);
  var dialog=form.closest('dialog');
  if(!dialog||dialog.open){
    try{npMountTurnstile(form)}catch(e){}
  }
  var phone=form.querySelector('[name=phone]');
  if(phone){
    phone.addEventListener('input',function(){npSyncConsent(form)});
    npSyncConsent(form);
  }
  form.addEventListener('submit',function(e){
    e.preventDefault();
    var err=form.querySelector('.err');if(err)err.textContent='';
    npSyncConsent(form);
    if(!form.checkValidity()){form.reportValidity();return}
    var token=form._npTurnstileToken||'';
    if(!token){
      if(err)err.textContent='Please complete the quick security check above and try again.';
      return;
    }
    var btn=form.querySelector('[type=submit]');
    var btnText=btn?btn.textContent:'Submit';
    if(btn){btn.disabled=true;btn.textContent='Sending…'}
    NP_CONFIG.submit(form,token).then(function(res){
      npResetTurnstile(form);
      if(!res.ok){
        var msg=(res.data&&typeof res.data.error==='string'&&res.data.error)?res.data.error:'Something went wrong sending this. Please try again.';
        throw msg;
      }
      var t=document.createElement('div');t.className='thanks';t.setAttribute('role','status');t.tabIndex=-1;
      t.innerHTML='<h3>Thank you. We have it.</h3><p>We will look at public records and reach out the way you asked, usually within one business day. There is no cost and no obligation, and you can still choose to file on your own.</p>';
      form.replaceWith(t);t.focus();
    }).catch(function(msg){
      npResetTurnstile(form);
      if(btn){btn.disabled=false;btn.textContent=btnText}
      if(err)err.textContent=(typeof msg==='string'&&msg)?msg:'Something went wrong sending this. Please try again.';
    });
  });
}
var npLeadForms=document.querySelectorAll('form.lead');
if(npLeadForms.length){
  npLoadTurnstile().catch(function(){});
  npLeadForms.forEach(npWire);
}
/* Map + dropdown -> modal */
(function(){
  var dlg=document.getElementById('stateDialog');if(!dlg)return;
  var title=dlg.querySelector('#dlgTitle'),stateIn=dlg.querySelector('input[name=state]'),link=dlg.querySelector('#dlgLink'),last;
  function open(abbr,name,slug){last=document.activeElement;title.textContent='Let’s see if money is waiting for you in '+name;
    stateIn.value=name;link.href=(document.documentElement.dataset.base||'')+'/states/'+slug+'/';link.textContent='Read the '+name+' guide';
    dlg.showModal();
    var modalForm=dlg.querySelector('form.lead');
    if(modalForm){try{npMountTurnstile(modalForm)}catch(e){}}
    dlg.querySelector('input[name=name]').focus();}
  document.querySelectorAll('.usmap a[data-state]').forEach(function(a){
    a.addEventListener('click',function(e){e.preventDefault();open(a.dataset.state,a.dataset.name,a.dataset.slug)});
    a.addEventListener('keydown',function(e){if(e.key===' '||e.key==='Enter'){e.preventDefault();open(a.dataset.state,a.dataset.name,a.dataset.slug)}});
  });
  var sel=document.getElementById('statePick'),go=document.getElementById('statePickGo');
  if(go)go.addEventListener('click',function(){var o=sel.options[sel.selectedIndex];if(!o.value){sel.focus();return}open(o.value,o.text,o.dataset.slug)});
  var h=location.hash.match(/^#check-([A-Z]{2})$/);if(h){var a=document.querySelector('.usmap a[data-state='+h[1]+']');if(a)open(a.dataset.state,a.dataset.name,a.dataset.slug)}
  dlg.querySelector('.x').addEventListener('click',function(){dlg.close()});
  dlg.addEventListener('close',function(){if(last)last.focus()});
  dlg.addEventListener('click',function(e){if(e.target===dlg)dlg.close()});
})();

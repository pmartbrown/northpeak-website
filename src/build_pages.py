#!/usr/bin/env python3
"""Build North Peak Recovery static site (RQF pattern: one folder per page, index.html).
Run from repo root:  python3 src/build_pages.py
Inputs: assets/states.json, src/us-paths.json (Wikimedia Commons 'Blank US Map (states only).svg', public domain).
"""
import json, os, html, glob
BASE=os.environ.get('BASE','').rstrip('/')  # e.g. BASE=/northpeak-website for GitHub Pages preview
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STATES=json.load(open(os.path.join(ROOT,'assets/states.json')))
PATHS=json.load(open(os.path.join(ROOT,'src/us-paths.json')))
SITE='https://northpeakrecovery.com'

LD=json.dumps({"@context":"https://schema.org","@graph":[
 {"@type":"Organization","@id":SITE+"/#org","name":"North Peak Recovery","url":SITE+"/",
  "description":"Helping former owners find surplus funds after a foreclosure or tax sale, nationwide.",
  "address":{"@type":"PostalAddress","streetAddress":"1873 West Traverse Parkway, Suite E 521","addressLocality":"Lehi","addressRegion":"UT","postalCode":"84043","addressCountry":"US"},
  "areaServed":"US",
  "founder":[{"@type":"Person","name":"Paul Brown","jobTitle":"Co-Founder"},{"@type":"Person","name":"Keefer Brown","jobTitle":"Co-Founder"}]},
 {"@type":"WebSite","@id":SITE+"/#website","name":"North Peak Recovery","url":SITE+"/","publisher":{"@id":SITE+"/#org"},"inLanguage":"en-US"}]},separators=(',',':'))
LOGO='<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M2 27 12 9l5 8 4-6 9 16z" fill="#1f6f5c"/><circle cx="25" cy="7" r="3.5" fill="#f2b544"/></svg>'

def ld_tag(obj): return '<script type="application/ld+json">'+json.dumps(obj,separators=(',',':'),ensure_ascii=False)+'</script>'

def page(path,title,desc,body,cls='',canonical=True,robots=None,ld=(),extra_js=(),footer_tagline=None,footer_disclaimer=None,stylesheet='/assets/site.css',head_extra='',header=None,footer=None,load_site_js=True):
    nav=[('/how-it-works/','How it works'),('/what-are-surplus-funds/','Surplus funds'),('/states/','States'),('/faq/','FAQ'),('/about/','About'),('/beware-of-scams/','Avoid scams'),('/loan-recovery/','Loan Recovery')]
    navh=''.join(f'<li><a href="{h}">{t}</a></li>' for h,t in nav)
    robots_tag=f'<meta name="robots" content="{html.escape(robots)}">' if robots else ''
    canon_tag=f'<link rel="canonical" href="{SITE}{path}">' if canonical else ''
    tagline=footer_tagline or 'Helping former owners find surplus funds after a foreclosure or tax sale, nationwide.'
    disclaimer=footer_disclaimer or 'North Peak Recovery is not a law firm and is not a government agency. Legal work is performed by independent licensed attorneys. You can always file a claim yourself, at no cost.'
    extra=''.join(f'<script src="{src}"></script>' for src in extra_js)
    header_html=header or f'''<header class="site"><div class="wrap nav"><a class="logo" href="/">{LOGO} North Peak Recovery</a>
<nav aria-label="Main"><ul>{navh}</ul></nav></div></header>'''
    footer_html=footer or f'''<footer class="site"><div class="wrap grid g3">
<div><strong>North Peak Recovery</strong><br>{tagline}<br>1873 West Traverse Parkway, Suite E 521<br>Lehi, Utah 84043</div>
<div><a href="/check-my-funds/">Check my funds</a><br><a href="/states/">State guides</a><br><a href="/beware-of-scams/">How to avoid scams</a><br><a href="/loan-recovery/">For private lenders</a></div>
<div><a href="/privacy/">Privacy</a> · <a href="/terms/">Terms</a> · <a href="/disclosures/">Disclosures</a><p class="small" style="color:#cfd8e6">{disclaimer}</p></div>
</div></footer>'''
    site_js='<script src="/assets/site.js"></script>' if load_site_js else ''
    doc=f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="icon" type="image/svg+xml" href="/favicon.svg"><link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png"><link rel="icon" href="/favicon.ico" sizes="any"><link rel="apple-touch-icon" href="/apple-touch-icon.png">
<title>{html.escape(title)}</title><meta name="description" content="{html.escape(desc)}">
{canon_tag}{robots_tag}<meta property="og:title" content="{html.escape(title)}"><meta property="og:description" content="{html.escape(desc)}">
{head_extra}<link rel="stylesheet" href="{stylesheet}">
<script type="application/ld+json">{LD}</script>{"".join(ld_tag(x) for x in ld)}
</head><body class="{cls}"><a class="skip" href="#main">Skip to content</a>
{header_html}
<main id="main">{body}</main>
{footer_html}{site_js}{extra}</body></html>'''
    if BASE: doc=doc.replace('href="/','href="'+BASE+'/').replace('src="/','src="'+BASE+'/').replace('<html lang="en">','<html lang="en" data-base="'+BASE+'">')
    d=os.path.join(ROOT,path.strip('/')) if path not in ('/','/404.html') else ROOT
    os.makedirs(d,exist_ok=True)
    fn=os.path.join(ROOT,'404.html') if path=='/404.html' else os.path.join(d,'index.html')
    open(fn,'w').write(doc)

def state_options(sel=''):
    return '<option value="">Choose a state…</option>'+''.join(f'<option value="{s["abbr"]}" data-slug="{s["slug"]}"{" selected" if s["name"]==sel else ""}>{s["name"]}</option>' for s in STATES)

def lead_form(fid,state_val='',state_select=True,hidden_state=False):
    if hidden_state: st=f'<input type="hidden" name="state" value="{html.escape(state_val)}">'
    elif state_select: st=f'<label for="{fid}-st">State where the home was sold</label><select id="{fid}-st" name="state" required>{state_options(state_val)}</select>'
    else: st=''
    return f'''<form class="lead" novalidate>
<input type="hidden" name="form" value="{fid}">{st}
<label for="{fid}-n">Your name</label><input id="{fid}-n" name="name" autocomplete="name" required>
<label for="{fid}-c">County <span class="small">(if you know it)</span></label><input id="{fid}-c" name="county" autocomplete="off">
<label for="{fid}-y">About what year was it sold?</label><select id="{fid}-y" name="sale_year"><option value="">Not sure</option>{''.join(f'<option>{y}</option>' for y in range(2026,2014,-1))}<option value="before-2015">Before 2015</option></select>
<label for="{fid}-p">Phone</label><input id="{fid}-p" name="phone" type="tel" autocomplete="tel">
<label for="{fid}-e">Email</label><input id="{fid}-e" name="email" type="email" autocomplete="email" required>
<fieldset class="radios"><legend>How should we reach you?</legend>
<label><input type="radio" name="contact_pref" value="phone"> Phone call</label><label><input type="radio" name="contact_pref" value="text"> Text</label><label><input type="radio" name="contact_pref" value="email" checked> Email</label></fieldset>
<div class="check"><label><input type="checkbox" name="consent" value="yes" required><span>I agree that North Peak Recovery may contact me by the method I chose, including by phone or text, about my possible claim. Consent isn’t required to use any service, and I can opt out anytime. Message/data rates may apply. See our <a href="/privacy/">Privacy Policy</a>.</span></label></div>
<p class="err" aria-live="polite"></p>
<button class="btn" type="submit">Check for my funds</button>
<p class="small">Free, no obligation. We will never ask for your Social Security number to check.</p></form>'''

def usmap():
    by={s['abbr'].lower():s for s in STATES}; out=[]
    for k,items in sorted(PATHS.items(),key=lambda x:by[x[0]]['name']):
        s=by[k]; shapes=''.join(f'<path d="{d}"/>' for t,d in items if t=='p')
        if k=='dc': shapes+='<circle cx="801.6" cy="252.1" r="7"/>'
        out.append(f'<a href="/states/{s["slug"]}/" data-state="{s["abbr"]}" data-name="{s["name"]}" data-slug="{s["slug"]}" aria-label="{s["name"]}: check for funds" role="button"><title>{s["name"]}</title>{shapes}</a>')
    return ('<svg class="usmap" viewBox="0 0 959 593" role="group" aria-labelledby="mapTitle">'
            '<title id="mapTitle">Map of the United States. Choose a state to check for surplus funds.</title>'+''.join(out)+'</svg>'
            '<!-- Map: Wikimedia Commons "Blank US Map (states only).svg", public domain. https://commons.wikimedia.org/wiki/File:Blank_US_Map_(states_only).svg -->')

HOW=[('We look','Tell us where and roughly when the home was sold. We search public court, trustee and county records to see if surplus funds exist in your name. Free.'),
     ('We explain','If there’s money, we tell you how much the records show, who is holding it, and every option you have, including filing on your own.'),
     ('Attorneys file','If you want our help, you sign a clear written agreement first. Where the law requires it, an independent licensed attorney prepares and files the claim.'),
     ('You get paid','The court, trustee or county releases the funds. Our fee, if any, is only taken from a successful recovery, as stated in your agreement.')]
def how_cards():
    return '<div class="grid g4">'+''.join(f'<div class="card"><div class="step">{i+1}</div><h3>{t}</h3><p>{d}</p></div>' for i,(t,d) in enumerate(HOW))+'</div>'
EXAMPLE='''<div class="card example" aria-label="Worked example"><div><span>Home sold at auction for</span><span>$285,000</span></div><div><span>Mortgage and costs owed</span><span>− $200,000</span></div><div><span>Other liens paid</span><span>− $10,000</span></div><div class="tot"><span>Surplus that may belong to the former owner</span><span>$75,000</span></div><p class="small">Illustration only. The real amount is set by the court or county record after valid liens and costs.</p></div>'''
TRUST='''<div class="grid g4">
<div class="card"><h3>No upfront fees</h3><p>Checking is free. You never pay us out of pocket.</p></div>
<div class="card"><h3>Attorney partners</h3><p>Independent licensed attorneys handle legal filings where your state requires it.</p></div>
<div class="card"><h3>No SSN to check</h3><p>We will never ask for your Social Security number just to see if funds exist.</p></div>
<div class="card"><h3>You can file yourself</h3><p>Honestly: in most places you can claim surplus funds on your own for free. We’ll even tell you where to start.</p></div></div>'''
FAQS=[('What are surplus funds?','When a home sells at a foreclosure or tax sale for more than what was owed, the extra money (the surplus, also called overage or excess proceeds) is usually owed to the former owner or other people with a legal interest.'),
('Is this a scam?','It’s a fair question, and you should ask it of anyone. Real surplus funds are held by a court, trustee or county, and you can verify them there yourself. We never charge upfront and never ask for your SSN to check. See <a href="/beware-of-scams/">how to spot a scam</a>.'),
('Do I have to use a company?','No. In many states you can file a claim yourself. Some people prefer help because the paperwork, deadlines and competing claims can be complicated.'),
('How much does it cost?','Checking is free. If you choose our help, our fee comes only from a successful recovery and is written into your agreement before anything is filed. Some states cap or restrict fees, and we follow those rules.'),
('How long does it take?','It depends on the state, the county and whether anyone else files a claim. Some claims resolve in a few months; others take longer. We’ll give you an honest estimate.'),
('What if the owner passed away?','Heirs or the estate may be able to claim. Tell us what you know and we’ll look into it.')]
def faq_html(n=None):
    return ''.join(f'<details><summary>{q}</summary><p>{a}</p></details>' for q,a in FAQS[:n])
def faq_ld(path,n=None):  # FAQPage built from the same FAQS shown on the page (visible wording only)
    return {"@context":"https://schema.org","@type":"FAQPage","@id":SITE+path+"#faq","url":SITE+path,
     "mainEntity":[{"@type":"Question","name":q,"acceptedAnswer":{"@type":"Answer","text":a.replace('href="/','href="'+SITE+'/')}} for q,a in FAQS[:n]]}
SERVICE_LD={"@context":"https://schema.org","@type":"Service","@id":SITE+"/#surplus-funds-recovery","name":"Foreclosure and tax sale surplus funds recovery",
 "serviceType":"Surplus funds recovery","provider":{"@id":SITE+"/#org"},"areaServed":{"@type":"Country","name":"United States"},"url":SITE+"/",
 "description":"Helping former owners find surplus funds after a foreclosure or tax sale, nationwide. A free look at public records, no upfront fees, and we never ask for your Social Security number to check. Licensed attorney partners handle legal filings where required."}
LOAN_DESC='Recovery packages for private money and hard money real estate lenders with non-performing loans. North Peak Recovery is not a law firm; licensed attorneys handle litigation and enforcement.'
LOAN_LD={"@context":"https://schema.org","@type":"Service","@id":SITE+"/loan-recovery/#service","name":"Private loan recovery for lenders",
 "serviceType":"Non-performing private real estate loan recovery","provider":{"@id":SITE+"/#org"},"areaServed":{"@type":"Country","name":"United States"},"url":SITE+"/loan-recovery/",
 "audience":{"@type":"BusinessAudience","audienceType":"Private money and hard money real estate lenders"},
 "description":LOAN_DESC,
 "hasOfferCatalog":{"@type":"OfferCatalog","name":"Private loan recovery packages","itemListElement":[
  {"@type":"Offer","name":"Full Collections & Recovery Engagement","price":"699","priceCurrency":"USD","description":"$699 upfront plus contingency. NPR runs a defined initial recovery workflow toward repayment, forbearance, or settlement. Lawsuits, court filings, and legal representation are not included."},
  {"@type":"Offer","name":"Limited Flat-Fee Package","price":"380","priceCurrency":"USD","description":"Front-end investigation, one formal demand, and senior foreclosure monitoring, without ongoing collection management."},
  {"@type":"Offer","name":"Research-Only Package","price":"220","priceCurrency":"USD","description":"Front-end due diligence so a lender can see where they stand before deciding next steps."},
  {"@type":"Offer","name":"Premium Consult / Deal Review & Strategy Session","price":"495","priceCurrency":"USD","description":"A structured 45-minute strategy call and written action plan. Basic initial intake consults remain free."}
 ]}}
DIALOG=f'''<dialog id="stateDialog" aria-labelledby="dlgTitle"><div class="dlg"><button class="x" type="button" aria-label="Close">&times;</button>
<h2 id="dlgTitle">Let’s see if money is waiting for you</h2><p class="small">A few details are all we need. No cost, no pressure.</p>
<form class="lead" novalidate><input type="hidden" name="form" value="map-modal"><input type="hidden" name="state" value="">
{lead_form('m',hidden_state=True).split('<input type="hidden" name="state" value="">',1)[1].split('<form class="lead" novalidate>',1)[-1].replace('<input type="hidden" name="form" value="m">','',1)}
<p><a id="dlgLink" href="/states/">Read the state guide</a></p></div></dialog>'''

# ---------- HOME
page('/','North Peak Recovery | Surplus funds after a foreclosure or tax sale',
 'If your home sold at a foreclosure or tax auction for more than you owed, money may be waiting for you. Free, no-pressure check, nationwide.',
f'''<div class="hero"><div class="wrap grid g2" style="align-items:center"><div>
<p class="kicker">Foreclosure &amp; tax sale surplus recovery · Nationwide</p>
<h1>Your home sold at auction. Some of that money may still be yours.</h1>
<p class="lead">When a home sells for more than was owed, the difference is often held for the former owner, and many people are never told. We help you find out, calmly and for free.</p>
<p><a class="btn" href="#map">Check my state</a> <a class="btn ghost" href="/how-it-works/">How it works</a></p><p class="small">If the sale already happened, start at <a href="/surplus-funds/">After a sale</a>. If a sale is still coming up, see <a href="/what-happens-at-the-sale/">Before a sale</a>.</p></div>
<div class="card"><h2 style="font-size:1.25rem">What to expect</h2><ul><li>A free look at public records</li><li>No upfront fees, ever</li><li>We never ask for your SSN to check</li><li>An honest answer, even if that’s “you can file this yourself”</li></ul><p class="small">Licensed attorney partners handle legal filings where required.</p></div></div></div>
<section id="map"><div class="wrap"><h2>Where was the home sold?</h2><p>Choose a state on the map to start a quick, free check.</p>
<div class="map-wrap">{usmap()}</div>
<div class="card" style="margin-top:1rem"><label for="statePick">Or pick from a list</label>
<div style="display:flex;gap:.5rem;flex-wrap:wrap"><select id="statePick" style="flex:1;min-width:14rem">{state_options()}</select><button class="btn" id="statePickGo" type="button">Start my check</button></div>
<p class="small">Prefer not to use the map? Go to the <a href="/check-my-funds/">full form</a>, read <a href="/surplus-funds/">After a sale</a> or <a href="/what-happens-at-the-sale/">Before a sale</a>, or browse the <a href="/states/">list of state guides</a>.</p></div></div></section>
<section style="background:#fff"><div class="wrap grid g2"><div><h2>What are surplus funds?</h2>
<p>At a foreclosure or tax sale, the home is sold to pay what was owed. If bidding goes higher than the debt, costs and other liens, there’s money left over. That leftover, called <strong>surplus funds</strong>, overages or excess proceeds, usually belongs to the former owner (or heirs).</p>
<p>The money often sits with a court, trustee or county because the notice went to an address nobody lives at anymore. Rules and deadlines vary by state and county.</p><p><a href="/what-are-surplus-funds/">Learn more about surplus funds</a></p></div><div>{EXAMPLE}</div></div></section>
<section><div class="wrap"><h2>How it works</h2>{how_cards()}</div></section>
<section style="background:#fff"><div class="wrap"><h2>Why people trust us</h2>{TRUST}</div></section>
<section><div class="wrap grid g2"><div><h2>How we get paid</h2><p>We’re a business, and we’d rather say it plainly. We cover the cost of research and, where needed, the attorney’s filing. If the claim succeeds, our fee comes out of the recovered funds at the rate in your written agreement. If it doesn’t succeed, you owe nothing.</p>
<p>Some states cap or restrict these fees, and some don’t allow them at certain times. We follow the rules where your home was sold. And if your claim is simple enough to file on your own, we’ll tell you.</p></div>
<div><h2>Common questions</h2>{faq_html(3)}<p><a href="/faq/">See all questions</a></p></div></div></section>
<section style="background:#e7f3ee"><div class="wrap"><h2>Ready when you are</h2><p>No countdowns, no pressure. If you’d like us to look, it takes about two minutes.</p><p><a class="btn" href="/check-my-funds/">Check for my funds</a></p><p class="small">Or open <a href="/surplus-funds/">After a sale</a> or <a href="/what-happens-at-the-sale/">Before a sale</a>.</p></div></section>
{DIALOG}''',ld=(SERVICE_LD,faq_ld('/',3)))

def simple(path,title,desc,h1,inner,lead='',ld=()):
    page(path,title,desc,f'<div class="hero"><div class="wrap"><h1>{h1}</h1>{f"<p class=lead>{lead}</p>" if lead else ""}</div></div><section><div class="wrap">{inner}</div></section>',ld=ld)

simple('/how-it-works/','How it works | North Peak Recovery','Our simple four-step process for recovering foreclosure and tax sale surplus funds.','How it works',
 how_cards()+'''<div class="grid g2" style="margin-top:1.5rem"><div class="card"><h3>What we’ll ask for later (not to check)</h3><ul><li>Photo ID</li><li>Proof you owned the home (deed, mortgage or tax records; we can often find these)</li><li>The county’s claim forms, often notarized</li><li>For heirs: death certificate and estate documents</li></ul></div>
<div class="card"><h3>What you’ll always get</h3><ul><li>The amount the records show, and who holds it</li><li>Your options, including filing yourself</li><li>A written agreement before anything is filed</li><li>Updates at each stage</li></ul></div></div><p style="margin-top:1.5rem"><a class="btn" href="/check-my-funds/">Start a free check</a></p>''',
 'Calm, clear and in writing at every step.')

simple('/what-are-surplus-funds/','What are surplus funds? | North Peak Recovery','A plain-English guide to foreclosure and tax sale surplus funds, overages and excess proceeds.','What are surplus funds?',
 f'''<div class="grid g2"><div><p>When a property is sold at a forced sale, such as a mortgage foreclosure, a sheriff’s sale, a trustee’s sale or a tax sale, the sale pays off what was owed. If the winning bid is higher than the debt, costs and valid liens, the remainder is <strong>surplus funds</strong>.</p>
<h2>Who is entitled?</h2><p>Usually the former owner of record. Junior lienholders may have claims first, and heirs or an estate may claim if the owner has passed away.</p>
<h2>Who holds the money?</h2><p>Depending on the state and sale type, it may be the foreclosure trustee, the clerk of court, the county treasurer or tax collector, or, after time passes, the state’s unclaimed property office.</p>
<h2>Foreclosure vs. tax sale</h2><p><strong>Mortgage foreclosures</strong> can be judicial (through a court) or non-judicial (through a trustee). <strong>Tax sales</strong> happen when property taxes go unpaid. In 2023 the U.S. Supreme Court held in <em>Tyler v. Hennepin County</em> that a county can’t keep more than the tax debt, and many states have updated their laws since.</p>
<h2>Deadlines</h2><p>Many states set claim deadlines, and after that the money may go to the county or state. Rules vary by state and county, and we’ll check yours for free.</p></div><div>{EXAMPLE}<p style="margin-top:1rem"><a class="btn" href="/check-my-funds/">See if any is yours</a></p></div></div>''')

# states index + pages
lis=''.join(f'<li><a href="/states/{s["slug"]}/">{s["name"]}</a></li>' for s in STATES)
simple('/states/','State guides | North Peak Recovery','Surplus funds guides for all 50 states and DC.','Surplus funds by state',
 f'<p>Surplus rules differ by state, and often by county. Choose a state for a short guide and a free check.</p><ul class="statelist">{lis}</ul>')
for s in STATES:
    n=s['name']; note=s.get('note')
    noteh=(f'<div class="card"><h3>A note on {n} rules</h3><p>{note["text"]}</p><p class="small">Source: <a href="{note["source"]}">{note["source"]}</a>. Summary only, not legal advice. Laws change; we confirm current rules on every file.</p></div>' if note else
      f'<div class="card"><h3>Rules in {n}</h3><p>Who holds the money, how to claim, any deadline, and whether fees are limited can depend on the type of sale and the county. <strong>Rules vary, and we’ll check for you.</strong></p></div>')
    page(f'/states/{s["slug"]}/',f'{n} surplus funds recovery | North Peak Recovery',
     f'Did a home sell at a foreclosure or tax sale in {n}? Find out free if surplus funds may be waiting for you.',
     f'''<div class="hero"><div class="wrap"><p class="kicker"><a href="/states/">State guides</a> › {n}</p><h1>Surplus funds in {n}</h1>
<p class="lead">If a home in {n} sold at a foreclosure or tax sale for more than was owed, the former owner or heirs may be able to claim the difference.</p></div></div>
<section><div class="wrap grid g2"><div>
<h2>How it usually works</h2><p>After the sale, the extra money is typically held by the foreclosure trustee, the clerk of court, or a county office until someone with a valid claim comes forward. Notices are often mailed to the old address, so many people never hear about it.</p>
{noteh}
<h2>Can I file myself?</h2><p>Often, yes. The office that handled the sale can tell you whether funds exist and what forms they need. If you’d rather have help, we’ll look for free and explain every option first.</p>
<p><a href="/what-are-surplus-funds/">Learn how surplus funds work</a> · <a href="/beware-of-scams/">How to avoid scams</a></p></div>
<div class="card"><h2 style="font-size:1.35rem">Let’s see if money is waiting for you in {n}</h2>{lead_form("s",n,hidden_state=True)}</div></div></section>''')

simple('/about/','About | North Peak Recovery','Who we are and why we do this work.','About North Peak Recovery',
 f'''<div class="grid g2"><div><p>Losing a home is hard. Finding out that some of its value may still be yours can be a real bright spot. North Peak Recovery exists to help people find that money and get it back the right way: patiently, honestly, and with licensed attorneys where the law requires.</p>
<h2>What we believe</h2><ul><li>You deserve the plain truth, including that you can often file yourself.</li><li>No pressure, no countdown timers, no upfront fees.</li><li>Follow every state’s rules, every time.</li></ul></div>
<div class="card"><h3>Our team</h3><p><a href="https://askpaulbrown.com/">Paul Brown</a>, Co-Founder<br>Keefer Brown, Co-Founder</p><h3>Attorney partners</h3><p>North Peak Recovery works with many attorney partners, depending on the state and county, so they aren’t listed individually.</p></div></div>''')

simple('/faq/','FAQ | North Peak Recovery','Answers to common questions about surplus funds recovery.','Frequently asked questions',faq_html()+'<p style="margin-top:1rem"><a class="btn" href="/check-my-funds/">Start a free check</a></p>',ld=(faq_ld('/faq/'),))

simple('/check-my-funds/','Check my funds | North Peak Recovery','A free, no-obligation check for foreclosure or tax sale surplus funds.','Let’s see if money is waiting for you',
 f'<div class="grid g2"><div class="card">{lead_form("c")}</div><div><h2>What happens next</h2>{how_cards().replace("g4","")}</div></div>','About two minutes. No cost, no pressure.')

simple('/beware-of-scams/','How to avoid surplus funds scams | North Peak Recovery','How to verify any surplus funds offer, including ours.','How to avoid surplus funds scams',
 '''<div class="grid g2"><div><h2>Warning signs</h2><ul><li>Asking for money upfront to “release” your funds</li><li>Asking for your Social Security number or bank login just to check</li><li>Pretending to be a court, county or government agency</li><li>Pressure to sign today, or refusing to show you the agreement</li><li>Won’t tell you the amount or who holds it</li></ul></div>
<div><h2>How to verify anyone, including us</h2><ol><li>Ask which office holds the funds and the case or sale number.</li><li>Call that office yourself using a number from its official website.</li><li>Read any agreement fully. You should see the fee in writing.</li><li>Remember you can usually file on your own for free.</li></ol><p>If you got a letter or call about surplus funds and aren’t sure, we’re happy to help you check, even if you never work with us.</p></div></div>''')


def loan_scope(incl, excl, extra=''):
    ih=''.join(f'<li>{x}</li>' for x in incl)
    eh=''.join(f'<li>{x}</li>' for x in excl)
    return (f'<details class="lr-scope" data-stop><summary>View full scope &amp; exclusions ▾</summary>'
            f'<div class="incl"><h4>What’s included</h4><ul>{ih}</ul></div>'
            f'<div class="excl"><h4>Not included</h4><ul>{eh}</ul></div>{extra}</details>')

def loan_addon_scope(incl, excl, extra=''):
    ih=''.join(f'<li>{x}</li>' for x in incl)
    eh=''.join(f'<li>{x}</li>' for x in excl)
    return (f'<details class="lr-scope" data-stop><summary>Scope &amp; exclusions ▾</summary>'
            f'<div class="incl"><h4>What’s included</h4><ul>{ih}</ul></div>'
            f'<div class="excl"><h4>Not included</h4><ul>{eh}</ul></div>{extra}</details>')

def price_html(amount, modifier):
    return f'<p class="pkg-price"><span class="pkg-amt">{amount}</span><span class="pkg-mod">{modifier}</span></p>'

LOAN_COMPLIANCE=('Not a law firm. North Peak Recovery does not provide legal advice, court filings, or legal representation. '
 'Document preparation includes a disclaimer that the client’s attorney should review before execution or recording. '
 'Lawsuits, statutory foreclosure notices that a trustee or licensed attorney must issue, and enforcement are handled by licensed attorneys. '
 'Attorney fees, court costs, and third-party costs are separate.')

LOAN_FONTS='''<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,500;6..72,600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
'''
LOAN_NAV=''.join(f'<li><a href="{h}">{t}</a></li>' for h,t in [('/how-it-works/','How it works'),('/what-are-surplus-funds/','Surplus funds'),('/states/','States'),('/faq/','FAQ'),('/about/','About'),('/beware-of-scams/','Avoid scams')])
LOAN_HEADER=f'''<header class="lr-header" id="top"><div class="lr-wrap lr-nav"><a class="lr-logo" href="#top" aria-label="Back to top of Loan Recovery">{LOGO} North Peak Recovery</a>
<nav aria-label="Main"><ul>{LOAN_NAV}<li><a href="/loan-recovery/" aria-current="page">Loan Recovery</a></li></ul></nav>
<a class="lr-btn lr-btn-book lr-header-cta lr-book-link" data-anchor="#book-with-keefer" href="#book-with-keefer">Book with Keefer</a></div></header>'''
LOAN_FOOTER='''<footer class="lr-footer"><div class="lr-wrap lr-footer-grid">
<div><strong>North Peak Recovery</strong><br>Helping private and hard money lenders recover stalled business-purpose real estate loans, and helping former owners find surplus funds after a foreclosure or tax sale, nationwide.<br>1873 West Traverse Parkway, Suite E 521<br>Lehi, Utah 84043</div>
<div><a href="/check-my-funds/">Check my funds</a><br><a href="/states/">State guides</a><br><a href="/beware-of-scams/">How to avoid scams</a><br><a href="/loan-recovery/">For private lenders</a></div>
<div><a href="/privacy/">Privacy</a> · <a href="/terms/">Terms</a> · <a href="/disclosures/">Disclosures</a><p class="small">North Peak Recovery is not a law firm and is not a government agency. We do not provide legal advice, court filings, or legal representation. Legal work is performed by independent licensed attorneys. You can always file a surplus-funds claim yourself, at no cost.</p></div>
</div></footer>'''

def loan_recovery_body():
    ico=lambda d:f'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">{d}</svg>'
    return f'''<div class="lr-hero"><div class="lr-wrap-hero lr-hero-grid">
<div>
<p class="lr-hero-kicker">For private &amp; hard money lenders · Nationwide</p>
<h1>Turn a Stalled Private Real Estate Loan Into a Clear Recovery Plan</h1>
<p class="lead">Unresponsive borrower, missed payments, or a senior lien threatening your position? Pick a flat-fee starting point or full recovery workflow and walk through your file with Keefer.</p>
<div class="lr-hero-actions"><a class="lr-btn lr-btn-book lr-book-link" data-anchor="#book-with-keefer" href="#book-with-keefer">Book Free 15-Min File Review</a> <a class="lr-btn lr-btn-white" href="#package-builder">Build Your Package ↓</a></div>
</div>
<aside class="lr-snap" aria-label="How an engagement works">
<h2>How an engagement works</h2>
<ol>
<li><span class="n">01</span><div><strong>File Review</strong><span>Note, deed of trust or mortgage, guaranties, payment history and title.</span></div></li>
<li><span class="n">02</span><div><strong>Strategy</strong><span>Workout, payoff negotiation, deed in lieu, foreclosure, or a judgment on guaranties.</span></div></li>
<li><span class="n">03</span><div><strong>Attorney Action</strong><span>Licensed attorneys handle court filings, statutory notices, and legal representation when needed.</span></div></li>
<li><span class="n">04</span><div><strong>Resolution</strong><span>Recovery, reporting and close-out, with clear updates throughout.</span></div></li>
</ol>
<p class="lr-snap-foot">Direct intake with Keefer Brown · Business-purpose real estate loans nationwide</p>
</aside>
</div></div>
<div class="lr-trust"><div class="lr-wrap"><ul>
<li>{ico('<path d="M4 19V7l8-4 8 4v12"/><path d="M9 19v-6h6v6"/>')}Business-Purpose Real Estate Loans Only</li>
<li>{ico('<circle cx="12" cy="12" r="8"/><path d="M12 8v8M9.5 10.5c.6-1 4.4-1 5 0s-1.2 2-2.5 2-3.2.8-2.5 2 4.4 1 5 0"/>')}Transparent Public Pricing</li>
<li>{ico('<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4M16 3v4M4 10h16"/>')}Free Initial Intake Consult</li>
<li>{ico('<path d="M7 4h8l4 4v12H7z"/><path d="M15 4v4h4M9 13h6M9 16h4"/>')}Written Agreement Before Work Begins</li>
</ul></div></div>
<section id="quick-match" class="lr-section canvas"><div class="lr-wrap">
<h2>Not Sure Where to Start?</h2>
<p class="lr-lead">Choose the situation that sounds most like your file. We’ll select the matching starting package so you can review the scope and book with Keefer.</p>
<div class="lr-match-grid">
<button type="button" class="lr-match" data-select-core="full"><span class="lr-match-kicker">Take it off my desk</span><strong>I want someone to take over the whole recovery</strong><span>Selects Full Collections &amp; Recovery Engagement ($699 + contingency)</span></button>
<button type="button" class="lr-match" data-select-core="limited"><span class="lr-match-kicker">Flat fee, no contingency</span><strong>I want a demand letter + asset check + foreclosure watch, no contingency</strong><span>Selects Limited Flat-Fee Package ($380)</span></button>
<div class="lr-match lr-match-split">
<button type="button" class="lr-match-main" data-select-core="research"><span class="lr-match-kicker">See where you stand</span><strong>I just want to know where I stand before deciding</strong><span>Selects Research-Only ($220)</span></button>
<button type="button" class="lr-match-alt" data-select-core="premium">Prefer a live strategy session? Premium 45-Min Strategy Session ($495)</button>
</div>
</div></div></section>
<section id="package-builder" class="lr-section alt"><div class="lr-wrap">
<p class="kicker">Package builder</p>
<h2>Build your recovery package</h2>
<p class="lr-lead">Choose a core package, add a la carte work, or request hourly help outside a package. Fees below are the standard public rates. Every engagement is confirmed in a written agreement before work begins. Basic initial intake consults remain free. Nothing is charged on this page.</p>
<div class="lr-step"><p class="lr-step-label">Step 1</p><h3>Pick 1 core package</h3></div>
<div class="lr-core-grid" role="radiogroup" aria-label="Core package">
<article class="lr-core featured" data-core="full" data-name="Full Collections &amp; Recovery Engagement" data-price="699" data-flags="contingency">
<p class="lr-badge">Most Popular</p>
<p class="pkg-kicker">Core package</p>
<h3>Full Collections &amp; Recovery Engagement</h3>
{price_html('$699','upfront + contingency')}
<p class="lr-outcome">NPR takes on the file and runs a defined initial recovery workflow toward repayment, forbearance, or settlement.</p>
<ul class="lr-checks"><li>Document review and debt reconciliation</li><li>Formal demand letter(s) and borrower outreach</li><li>Settlement, payment-plan, and forbearance negotiation</li><li>Payoff calculations and payment administration</li></ul>
{loan_scope(
 ['Document review and debt reconciliation','Recovery strategy','Standard public-records background/asset check','Formal demand letter(s) by email and certified mail','Direct borrower outreach and structured follow-up','Settlement, payment-plan, and forbearance negotiation','Drafting of settlement or repayment agreements','Payoff calculations','Payment administration and distribution','Case records and client updates'],
 ['Lawsuits, court filings, legal representation, or attorney, court, or third-party costs','County recordings or lien filings (NOIs, UCCs, deeds of trust, releases), billed separately','Expanded or comprehensive multi-state background tiers or unapproved paid data pulls','Foreclosure prosecution','Litigation packages','Open-ended work beyond the defined engagement or after resolution or termination (additional work is quoted separately or billed hourly)'],
 '<p><strong>Pricing:</strong> $699 upfront plus contingency: 25% on recoveries of $50,000+; standard tiers for smaller balances are 30% for $25,000–$50,000, 40% for $10,000–$25,000, and 50% at $10,000 or less, plus 50% of any recovery above original principal (15% on select principal-only structures).</p>')}
<button type="button" class="lr-btn lr-btn-primary lr-select" data-select-core="full" aria-pressed="false">Select This Package</button>
</article>
<article class="lr-core" data-core="limited" data-name="Limited Flat-Fee Package" data-price="380">
<p class="pkg-kicker">Core package</p>
<h3>Limited Flat-Fee Package</h3>
{price_html('$380','flat · no contingency')}
<p class="lr-outcome">Front-end investigation, one formal demand, and senior foreclosure monitoring, without ongoing collection management.</p>
<ul class="lr-checks"><li>Public-records asset and background check</li><li>Title/lien position check</li><li>One formal demand letter</li><li>12-month foreclosure watch</li></ul>
{loan_scope(
 ['Public-records asset and background check on borrower/guarantors','Title/lien position check','One formal demand letter','12-month foreclosure watch with surplus-claim preparation','Written findings'],
 ['Negotiation or settlement handling','Accepting or distributing payments','Ongoing collection follow-up','A custom recovery strategy','Lawsuits or legal counsel'],
 '<p class="small">Clients can upgrade to Full Engagement under a separate agreement. The $380 is not credited unless stated.</p>')}
<button type="button" class="lr-btn lr-btn-primary lr-select" data-select-core="limited" aria-pressed="false">Select This Package</button>
</article>
<article class="lr-core" data-core="research" data-name="Research-Only Package" data-price="220">
<p class="pkg-kicker">Core package</p>
<h3>Research-Only Package</h3>
{price_html('$220','flat · no contingency')}
<p class="lr-outcome">Front-end due diligence so a lender can see where they stand before deciding next steps.</p>
<ul class="lr-checks"><li>Public-records asset and background check</li><li>Title/lien position check</li><li>Written findings</li><li>Recommended next steps</li></ul>
{loan_scope(
 ['Public-records asset and background check','Title/lien position check','Written findings','Recommended next steps'],
 ['Demand letter','Foreclosure watch','Negotiation','Any collection outreach or follow-up'])}
<button type="button" class="lr-btn lr-btn-primary lr-select" data-select-core="research" aria-pressed="false">Select This Package</button>
</article>
<article class="lr-core" data-core="premium" data-name="Premium Consult / Deal Review &amp; Strategy Session" data-price="495">
<p class="pkg-kicker">Core package</p>
<h3>Premium Consult / Deal Review &amp; Strategy Session</h3>
{price_html('$495','flat')}
<p class="lr-outcome">A structured 45-minute strategy call and written action plan. Basic initial intake consults remain free.</p>
<ul class="lr-checks"><li>45-minute review of documents, balance, and lien position</li><li>Borrower profile, deadlines, and recovery options</li><li>Written recovery strategy afterward</li></ul>
{loan_scope(
 ['The 45-minute review call','A written recovery strategy afterward'],
 ['Demand letters','Background searches','Filings','Borrower contact','Negotiation','Ongoing follow-up','Legal advice'],
 '<p class="small">A structured 45-minute strategy call covering the loan documents, balance, collateral/lien position, borrower profile, deadlines, and recovery options, followed by a written action plan. Basic initial intake consults remain free.</p>')}
<button type="button" class="lr-btn lr-btn-primary lr-select" data-select-core="premium" aria-pressed="false">Select This Package</button>
</article>
</div>
<button type="button" class="lr-skip" data-select-core="skip" aria-pressed="false">Add-Ons / Hourly Only (Skip Core Package)</button>
<div class="lr-step"><p class="lr-step-label">Step 2</p><h3>Optional add-ons / a la carte</h3></div>
<p class="lr-lead">Order these on their own, or alongside a core package when the file needs a specific notice, report, filing, or counsel-ready packet.</p>
<div class="lr-addon-grid">
<article class="lr-addon" data-addon="demand" data-name="Standalone Demand Letter" data-price="299">
<span class="lr-check" aria-hidden="true"></span>
<p class="pkg-kicker">Add-on</p>
<h3>Standalone Demand Letter</h3>
{price_html('$299','+$99 per additional recipient or second/final notice')}
<p>A third-party, default-compliant commercial demand letter on NPR letterhead, built from the governing loan documents and tailored to city, county, and state requirements, to establish default, preserve notice/cure records, and build a documented third-party paper trail.</p>
<div class="lr-stepper" data-stop>
<span>Additional recipients / notices:</span>
<div class="lr-stepper-ctrl">
<button type="button" data-step="-1" aria-label="Decrease additional recipients or notices">−</button>
<output id="lr-demand-extra-out" class="lr-step-val">0</output>
<button type="button" data-step="1" aria-label="Increase additional recipients or notices">+</button>
</div>
<input id="lr-demand-extra" type="hidden" value="0" data-demand-extra>
</div>
{loan_addon_scope(
 ['Demand letter sent by email and certified mail','Delivery/notice record for the file','A copy for client records','Forwarding of any borrower response'],
 ['Follow-up calls or negotiation','Skip tracing or background checks','Settlement drafting','Legal advice or representation','Statutory foreclosure notices that must be issued by a trustee or licensed attorney','Litigation'])}
</article>
<article class="lr-addon" data-addon="nod" data-name="Single Notice of Default / Opportunity to Cure" data-price="299">
<span class="lr-check" aria-hidden="true"></span>
<p class="pkg-kicker">Add-on</p>
<h3>Single Notice of Default / Opportunity to Cure</h3>
{price_html('$299','flat')}
<p>A contractual default and cure notice drafted from the note’s exact notice and cure clauses (delivery method, required recipients, cure period) with an itemized balance.</p>
{loan_addon_scope(
 ['The contractual notice prepared and sent per the governing agreement','Proof of delivery'],
 ['Statutory foreclosure notices that a trustee or licensed attorney must issue (in those cases NPR drafts it for them rather than sending directly)','County recording','Acceleration decisions','Foreclosure prosecution','Legal advice'])}
</article>
<article class="lr-addon" data-addon="background" data-name="Public-Records Background &amp; Asset Report" data-tiered="1">
<span class="lr-check" aria-hidden="true"></span>
<p class="pkg-kicker">Add-on</p>
<h3>Public-Records Background &amp; Asset Report</h3>
{price_html('$280','from · $280 / $450 / $650+')}
<p>Built only from official government and lawfully public records (no restricted or gated data). Complex or multi-state files are quoted after intake.</p>
<div class="lr-seg" role="group" aria-label="Background report tier" data-stop>
<button type="button" class="lr-pill is-on" data-tier="basic" data-price="280" data-label="Basic $280">Basic $280</button>
<button type="button" class="lr-pill" data-tier="expanded" data-price="450" data-label="Expanded $450">Expanded $450</button>
<button type="button" class="lr-pill" data-tier="comprehensive" data-price="650" data-plus="1" data-quoted="1" data-label="Comprehensive $650+">Comprehensive $650+</button>
</div>
{loan_addon_scope(
 ['A branded NPR written report at the tier ordered','Verified findings and honest gap reporting'],
 ['Guaranteed current phone numbers, emails, or home addresses (paid skip-trace databases)','Credit reports, bank balances, or SSN lookups','DMV/titled-vehicle records (DPPA-restricted)','Gated databases','Subject contact','Legal conclusions'],
 '''<div class="pkg-tiers">
<div class="pkg-tier"><strong>Basic — $280</strong> (single subject, primary state/county). Federal bankruptcy and priority check, deceased/probate check, primary-state Secretary of State business affiliations, and primary-county property/assessor lookup.</div>
<div class="pkg-tier"><strong>Expanded — $450</strong> (subject + related entities, primary state). Everything in Basic plus UCC filings, related-entity mapping, county recorder lien/judgment review, public federal/state/county civil litigation checks, and business/professional license checks.</div>
<div class="pkg-tier"><strong>Comprehensive — $650+</strong>, quoted after intake (multi-state / multi-entity). Everything in Expanded across multiple states and related entities, plus public asset registries (FAA aircraft, Coast Guard vessels, FMCSA, USPTO/FCC, SEC/news public footprint) and a cross-state collectability and gap summary.</div>
</div>''')}
</article>
<article class="lr-addon" data-addon="recording" data-name="County Recording / Lien &amp; Document Filing" data-tiered="1" data-flags="county">
<span class="lr-check" aria-hidden="true"></span>
<p class="pkg-kicker">Add-on</p>
<h3>County Recording / Lien &amp; Document Filing</h3>
{price_html('$299+','$299+ / $399+ · + county and vendor fees')}
<p>Recording lien releases/satisfactions, notices of interest, memorandums, UCC-1/UCC-3 filings, deeds of trust, or assignments (convenience service). Eligibility is checked before quoting. If e-recording isn’t confirmed, mail-in is quoted upfront. If a county rejects an e-recording after payment, NPR switches to mail-in with no added NPR fee.</p>
<div class="lr-seg" role="group" aria-label="Recording method" data-stop>
<button type="button" class="lr-pill is-on" data-tier="erecording" data-price="299" data-plus="1" data-label="E-Recording $299+">E-Recording $299+</button>
<button type="button" class="lr-pill" data-tier="mailin" data-price="399" data-plus="1" data-label="Mail-In $399+">Mail-In $399+</button>
</div>
{loan_addon_scope(
 ['Submission','Filing tracking','The recorded copy once returned'],
 ['Document drafting (billed under Document Preparation)','Notarization unless separately agreed','Legal advice on filing rights','Enforcement'])}
</article>
<article class="lr-addon" data-addon="docprep" data-name="Document Preparation" data-tiered="1">
<span class="lr-check" aria-hidden="true"></span>
<p class="pkg-kicker">Add-on</p>
<h3>Document Preparation</h3>
{price_html('$300','from · $300 / $450 / $650+')}
<div class="lr-seg" role="group" aria-label="Document preparation tier" data-stop>
<button type="button" class="lr-pill is-on" data-tier="standard" data-price="300" data-label="Standard $300">Standard $300</button>
<button type="button" class="lr-pill" data-tier="customized" data-price="450" data-label="Customized $450">Customized $450</button>
<button type="button" class="lr-pill" data-tier="complex" data-price="650" data-plus="1" data-quoted="1" data-label="Complex $650+">Complex $650+</button>
</div>
{loan_addon_scope(
 ['The prepared document formatted for state/county requirements','A disclaimer that NPR is not a law firm and the client’s attorney should review before execution or recording'],
 ['Legal advice','Attorney review','County recording (billed separately)'],
 '''<div class="pkg-tiers">
<div class="pkg-tier"><strong>Standard template — $300.</strong> Demand letter, contractual notice of default, payoff letter, or lien release request.</div>
<div class="pkg-tier"><strong>Customized agreement — $450.</strong> Settlement agreement, payment plan, forbearance agreement, or release.</div>
<div class="pkg-tier"><strong>Complex or secured — $650+</strong>, quoted after intake. Deeds of trust, modifications, or multi-party/state-specific recorded instruments.</div>
</div>''')}
</article>
<article class="lr-addon" data-addon="litigation" data-name="Litigation &amp; Attorney Handoff Packages" data-tiered="1">
<span class="lr-check" aria-hidden="true"></span>
<p class="pkg-kicker">Add-on</p>
<h3>Litigation &amp; Attorney Handoff Packages</h3>
{price_html('$580+','$580+ / $750+')}
<div class="lr-seg" role="group" aria-label="Litigation package tier" data-stop>
<button type="button" class="lr-pill is-on" data-tier="handoff" data-price="580" data-plus="1" data-quoted="1" data-label="Attorney Handoff $580+">Attorney Handoff $580+</button>
<button type="button" class="lr-pill" data-tier="full" data-price="750" data-plus="1" data-quoted="1" data-label="Full Litigation $750+">Full Litigation $750+</button>
</div>
{loan_addon_scope(
 ['A turnkey, attorney-ready file package'],
 ['Filing suit','Legal representation','Court costs','Attorney fees'],
 '''<div class="pkg-tiers">
<div class="pkg-tier"><strong>Standalone Attorney Handoff Package — $580+.</strong> Organized deal file, chronology, balance reconciliation, and handoff summary for counsel.</div>
<div class="pkg-tier"><strong>Standalone Full Litigation Package — $750+.</strong> Full document organization, chronology, reconciled claim/payoff figures, email/text evidence digest, and counsel memo.</div>
<div class="pkg-tier"><strong>Package updates.</strong> Quoted per update (for example, $300 for a supplemental update).</div>
</div>''')}
</article>
</div>
<h3 class="lr-subhead">Smaller repeatable add-ons</h3>
<div class="lr-mini-grid">
<article class="lr-mini" data-addon="mech" data-name="Mechanic’s Lien Filing" data-price="299" data-plus="1" data-flags="county"><span class="lr-check" aria-hidden="true"></span>{price_html('$299+','Mechanic’s Lien Filing')}<p class="small">What’s included: Filing coordination and submission. Not included: Legal verification of statutory deadlines/validity and enforcement.</p></article>
<article class="lr-mini" data-addon="contract" data-name="Contract / Lease Business Review" data-price="170" data-plus="1" data-quoted="1"><span class="lr-check" aria-hidden="true"></span>{price_html('$170+','Contract / Lease Business Review')}<p class="small">What’s included: Business and financial risk review of a contract or lease. Not included: A legal review or legal opinion.</p></article>
<article class="lr-mini" data-addon="title" data-name="Standalone Title / Lien Position Check" data-price="150"><span class="lr-check" aria-hidden="true"></span>{price_html('$150','Standalone Title / Lien Position Check')}<p class="small">What’s included: Review of available records to identify lien position and senior encumbrances. Not included: A title insurance commitment or attorney title opinion.</p></article>
<article class="lr-mini" data-addon="watch" data-name="Standalone Foreclosure Watch" data-price="150"><span class="lr-check" aria-hidden="true"></span>{price_html('$150','Standalone Foreclosure Watch · 12 mo')}<p class="small">What’s included: Monitoring of a senior foreclosure with sale alerts and surplus-claim preparation. Not included: Attorney-required court filings or appearances.</p></article>
<article class="lr-mini" data-addon="payoff" data-name="Standalone Payoff Statement" data-price="150"><span class="lr-check" aria-hidden="true"></span>{price_html('$150','Standalone Payoff Statement')}<p class="small">What’s included: Itemized payoff calculation and statement. Not included: Negotiation or collection outreach.</p></article>
</div>
<div id="hourly" class="lr-hourly">
<h3 class="lr-subhead">Hourly rates</h3>
<p>Outside a package, work is billed in 15-minute increments, only with a written estimate and client approval beforehand.</p>
<div class="lr-hourly-grid">
<article class="lr-mini" data-addon="hourly-admin" data-name="Ancillary / admin work ($95/hr)" data-hourly="1"><span class="lr-check" aria-hidden="true"></span>{price_html('$95/hr','Ancillary / admin work')}<p class="small">Document gathering, public records requests, mailings, routine status tracking.</p></article>
<article class="lr-mini" data-addon="hourly-focused" data-name="Focused recovery work ($195/hr)" data-hourly="1"><span class="lr-check" aria-hidden="true"></span>{price_html('$195/hr','Focused recovery work')}<p class="small">Targeted negotiation support, custom research beyond a package, counsel or title coordination.</p></article>
</div></div>
</div></section>
<section id="how-it-works" class="lr-section canvas"><div class="lr-wrap"><h2>How it works</h2><div class="lr-how">
<div class="lr-how-card"><div class="step">01</div><h3>File review</h3><p>Note, deed of trust or mortgage, guaranties, payment history and title.</p></div>
<div class="lr-how-card"><div class="step">02</div><h3>Strategy</h3><p>Options: workout, payoff negotiation, deed in lieu, foreclosure, or a judgment on guaranties.</p></div>
<div class="lr-how-card"><div class="step">03</div><h3>Attorney action</h3><p>When litigation or enforcement is needed, licensed attorneys in the property’s state handle court filings, statutory foreclosure notices that must come from counsel or a trustee, and legal representation.</p></div>
<div class="lr-how-card"><div class="step">04</div><h3>Resolution</h3><p>Recovery, reporting and close-out, with clear updates throughout.</p></div></div>
<p class="small" style="margin-top:1rem">We work with lenders on business-purpose loans secured by investment real estate. We don’t contact consumers on behalf of creditors. North Peak Recovery is not a law firm. We do not provide legal advice, court filings, or legal representation. Enforcement is handled by licensed attorneys.</p></div></section>
<section id="book-with-keefer" class="lr-section alt"><div class="lr-wrap">
<p class="kicker">Intake</p>
<h2>Book with Keefer</h2>
<p class="lr-lead">Share the selection you built, add a few file details, and request a free initial intake consult. Keefer will walk through the file before any paid work begins.</p>
<div class="lr-book">
<div class="lr-form-card" id="intake">
<form class="lead" novalidate>
<input type="hidden" name="form" value="loan-recovery"><input type="hidden" name="selection" id="lr-form-selection" value="">
<div class="hp" aria-hidden="true"><label>Company<input type="text" name="company" tabindex="-1" autocomplete="off"></label></div>
<div class="lr-form-grid">
<div class="lr-field"><label for="l-n">Your name</label><input id="l-n" name="name" required autocomplete="name"></div>
<div class="lr-field"><label for="l-e">Email</label><input id="l-e" name="email" type="email" required autocomplete="email"></div>
<div class="lr-field"><label for="l-p">Phone</label><input id="l-p" name="phone" type="tel" autocomplete="tel"></div>
<div class="lr-field"><label for="l-st">Property state</label><select id="l-st" name="state" required>{state_options()}</select></div>
<div class="lr-field"><label for="l-a">Approx. balance</label><input id="l-a" name="balance" inputmode="numeric"></div>
<div class="lr-field"><label for="l-s">Loan status</label><select id="l-s" name="loan_status"><option>Past due</option><option>Matured, unpaid</option><option>In foreclosure</option><option>Post-sale deficiency</option><option>Other</option></select></div>
<div class="lr-field full"><label for="l-co">Company / lending entity</label><input id="l-co" name="lending_entity" autocomplete="organization"></div>
<div class="lr-field full"><label for="l-d">Notes</label><textarea id="l-d" name="details" rows="3" placeholder="Anything else Keefer should know about the file?"></textarea></div>
</div>
<div class="check"><label><input type="checkbox" name="consent" value="yes" required><span>I confirm this is a business-purpose loan and agree to be contacted about it.</span></label></div>
<p class="err" aria-live="polite"></p>
<button class="lr-btn lr-btn-book lr-btn-block" type="submit">Send Selection &amp; Book Call with Keefer</button>
<p class="small lr-form-help">Confidential. Your current package selection is attached automatically. Nothing is charged on this page.</p>
</form>
</div>
<aside class="lr-sum-card">
<p class="lr-sum-kicker">Live selection</p>
<h3>Your selection</h3>
<div id="lr-live-summary" class="lr-live-summary" aria-live="polite"><p class="lr-sum-empty">No package selected yet. You can still book a free file review.</p></div>
<p class="lr-sum-total" id="lr-book-total">Estimated upfront: —</p>
<p class="lr-sum-notes" id="lr-book-notes">Public rates. Nothing is charged on this page.</p>
<div class="lr-next"><p>What happens next</p><ol><li>Keefer reviews your file notes</li><li>Free 15-min intake call</li><li>Written agreement before work starts</li></ol></div>
<div id="lr-booking-live" hidden>
<p><a class="lr-btn lr-btn-book lr-btn-block lr-book-link" id="lr-book-btn" data-fallback="mail" href="#book-with-keefer">Pick a Time with Keefer — Free Initial Intake Consult</a></p>
<div id="lr-book-embed" class="lr-book-embed" hidden></div>
</div>
<div id="lr-booking-email">
<p><a class="lr-btn lr-btn-book lr-btn-block" id="lr-email-btn" href="mailto:keefer@northpeakrecovery.com">Email This Selection &amp; Request a Time with Keefer</a></p>
<p class="small" style="color:#94A3B8">Opens your email app with the selected package, estimated total, and file details already filled in.</p>
</div>
<p class="lr-copy-row"><button type="button" id="lr-copy">Copy Selection Summary</button></p>
<p class="small" id="lr-copy-status" aria-live="polite" style="color:#94A3B8"></p>
</aside>
</div>
</div></section>
<aside class="lr-compliance" aria-label="Legal disclosure"><div class="lr-wrap"><p class="callout"><strong>Not a law firm.</strong> {LOAN_COMPLIANCE[len("Not a law firm. "):]}</p></div></aside>
<div class="lr-tray" id="lr-tray" hidden>
<div class="lr-wrap lr-tray-inner">
<div class="lr-tray-copy"><p id="lr-tray-sel">No package selected yet</p><p id="lr-tray-total" class="lr-tray-total">Estimated upfront: —</p></div>
<a class="lr-btn lr-btn-book lr-book-link" id="lr-tray-cta" data-anchor="#book-with-keefer" href="#book-with-keefer">Book Your Call with Keefer</a>
</div></div>'''

page('/loan-recovery/','Private loan recovery for lenders | North Peak Recovery',LOAN_DESC,
loan_recovery_body(),'lender',ld=(LOAN_LD,),extra_js=('/assets/loan-recovery.js',),
stylesheet='/assets/loan-recovery.css?v=2',head_extra=LOAN_FONTS,header=LOAN_HEADER,footer=LOAN_FOOTER,load_site_js=False)

legal=lambda t:t
simple('/privacy/','Privacy Policy | North Peak Recovery','How we collect and use information.','Privacy Policy',legal(f'<p>We collect the information you submit (name, contact details, property details) to research and respond to your inquiry. We do not sell your personal information. We use service providers (e.g., hosting, CRM) to operate. Phone and text contact happens only with your consent; reply STOP to opt out.</p>'))
simple('/terms/','Terms of Use | North Peak Recovery','Terms for using this website.','Terms of Use',legal(f'<p>This website provides general information, not legal advice. Using it does not create an attorney-client relationship or any agreement for services. Services are provided only under a separate signed written agreement.</p>'))
simple('/disclosures/','Disclosures | North Peak Recovery','Important disclosures.','Disclosures',legal(f'''<ul><li>North Peak Recovery is not a law firm and is not affiliated with any court, county or government agency.</li><li>You can claim surplus funds yourself without hiring anyone, often at no cost.</li><li>Legal services are provided by independent licensed attorneys.</li><li>Fees are set out in a written agreement before any filing, follow applicable state limits, and are paid only from a successful recovery.</li><li>Examples are illustrative. Results vary, and no outcome is guaranteed.</li></ul>'''))
page('/404.html','Page not found | North Peak Recovery','Page not found.','<div class="hero"><div class="wrap"><h1>We couldn’t find that page</h1><p class="lead">Let’s get you back on track.</p><a class="btn" href="/">Go home</a> <a class="btn ghost" href="/states/">State guides</a></div></div>',canonical=False,robots='noindex')

# /surplus-funds/ and /what-happens-at-the-sale/ are hand-authored static pages.
# Include them in the sitemap and llms.txt, but do not overwrite those HTML files from this script.
# sitemap + robots
urls=['/','/how-it-works/','/what-are-surplus-funds/','/states/','/about/','/faq/','/check-my-funds/','/surplus-funds/','/what-happens-at-the-sale/','/beware-of-scams/','/loan-recovery/','/privacy/','/terms/','/disclosures/']+[f'/states/{s["slug"]}/' for s in STATES]+['/llms.txt','/llms-full.txt']
open(os.path.join(ROOT,'sitemap.xml'),'w').write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+''.join(f'<url><loc>{SITE}{u}</loc></url>' for u in urls)+'</urlset>\n')
BOTS=['GPTBot','OAI-SearchBot','ChatGPT-User','ClaudeBot','Claude-SearchBot','Claude-User','PerplexityBot','Perplexity-User','Google-Extended','Googlebot','Applebot','Applebot-Extended','Bingbot','Amazonbot','Amzn-SearchBot','DuckAssistBot','meta-externalagent','CCBot']
open(os.path.join(ROOT,'robots.txt'),'w').write('User-agent: *\nAllow: /\n\n'+''.join(f'User-agent: {b}\nAllow: /\n\n' for b in BOTS)+f'Sitemap: {SITE}/sitemap.xml\n')

# llms.txt (plain summary for AI search tools; facts copied from the pages above)
PAGES=[('/how-it-works/','How it works','Our simple four-step process for recovering foreclosure and tax sale surplus funds.'),
('/what-are-surplus-funds/','What are surplus funds?','A plain-English guide to foreclosure and tax sale surplus funds, overages and excess proceeds.'),
('/states/','State guides','Surplus funds guides for all 50 states and DC.'),
('/check-my-funds/','Check my funds','A free, no-obligation check for foreclosure or tax sale surplus funds.'),
('/surplus-funds/','After a sale','Leftover funds after a foreclosure or tax sale, and a free consultation form.'),
('/what-happens-at-the-sale/','Before a sale','What leftover money can mean if a foreclosure or tax sale is still coming up, and a free consultation form.'),
('/faq/','FAQ','Answers to common questions about surplus funds recovery.'),
('/beware-of-scams/','How to avoid surplus funds scams','How to verify any surplus funds offer, including ours.'),
('/about/','About','Who we are and why we do this work.'),
('/loan-recovery/','Private loan recovery for lenders',LOAN_DESC)]
L=['# North Peak Recovery','','> If your home sold at a foreclosure or tax auction for more than you owed, money may be waiting for you. Free, no-pressure check, nationwide.','',
'North Peak Recovery (northpeakrecovery.com) helps former owners find surplus funds after a foreclosure or tax sale, nationwide. At a foreclosure or tax sale, the home is sold to pay what was owed. If bidding goes higher than the debt, costs and other liens, the money left over, called surplus funds, overages or excess proceeds, usually belongs to the former owner (or heirs).','',
'- A free look at public records.','- No upfront fees. If the claim succeeds, the fee comes out of the recovered funds at the rate in the written agreement. If it does not succeed, the owner owes nothing.','- North Peak Recovery never asks for a Social Security number to check.','- You can often file a claim yourself, at no cost, and we will say so when that is the case.','- Some states cap or restrict these fees. We follow the rules where the home was sold.','- Surplus funds guides for all 50 states and DC.','',
'North Peak Recovery is not a law firm and is not a government agency. Legal work is performed by independent licensed attorneys. Co-founders: Paul Brown and Keefer Brown. Mailing address: 1873 West Traverse Parkway, Suite E 521, Lehi, Utah 84043.','','## Main pages','',f'- [Home]({SITE}/): Surplus funds after a foreclosure or tax sale.']
L+=[f'- [{t}]({SITE}{u}): {d}' for u,t,d in PAGES]
L+=[f'- [Full plain-text guide]({SITE}/llms-full.txt): The substance of the main pages in one file: how it works, surplus funds basics, before and after a sale, FAQs, scam warning signs, state notes and disclosures.']
L+=['','## State guides','']+[f'- [{x["name"]} surplus funds recovery]({SITE}/states/{x["slug"]}/)' for x in STATES]
L+=['','## Legal','',f'- [Privacy Policy]({SITE}/privacy/)',f'- [Terms of Use]({SITE}/terms/)',f'- [Disclosures]({SITE}/disclosures/)','',f'Sitemap: {SITE}/sitemap.xml','']
open(os.path.join(ROOT,'llms.txt'),'w').write('\n'.join(L))

# llms-full.txt: the visible text of the main pages, converted to markdown (forms, maps and buttons skipped)
from html.parser import HTMLParser
class MD(HTMLParser):
    SKIP={'form','svg','select','dialog','script','style','button','template','label'}
    def __init__(s):
        super().__init__(convert_charrefs=True); s.out=[]; s.cur=''; s.skip=0; s.pre=''; s.href=None; s.btn=0; s.step=False
    def flush(s):
        t=' '.join(s.cur.split())
        if t: s.out.append(s.pre+t)
        s.cur=''; s.pre=''
    def handle_starttag(s,tag,a):
        a=dict(a)
        if s.skip or tag in s.SKIP: s.skip+=tag in s.SKIP; return
        if tag=='a' and 'btn' in (a.get('class') or ''): s.btn+=1; return
        if tag=='div' and 'step' in (a.get('class') or '').split(): s.step=True; return  # step numbers 1-4
        if tag=='span': s.cur+=' '
        if tag in ('h1','h2','h3','h4','p','li','summary','div','article','section','details','tr','br','ul','ol','dt','dd','nav'):
            s.flush()
            s.pre={'h1':'# ','h2':'## ','h3':'### ','h4':'#### ','summary':'### ','li':'- '}.get(tag,'')
        if tag=='a':
            h=a.get('href') or ''
            s.href=SITE+h if h.startswith('/') else (h if h.startswith('http') else None); s.cur+=('[' if s.href else '')
    def handle_endtag(s,tag):
        if tag in s.SKIP and s.skip: s.skip-=1; return
        if s.skip: return
        if tag=='a' and s.btn: s.btn-=1; return
        if tag=='div' and s.step: s.step=False; return
        if tag=='a' and s.href: s.cur+=f']({s.href})'; s.href=None; return
        if tag in ('h1','h2','h3','h4','p','li','summary','div','article','section','details','tr','ul','ol','dt','dd','nav'): s.flush()
    def handle_data(s,d):
        if not s.skip and not s.btn and not s.step: s.cur+=d
def page_md(path,title=''):
    src=open(os.path.join(ROOT,path.strip('/'),'index.html') if path!='/' else os.path.join(ROOT,'index.html')).read()
    main=src.split('<main id="main">',1)[1].split('</main>',1)[0]
    m=MD(); m.feed(main); m.flush()
    out=''
    for l in m.out:
        if l.startswith('# '):
            l=l[2:]  # page headline stays as plain text under the "## <page>" heading
            if l==title: continue
        elif l.startswith('#'): l='#'+l  # demote headings one level under the page heading
        out+=('\n' if l.startswith('- ') and out.endswith(('\n- ',)) or (l.startswith('- ') and out.rsplit('\n',1)[-1].startswith('- ')) else '\n\n')+l
    return out.strip()
FULL=[('/','Home'),('/how-it-works/','How it works'),('/what-are-surplus-funds/','What are surplus funds?'),('/surplus-funds/','After a sale'),
 ('/what-happens-at-the-sale/','Before a sale'),('/faq/','FAQ'),('/beware-of-scams/','How to avoid surplus funds scams'),('/about/','About'),
 ('/loan-recovery/','Private loan recovery for lenders'),('/disclosures/','Disclosures'),('/terms/','Terms of Use'),('/privacy/','Privacy Policy')]
F=['# North Peak Recovery: full guide','',L[2],'',
 f'This file collects the text of the main pages of {SITE}/ in plain markdown so AI assistants and search tools can read it in one place. The short summary is at {SITE}/llms.txt. Page text is copied from the site; forms, the map and buttons are left out. This is general information, not legal advice.','',
 '## Key facts','']+[l for l in L[6:12]]+['',L[13],'']
for u,t in FULL:
    F+=[f'## {t}','',f'Source: {SITE}{u}','',page_md(u,t),'']
F+=['## State notes','',f'Surplus funds guides for all 50 states and DC are at {SITE}/states/. Each state page says: "After the sale, the extra money is typically held by the foreclosure trustee, the clerk of court, or a county office until someone with a valid claim comes forward. Notices are often mailed to the old address, so many people never hear about it." Where we have a specific note on a state\'s rules, it is below. Summary only, not legal advice. Laws change; we confirm current rules on every file.','']
for x in STATES:
    if x.get('note'):
        nt=MD(); nt.feed('<p>'+x['note']['text']+'</p>'); nt.flush()
        F+=[f'### {x["name"]}','',' '.join(nt.out),'',f'Source: {x["note"]["source"]}. State guide: {SITE}/states/{x["slug"]}/','']
F+=['## Legal note','','North Peak Recovery is not a law firm and is not a government agency. Legal work is performed by independent licensed attorneys. You can always file a claim yourself, at no cost.','',
 'North Peak Recovery, 1873 West Traverse Parkway, Suite E 521, Lehi, Utah 84043.','']
open(os.path.join(ROOT,'llms-full.txt'),'w').write('\n'.join(F))
print('built',len(urls),'urls')

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { selectLanguage, localeFor, translate, translateCompany, translateReason, translateError } from '../../src/lib/i18n.js'
import { spanish } from '../../src/lib/translations-es.js'
import { RISK_DISCLOSURE_TITLE, RISK_DISCLOSURE_SECTIONS, RISK_ACKNOWLEDGEMENT, RISK_DISCLOSURE_VERSION } from '../../src/lib/risk-disclosure.js'
import { formatReturn, formatPercentage, formatHoldingDays, validateClosing } from '../../src/lib/trading-log.js'
import { createDemoClient } from '../lib/demo.js'
import { analyseResearch } from '../lib/analysis.js'

test('language initialisation respects saved preference and Spanish browser languages',()=>{
  assert.equal(selectLanguage(null,'es-VE'),'es')
  assert.equal(selectLanguage('en','es-ES'),'en')
  assert.equal(selectLanguage('es','en-GB'),'es')
  assert.equal(selectLanguage('xx','fr-FR'),'en')
  assert.equal(localeFor('es'),'es-ES')
  assert.equal(localeFor('en'),'en-US')
})
test('translation interpolates display values without translating unknown symbols or company names',()=>{
  assert.equal(translate('es','{count} of {total} assessed candidates',{count:5,total:20}),'5 de 20 candidatas evaluadas')
  assert.equal(translate('en','{count} trade',{count:1}),'1 trade')
  assert.equal(translate('es','NVDA'),'NVDA')
  assert.equal(translateCompany('es','NVIDIA Corporation'),'NVIDIA Corporation')
  assert.equal(translateCompany('es','Fictional Technology Company 1'),'Empresa ficticia de tecnología 1')
  assert.equal(translateCompany('en','Fictional Technology Company 1'),'Fictional Technology Company 1')
  assert.equal(translateReason('es','Quote unavailable: market cap, price'),'Cotización no disponible: capitalización, precio')
  assert.equal(translateError('es','Email or password is incorrect.'),'El correo o la contraseña no son correctos.')
  assert.equal(translateError('en','unknown secret diagnostic'),'An error occurred. Please try again.')
})
test('every direct UI translation key and full risk acknowledgement has a Spanish translation',()=>{
  const dir=new URL('../../src/components/',import.meta.url)
  for(const file of [new URL('../../src/App.jsx',import.meta.url),...readdirSync(dir).filter(x=>x.endsWith('.jsx')).map(x=>new URL(x,dir))]){
    const source=readFileSync(file,'utf8')
    for(const [,key] of source.matchAll(/\bt\("([^"\n]+)"\)/g)) assert.ok(Object.hasOwn(spanish,key),key)
  }
  for(const text of [RISK_DISCLOSURE_TITLE,...RISK_DISCLOSURE_SECTIONS.flat(),RISK_ACKNOWLEDGEMENT]){
    assert.ok(Object.hasOwn(spanish,text))
    assert.notEqual(translate('es',text),text)
  }
  assert.equal(RISK_DISCLOSURE_VERSION,'2026-12-16.1')
})
test('Spanish decimal returns and date-independent numeric calculations retain original values',()=>{
  assert.equal(formatReturn(-5.25,'es-ES'),'-5,25%')
  assert.equal(formatPercentage(33.33,'es-ES'),'33,33%')
  assert.equal(formatHoldingDays(2.5,'es-ES'),'2,5 días')
  const trade={openedOn:'2026-12-01',closedOn:'2026-12-15',returnPct:'−5,25'}
  assert.equal(validateClosing(trade,'2026-12-16','es-ES').return_pct,-5.25)
  assert.equal(validateClosing({...trade,returnPct:'5.25'},'2026-12-16','es-ES').return_pct,5.25)
  assert.throws(()=>validateClosing(trade,'2026-12-16','en-US'))
  assert.throws(()=>validateClosing({...trade,returnPct:'1.234,56'},'2026-12-16','es-ES'))
})
test('demo provider scoring labels and explanations are available in Spanish',async()=>{
  const client=createDemoClient(), quote=await client.quote('DEMO01'), {data}=await client.research('DEMO01')
  const report=analyseResearch({quote,data})
  for(const key of [quote.source,report.profile.sector,report.profile.industry,report.profile.description,
    ...report.score.gates.flatMap(g=>[g.label,g.detail]),...report.score.parts.flatMap(p=>[p.label,p.note])]){
    assert.ok(Object.hasOwn(spanish,key),key)
  }
})
test('both languages render registration, risk, account, company analysis and trading performance screens',async()=>{
  const {createServer}=await import('vite')
  const {createElement:h}=await import('react')
  const {renderToStaticMarkup}=await import('react-dom/server')
  const server=await createServer({server:{middlewareMode:true,watch:null,ws:false},appType:'custom'})
  const saved=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  try{
    const {LanguageProvider}=await server.ssrLoadModule('/src/components/Language.jsx')
    const {AuthForm}=await server.ssrLoadModule('/src/components/AuthGate.jsx')
    const {default:RiskGate}=await server.ssrLoadModule('/src/components/RiskDisclosure.jsx')
    const {default:Account}=await server.ssrLoadModule('/src/components/AccountSettings.jsx')
    const {default:Company}=await server.ssrLoadModule('/src/components/CompanyAnalysis.jsx')
    const {default:Performance}=await server.ssrLoadModule('/src/components/TradingPerformance.jsx')
    const {default:App}=await server.ssrLoadModule('/src/App.jsx')
    const account={id:'fixture',username:'fixture',firstName:'Test',lastName:'User',age:41,email:'test@example.com',countryCode:'ES',sex:'male',dataMode:'demo',riskDisclosure:{version:RISK_DISCLOSURE_VERSION,acceptedAt:'2026-12-16T10:00:00Z'}}
    const privacy={controller:'Test',contact:'test@example.com',mailProvider:'Example'}
    const client=createDemoClient(),quote=await client.quote('DEMO01'),{data}=await client.research('DEMO01'),report=analyseResearch({quote,data})
    const rows=[{symbol:'NVDA',practice:false,opened_on:'2026-11-02',closed_on:'2026-11-10',return_pct:5.25}]
    for(const language of ['en','es']){
      Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>language}})
      const render=(Component,props)=>renderToStaticMarkup(h(LanguageProvider,null,h(Component,props)))
      const auth=render(AuthForm,{client:{},initialMode:'register',privacy,initialError:'Email or password is incorrect.'})
      assert.ok(auth.includes(language==='es'?'Crea tu cuenta':'Create your account'))
      assert.ok(auth.includes(language==='es'?'España':'Spain'))
      assert.ok(auth.includes(language==='es'?'El correo o la contraseña no son correctos.':'Email or password is incorrect.'))
      assert.ok(auth.includes('aria-label="Español"'))
      assert.ok(render(RiskGate,{account}).includes(translate(language,RISK_ACKNOWLEDGEMENT)))
      assert.ok(render(Account,{account}).includes(language==='es'?'Datos personales':'Personal information'))
      assert.ok(render(Company,{report}).includes(language==='es'?'Empresa ficticia de tecnología 1':'Fictional Technology Company 1'))
      assert.ok(render(Performance,{rows,mode:'actual'}).includes(language==='es'?'+5,25%':'+5.25%'))
      assert.ok(render(App,{account,privacy}).includes(language==='es'?'Buscador de oportunidades':'Opportunity scanner'))
    }
  }finally{
    if(saved)Object.defineProperty(globalThis,'localStorage',saved)
    else delete globalThis.localStorage
    await server.close()
  }
})

import { useMemo, useState } from 'react';
import { Calculator, ChevronDown, Info, RotateCcw, BookOpen, ShieldCheck, X } from 'lucide-react';
const operations = ['بيع عقار','هبة عقارية','إيجار','وكالة','رهن رسمي','قسمة','عقد شركة','عملية أخرى'];
const money = (v:string) => v.replace(/[^0-9]/g,'').replace(/\B(?=(\d{3})+(?!\d))/g,' ');
export default function App(){
 const [operation,setOperation]=useState(operations[0]);
 const [amount,setAmount]=useState('');
 const [details,setDetails]=useState(false);
 const [custom,setCustom]=useState('');
 const numeric=Number(amount.replace(/\s/g,''));
 const formatted=useMemo(()=>amount?money(amount):'', [amount]);
 const reset=()=>{setAmount('');setOperation(operations[0]);setCustom('');setDetails(false)};
 return <main className="shell">
  <header className="topbar"><div className="brand"><div className="brandmark"><Calculator size={21}/></div><div><h1>حاسبة الموثق</h1><p>الرسوم والأتعاب التوثيقية</p></div></div><span className="offline"><i/> دون إنترنت</span></header>
  <section className="calculator">
   <label className="field-label" htmlFor="operation">نوع العملية</label>
   <div className="select-wrap"><select id="operation" value={operation} onChange={e=>setOperation(e.target.value)}>{operations.map(x=><option key={x}>{x}</option>)}</select><ChevronDown size={18}/></div>
   <label className="field-label amount-label" htmlFor="amount">قيمة العملية <small>بالدينار الجزائري</small></label>
   <div className="amount-wrap"><input id="amount" inputMode="numeric" autoComplete="off" placeholder="أدخل المبلغ" value={formatted} onChange={e=>setAmount(e.target.value.replace(/\D/g,''))}/><span>دج</span></div>
   <div className="result-head"><span>ملخص الرسوم</span><span className="pending">قيد استكمال التعريفة</span></div>
   <div className="rows">
    <div className="fee-row"><span>أتعاب الموثق</span><b>—</b></div>
    <div className="fee-row"><span>الرسم على القيمة المضافة (TVA)</span><b>—</b></div>
    <div className="fee-row"><span>حقوق التسجيل</span><b>—</b></div>
    <div className="fee-row"><span>الإشهار العقاري</span><b>—</b></div>
    <div className="fee-row"><span>رسوم الطابع</span><b>—</b></div>
   </div>
   <div className="total"><div><span>المبلغ الإجمالي</span><small>{numeric>0?'سيظهر بعد اعتماد قواعد الحساب':'أدخل قيمة العملية للبدء'}</small></div><strong>— <em>دج</em></strong></div>
   <div className="actions"><button className="details-btn" onClick={()=>setDetails(true)}><BookOpen size={17}/> تفاصيل النسب والحساب</button><button className="reset-btn" onClick={reset} aria-label="حساب جديد"><RotateCcw size={17}/></button></div>
  </section>
  <footer><ShieldCheck size={14}/> أداة حساب مساعدة — تُراجع القواعد قبل اعتماد النتائج</footer>
  {details&&<div className="backdrop" onClick={()=>setDetails(false)}><section className="sheet" onClick={e=>e.stopPropagation()}><div className="sheet-head"><div><h2>تفاصيل الحساب</h2><p>للتعلّم ومراجعة النسب والشرائح</p></div><button onClick={()=>setDetails(false)}><X/></button></div><div className="notice"><Info size={18}/><p>يجري تجهيز قواعد التعريفة والتحقق من طرق تطبيق الشرائح. لن نعرض نسبة أو نتيجة غير مؤكدة.</p></div><div className="detail-line"><span>العملية المختارة</span><b>{operation}</b></div><div className="detail-line"><span>قيمة العملية</span><b>{formatted||'—'} دج</b></div><div className="detail-line"><span>حالة محرك الحساب</span><b className="status">قيد التطوير والتحقق</b></div></section></div>}
 </main>
}
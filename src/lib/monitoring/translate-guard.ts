// src/lib/monitoring/translate-guard.ts
// Захист від падінь React під перекладачем сторінок (Google Translate у Chrome та подібні).
//
// ⚠️ НАВІЩО (30.12.2026, Sentry TTMAX-SITE-5). Перекладач загортає текстові вузли у <font> або
// замінює їх своїми. React памʼятає старого батька вузла й при оновленні викликає
// parent.removeChild(text) чи parent.insertBefore(node, text) — браузер кидає NotFoundError,
// спрацьовує межа помилок, і замість сторінки людина бачить «Щось пішло не так». Так покупець
// після кнопки «Надіслати» у «Швидкому замовленні» побачив екран помилки (заявка дійшла).
// Кнопки форм виправлено окремо (<span>), але голий умовний текст є по всьому сайту, тож тут —
// загальна сітка: операція над «чужим» вузлом не кидає помилку, а виконується настільки, наскільки
// можливо. Гірший наслідок — шматок старого перекладеного тексту лишиться на екрані; це краще
// за екран помилки. Відомий обхід: https://github.com/facebook/react/issues/11538
//
// Інлайн-скрипт у <body> перед кодом Next і React (як early-errors): латка має стояти до
// першого коміту React. Без перекладача гілки «чужого» вузла не виконуються взагалі.

export const TRANSLATE_GUARD_SCRIPT = `(function(){
if(typeof Node!=="function"||!Node.prototype)return;
var rm=Node.prototype.removeChild;
Node.prototype.removeChild=function(child){
if(child&&child.parentNode!==this){
if(child.parentNode)rm.call(child.parentNode,child);
return child;
}
return rm.apply(this,arguments);
};
var ins=Node.prototype.insertBefore;
Node.prototype.insertBefore=function(node,ref){
if(ref&&ref.parentNode!==this){
var a=ref.parentNode;
while(a&&a.parentNode!==this)a=a.parentNode;
return ins.call(this,node,a||null);
}
return ins.apply(this,arguments);
};
})();`;

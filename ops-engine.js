/* Demo operations engine: no real customer PII, browser storage only. */
(function(root){
"use strict";
const skills={prep:"Chăm sóc móng tay",pedi:"Chăm sóc móng chân",gel:"Sơn gel",art:"Nail art",extension:"Nối / đắp móng",spa:"Spa & massage"};
const rules={
"basic-mani":{prep:1},"classic-mani":{prep:2},"spa-mani":{prep:2,spa:2},"luxury-mani":{prep:3,spa:3},"regular-polish":{prep:1},"gel":{prep:1,gel:2},
"basic-pedi":{pedi:1},"classic-pedi":{pedi:2},"spa-pedi":{pedi:2,spa:2},"luxury-pedi":{pedi:3,spa:3},"heel":{pedi:2},"massage":{spa:2},
"french":{gel:2,art:2},"ombre":{gel:2,art:2},"cateye":{gel:2,art:2},"chrome":{gel:2,art:2},"art":{art:2},"charm":{art:2},"custom":{art:3,gel:3},
"gelx":{extension:2,gel:2},"acrylic":{extension:3},"builder":{extension:2,gel:2},"tips":{extension:1},"fill":{extension:2},"remove-gel":{gel:1},"remove-extension":{extension:2},"repair":{extension:2},
"essential":{prep:2,gel:2},"signature":{prep:2,pedi:2,spa:2},"royal":{prep:3,pedi:3,spa:3,gel:2}};
const key="emeraude_ops_v2";
const day=()=>new Date().toLocaleDateString("sv-SE",{timeZone:"Asia/Ho_Chi_Minh"});
const clock=()=>new Date().toLocaleTimeString("en-GB",{timeZone:"Asia/Ho_Chi_Minh",hour:"2-digit",minute:"2-digit"});
const minute=t=>Number(t.slice(0,2))*60+Number(t.slice(3,5));
const fmt=n=>String(Math.floor(n/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0");
const covers=(staff,req)=>Object.entries(req).every(([k,v])=>(staff.skills[k]||0)>=v);
const verifyDate=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&!isNaN(Date.parse(d));
const verifyTime=t=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t);
const overlap=(a,b,c,d)=>a<d&&c<b;
const clone=x=>JSON.parse(JSON.stringify(x));
function create(data,storage,nowDay=day){
 const map=Object.fromEntries(data.map(s=>[s.id,s]));
 const fresh=()=>({employees:[
 {id:"NV01",name:"Artist A",active:true,shiftStart:"09:00",shiftEnd:"19:00",target:1500000,skills:{prep:3,pedi:2,gel:3,art:3,extension:2,spa:2}},
 {id:"NV02",name:"Artist B",active:true,shiftStart:"09:00",shiftEnd:"19:00",target:1500000,skills:{prep:3,pedi:3,gel:3,art:2,extension:3,spa:3}},
 {id:"NV03",name:"Artist C",active:true,shiftStart:"09:00",shiftEnd:"19:00",target:1000000,skills:{prep:2,pedi:2,gel:2,art:1,extension:1,spa:2}},
 {id:"NV04",name:"Artist D",active:true,shiftStart:"09:00",shiftEnd:"19:00",target:1000000,skills:{prep:2,pedi:2,gel:2,art:2,extension:0,spa:1}}
 ],bookings:[],checkins:[],events:[],seq:0});
 const get=()=>{const raw=storage.getItem(key);return raw?JSON.parse(raw):fresh()};
 const save=s=>{storage.setItem(key,JSON.stringify(s));return s};
 function log(s,date,msg){s.events.unshift({date,msg,at:new Date().toISOString()});s.events=s.events.slice(0,300)}
 const reqFor=items=>{let r={};for(const i of items){if(!map[i.id]||!rules[i.id])throw Error("Dịch vụ chưa khai báo tay nghề");for(const [k,v] of Object.entries(rules[i.id]))r[k]=Math.max(r[k]||0,v)}return r};
 function validate(items){if(!Array.isArray(items)||!items.length)throw Error("Chưa chọn dịch vụ");let ids=new Set();for(const i of items){let s=map[i.id];if(!s||ids.has(i.id)||!Number.isInteger(i.quantity)||i.quantity<1||i.quantity>(s.kind==="per_nail"?20:1))throw Error("Dịch vụ hoặc số lượng không hợp lệ");ids.add(i.id)}let combos={essential:["classic-mani","gel"],signature:["spa-mani","spa-pedi"],royal:["luxury-mani","luxury-pedi","gel"]};let cs=Object.keys(combos).filter(x=>ids.has(x));if(cs.length>1||cs.some(x=>combos[x].some(y=>ids.has(y))))throw Error("Combo bị trùng dịch vụ")}
 function stat(s,id,date){let jobs=s.bookings.filter(b=>b.employeeId===id&&b.date===date&&b.status==="completed");return {revenue:jobs.reduce((a,b)=>a+b.paid,0),jobs:jobs.length,mins:jobs.reduce((a,b)=>a+b.minutes,0),wait:jobs.length?Math.round(jobs.reduce((a,b)=>a+Math.max(0,b.started-b.arrived),0)/jobs.length):null}}
 const checked=(s,e,date)=>s.checkins.find(x=>x.employeeId===e.id&&x.date===date);
 const load=(s,id,date)=>s.bookings.filter(b=>b.date===date&&b.employeeId===id&&["assigned","in_service","completed"].includes(b.status));
 function provisional(s,b){const start=minute(b.time),end=start+b.minutes;let candidates=s.employees.filter(e=>e.active&&covers(e,b.requirements)&&minute(e.shiftStart)<=start&&minute(e.shiftEnd)>=end&&!s.bookings.some(x=>x.id!==b.id&&x.date===b.date&&x.status!=="cancelled"&&(x.employeeId||x.proposedId)===e.id&&overlap(start,end,x.started??minute(x.time),(x.started??minute(x.time))+x.minutes)));
 candidates.sort((a,c)=>{const n=e=>s.bookings.filter(x=>x.id!==b.id&&x.date===b.date&&x.status!=="cancelled"&&(x.employeeId||x.proposedId)===e.id).length;return n(a)-n(c)||((checked(s,a,b.date)?.order??999999)-(checked(s,c,b.date)?.order??999999))||a.id.localeCompare(c.id)});return candidates[0]}
 function addBooking(date,time,items){if(!verifyDate(date)||!verifyTime(time))throw Error("Ngày / giờ không hợp lệ");validate(items);const s=get(),b={id:"EM-"+String(++s.seq).padStart(5,"0"),date,time,items:clone(items),requirements:reqFor(items),total:items.reduce((a,i)=>a+map[i.id].price*i.quantity,0),minutes:items.reduce((a,i)=>a+map[i.id].mins*i.quantity,0),status:"booked",createdOrder:s.seq,employeeId:null,paid:0};const p=provisional(s,b);b.proposedId=p?.id||null;b.proposedName=p?.name||null;s.bookings.push(b);log(s,date,b.id+" · "+(p?"Dự kiến "+p.name:"Chờ nhân viên đủ tay nghề / ca trống"));save(s);return clone(b)}
 function dispatch(s,date,at){const queue=s.bookings.filter(b=>b.date===date&&b.status==="waiting").sort((a,b)=>a.arrivalOrder-b.arrivalOrder);
 for(const b of queue){const start=Math.max(at,b.arrived,minute(b.time)),end=start+b.minutes;if(start>at){b.reason="Chờ đến giờ hẹn";continue}
 let eligible=s.employees.filter(e=>e.active&&covers(e,b.requirements)&&checked(s,e,date)&&checked(s,e,date).at<=at&&minute(e.shiftStart)<=start&&minute(e.shiftEnd)>=end&&!s.bookings.some(x=>x.date===date&&x.employeeId===e.id&&["assigned","in_service"].includes(x.status))&&!s.bookings.some(x=>x.id!==b.id&&x.date===date&&x.status==="booked"&&x.proposedId===e.id&&minute(x.time)>start&&overlap(start,end,minute(x.time),minute(x.time)+x.minutes)));
 if(!eligible.length){b.reason="Chờ nhân viên đã check-in, đủ tay nghề và không bận / trùng lịch";continue}
 // Rotating queue: first check-in initially; after an assignment, employee moves to end.
 const rank=e=>{const ci=checked(s,e,date);const jobs=load(s,e.id,date);return Math.max(ci.order,...jobs.map(x=>x.assignmentOrder||0))};
 eligible.sort((a,c)=>rank(a)-rank(c)||checked(s,a,date).order-checked(s,c,date).order||a.id.localeCompare(c.id));
 const e=eligible[0];b.employeeId=e.id;b.status="assigned";b.assignmentOrder=++s.seq;b.assignedAt=at;b.reason="Đủ tay nghề · lượt xoay vòng theo check-in";log(s,date,b.id+" → "+e.name+" · hàng đợi #"+b.arrivalOrder);
 }return s}
 function checkEmployee(id,date,time){if(!verifyDate(date)||!verifyTime(time))throw Error("Ngày / giờ không hợp lệ");let s=get();const e=s.employees.find(e=>e.id===id&&e.active);if(!e)throw Error("Nhân viên không hoạt động");if(checked(s,e,date))throw Error("Đã check-in");const at=minute(time);if(at>=minute(e.shiftEnd))throw Error("Đã hết ca");if(s.checkins.some(x=>x.date===date&&x.at>at))throw Error("Giờ check-in nhân viên không được lùi");s.checkins.push({employeeId:id,date,at,order:++s.seq});log(s,date,e.name+" check-in "+time);dispatch(s,date,at);save(s)}
 function act(id,action,time,amount){if(!verifyTime(time))throw Error("Giờ không hợp lệ");const s=get(),b=s.bookings.find(x=>x.id===id);if(!b)throw Error("Không tìm thấy lịch");const at=minute(time);if(action==="arrive"&&b.status==="booked"){const prev=s.bookings.filter(x=>x.date===b.date&&x.arrived!=null);if(prev.some(x=>x.arrived>at))throw Error("Giờ check-in không được lùi so với khách đã đến");b.status="waiting";b.arrived=at;b.arrivalOrder=++s.seq;log(s,b.date,b.id+" khách check-in "+time);dispatch(s,b.date,at)}else if(action==="start"&&b.status==="assigned"){let e=s.employees.find(x=>x.id===b.employeeId);if(!e?.active||!covers(e,b.requirements)||!checked(s,e,b.date)||at<b.assignedAt||at+b.minutes>minute(e.shiftEnd)||s.bookings.some(x=>x.id!==b.id&&x.date===b.date&&x.status==="booked"&&x.proposedId===e.id&&minute(x.time)>at&&overlap(at,at+b.minutes,minute(x.time),minute(x.time)+x.minutes)))throw Error("Không thể bắt đầu: giờ, ca, lịch dự kiến hoặc tay nghề không hợp lệ");b.status="in_service";b.started=at;log(s,b.date,b.id+" bắt đầu "+time)}else if(action==="complete"&&b.status==="in_service"){if(at<b.started||!Number.isInteger(amount)||amount<0||amount>100000000)throw Error("Số tiền hoặc giờ kết thúc không hợp lệ");b.status="completed";b.paid=amount;b.finished=at;log(s,b.date,b.id+" hoàn thành · "+amount+" VND");dispatch(s,b.date,at)}else if(action==="cancel"&&["booked","waiting","assigned"].includes(b.status)){b.status="cancelled";log(s,b.date,b.id+" hủy");dispatch(s,b.date,at)}else throw Error("Không thể chuyển trạng thái");save(s)}
 function employee(e){if(!e.name.trim()||e.name.length>60||!verifyTime(e.shiftStart)||!verifyTime(e.shiftEnd)||minute(e.shiftStart)>=minute(e.shiftEnd)||!Number.isInteger(e.target)||e.target<0)throw Error("Kiểm tra tên, giờ ca, mục tiêu");if(Object.keys(skills).some(k=>![0,1,2,3].includes(e.skills[k])))throw Error("Cấp tay nghề không hợp lệ");let s=get();if(!e.id)e.id="NV-"+String(++s.seq).padStart(4,"0");const old=s.employees.find(x=>x.id===e.id);if(old){if(s.bookings.some(b=>b.employeeId===e.id&&["assigned","in_service"].includes(b.status))&&(!e.active||!s.bookings.filter(b=>b.employeeId===e.id&&["assigned","in_service"].includes(b.status)).every(b=>covers(e,b.requirements))))throw Error("Nhân viên đang có khách, không thể hạ tay nghề hoặc ngừng hoạt động");s.employees=s.employees.map(x=>x.id===e.id?clone(e):x)}else s.employees.push(clone(e));save(s);return e}
 function run(date,time){if(!verifyDate(date)||!verifyTime(time))throw Error("Ngày / giờ không hợp lệ");let s=get();dispatch(s,date,minute(time));save(s)}
 function reset(){save(fresh())}
 return {get,save,addBooking,employee,checkEmployee,act,run,reset,stat,reqFor,checked,skills,rules,day:nowDay,clock,minute,fmt,covers};
}
if(typeof module!=="undefined"&&module.exports)module.exports={create,skills,rules};else root.NailOps=create(catalog,root.localStorage);
})(typeof window!=="undefined"?window:globalThis);

let adminUser=null;
const $=id=>document.getElementById(id);
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function alertAdmin(t){$("adminNotice").textContent=t;$("adminNotice").hidden=false}
async function init(){
 if(!window.sb){alertAdmin("Configure Supabase in js/supabase.js first.");return}
 const {data:{session}}=await sb.auth.getSession();if(!session){alertAdmin("Sign in through the Workers Community first, then open this page.");return}
 adminUser=session.user;const {data:p}=await sb.from("profiles").select("role,display_name").eq("id",adminUser.id).single();
 if(p?.role!=="admin"){alertAdmin("Access denied. This account does not have administrator permissions.");return}
 $("adminPill").textContent=p.display_name||adminUser.email;
 await Promise.all([members(),reports(),messages()]);
}
async function members(){
 const {data,error}=await sb.from("profiles").select("id,display_name,email,status,role").order("display_name");
 if(error){alertAdmin(error.message);return}
 $("workerCount").textContent=data.filter(x=>x.role==="worker").length;
 $("memberRows").innerHTML=data.map(p=>`<tr><td>${esc(p.display_name||"Worker")} <small>(${esc(p.role)})</small></td><td>${esc(p.email||"")}</td><td><span class="status ${p.status==="active"?"":p.status}">${esc(p.status)}</span></td><td><div class="row-actions">${p.role!=="admin"?`<button data-status="${p.id}" data-next="${p.status==="active"?"suspended":"active"}">${p.status==="active"?"Suspend":p.status==="pending"?"Approve":"Reinstate"}</button>`:""}<button class="danger" data-remove="${p.id}" ${p.role==="admin"?"disabled":""}>Remove access</button></div></td></tr>`).join("");
}
async function reports(){
 const {data,error}=await sb.from("reports").select("id,reason,status,created_at,message_id,profiles!reports_reporter_id_fkey(display_name),messages(body)").eq("status","open").order("created_at",{ascending:false});
 if(error){alertAdmin(error.message);return}
 $("reportCount").textContent=data.length;
 $("reportRows").innerHTML=data.length?data.map(r=>`<div class="report-card"><b>${esc(r.profiles?.display_name||"Worker")} reported a message</b><p>${esc(r.reason)}</p><p><i>${esc(r.messages?.body||"[Message deleted]")}</i></p><div class="row-actions"><button data-resolve="${r.id}">Mark resolved</button><button class="danger" data-delete-message="${r.message_id||""}">Delete message</button></div></div>`).join(""):"No open reports.";
}
async function messages(){
 const {data,error}=await sb.from("messages").select("id,body,created_at,channel,profiles!messages_user_id_fkey(display_name)").order("created_at",{ascending:false}).limit(40);
 if(error){alertAdmin(error.message);return}
 $("totalMessages").textContent=data.length;
 $("adminMessages").innerHTML=data.map(m=>`<div class="admin-message"><div><b>${esc(m.profiles?.display_name||"Worker")} · ${esc(m.channel)}</b><p>${esc(m.body)}</p></div><button class="row-actions danger" data-delete-message="${m.id}">Delete</button></div>`).join("")||"No messages.";
}
document.body.addEventListener("click",async e=>{
 const s=e.target.closest("[data-status]"),rm=e.target.closest("[data-remove]"),res=e.target.closest("[data-resolve]"),del=e.target.closest("[data-delete-message]");
 if(s){const {error}=await sb.from("profiles").update({status:s.dataset.next}).eq("id",s.dataset.status);if(error)alertAdmin(error.message);else{await members();alertAdmin("Member status updated.")}}
 if(rm&&confirm("Remove this worker's community access? Their account is not deleted from Google sign-in.")){const {error}=await sb.from("profiles").update({status:"removed"}).eq("id",rm.dataset.remove);if(error)alertAdmin(error.message);else{await members();alertAdmin("Community access removed.")}}
 if(res){const {error}=await sb.from("reports").update({status:"resolved",resolved_by:adminUser.id}).eq("id",res.dataset.resolve);if(error)alertAdmin(error.message);await reports()}
 if(del&&del.dataset.deleteMessage&&confirm("Permanently delete this message?")){const {error}=await sb.from("messages").delete().eq("id",del.dataset.deleteMessage);if(error)alertAdmin(error.message);else{await messages();await reports()}}
});
$("refreshMembers").onclick=members;$("refreshReports").onclick=reports;
init();

const CHANNELS={general:"General discussion",announcements:"Announcements",questions:"Questions & help",work_updates:"Work updates"};
let currentUser=null,currentProfile=null,currentChannel="general",replyTo=null,reportTarget=null,subscription=null;
const $=id=>document.getElementById(id);
function notice(msg){const n=$("notice");n.textContent=msg;n.hidden=false}
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function dateLabel(v){return new Date(v).toLocaleString([], {dateStyle:"medium",timeStyle:"short"})}
async function requireLogin(){
 if(!window.sb){notice("Add your Supabase project URL and anon key in js/supabase.js.");return false}
 const {data:{session}}=await sb.auth.getSession();
 if(!session){location.replace("login.html?next=worker-chat.html");return false}
 currentUser=session.user;
 const {data:profile,error}=await sb.from("profiles").select("*").eq("id",currentUser.id).single();
 if(error||!profile){notice("Your worker profile is not ready. Ask Falcare admin to activate your community account.");$("messageForm").hidden=true;return false}
 if(profile.role==="client"){location.replace("dashboard.html");return false}
 if(profile.status!=="active"){location.replace("login.html?state="+encodeURIComponent(profile.status));return false}
 currentProfile=profile;$("userPill").textContent=profile.display_name||currentUser.email;
 if(profile.role==="admin"){const a=document.createElement("a");a.href="admin-chat.html";a.className="text-action";a.textContent="Admin controls";$("userPill").append(" · ");$("userPill").append(a)}
 $("messageForm").hidden=false;return true
}
async function loadMessages(){
 const {data:messages,error}=await sb.from("messages").select("id,channel,body,created_at,user_id,parent_id,profiles!messages_user_id_fkey(display_name,role),comments(id,body,created_at,user_id,profiles!comments_user_id_fkey(display_name))").eq("channel",currentChannel).is("parent_id",null).order("created_at",{ascending:true}).limit(100);
 if(error){notice(error.message);return}
 $("messageCount").textContent=`${messages.length} messages`;
 $("messageList").innerHTML=messages.length?messages.map(m=>renderMessage(m)).join(""):'<div class="empty">No messages yet. Start the conversation.</div>';
}
function renderMessage(m){
 const name=m.profiles?.display_name||"Falcare worker",own=m.user_id===currentUser.id;
 const replies=(m.comments||[]).map(r=>`<div class="reply"><b>${esc(r.profiles?.display_name||"Worker")}:</b> ${esc(r.body)} <span class="meta">· ${dateLabel(r.created_at)}</span></div>`).join("");
 return `<article class="message" data-id="${m.id}"><div class="message-top"><div class="avatar">${esc(name.charAt(0).toUpperCase())}</div><div><div class="author">${esc(name)} ${m.profiles?.role==="admin"?'<span class="meta">· Admin</span>':""}</div><div class="meta">${dateLabel(m.created_at)}</div></div></div><div class="message-body">${esc(m.body)}</div><div class="message-actions"><button class="text-action" data-reply="${m.id}">Reply${m.comments?.length?` (${m.comments.length})`:""}</button><button class="text-action" data-report="${m.id}">Report</button>${own?`<button class="text-action danger" data-delete="${m.id}">Delete</button>`:""}</div>${replies?`<div class="replies">${replies}</div>`:""}</article>`;
}
async function sendMessage(body,parent=null){
 const payload={channel:currentChannel,body,user_id:currentUser.id,parent_id:parent};
 const {error}=await sb.from(parent?"comments":"messages").insert(parent?{body,user_id:currentUser.id,message_id:parent}:payload);
 if(error)throw error;await loadMessages()
}
$("messageForm").addEventListener("submit",async e=>{e.preventDefault();const input=$("messageInput"),body=input.value.trim();if(!body)return;const b=e.submitter;b.disabled=true;try{await sendMessage(body);input.value=""}catch(err){notice(err.message)}finally{b.disabled=false}});
$("channelNav").addEventListener("click",e=>{const b=e.target.closest("[data-channel]");if(!b)return;currentChannel=b.dataset.channel;document.querySelectorAll(".channel").forEach(x=>x.classList.toggle("active",x===b));$("channelTitle").textContent=CHANNELS[currentChannel];if(currentChannel==="announcements")$("messageInput").placeholder="Share an announcement…";else $("messageInput").placeholder="Share something with the community…";loadMessages()});
$("messageList").addEventListener("click",async e=>{const r=e.target.closest("[data-reply]"),d=e.target.closest("[data-delete]"),f=e.target.closest("[data-report]");if(r){replyTo=r.dataset.reply;$("replyContext").textContent="Replying to a community message";$("replyModal").hidden=false}if(d&&confirm("Delete this message?")){const {error}=await sb.from("messages").delete().eq("id",d.dataset.delete);if(error)notice(error.message);else loadMessages()}if(f){reportTarget=f.dataset.report;$("reportModal").hidden=false}});
$("replyForm").addEventListener("submit",async e=>{e.preventDefault();try{await sendMessage($("replyInput").value.trim(),replyTo);$("replyInput").value="";$("replyModal").hidden=true}catch(err){notice(err.message)}});
$("reportForm").addEventListener("submit",async e=>{e.preventDefault();const {error}=await sb.from("reports").insert({message_id:reportTarget,reporter_id:currentUser.id,reason:$("reportReason").value.trim()});if(error)notice(error.message);else notice("Report sent to Falcare administration.");$("reportReason").value="";$("reportModal").hidden=true});
document.querySelectorAll("[data-close]").forEach(b=>b.onclick=()=>b.closest(".modal-backdrop").hidden=true);
$("signOut").onclick=()=>sb.auth.signOut().then(()=>location.href="index.html");
(async()=>{if(await requireLogin()){await loadMessages();subscription=sb.channel("falcare-chat").on("postgres_changes",{event:"*",schema:"public",table:"messages"},loadMessages).on("postgres_changes",{event:"*",schema:"public",table:"comments"},loadMessages).subscribe()}})();

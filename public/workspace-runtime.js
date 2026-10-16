import {createWorkspaceState,normalizeWorkspaceState,getActiveWorkspace,loadWorkspaceState,addWorkspace,updateWorkspace,setActiveWorkspace,removeWorkspace,updateProfile,addClient,updateClient,revokeClient} from './workspaces.js';
import {workspaceManagerHTML,workspaceFormHTML,profileFormHTML,clientsPageHTML,clientFormHTML} from './workspace-ui.js';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const initials=value=>String(value||'?').split(/\s+/).map(x=>x[0]).slice(0,2).join('').toUpperCase();
const mutations=new Set(['new','edit','favorite','save-notes','new-cost','edit-cost','delete-cost','new-task','edit-task','toggle-task','delete-task','new-person','edit-person','delete-person','add-block','save-plan','update-block','delete-block','import','import-snapshot']);
const ownerActions=new Set(['new','import','import-snapshot','project-link']);

export function createWorkspaceRuntime(adapter){
  let state=null,me=null,portal=null,revision=0,mode='loading',failure=null,queue=Promise.resolve(),pending=0,restore=null;
  const q=selector=>document.querySelector(selector);
  const runtime={
    get isOwner(){return mode==='owner'}, get isPortal(){return mode==='portal'},
    get isLanding(){return mode==='landing'}, get isReadOnly(){return mode!=='owner'&&(mode!=='portal'||portal.client.permission!=='editor')},
    get workspaceName(){return mode==='owner'?getActiveWorkspace(state).name:portal?.workspace.name||'Area personale'},
    get ready(){return ['owner','portal','landing'].includes(mode)},
    init,persist,afterRender,renderClients,renderLanding,openManager,importArchive,
  };

  async function api(path,body){
    let response;
    try{response=await fetch(`/api/${path}`,{method:body?'PUT':'GET',credentials:'same-origin',cache:'no-store',headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined})}
    catch{throw Error('Connessione non disponibile. Le modifiche non sono ancora salvate online.')}
    const data=await response.json().catch(()=>({error:'Risposta non disponibile. Accedi di nuovo o riprova.'}));
    if(!response.ok){const error=Error(data.error||'Operazione non riuscita.');error.status=response.status;throw error}
    return data;
  }
  function status(text,bad=false){const el=q('.local-status');if(el)el.innerHTML=`<i></i>${esc(text)}`;document.body.classList.toggle('persistence-warning',bad)}
  function ownerCache(snapshot){if(mode!=='owner')return;try{localStorage.setItem(`effea.draft.${me.user.id}`,JSON.stringify({state:snapshot,revision,savedAt:new Date().toISOString()}))}catch{/* The online archive is authoritative. */}}
  function errorPanel(error){
    mode='error';status('Archivio non disponibile',true);
    q('#main').innerHTML=`<section class="panel ws-loading"><h1>Il tuo archivio è al sicuro.</h1><p>${esc(error.message)}</p><p>Riprova per recuperare i dati prima di continuare.</p><button class="btn primary" data-action="cloud-reload">Riprova</button></section>`;
    document.body.classList.add('access-limited');
  }
  function validateArchive(raw){const next=normalizeWorkspaceState(raw);for(const workspace of next.workspaces)workspace.projects=adapter.validateProjects(workspace.projects,true);return next}
  async function init(){
    status('Collegamento all’archivio…');q('#main').innerHTML='<section class="panel ws-loading"><h1>Il tuo workspace.</h1><p>Caricamento di progetti e accessi…</p></section>';
    try{
      me=await api('me');
      const clientId=new URL(location.href).searchParams.get('client');
      if(clientId){portal=await api(`portal/${encodeURIComponent(clientId)}`);mode='portal';revision=portal.revision;adapter.setProjects(adapter.validateProjects(portal.projects,true))}
      else if(me.isOwner){
        const result=await api('state');revision=result.revision;mode='owner';
        if(result.state)state=validateArchive(result.state);
        else{
          const local=loadWorkspaceState(localStorage);if(local.error)throw local.error;
          state=local.state?validateArchive(local.state):createWorkspaceState(adapter.seedProjects(),{name:me.user.name||'Il mio profilo',email:me.user.email,role:'Investitore'});
          const saved=await api('state',{state,revision});revision=saved.revision;state=validateArchive(saved.state);
        }
        adapter.setProjects(getActiveWorkspace(state).projects);
        let draft=null;try{draft=localStorage.getItem(`effea.draft.${me.user.id}`)}catch{/* Local recovery storage is optional once the online archive exists. */}
        if(draft){try{const parsed=JSON.parse(draft);if(JSON.stringify(parsed.state)!==JSON.stringify(state))adapter.toast('Esiste una copia locale precedente. Puoi recuperarla dalla gestione workspace.')}catch{/* Keep unreadable drafts untouched. */}}
      }else{mode='landing';adapter.setProjects([])}
      status('Salvato online');document.body.classList.remove('access-limited');afterRender();return true;
    }catch(error){errorPanel(error);return false}
  }

  function persist(){
    if(runtime.isReadOnly)return Promise.resolve(false);
    const snapshot=structuredClone(mode==='owner'?state:adapter.getProjects());ownerCache(snapshot);
    pending++;status('Salvataggio…');
    const task=queue.then(async()=>{
      if(failure)throw failure;
      const result=await api(mode==='owner'?'state':`portal/${encodeURIComponent(portal.client.id)}`,mode==='owner'?{state:snapshot,revision}:{projects:snapshot,revision});
      revision=result.revision;
      if(mode==='owner')ownerCache(state);
      return true;
    }).catch(error=>{
      failure=error;status(error.status===409?'Aggiornamento da un’altra sessione':'Modifiche da sincronizzare',true);
      adapter.toast(error.message);showSaveIssue();return false;
    }).finally(()=>{pending--;if(!pending&&!failure)status('Salvato online')});
    queue=task;return task;
  }
  function showSaveIssue(){
    let banner=q('#cloud-save-issue');if(!banner){banner=document.createElement('div');banner.id='cloud-save-issue';banner.className='read-only-banner cloud-save-issue';q('.app-shell').prepend(banner)}
    banner.innerHTML=`<span>${esc(failure.message)}</span>${mode==='owner'?'<button class="btn small" data-action="workspace-backup">Esporta le modifiche</button>':''}<button class="btn small" data-action="cloud-reload">Ricarica dati online</button>${failure.status!==409?'<button class="btn small" data-action="cloud-retry">Riprova salvataggio</button>':''}`;
  }
  async function commit(next,message){
    await queue;if(failure)throw failure;
    state=next;adapter.setProjects(getActiveWorkspace(state).projects);adapter.render();
    if(!await persist())throw failure;
    adapter.closeModal();adapter.toast(message);adapter.render();
  }
  function formModal(title,html,id,caption=''){
    adapter.modal(title,html,`<span class="subtle">${esc(caption)}</span><button class="btn primary" type="submit" form="${id}">Salva</button>`);
  }
  function openManager(){
    if(mode!=='owner'){if(mode==='portal')location.href='/';return}
    adapter.modal('I tuoi workspace',workspaceManagerHTML(state),'<button class="btn" data-action="workspace-backup">Esporta archivio completo</button><button class="btn" data-action="import">Importa</button><button class="btn ghost" data-action="draft-export">Recupera copia locale</button>','Spazi separati, un’unica visione.');
  }
  function renderClients(){if(mode!=='owner')return renderLanding();return `<div class="page-intro"><div><div class="eyebrow">RELAZIONI E COLLABORAZIONE</div><h1>Clienti e accessi.</h1><p>Un’area riservata per clienti e collaboratori. Decidi tu progetti e permessi.</p></div></div>${clientsPageHTML(getActiveWorkspace(state))}`}
  function renderLanding(){return `<div class="page-intro"><div><div class="eyebrow">EFFEA IMMOBILIARE</div><h1>I tuoi spazi riservati.</h1><p>Apri i progetti che sono stati condivisi con te.</p></div></div><div class="ws-grid">${(me?.portals||[]).map(item=>`<article class="ws-card"><span class="ws-avatar">${esc(initials(item.name))}</span><h2>${esc(item.name)}</h2><p>${esc(item.workspaceName)}</p><span class="ws-badge">${item.role==='editor'?'Modifiche autorizzate':'Sola lettura'}</span><p><a class="btn primary" href="/?client=${encodeURIComponent(item.id)}">Apri area</a></p></article>`).join('')||'<section class="panel"><h2>Nessun progetto assegnato.</h2><p>Chiedi al titolare di assegnare i progetti al tuo indirizzo ChatGPT.</p></section>'}</div>`}
  function afterRender(){
    const restricted=mode!=='owner';document.body.classList.toggle('client-area',restricted);document.body.classList.toggle('portal-readonly',runtime.isReadOnly);document.body.classList.toggle('access-limited',mode==='error');
    const name=runtime.workspaceName,profile=state?.profile||{name:me?.user.name||'Profilo',role:'Area cliente'};
    const switcher=q('.workspace-switch');switcher.innerHTML=`<span class="workspace-avatar">${esc(initials(name))}</span><span>${esc(name)}<small>${mode==='owner'?getActiveWorkspace(state).kind:mode==='portal'?'Area cliente':'Spazi condivisi'}</small></span><span class="chevrons">⌃<br>⌄</span>`;
    const note=q('.workspace-note strong');if(note)note.textContent=name;
    const fullName=[profile.name,profile.surname].filter(Boolean).join(' ');
    q('.profile').innerHTML=`<span class="profile-avatar">${esc(initials(fullName))}</span><span>${esc(fullName)}<small>${esc(profile.role)}</small></span><span aria-hidden="true">⚙</span>`;
    q('.top-avatar').textContent=initials(fullName);q('.top-avatar').setAttribute('aria-label',`Profilo di ${fullName}`);
    const crumb=q('#breadcrumb');if(crumb)crumb.innerHTML=`${esc(name)} <span class="crumb-slash">/</span> ${crumb.querySelector('b')?.outerHTML||'<b>Panoramica</b>'}`;
    document.querySelectorAll('[data-action]').forEach(button=>{const action=button.dataset.action;if((runtime.isReadOnly&&mutations.has(action))||(restricted&&ownerActions.has(action)))button.hidden=true});
    if(mode==='portal')document.querySelectorAll('#person-form [name="email"]').forEach(el=>{el.closest('.field').hidden=true;el.readOnly=true});
    if(runtime.isReadOnly){document.querySelectorAll('#project-notes,#plan-inspector input').forEach(el=>el.readOnly=true);document.querySelectorAll('[data-block]').forEach(el=>el.setAttribute('aria-label',`${el.textContent.trim()} · sola lettura`))}
    if(mode==='portal'){
      if(!q('#portal-banner'))q('#main').insertAdjacentHTML('afterbegin',`<div id="portal-banner" class="read-only-banner"><span>${portal.isOwner?'Anteprima cliente · ':''}${esc(portal.client.name)} · ${portal.client.permission==='editor'?'Modifiche autorizzate':'Sola lettura'} · ${portal.projects.length} ${portal.projects.length===1?'progetto assegnato':'progetti assegnati'}</span><a class="btn small" href="/">${portal.isOwner?'Torna al workspace':'I tuoi spazi'}</a></div>`);
    }
    const footer=q('.app-footer>span:last-child');if(footer)footer.textContent=mode==='portal'?'Area cliente riservata':'Archivio online · Accesso riservato';
    if(failure)showSaveIssue();
  }
  function backup(data=state){adapter.download(`effea-archivio-${new Date().toISOString().slice(0,10)}.json`,JSON.stringify(data,null,2),'application/json')}
  function importArchive(raw){
    if(mode!=='owner')throw Error('Operazione riservata al titolare.');restore=validateArchive(raw);
    adapter.modal('Ripristina archivio',`<p>L’archivio contiene ${restore.workspaces.length} workspace. Il ripristino sostituisce l’archivio online e i permessi dei clienti con quelli del file.</p><p>Prima del ripristino verrà scaricata una copia dell’archivio attuale.</p>`,'<button class="btn" data-action="close">Annulla</button><button class="btn primary" data-action="archive-restore">Scarica copia e ripristina</button>');
  }
  function block(event,text='Questo accesso permette solo la consultazione.') {event.preventDefault();event.stopImmediatePropagation();adapter.toast(text)}
  document.addEventListener('click',async event=>{
    const button=event.target.closest('[data-action],[data-page]');if(!button)return;
    const action=button.dataset.action;
    if(!runtime.ready&&!['cloud-reload','cloud-retry','workspace-backup'].includes(action)){block(event,'Carica l’archivio prima di continuare.');return}
    if((runtime.isReadOnly&&mutations.has(action))||(mode!=='owner'&&ownerActions.has(action))){block(event);return}
    if(mode!=='owner'&&['clients','integrations'].includes(button.dataset.page)){block(event,'Quest’area è riservata al titolare.');return}
    const handled=['workspace','profile','workspace-new','workspace-edit','workspace-select','workspace-remove','workspace-backup','draft-export','client-new','client-edit','client-link','client-preview','client-revoke','archive-restore','cloud-reload','cloud-retry'];
    if(!handled.includes(action))return;
    event.preventDefault();event.stopImmediatePropagation();
    try{
      if(action==='cloud-reload'){location.reload();return}
      if(action==='cloud-retry'){failure=null;q('#cloud-save-issue')?.remove();await persist();return}
      if(action==='workspace'){openManager();return}
      if(action==='profile'){
        if(mode!=='owner'){adapter.modal('Il tuo accesso',`<p>Account ChatGPT: <strong>${esc(me.user.email)}</strong></p><p>${mode==='portal'?`Permessi: ${portal.client.permission==='editor'?'modifiche autorizzate':'sola lettura'}`:'Seleziona uno spazio per consultare i progetti condivisi.'}</p>`);return}
        formModal('Il tuo profilo',profileFormHTML(state.profile)+'<p class="fine-print">Account di accesso: '+esc(me.user.email)+'</p>','profile-form');return;
      }
      if(mode!=='owner')throw Error('Operazione riservata al titolare.');
      const ws=state.workspaces.find(item=>item.id===button.dataset.workspace)||getActiveWorkspace(state);
      const client=ws.clients.find(item=>item.id===button.dataset.client);
      if(action==='workspace-new')formModal('Nuovo workspace',workspaceFormHTML(),'workspace-form');
      else if(action==='workspace-edit')formModal('Modifica workspace',workspaceFormHTML(ws),'workspace-form');
      else if(action==='workspace-select'){await commit(setActiveWorkspace(state,ws.id),'Workspace aperto.');adapter.go('overview');adapter.render()}
      else if(action==='workspace-remove'){await commit(removeWorkspace(state,ws.id),'Workspace eliminato.');openManager()}
      else if(action==='workspace-backup')backup();
      else if(action==='draft-export'){const draft=localStorage.getItem(`effea.draft.${me.user.id}`);if(!draft)throw Error('Nessuna copia locale disponibile.');backup(JSON.parse(draft).state)}
      else if(action==='client-new'||action==='client-edit')formModal(client?'Gestisci cliente e permessi':'Nuovo cliente',clientFormHTML(ws,client),'client-form','Il cliente accede con il suo account ChatGPT.');
      else if(action==='client-revoke'){await commit(revokeClient(state,ws.id,client.id),'Accesso cliente revocato.');adapter.render()}
      else if(action==='client-preview'){await queue;if(failure)throw failure;location.href=`/?client=${encodeURIComponent(client.id)}`}
      else if(action==='client-link'){
        await queue;if(failure)throw failure;const link=`${location.origin}/?client=${encodeURIComponent(client.id)}`;
        adapter.modal('Link all’area cliente',`<p><strong>${esc(client.name)}</strong> · ${client.permission==='editor'?'Modifiche autorizzate':'Sola lettura'}</p><textarea class="share-link-box" id="share-link" readonly aria-label="Link del cliente">${esc(link)}</textarea><div class="info-box">Il cliente deve essere autorizzato come visitatore nelle impostazioni di condivisione del sito e accedere con <strong>${esc(client.email)}</strong>. Il link apre solo i progetti assegnati. Nessuna email viene inviata automaticamente.</div>`,'<button class="btn primary" data-action="copy-link">Copia link</button>');
      }else if(action==='archive-restore'&&restore){backup();await commit(restore,'Archivio ripristinato.');restore=null;adapter.go('overview')}
    }catch(error){adapter.toast(error.message)}
  },true);
  document.addEventListener('submit',async event=>{
    const form=event.target.closest('form[data-form]');if(!form)return;const type=form.dataset.form;
    if(!['workspace','profile','client'].includes(type)){
      if(runtime.isReadOnly||(mode!=='owner'&&type==='project'&&!form.dataset.id))block(event);
      return;
    }
    event.preventDefault();event.stopImmediatePropagation();if(mode!=='owner'){adapter.toast('Operazione riservata al titolare.');return}
    const data=new FormData(form),fields=Object.fromEntries(data);const submit=document.querySelector(`[form="${form.id}"]`);if(submit)submit.disabled=true;
    try{
      let next;if(type==='workspace')next=form.dataset.id?updateWorkspace(state,form.dataset.id,fields):addWorkspace(state,fields);
      else if(type==='profile')next=updateProfile(state,fields);
      else{const ws=state.workspaces.find(item=>item.id===form.dataset.workspace);const old=ws.clients.find(item=>item.id===form.dataset.id);fields.projectIds=data.getAll('projectIds');fields.active=old?.active===false?data.has('active'):true;next=old?updateClient(state,ws.id,old.id,fields):addClient(state,ws.id,fields)}
      await commit(next,type==='client'?'Cliente e permessi salvati. Nessun invito è stato inviato.':'Modifiche salvate.');
      if(type==='workspace'){adapter.go('overview');adapter.render()}
    }catch(error){adapter.toast(error.message)}finally{if(submit)submit.disabled=false}
  },true);
  window.addEventListener('beforeunload',event=>{if(pending||failure){event.preventDefault();event.returnValue=''}});
  return runtime;
}

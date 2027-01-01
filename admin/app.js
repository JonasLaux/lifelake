'use strict';

const $ = id => document.getElementById(id);
const paths = {
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0 M16 16l5 5',
  plus:'M5 12h14 M12 5v14', close:'M6 6l12 12M18 6 6 18', right:'m9 6 6 6-6 6', left:'m15 6-6 6 6 6',
  play:'M6 4v16l13-8z', code:'m7 7-5 5 5 5 M17 7l5 5-5 5 M14 4l-4 16',
  edit:'M4 16 16 4q2-2 4 0t0 4L8 20l-5 1z M14 6l4 4',
  terminal:'m4 6 6 6-6 6 M12 18h8', refresh:'M20 5v5h-5 M20 10a8.5 8.5 0 1 0-.9 6',
  key:'M21 8a5 5 0 1 0-9.6 2L3 18.5V22h4v-3h3v-3h2l2.5-2.5A5 5 0 0 0 21 8Z M17 7h.1',
  plug:'m14 4 6 6 M16 6l4-4 M8 10l6 6 M6 12 4 14a4 4 0 0 0 6 6l2-2 M3 21l2-2 M10 12l3-3 M12 14l3-3 M12 6l2-2 6 6-2 2'
};
function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  const path = document.createElementNS(svg.namespaceURI,'path');
  path.setAttribute('d',paths[name]);
  for (const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',
      'stroke-width':1.7,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':true})) svg.setAttribute(k,v);
  svg.append(path);
  return svg;
}
document.querySelectorAll('[data-icon]').forEach(node => node.replaceWith(icon(node.dataset.icon)));
function el(tag, text = '', cls = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = cls;
  return node;
}

// Keep the launch secret out of request URLs, history and persistent storage.
if (location.hash) {
  sessionStorage.setItem('lifelake', location.hash.slice(1));
  history.replaceState(null, '', location.pathname);
}
let key = sessionStorage.getItem('lifelake');
window.onhashchange = () => { if (location.hash) location.reload(); };
let state, active, mode, running, connectors, selectedConnector;
const names = () => Object.keys(state.config.sources);
function problem(title, description) {
  clearCredentials();
  $('addPage').hidden = true;
  $('sourcesHeading').hidden = $('refresh').hidden = false;
  $('problem').hidden = false;
  $('workspace').hidden = true;
  $('add').disabled = $('refresh').disabled = true;
  $('problemTitle').textContent = title;
  $('problemText').textContent = description;
  $('tokenForm').hidden = title !== 'Enter admin token';
  $('reload').hidden = title === 'Enter admin token';
  $('connection').replaceChildren(el('i','','dot warn'),'Disconnected');
  document.querySelectorAll('dialog[open]').forEach(node => node.close());
}
async function request(action, body = {}, signal) {
  const res = await fetch('/api/' + action, {
    method:'POST', headers:{'Content-Type':'application/json',Authorization:'Bearer ' + key},
    cache:'no-store', signal, body:typeof body === 'string' ? body : JSON.stringify(body)
  });
  if (res.status === 403) {
    sessionStorage.removeItem('lifelake');
    key = null;
    problem('Enter admin token','Token rejected. Check the server token or reopen your private launch link.');
    throw Error('Session expired');
  }
  if (!res.ok) throw Error(await res.text() || 'The server could not complete this action.');
  return action === 'call' ? res.text() : res.json();
}
function feedback(message) {
  $('feedback').textContent = message;
  $('feedback').hidden = !message;
}
function managedSource(name) {
  return state?.managed && state.config.sources[name]?.connector;
}
function connectorFor(name) {
  const source = state?.config.sources[name];
  return source?.connector ? connectors?.[source.connector] : null;
}
function clearCredentials() {
  $('authSecret').value = $('clientId').value = $('clientSecret').value = '';
}
function status(name) {
  const {problem,missing} = state.connections[name];
  if (problem || missing.length) return ['warn','Needs setup'];
  return ['ok',managedSource(name) ? 'Connected' : 'Configured'];
}
function sourceList() {
  $('sources').replaceChildren();
  $('mobile').replaceChildren();
  for (const name of names()) {
    $('mobile').add(new Option(name,name,false,active === name));
    if (!name.toLowerCase().includes($('filter').value.toLowerCase())) continue;
    const [cls,label] = status(name);
    const button = el('button');
    const symbol = el('span','','symbol');
    symbol.append(icon('plug'));
    button.append(symbol, el('span',name,'label'), el('i','','dot ' + cls));
    button.setAttribute('aria-label',name + ', ' + label);
    if (active === name) button.setAttribute('aria-current','true');
    button.onclick = () => { select(name); $('sources').querySelector('[aria-current]').focus(); };
    $('sources').append(button);
  }
  if (!$('sources').childElementCount) $('sources').append(el('p','No sources match your search.'));
}
function select(name) {
  active = name;
  feedback('');
  $('detail').hidden = false;
  $('welcome').hidden = !!name;
  for (const id of ['chooser','status','sourceActions','metadata','library']) $(id).hidden = !name;
  if (!name) {
    $('name').textContent = 'Connect your first source';
    $('setup').hidden = true;
    return;
  }
  sourceList();
  const source = state.config.sources[name];
  const managed = !!managedSource(name);
  const connector = connectorFor(name);
  const {tools,missing,problem} = state.connections[name];
  const [cls,label] = status(name);
  $('name').textContent = name;
  $('status').className = cls;
  $('status').replaceChildren(el('i','','dot'),label);
  $('setup').hidden = cls === 'ok';
  $('setupTitle').textContent = managed ? (problem ? 'Connection unavailable' : 'Connect this source') : (problem ? 'Connector unavailable' : 'Missing environment variables');
  $('hint').textContent = managed ? (problem || connector?.setup || 'Sign in to make this source available to your agents.') : (problem || 'Set ' + missing.join(', ') + ' before running a tool.');
  $('guide').textContent = 'Setup help';
  $('commandLabel').textContent = managed ? 'Connector' : 'Executable';
  $('envLabel').textContent = managed ? 'Credentials' : 'Environment';
  $('command').textContent = managed ? (connector?.label || source.connector) : source.command;
  $('env').textContent = source.env.length ? (managed ? 'Encrypted on the server' : source.env.join(', ')) : 'None required';
  $('edit').hidden = !!state.managed;
  $('disconnect').hidden = !managed;
  $('guide').hidden = managed || cls === 'ok';
  $('count').textContent = tools.length;
  $('tools').replaceChildren();
  for (const tool of tools) {
    const row = el('button');
    const copy = el('span');
    const fullName = name + '.' + tool.name;
    copy.append(el('code',fullName), el('small',tool.description));
    row.append(icon('code'),copy,icon('right'));
    row.onclick = () => openTool(fullName,tool,cls === 'ok');
    $('tools').append(row);
  }
  if (!tools.length) $('tools').append(el('p','Check the manifest and reload to see tools.'));
}
async function reload() {
  if (!key) return problem('Enter admin token','Paste the token configured for this LifeLake server.');
  $('refresh').setAttribute('aria-busy','true');
  try {
    state = await request('state');
    connectors = await request('connectors');
    $('connection').replaceChildren(el('i','','dot ok'),state.managed ? 'Managed' : 'Local');
    $('problem').hidden = true;
    $('refresh').disabled = $('add').disabled = false;
    select(names().includes(active) ? active : names()[0]);
    renderPage();
  } catch (e) {
    if ($('problem').hidden) problem('Cannot load sources',e.message);
  } finally { $('refresh').removeAttribute('aria-busy'); }
}
$('filter').oninput = () => { if (state) sourceList(); };
$('mobile').onchange = e => select(e.target.value);
$('reload').onclick = () => location.reload();
$('refresh').onclick = reload;
const summaries = {
  bluesky:'Public profiles and posts',
  garmin:'Activities and daily summaries',
  hevy:'Workout history and details',
  withings:'Body measurements',
  x:'Posts, mentions and bookmarks',
  ynab:'Budget plans and accounts'
};
function logo(id) {
  if (!Object.hasOwn(summaries,id)) return icon(id ? 'plug' : 'terminal');
  const img = el('img');
  img.alt = '';
  img.onerror = () => img.replaceWith(icon('plug'));
  img.src = '/logos/' + encodeURIComponent(id);
  return img;
}
function connectorCard(id) {
  const button = el('button','',id ? '' : 'custom');
  button.value = id;
  const copy = el('span');
  copy.append(el('strong',id ? connectors[id].label : 'Custom executable'));
  if (!id) copy.append(el('small','Use a connector on this computer'));
  else if (Object.hasOwn(summaries,id)) copy.append(el('small',summaries[id]));
  button.append(logo(id),copy,icon('right'));
  button.onclick = () => navigate('?connector=' + encodeURIComponent(id));
  return button;
}
function navigate(url) {
  history.pushState({from:location.search},'',url);
  renderPage();
}
function goBack() {
  const target = selectedConnector === null ? '' : '?add';
  if (history.state?.from === target) return history.back();
  history.replaceState(null,'',target || '/');
  renderPage();
}
function renderPage() {
  if (!$('problem').hidden || !connectors) return;
  clearCredentials();
  document.querySelectorAll('dialog[open]').forEach(node => node.close());
  const params = new URLSearchParams(location.search);
  const id = params.get('connector');
  const adding = params.has('add') || id !== null;
  const previous = selectedConnector;
  const wasAdding = !$('addPage').hidden;
  const configuring = id !== null && (id ? Object.hasOwn(connectors,id) : !state.managed);
  selectedConnector = configuring ? id : null;
  $('sourcesHeading').hidden = $('workspace').hidden = adding;
  $('addPage').hidden = !adding;
  $('refresh').hidden = configuring;
  if (!adding) {
    document.title = 'Sources · LifeLake';
    if (wasAdding) $('add').focus();
    return;
  }
  $('back').lastElementChild.textContent = configuring ? 'Add source' : 'Sources';
  $('cards').hidden = configuring;
  $('form').hidden = !configuring;
  let previousCard;
  if (configuring) {
    const label = id ? connectors[id].label : 'custom executable';
    $('addTitle').replaceChildren(logo(id),'Set up ' + label);
    openForm(state.managed ? 'managed' : 'add');
  } else {
    $('addTitle').textContent = 'Add source';
    const cards = Object.keys(connectors).sort().map(connectorCard);
    if (!state.managed) cards.push(connectorCard(''));
    $('cards').replaceChildren(...cards);
    previousCard = cards.find(card => card.value === previous);
    if (!cards.length) $('cards').append(el('p','No connectors installed. Install a connector and select Reload.'));
  }
  document.title = $('addTitle').textContent + ' · LifeLake';
  if (previousCard) previousCard.focus();
  else {
    $('addTitle').focus({preventScroll:true});
    window.scrollTo(0,0);
  }
}
$('add').onclick = () => navigate('?add');
$('back').onclick = goBack;
window.onpopstate = renderPage;

function setupMethods(connector) {
  const methods = $('authMode');
  methods.replaceChildren();
  function add(value,text) {
    const input = el('input');
    input.type = 'radio';
    input.name = 'method';
    input.value = value;
    input.checked = !methods.childElementCount;
    const label = el('label');
    label.append(input,text);
    methods.append(label);
  }
  if (connector.auth?.kind === 'oauth2') {
    if (!connector.setup) add('server','Sign in with the server app');
    if (connector.auth.key_env) add('key','Use a personal key');
    add('app',connector.setup ? 'Sign in with OAuth' : 'Sign in with another app');
  }
  $('authModeField').hidden = methods.childElementCount < 2;
}
$('authMode').onchange = renderManagedAuth;
function renderManagedAuth() {
  const id = selectedConnector;
  const connector = connectors[id];
  const auth = connector.auth || {};
  const kind = auth.kind || 'none';
  clearCredentials();
  $('formError').hidden = true;
  const method = $('authMode').querySelector(':checked')?.value;
  const useKey = kind === 'api_key' || kind === 'key_exchange' || method === 'key';
  const oauth = kind === 'oauth2' && !useKey;
  const useClient = oauth && method === 'app';
  const needsSecret = useClient && !!auth.client_secret_env;
  $('save').textContent = oauth ? 'Sign in' : 'Connect';
  $('save').disabled = !id;
  $('authSecretField').hidden = !useKey;
  $('authSecret').required = useKey;
  $('authSecret').disabled = !useKey;
  $('authSecretLabel').textContent = auth.key_env ? 'Personal API key' : 'API key';
  $('clientFields').hidden = $('clientId').disabled = !useClient;
  $('clientId').required = useClient;
  $('clientSecretField').hidden = $('clientSecret').disabled = !needsSecret;
  $('clientSecret').required = needsSecret;
  $('authDetails').replaceChildren();
  if (kind === 'none') $('authDetails').append(el('p','No sign-in is required for this connector.'));
  if (oauth && auth.scope) {
    $('authDetails').append(el('p','Requested permissions'),el('code',auth.scope));
  }
  if (useKey && kind === 'key_exchange') $('authDetails').append(el('p','LifeLake exchanges this key for a short-lived access token on the server.'));
  $('authCallback').hidden = !oauth;
  if (oauth) {
    const callback = location.origin + '/oauth/callback/' + encodeURIComponent(id);
    $('authCallback').replaceChildren(useClient ? 'Register this callback URL in your ' + connector.label + ' app' : 'Callback URL',el('code',callback));
  }
}
function openForm(next) {
  mode = next;
  const managed = mode === 'managed';
  const adding = mode === 'add' || managed;
  const source = adding ? connectors[selectedConnector] : state.config.sources[active];
  $(adding ? 'addPage' : 'modal').append($('form'));
  $('form').hidden = false;
  $('sourceFields').hidden = $('sourceFields').disabled = mode !== 'edit' && mode !== 'add';
  $('managedFields').hidden = $('managedFields').disabled = !managed;
  $('remove').hidden = mode !== 'edit';
  $('formError').hidden = true;
  $('save').classList.toggle('danger', mode === 'remove');
  $('help').replaceChildren();
  if (managed) {
    $('managedName').value = selectedConnector;
    setupMethods(source);
    return renderManagedAuth();
  }
  $('sourceName').value = adding ? selectedConnector : active;
  $('sourceName').readOnly = mode === 'edit';
  $('executable').value = source?.command || '';
  $('variables').value = (source?.env || []).join(', ');
  $('save').textContent = {edit:'Save changes',add:'Add source',help:'Done',remove:'Remove source'}[mode];
  if (adding) return;
  $('modalTitle').textContent = {edit:'Edit source',help:'Set up this source',remove:'Remove source?'}[mode];
  if (mode === 'help') {
    const {missing,problem} = state.connections[active];
    if (problem) {
      $('help').append(el('p',problem));
      if (state.connections[active].tools.length) {
        $('help').append(el('code',source.command),el('p','Build or install the executable at this path, then select Reload.'));
      } else {
        $('help').append(el('code',source.command + '.tools.json'),
          el('p','Place the tool manifest beside the executable and select Reload. Each tool needs a name, description and inputSchema.'));
      }
    }
    if (missing.length) $('help').append(el('p','Set these environment variables for the admin app and your MCP client.'),
      el('code',missing.join(', ')),el('p','Restart both processes to pick up the values. Keep them out of the config file.'));
  } else if (mode === 'remove') {
    $('help').append(el('p','Remove ' + active + ' from the gateway? The connector and its data at the source will stay intact.'));
  }
  if (!$('modal').open) $('modal').showModal();
}
for (const [id,form] of Object.entries({edit:'edit',guide:'help',remove:'remove'})) {
  $(id).onclick = () => {
    if (!state.managed || (form === 'help' && !managedSource(active))) openForm(form);
  };
}
async function disconnectSource() {
  if (!active || !window.confirm('Disconnect ' + active + '? Saved credentials on this LifeLake server will be removed. You may also need to revoke access with the provider.')) return;
  try {
    await request('disconnect',{name:active});
    const previous = active;
    await reload();
    feedback(previous + ' disconnected.');
  } catch (error) { feedback(error.message); }
}
$('disconnect').onclick = disconnectSource;
function closeForm() {
  if ($('modal').open) return $('modal').close();
  history.replaceState(null,'','/');
  renderPage();
}
$('cancel').onclick = closeForm;
document.querySelectorAll('.close').forEach(button => button.onclick = () => button.closest('dialog').close());
$('form').onsubmit = async e => {
  e.preventDefault();
  if (mode === 'help') return $('modal').close();
  if (mode === 'managed') {
    const connector = selectedConnector;
    const name = $('managedName').value.trim();
    const useKey = !$('authSecret').disabled;
    const secret = useKey ? $('authSecret').value : '';
    try {
      if (!connector || !name) throw Error('Choose a connector and enter a source name.');
      if (useKey && !secret) throw Error('Enter the personal API key.');
      $('save').disabled = true;
      const body = {name,connector,secret};
      if (!$('clientId').disabled) {
        body.client = {id:$('clientId').value.trim()};
        if (!$('clientSecret').disabled) body.client.secret = $('clientSecret').value.trim();
      }
      const result = await request('connect',body);
      clearCredentials();
      if (result.url) {
        const oauth = new URL(result.url);
        const oauthState = oauth.searchParams.get('state') || '';
        if (oauth.protocol !== 'https:' || !oauthState) throw Error('The connector did not return a sign-in state.');
        sessionStorage.setItem('lifelake.oauth',JSON.stringify({state:oauthState,connector}));
        location.assign(result.url);
        return;
      }
      closeForm();
      active = result.name || name;
      $('filter').value = '';
      await reload();
      feedback('Connected. Refresh your agent’s tool list to see this source.');
    } catch (error) {
      $('formError').hidden = false;
      $('formError').textContent = error.message;
    } finally { $('save').disabled = false; }
    return;
  }
  const config = structuredClone(state.config);
  let name = active;
  try {
    if (mode === 'remove') {
      delete config.sources[name];
      name = Object.keys(config.sources)[0];
    } else {
      name = $('sourceName').value.trim();
      const command = $('executable').value.trim();
      if (!name || !command) throw Error('Enter a source name and executable path.');
      if (mode === 'add' && Object.hasOwn(config.sources,name)) throw Error('That name is already in use.');
      const env = $('variables').value.split(',').map(s => s.trim()).filter(Boolean);
      if (env.some(v => !/^[A-Za-z_][A-Za-z_0-9]*$/.test(v))) throw Error('Enter variable names only, separated by commas.');
      config.sources = {...config.sources,[name]:{command,env}};
    }
    $('save').disabled = true;
    state = await request('save',{previous:state.config,config});
    closeForm();
    $('filter').value = '';
    select(name);
    feedback('Saved. Restart active MCP sessions to apply these changes.');
  } catch (error) {
    $('formError').hidden = false;
    $('formError').textContent = error.message;
  } finally { $('save').disabled = false; }
};

function openTool(name,tool,ready) {
  $('toolName').textContent = name;
  $('description').textContent = tool.description;
  $('schema').open = false;
  $('schema').querySelector('pre').textContent = JSON.stringify(tool.inputSchema,null,2);
  const fields = Object.entries(tool.inputSchema.properties || {});
  const defaults = fields.filter(([,v]) => v && typeof v === 'object' && 'default' in v);
  $('args').value = JSON.stringify(Object.fromEntries(defaults.map(([k,v]) => [k,v.default])),null,2);
  $('notice').textContent = ready ? 'Calls the source now. Closing clears the result.' : 'Finish source setup to run this tool.';
  $('run').disabled = !ready;
  $('viewer').showModal();
}
function clearResult() {
  $('result').textContent = $('runError').textContent = '';
  $('response').hidden = $('runError').hidden = true;
}
$('viewer').onclose = () => {
  running?.abort();
  $('args').value = '';
  clearResult();
};
$('runner').onsubmit = async event => {
  event.preventDefault();
  clearResult();
  const controller = new AbortController();
  running = controller;
  try {
    let args;
    try { args = JSON.parse($('args').value); } catch { throw Error('Enter valid JSON. Use {} for no arguments.'); }
    if (!args || Array.isArray(args) || typeof args !== 'object') throw Error('Enter a JSON object.');
    $('run').disabled = true;
    $('run').setAttribute('aria-busy','true');
    $('run').lastElementChild.textContent = 'Running…';
    // Keep numeric IDs intact even when they exceed JavaScript's safe integer range.
    const body = `{"name":${JSON.stringify($('toolName').textContent)},"arguments":${$('args').value}}`;
    const result = await request('call',body,controller.signal);
    if (!controller.signal.aborted) {
      $('response').hidden = false;
      $('result').textContent = result;
    }
  } catch (e) {
    if (!controller.signal.aborted) {
      $('runError').textContent = e.message;
      $('runError').hidden = false;
    }
  } finally {
    if (running === controller) {
      $('run').disabled = false;
      $('run').removeAttribute('aria-busy');
      $('run').lastElementChild.textContent = 'Run tool';
      running = null;
    }
  }
};
$('tokenForm').onsubmit = event => {
  event.preventDefault();
  key = $('adminToken').value.trim();
  if (!key) return;
  sessionStorage.setItem('lifelake',key);
  $('adminToken').value = '';
  reload();
};
async function start() {
  const match = location.pathname.match(/^\/oauth\/callback\/([^/]+)$/);
  if (!match) return reload();
  const params = new URLSearchParams(location.search);
  history.replaceState(null,'','/');
  const saved = sessionStorage.getItem('lifelake.oauth');
  sessionStorage.removeItem('lifelake.oauth');
  const state = params.get('state');
  const connector = match[1];
  if (!key || !state || saved !== JSON.stringify({state,connector})) {
    return problem('Sign-in expired','Start the connection again in this tab.');
  }
  try {
    const result = await request('finish',{connector,state,code:params.get('code') || '',error:params.get('error') || ''});
    active = result.name;
    await reload();
    feedback('Connected. Refresh your agent’s tool list to see this source.');
  } catch (error) {
    if (key) problem('Could not finish sign-in',error.message);
  }
}
start();

// Draw once at pixel-art resolution, with a fixed sky and shoreline across reloads.
function lake() {
  const ctx = document.querySelector('canvas').getContext('2d');
  if (!ctx) return;
  let seed = 751;
  const rand = n => (seed = seed * 16807 % 2147483647) % n;
  function paint(color,x,y,w = 1,h = 1) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.floor(x),Math.floor(y),w,h);
  }
  const sky = ctx.createLinearGradient(0,0,0,100);
  ['#0f1b3d','#173466','#246688','#5eccc5','#27758e','#102a54'].forEach((color,i) => sky.addColorStop(i/5,color));
  paint(sky,0,0,440,100);
  for (let i=0; i<85; i++) {
    const x = rand(440), y = rand(47);
    paint(i%4 ? '#82bbc9' : '#cefaff',x,y);
    if (i%10 === 0) {
      paint('#86cde0',x-1,y,3);
      paint('#c5f8ff',x,y-1,1,3);
    }
  }
  for (let i=0; i<52; i++) paint('#9ee7ed29',rand(440),36+rand(23),5+rand(29));
  for (let r=23; r>=11; r-=4) {
    for (let y=-r; y<=r; y++) {
      const w = Math.round(Math.sqrt(r*r-y*y));
      paint(r === 11 ? '#d5fff1' : '#a9fff71a',332-w,26+y,w*2+1);
    }
  }
  for (let i=0; i<10; i++) paint('#b7efdf',325+rand(11),23+rand(10),1+rand(4),1+rand(2));
  function pine(x,y,h,color) {
    paint(color,x,y-h,1,h);
    for (let i=2; i<h; i++) {
      const w = Math.floor((i + i%5)/6);
      paint(color,x-w,y-h+i,2*w+1);
      if (i%3) paint(color,x+rand(2*w+1)-w,y-h+i-1);
    }
  }
  function ridge(points,base,color,trees) {
    for (let i=1; i<points.length; i++) {
      const [a,b] = points[i-1], [c,d] = points[i];
      for (let x=a; x<c; x++) {
        const y = Math.floor(b + (x-a)/(c-a)*(d-b)) + rand(2);
        paint(color,x,y,1,base-y);
        if (trees && !rand(3)) pine(x,y+1,2+rand(trees),color);
      }
    }
  }
  ridge([[0,40],[202,32],[257,50],[285,36],[305,48],[314,46],[341,58],[389,38],[440,48]],64,'#338398',0);
  ridge([[0,34],[194,46],[224,32],[257,55],[286,49],[322,62],[346,61],[380,42],[402,50],[440,29]],65,'#215575',0);
  ridge([[0,44],[188,40],[247,52],[280,61],[321,65],[347,65],[368,59],[404,50],[440,34]],66,'#163655',5);
  for (let i=0; i<570; i++) {
    const x = rand(440), y = rand(34);
    const lit = Math.abs(x-331) < rand(9+y);
    paint(lit ? (i%3 ? '#80edda' : '#caffeb') : (i%2 ? '#0c2e5680' : '#5db3c25c'),x,66+y,2+rand(10));
  }
  ridge([[0,46],[192,38],[245,64],[279,69],[292,72]],73,'#0e253e',12);
  ridge([[368,75],[383,72],[414,65],[440,54]],76,'#0b2138',16);
  ridge([[0,52],[160,38],[218,72],[264,94],[304,100]],100,'#09192b',9);
  ridge([[359,100],[396,90],[411,80],[440,75]],100,'#08172a',11);
  for (const [x,y,h] of [[189,68,60],[222,83,56],[237,87,27],[398,93,44],[409,88,60],[428,83,73],[437,83,53]]) {
    pine(x,y,h,'#08172a');
  }
}
lake();

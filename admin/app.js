'use strict';

const $ = id => document.getElementById(id);
const paths = {
  settings:'M10 3h4l.6 2.4 2 .9L19 5l2 3.5-2 1.8v3.4l2 1.8-2 3.5-2.4-1.3-2 .9L14 21h-4l-.6-2.4-2-.9L5 19l-2-3.5 2-1.8v-3.4L3 8.5 5 5l2.4 1.3 2-.9z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0 M16 16l5 5',
  plus:'M5 12h14 M12 5v14', close:'M6 6l12 12M18 6 6 18', right:'m9 6 6 6-6 6',
  sync:'M3 3v6h6 M3 9a9.5 9.5 0 0 1 17-2 M21 21v-6h-6 M21 15a9.5 9.5 0 0 1-17 2',
  edit:'M4 16 16 4q2-2 4 0t0 4L8 20l-5 1z M14 6l4 4',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 7v5l3 2',
  terminal:'m4 6 6 6-6 6 M12 18h8', refresh:'M20 5v5h-5 M20 10a8.5 8.5 0 1 0-.9 6',
  key:'M21 8a5 5 0 1 0-9.6 2L3 18.5V22h4v-3h3v-3h2l2.5-2.5A5 5 0 0 0 21 8Z M17 7h.1',
  archive:'M3 6a9 3.5 0 0 0 18 0 9 3.5 0 0 0-18 0v12a9 3.5 0 0 0 18 0V6M3 12a9 3.5 0 0 0 18 0',
  collection:'m12 3 10 5-10 5L2 8z M2 12l10 5 10-5 M2 16l10 5 10-5',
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
const key = sessionStorage.getItem('lifelake');
window.onhashchange = () => { if (location.hash) location.reload(); };
let state, active, mode, currentCollection, offset;
const batch = 10;
const names = () => Object.keys(state.config.sources);
function problem(title, description) {
  $('problem').hidden = false;
  $('workspace').hidden = true;
  $('add').disabled = $('settings').disabled = true;
  $('problemTitle').textContent = title;
  $('problemText').textContent = description;
  $('connection').replaceChildren(el('i','','dot warn'),'Disconnected');
  document.querySelectorAll('dialog[open]').forEach(node => node.close());
}
async function request(action, body = {}) {
  const res = await fetch('/api/' + action, {
    method:'POST', headers:{'Content-Type':'application/json',Authorization:'Bearer ' + key},
    body:JSON.stringify(body)
  });
  if (res.status === 403) {
    sessionStorage.removeItem('lifelake');
    problem('Session expired','Open the private link printed by the running admin server.');
    throw Error('Session expired');
  }
  if (!res.ok) throw Error(await res.text() || 'The server could not complete this action.');
  return res.json();
}
function feedback(message, error = false) {
  $('feedback').textContent = message;
  $('feedback').hidden = !message;
  $('feedback').classList.toggle('error',error);
}
function status(name) {
  if (state.missing[name]?.length) return ['warn','Needs setup'];
  if (state.collections.some(c => c.source === name)) return ['ok','Synced'];
  return ['','Not synced yet'];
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
function interval(seconds) {
  for (const [unit,n] of [['day',86400],['hour',3600],['minute',60],['second',1]]) {
    if (seconds % n === 0) return seconds/n + ' ' + unit + (seconds === n ? '' : 's');
  }
}
function select(name) {
  active = name;
  feedback('');
  $('detail').hidden = false;
  $('welcome').hidden = !!name;
  for (const id of ['chooser','status','sourceActions','metadata','library']) $(id).hidden = !name;
  $('settings').disabled = !name;
  if (!name) {
    $('name').textContent = 'Connect your first source';
    $('setup').hidden = true;
    return;
  }
  sourceList();
  const source = state.config.sources[name];
  const missing = state.missing[name] || [];
  const collections = state.collections.filter(c => c.source === name);
  const [cls,label] = status(name);
  $('name').textContent = name;
  $('status').className = cls;
  $('status').replaceChildren(el('i','','dot'),label);
  $('setup').hidden = !missing.length;
  $('setup').querySelector('h3').textContent = missing.length > 1 ? 'Missing environment variables' : 'Missing environment variable';
  $('hint').textContent = 'Set ' + missing.join(', ') + ' before syncing.';
  $('sync').disabled = missing.length > 0;
  $('command').textContent = source.command;
  $('interval').textContent = interval(state.config.refresh_seconds);
  const last = collections.map(c => c.synced_at).sort().at(-1);
  $('last').textContent = last ? new Date(last).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}) : 'Never';
  $('count').textContent = collections.length;
  $('collections').replaceChildren();
  for (const c of collections) {
    const row = el('button');
    row.append(icon('collection'),el('span',c.collection,'label'),
      el('span',c.count.toLocaleString() + (c.count === 1 ? ' record' : ' records'),'number'),icon('right'));
    row.onclick = () => { currentCollection = c; $('viewer').showModal(); page(0); };
    $('collections').append(row);
  }
  if (!collections.length) {
    const empty = el('div','','empty');
    empty.append(icon('archive'),el('h3','No collections yet'),
      el('p',missing.length ? 'Finish setup and sync this source to see its records.' : 'Run a sync to load records from this source.'));
    $('collections').append(empty);
  }
}
async function reload() {
  if (!key) return problem('Open your private admin link','Start lifelake-admin and open the full link printed in your terminal.');
  $('refresh').setAttribute('aria-busy','true');
  try {
    state = await request('state');
    $('connection').replaceChildren(el('i','','dot ok'),'Local');
    $('problem').hidden = true;
    $('workspace').hidden = false;
    $('settings').disabled = $('add').disabled = false;
    select(names().includes(active) ? active : names()[0]);
  } catch (e) {
    if ($('problem').hidden) problem('Cannot load sources',e.message);
  } finally { $('refresh').removeAttribute('aria-busy'); }
}
$('filter').oninput = () => { if (state) sourceList(); };
$('mobile').onchange = e => select(e.target.value);
$('reload').onclick = () => location.reload();
$('refresh').onclick = reload;
$('sync').onclick = async () => {
  const source = active;
  feedback('');
  $('sync').setAttribute('aria-busy','true');
  $('sync').lastElementChild.textContent = 'Syncing…';
  $('workspace').inert = $('settings').disabled = $('add').disabled = true;
  try {
    state = await request('sync',{source});
    select(source);
    feedback('Sync complete.');
  } catch (e) { feedback(e.message,true); }
  finally {
    $('sync').removeAttribute('aria-busy');
    $('sync').lastElementChild.textContent = 'Sync now';
    $('workspace').inert = false;
    $('settings').disabled = $('add').disabled = !$('problem').hidden;
    $('sync').focus();
  }
};

function openForm(next) {
  mode = next;
  const source = state.config.sources[active];
  const editing = mode === 'edit' || mode === 'add';
  $('modalTitle').textContent = {edit:'Edit source',add:'Add source',settings:'Settings',help:'Set up this source',remove:'Remove source?'}[mode];
  $('sourceFields').hidden = !editing;
  $('schedule').hidden = mode !== 'settings';
  $('seconds').disabled = $('schedule').hidden;
  $('seconds').value = state.config.refresh_seconds;
  $('sourceName').disabled = $('executable').disabled = $('variables').disabled = !editing;
  $('sourceName').value = mode === 'add' ? '' : active;
  $('sourceName').readOnly = mode === 'edit';
  $('executable').value = mode === 'add' ? '' : source.command;
  $('variables').value = mode === 'add' ? '' : (source.env || []).join(', ');
  $('remove').hidden = mode !== 'edit' || names().length === 1;
  $('formError').hidden = true;
  $('save').textContent = {edit:'Save changes',add:'Add source',settings:'Save changes',help:'Done',remove:'Remove source'}[mode];
  $('save').classList.toggle('danger', mode === 'remove');
  $('help').replaceChildren();
  if (mode === 'help') {
    $('help').append(el('p','Set these environment variables for both the admin app and your MCP client.'),
      el('code',state.missing[active].join(', ')),
      el('p','Restart both processes, open the new private link and select Sync now. Keep values out of the configuration file.'));
  } else if (mode === 'remove') {
    $('help').append(el('p','Removing ' + active + ' stops future syncs and hides its records from new MCP sessions. The local archive stays on disk.'));
  }
  if (!$('modal').open) $('modal').showModal();
}
for (const [id,form] of Object.entries({add:'add',edit:'edit',settings:'settings',guide:'help',remove:'remove'})) {
  $(id).onclick = () => openForm(form);
}
document.querySelectorAll('.close').forEach(button => button.onclick = () => button.closest('dialog').close());
$('form').onsubmit = async e => {
  e.preventDefault();
  if (mode === 'help') return $('modal').close();
  const config = structuredClone(state.config);
  let name = active;
  try {
    if (mode === 'settings') config.refresh_seconds = $('seconds').valueAsNumber;
    else if (mode === 'remove') {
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
    $('modal').close();
    $('filter').value = '';
    select(name);
    feedback('Saved. Restart active MCP sessions to apply these changes.');
  } catch (error) {
    $('formError').hidden = false;
    $('formError').textContent = error.message;
  } finally { $('save').disabled = false; }
};

async function page(start) {
  const c = currentCollection;
  offset = start;
  $('collection').textContent = c.collection;
  $('page').textContent = 'Loading…';
  $('prev').disabled = $('next').disabled = true;
  $('records').replaceChildren();
  try {
    const rows = await request('records',{source:c.source,collection:c.collection,offset,limit:batch});
    if (c !== currentCollection || start !== offset) return;
    for (const row of rows) {
      const entry = el('details');
      entry.open = !$('records').childElementCount;
      entry.append(el('summary',row.id),el('pre',JSON.stringify(row.data,null,2)));
      $('records').append(entry);
    }
    $('page').textContent = rows.length ? (start+1) + '–' + (start+rows.length) + ' of ' + c.count : 'No records';
    $('prev').disabled = !start;
    $('next').disabled = start + rows.length >= c.count || !rows.length;
    $('viewer').scrollTop = 0;
  } catch (e) { $('page').textContent = e.message; }
}
$('prev').onclick = () => page(offset-batch);
$('next').onclick = () => page(offset+batch);
reload();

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

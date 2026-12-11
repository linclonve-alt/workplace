// ===== Screen room =====
// Realtime signalling, presence, chat and the WebRTC logic are unchanged from the
// original makruebeth_videoshare. Only the page markup around them is new.

// ===== SUPABASE DETAILS (unchanged) =====
const SUPABASE_URL = 'https://onmugwllkaqigdmxseeb.supabase.co';
const SUPABASE_KEY = 'sb_publishable_lY_27D_KQ4GlvH-_gcROpA_8PEvDoOU';
// TURN relay (Metered)
const ICE = [
  {urls:'stun:stun.relay.metered.ca:80'},
  {urls:'turn:standard.relay.metered.ca:80', username:'9942db35c7bb86c378e3a3fa', credential:'UwJo2e971JtB0/6G'},
  {urls:'turn:standard.relay.metered.ca:80?transport=tcp', username:'9942db35c7bb86c378e3a3fa', credential:'UwJo2e971JtB0/6G'},
  {urls:'turn:standard.relay.metered.ca:443', username:'9942db35c7bb86c378e3a3fa', credential:'UwJo2e971JtB0/6G'},
  {urls:'turns:standard.relay.metered.ca:443?transport=tcp', username:'9942db35c7bb86c378e3a3fa', credential:'UwJo2e971JtB0/6G'},
];
const MAX_BITRATE = 10_000_000; // per viewer; lower it if your upload is slow
// ============================================

const $ = id => document.getElementById(id);
// Kept as variables so they still work inside the floating window
const box = document.querySelector('aside'), logEl = $('log'), msgEl = $('msg');
const pick = a => a[Math.random()*a.length|0];
const myId = crypto.randomUUID();
const peers = new Map();
let channel, mic, screen, speakerOn = true, myName;

// UI helper: buttons keep their icon, only the text label changes
const setLabel = (id, text) => { const l = $(id).querySelector('.lbl'); (l || $(id)).textContent = text; };

if (!location.hash) location.hash = 'beth';
const room = location.hash.slice(1);
addEventListener('hashchange', () => location.reload());
$('roomName').textContent = room;
const randomName = pick(['Swift','Calm','Bright','Lucky','Bold']) + ' ' +
  pick(['Otter','Falcon','Panda','Tiger','Dolphin']) + ' ' + (Math.random()*90+10|0);
if (!navigator.mediaDevices?.getDisplayMedia) $('share').hidden = true;

let joined = false;
const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {realtime:{params:{eventsPerSecond:50}}});
channel = db.channel('room:' + room, {config:{presence:{key:myId}}});
channel
  .on('broadcast', {event:'signal'}, ({payload}) => joined && payload.to === myId && onSignal(payload))
  .on('presence', {event:'sync'}, sync)
  .on('broadcast', {event:'chat'}, ({payload}) => joined && (addChat(payload.name, payload.text), notify(payload.name, payload.text)))
  .subscribe(status => {
    if (status === 'SUBSCRIBED') { $('join').disabled = false; if (joined) announce(); }
    if (status === 'CHANNEL_ERROR') $('people').textContent = $('err').textContent = 'Cannot reach Supabase. Check your connection and refresh.';
  });

$('join').onclick = async () => {
  $('join').disabled = true;
  myName = $('name').value.trim() || randomName;
  try {
    mic = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});
    mic.getAudioTracks()[0].enabled = false;
  } catch { setLabel('mic', 'Mic unavailable'); $('mic').disabled = true; }
  joined = true;
  $('lobby').hidden = true;
  await announce();
  sync();
};
$('name').addEventListener('keydown', e => { if (e.key === 'Enter' && !$('join').disabled) $('join').click(); });

function addChat(name, text) {
  const line = document.createElement('p'), who = document.createElement('b');
  who.textContent = name + ': ';
  line.append(who, text);
  logEl.append(line);
  logEl.scrollTop = logEl.scrollHeight;
}
function notify(name, text) {
  const toast = document.createElement('div');
  toast.textContent = `${name}: ${text}`;
  $('toasts').append(toast);
  toast.onanimationend = () => toast.remove();
  if ($('toasts').children.length > 4) $('toasts').firstChild.remove();
  box.classList.remove('glow');
  void box.offsetWidth; // restart the glow
  box.classList.add('glow');
}
if (!window.documentPictureInPicture) $('pop').hidden = true;
$('pop').onclick = async () => {
  if (documentPictureInPicture.window) return documentPictureInPicture.window.close();
  const win = await documentPictureInPicture.requestWindow({width:300, height:380});
  // copy every stylesheet (and the theme) into the floating window
  document.querySelectorAll('link[rel="stylesheet"], style').forEach(n => {
    const c = n.cloneNode(true);
    if (c.tagName === 'LINK') c.href = n.href;
    win.document.head.append(c);
  });
  win.document.documentElement.setAttribute('data-theme', document.documentElement.getAttribute('data-theme'));
  win.document.body.style.margin = '0';
  box.classList.add('popped');
  win.document.body.append(box);
  logEl.scrollTop = logEl.scrollHeight;
  win.addEventListener('pagehide', () => { box.classList.remove('popped'); $('room').append(box); });
};
$('chat').onsubmit = e => {
  e.preventDefault();
  const text = msgEl.value.trim();
  if (!text) return;
  channel.send({type:'broadcast', event:'chat', payload:{name:myName, text}});
  addChat(myName, text);
  msgEl.value = '';
};

const announce = () => channel.track({name:myName, sharing:!!screen});
const send = (to, data) => channel.send({type:'broadcast', event:'signal', payload:{to, from:myId, ...data}});

function sync() {
  const state = channel.presenceState();
  const ids = Object.keys(state);
  if (!joined) {
    const names = ids.map(id => state[id][0].name).join(', ');
    $('join').textContent = `Join the room (${ids.length} online)`;
    $('online').textContent = ids.length ? 'Inside now: ' + names : 'Nobody is inside yet.';
    return;
  }
  ids.filter(id => id !== myId).forEach(getPeer);
  for (const [id, p] of peers) if (!state[id]) drop(id, p);
  $('people').textContent = `${ids.length} in room: ` + ids.map(id => state[id][0].name).join(', ');
  render(); status();
}

function status() {
  const all = [...peers.values()];
  const ok = all.filter(p => p.pc.connectionState === 'connected').length;
  const blocked = all.some(p => p.pc.connectionState === 'failed');
  $('conn').textContent = !all.length ? 'Nobody else is in this room' :
    ok === all.length ? 'Connected' :
    blocked ? 'Connection blocked (TURN needed)' : `Connecting ${ok}/${all.length}`;
  // colour of the status pill (display only)
  $('conn').dataset.state = !all.length ? 'idle' : ok === all.length ? 'ok' : blocked ? 'bad' : 'wait';
}

function getPeer(id) {
  if (peers.has(id)) return peers.get(id);
  const pc = new RTCPeerConnection({iceServers:ICE});
  const p = {pc, audios:new Map(), senders:[], making:false, ignore:false, polite:myId > id};
  peers.set(id, p);
  pc.createDataChannel('keepalive');
  mic?.getTracks().forEach(t => pc.addTrack(t, mic));
  if (screen) addScreen(p);

  pc.onnegotiationneeded = async () => {
    try { p.making = true; await pc.setLocalDescription(); send(id, {sdp:pc.localDescription}); }
    finally { p.making = false; }
  };
  pc.onicecandidate = e => e.candidate && send(id, {ice:e.candidate});
  pc.onsignalingstatechange = () => pc.signalingState === 'stable' && p.senders.forEach(tune);
  pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') pc.restartIce(); status(); };
  pc.ontrack = ({track, streams}) => {
    if (track.kind === 'video') { p.video = new MediaStream([track]); return render(); }
    const a = new Audio();
    a.srcObject = new MediaStream([track]);
    a.muted = !speakerOn;
    a.play().catch(() => {});
    p.audios.set(track.id, a);
    if (streams[0]) streams[0].onremovetrack = e => {
      p.audios.get(e.track.id)?.pause(); p.audios.delete(e.track.id);
    };
  };
  return p;
}

async function onSignal({from, sdp, ice}) {
  const p = getPeer(from), pc = p.pc;
  try {
    if (sdp) {
      const clash = sdp.type === 'offer' && (p.making || pc.signalingState !== 'stable');
      p.ignore = !p.polite && clash;
      if (p.ignore) return;
      await pc.setRemoteDescription(sdp);
      if (sdp.type === 'offer') { await pc.setLocalDescription(); send(from, {sdp:pc.localDescription}); }
    } else if (ice) await pc.addIceCandidate(ice);
  } catch (e) { if (!p.ignore) console.error(e); }
}

function drop(id, p) { p.pc.close(); p.audios.forEach(a => a.pause()); peers.delete(id); }

// Keep full resolution: drop frame rate before sharpness
async function tune(sender) {
  if (sender.track?.kind !== 'video') return;
  const params = sender.getParameters();
  if (!params.encodings?.length) return;
  params.degradationPreference = 'maintain-resolution';
  Object.assign(params.encodings[0], {maxBitrate:MAX_BITRATE, scaleResolutionDownBy:1});
  await sender.setParameters(params).catch(console.warn);
}

function addScreen(p) { p.senders = screen.getTracks().map(t => p.pc.addTrack(t, screen)); }

$('share').onclick = async () => {
  if (screen) return stopShare();
  try {
    screen = await navigator.mediaDevices.getDisplayMedia({
      video:{width:{ideal:3840}, height:{ideal:2160}, frameRate:{ideal:30}}, audio:true});
  } catch { return; }
  const v = screen.getVideoTracks()[0];
  v.contentHint = 'detail';
  v.onended = stopShare;
  peers.forEach(addScreen);
  setLabel('share', 'Stop sharing'); $('share').classList.add('on');
  announce(); render();
};

function stopShare() {
  if (!screen) return;
  screen.getTracks().forEach(t => t.stop());
  peers.forEach(p => { p.senders.forEach(s => p.pc.removeTrack(s)); p.senders = []; });
  screen = null;
  setLabel('share', 'Share screen'); $('share').classList.remove('on');
  announce(); render();
}

function render() {
  const state = channel.presenceState();
  const sharer = [...peers].find(([id, p]) => state[id]?.some(m => m.sharing) && p.video);
  const stream = screen || sharer?.[1].video || null;
  if ($('video').srcObject !== stream) $('video').srcObject = stream;
  $('video').hidden = !stream; $('empty').hidden = !!stream;
  if (!stream) $('res').textContent = '';
}

$('video').onresize = () => $('res').textContent = `${$('video').videoWidth} × ${$('video').videoHeight}`;
$('mic').onclick = () => {
  const t = mic.getAudioTracks()[0];
  t.enabled = !t.enabled;
  setLabel('mic', t.enabled ? 'Mic on' : 'Mic off');
  $('mic').classList.toggle('on', t.enabled);
};
$('spk').onclick = () => {
  speakerOn = !speakerOn;
  peers.forEach(p => p.audios.forEach(a => { a.muted = !speakerOn; a.play().catch(() => {}); }));
  setLabel('spk', speakerOn ? 'Speaker on' : 'Speaker off');
  $('spk').classList.toggle('on', speakerOn);
};
$('zoom').onclick = () => $('zoom').classList.toggle('on', $('stage').classList.toggle('actual'));
$('full').onclick = () => ($('stage').requestFullscreen || $('stage').webkitRequestFullscreen)?.call($('stage'));
$('invite').onclick = async () => {
  try { await navigator.clipboard.writeText(location.href); setLabel('invite', 'Link copied'); setTimeout(() => setLabel('invite', 'Copy invite link'), 2200); }
  catch { prompt('Copy this link', location.href); }
};

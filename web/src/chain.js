// Talking to the refract realm: reads over plain RPC, writes through the Adena wallet.
const params = new URLSearchParams(location.search);
export const NET = {
  chainId: params.get('chain') || 'onyx-1',
  rpc: params.get('rpc') || 'https://rpc.onyx.testnets.gno.land:443',
  web: 'https://onyx.testnets.gno.land',
};
export const ADDR = 'g18jvcg2d45s8u4xhp4p33fphvz3wm73gx3vyx3j';
export const REALM = `gno.land/r/${ADDR}/refract`;
export const BEAM = `gno.land/p/${ADDR}/beam`;
export const realmURL = (path = '') => `${NET.web}/r/${ADDR}/refract${path ? ':' + path : ''}`;

const b64 = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const unb64 = (s) => new TextDecoder().decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)));

async function abci(path, data) {
  const res = await fetch(NET.rpc.replace(/:443$/, ''), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'abci_query', params: { path, data: b64(data) } }),
  });
  const j = await res.json();
  const r = j.result?.response?.ResponseBase;
  if (!r || r.Error) throw new Error(r?.Log?.split('\n').find((l) => l.includes(' - ')) || 'query failed');
  return r.Data ? unb64(r.Data) : '';
}

export const render = (path) => abci('vm/qrender', `${REALM}:${path}`);
export async function api(path) {
  return JSON.parse(await render('api/' + path));
}

// ---- wallet
export const hasAdena = () => typeof window !== 'undefined' && !!window.adena;
let account = null;
export const getAccount = () => account;

export async function connect() {
  if (!hasAdena()) throw new Error('Adena wallet not found');
  const a = window.adena;
  await a.AddEstablish('Refract');
  try {
    const net = await a.GetNetwork?.();
    if (net?.data?.chainId !== NET.chainId) {
      const sw = await a.SwitchNetwork(NET.chainId);
      if (sw?.status === 'failure' && a.AddNetwork) {
        await a.AddNetwork({ chainId: NET.chainId, chainName: 'Gno.land ' + NET.chainId, rpcUrl: NET.rpc });
        await a.SwitchNetwork(NET.chainId);
      }
    }
  } catch { /* older Adena builds: carry on with whatever network is selected */ }
  const r = await a.GetAccount();
  if (r.status !== 'success') throw new Error(r.message || 'could not read the account');
  account = r.data.address;
  return account;
}

export async function call(func, args) {
  if (!account) await connect();
  const r = await window.adena.DoContract({
    messages: [{ type: '/vm.m_call', value: { caller: account, send: '', pkg_path: REALM, func, args: args.map(String) } }],
    gasFee: 1000000,
    gasWanted: 60000000,
  });
  if (r.status !== 'success') throw new Error(r.message || r.data?.message || 'transaction failed');
  return r.data;
}

export const gnokeyCmd = (func, args) =>
  `gnokey maketx call -pkgpath ${REALM} -func ${func} ${args.map((a) => `-args '${String(a).replace(/'/g, "'\\''")}'`).join(' ')} ` +
  `-gas-fee 1000000ugnot -gas-wanted 60000000 -broadcast -chainid ${NET.chainId} -remote ${NET.rpc} YOUR_KEY`;

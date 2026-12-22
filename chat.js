// Project ID с https://dashboard.reown.com (бесплатно) включает WalletConnect по QR
const WC_PROJECT_ID='';
const Q='https://quadracomputer.xyz';
const $=id=>document.getElementById(id);
const log=$('log'),world=$('world'),msg=$('msg'),walletBtn=$('wallet');
let provider=null,account=null,pending=null,busy=false,greeted=false,wasIn=false;

function add(...parts){const d=document.createElement('div');d.append(...parts);log.append(d);log.scrollTop=log.scrollHeight;return d;}
const say=t=>add('Agent Q> '+t);
const button=(text,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=fn;return b;};
const link=(text,href)=>{const a=document.createElement('a');a.textContent=text;a.href=href;a.target='_blank';a.rel='noopener';return a;};

/* чат открывается сразу после входа в экран */
new MutationObserver(()=>{
  const now=world.classList.contains('in');
  if(now&&!wasIn){
    document.querySelectorAll('.win.open').forEach(w=>w.classList.remove('open'));
    $('w-chat').classList.add('open');
    if(!greeted){greeted=true;say("Hi, I'm Agent Q. How can I help you?");add('Type "help" to see the commands.');}
    if(matchMedia('(pointer:fine)').matches)setTimeout(()=>msg.focus(),700);
  }
  wasIn=now;
}).observe(world,{attributes:true,attributeFilter:['class']});

/* кошелёк */
const found=new Map();
addEventListener('eip6963:announceProvider',e=>found.set(e.detail.info.uuid,e.detail));
dispatchEvent(new Event('eip6963:requestProvider'));

function setAccount(a){
  account=a||null;pending=null;
  walletBtn.textContent=account?account.slice(0,6)+'…'+account.slice(-4):'Connect wallet';
}
async function toBase(){
  if(Number(await provider.request({method:'eth_chainId'}))===8453)return;
  try{await provider.request({method:'wallet_switchEthereumChain',params:[{chainId:'0x2105'}]});}
  catch(e){
    if(e.code!==4902)throw e;
    await provider.request({method:'wallet_addEthereumChain',params:[{chainId:'0x2105',chainName:'Base',nativeCurrency:{name:'Ether',symbol:'ETH',decimals:18},rpcUrls:['https://mainnet.base.org'],blockExplorerUrls:['https://basescan.org']}]});
  }
}
async function use(p){
  provider=p;
  const [a]=await p.request({method:'eth_requestAccounts'});
  await toBase();setAccount(a);
  p.on?.('accountsChanged',x=>{if(provider===p)setAccount(x[0]);});
  say('Wallet connected on Base: '+a);
}
async function walletConnect(){
  const {EthereumProvider}=await import('https://cdn.jsdelivr.net/npm/@walletconnect/ethereum-provider@2.17.0/+esm');
  const p=await EthereumProvider.init({projectId:WC_PROJECT_ID,chains:[8453],showQrModal:true});
  await p.connect();await use(p);
}
function connect(){
  if(account){provider.disconnect?.();provider=null;setAccount(null);return say('Wallet disconnected.');}
  const options=[...found.values()].map(d=>[d.info.name,()=>use(d.provider)]);
  if(!options.length&&window.ethereum)options.push(['Browser wallet',()=>use(window.ethereum)]);
  if(WC_PROJECT_ID)options.push(['WalletConnect (QR)',walletConnect]);
  if(!options.length)return say('No wallet found. Install MetaMask, Rabby or Coinbase Wallet, or set WC_PROJECT_ID in chat.js.');
  add('Choose a wallet: ',...options.map(([n,f])=>button(n,()=>f().catch(fail))));
}
walletBtn.onclick=connect;

/* Quadra API */
const fail=e=>say('Error: '+(e?.message||e));
async function http(path,body,headers={}){
  const r=await fetch(Q+path,body?{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(body)}:{headers});
  const text=await r.text();let data;
  try{data=JSON.parse(text.startsWith('event:')||text.startsWith('data:')?text.match(/^data: ?(.*)$/m)[1]:text);}catch{data={text};}
  if(!r.ok)throw new Error(data.detail||data.error?.message||data.error||'HTTP '+r.status);
  return data;
}
const show=d=>say(typeof d==='string'?d:d.text||d.message||d.summary||JSON.stringify(d,null,2));
async function mcp(method,params){
  const d=await http('/api/mcp',{jsonrpc:'2.0',id:Date.now(),method,params},{accept:'application/json, text/event-stream'});
  if(d.error)throw new Error(d.error.message);
  return d.result;
}
function ask(question,action){
  const job={action};pending=job;
  const run=()=>{if(pending!==job||busy)return;pending=null;busy=true;action().catch(fail).finally(()=>busy=false);};
  job.run=run;
  add(question+' ',button('Confirm',run),button('Cancel',()=>{if(pending===job){pending=null;say('Cancelled.');}}));
}

/* транзакции: каждую подтверждает пользователь в чате и в кошельке */
async function send(txs,owner){
  for(const [i,tx] of txs.entries()){
    if(account!==owner)throw new Error('The wallet changed. Run the command again.');
    if(Number(tx.chainId??8453)!==8453)throw new Error('Refused: the transaction is not for Base.');
    await toBase();
    const call={from:owner,to:tx.to,data:tx.data||'0x',value:'0x'+BigInt(tx.value||0).toString(16)};
    await provider.request({method:'eth_estimateGas',params:[call]}); // симуляция
    say(`Sign ${i+1}/${txs.length} in your wallet.`);
    const hash=await provider.request({method:'eth_sendTransaction',params:[call]});
    add('Sent: ',link(hash.slice(0,18)+'…','https://basescan.org/tx/'+hash));
    let receipt=null;
    for(let n=0;n<90&&!receipt;n++){
      await new Promise(r=>setTimeout(r,2000));
      receipt=await provider.request({method:'eth_getTransactionReceipt',params:[hash]});
    }
    if(!receipt)throw new Error('Not confirmed yet. Check BaseScan before trying again.');
    if(receipt.status!=='0x1')throw new Error('Transaction failed on-chain.');
    say('Confirmed.');
  }
}

const HELP=`price QUADRA
check QUADRA   (token verdict)
pairs
balance NVDAc *
my coins *
collect 0xToken *
swap 0.01 ETH to QUADRA *
buy $20 NVDAc + TSLAc + AAPLc *
send $5 of ETH to jesse.base.eth *
launch Blue Cat $BCAT with QUADRA 1% *
free launch Blue Cat $BCAT with ETH 1% fee to 0xWallet|treasury
add project {"coin":"0x…","name":"…","about":"…","description":"…","image":"https://…"}
tools   (more Quadra tools)
tool <name> {"param":"value"}
* needs a connected wallet`;

async function run(q){
  let m;
  if(/^help$/i.test(q))return say(HELP);
  if(/^(hi|hello|hey|привет)\b/i.test(q))return say("Hi, I'm Agent Q. How can I help you?");
  if(/password/i.test(q))return say('I don’t share passwords. Take a closer look at the TV.');
  if(/^connect( wallet)?$/i.test(q))return account?say('Already connected: '+account):connect();
  if(/^tools$/i.test(q)){const {tools}=await mcp('tools/list',{});return say(tools.map(t=>`${t.name} (${Object.keys(t.inputSchema?.properties||{}).join(', ')}): ${t.description?.split('. ')[0]}`).join('\n\n'));}
  if((m=q.match(/^tool\s+(\S+)\s*(\{.*\})?$/i))){
    const args=JSON.parse(m[2]||'{}');
    const go=async()=>{const r=await mcp('tools/call',{name:m[1],arguments:args});show(r.content?.map(c=>c.text).filter(Boolean).join('\n')||r);};
    return /bot|launch|project/.test(m[1])?ask('This tool can change something. Run it?',go):go();
  }
  if((m=q.match(/^free launch\s+(.+?)\s+fee to\s+(0x[0-9a-fA-F]{40}|treasury)$/i)))
    return ask(`Launch "${m[1]}", creator fee to ${m[2]}? A launch cannot be undone.`,async()=>show(await http('/api/launch',{command:'launch '+m[1].replace(/^launch /i,''),feeWallet:m[2]})));
  if((m=q.match(/^add project\s+(\{.*\})$/i))){
    const page=JSON.parse(m[1]);
    return ask('Send this page for review?\n'+JSON.stringify(page,null,2),async()=>show(await http('/api/projects/submit',page)));
  }
  if(!/^(price|check|balance|my coins|collect|swap|buy|send|launch|pairs)\b/i.test(q))return say('I did not understand that. Type "help".');
  if(!account&&/^(balance|my coins|collect|swap|buy|send|launch)\b/i.test(q))return say('Connect your wallet first (button at the top).');
  const owner=account;
  const d=await http('/api/bot',{command:q,...(owner&&{account:owner})});
  const txs=d.transactions||d.data?.transactions;
  if(!txs?.length)return show(d);
  if(d.text||d.message||d.summary)show(d);
  const list=txs.map((t,i)=>`${i+1}. ${t.description||'transaction'}\n   to ${t.to}\n   value ${Number(BigInt(t.value||0))/1e18} ETH`).join('\n');
  ask(`Review:\n${list}\n`,()=>send(txs,owner));
}

$('say').onsubmit=async e=>{
  e.preventDefault();const q=msg.value.trim();if(!q)return;msg.value='';add('> '+q);
  if(busy)return say('Please wait, I am still working.');
  if(pending&&/^(yes|confirm|да)$/i.test(q))return pending.run();
  pending=null;busy=true;
  try{await run(q);}catch(err){fail(err);}finally{busy=false;}
};

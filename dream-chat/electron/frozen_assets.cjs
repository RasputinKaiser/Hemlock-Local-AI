'use strict';
// The public assets and the two optional private inputs are individually pinned. No discovery, mutation, actor
// route or renderer-facing file capability. Consumers retain their own checks.
const path=require('node:path'),fs=require('node:fs'),crypto=require('node:crypto');
const pins=Object.freeze({
  "electron/Writing-inspector.html": "454f050828db259bd9fb3ba8f4e5aff3b3a72f1a75cea52615a1b2d43836cba1",
  "electron/activation-ledger.json": "6a2b6d9e16d89f2ed873a07de7483fffe199cb4f80b42f98bbd1e24ed1553322",
  "electron/boundary/clipped.json": "0239f52c9840b0c2ab4a526583e8b083f3e4cb5385b2e3921ceb36db1777d9c5",
  "electron/boundary/rows.json": "e9b4882d5943438fc4b1fecb825fe628bbdbfaca5c5d417e9b03306cdce157c9",
  "electron/clinic_evidence.json": "1693ce649430115f3c24e319b7493eda00ce2beab1b754334a5cb83ad48773c2",
  "electron/constraint_cases.json": "11cdd9df9310c442fbcb2f7394e575899e6f92f77d7188392bae036774fd43d0",
  "electron/forecast.json": "fba7b68ab2311fd37ad12479330669c2c434e22552b770196fc91380c84c786c",
  "electron/model_later.json": "74fc301537b43f06babb6631c4fac6f4cd9f10ea12153ff99fe2082576db49cf",
  "electron/model_pilot.json": "e453b4801d4141b972c31d812b9a0eaef215171efd760fbcf3bc5456e4466ac0",
  "electron/model_vocab.json": "64215b5a8c1201a873770bcb7ce6e486e295d0e1ee466e936578a5b4ad7e50cb",
  "electron/passage_ledger.json": "fed7022551512ba1af4c85decf08037afb6dd7ddc562cc33f34bf7ee0adbb28b",
  "electron/research-data.json": "d5891019aad86e03d15542ebe3be71268f12dcaf98b04d1865c4b354a0e7cc8b",
  "electron/selection/boards.json": "9418a192d7ce7dde15a89026923f9cd58fa198cd69fd8f5dc7931abd1bfb3218",
  "electron/selection/history.json": "a06e82010a36869083f613c8f4020f4a6024e4ecbe04fab377051f09230696a6",
  "electron/story/sources.json": "648a14158e6331fd8d4f646c91b305c8983cbb3644ba04896ed73cca725d0725",
  "electron/studio/row-audit.json": "b532670f475de831bc3d360d7913d3e760dd2a205211204439bed40d4c529fc8",
  "electron/studio/v1.json": "a1524784f237947e929a6ffb0cd927ce3ad307e7e53c29ad4d36f493640f47cf",
  "electron/studio/v2.json": "3f87dac5f857de4b1e8333a095c4e5a44ec6683d0e062093a92a595cbda18b45",
  "electron/workshop/drafts.json": "a1dec9628d0b4303f077ff8ff2aac794ecc747aef711bdf51710e6597b42807a",
  "electron/workshop/supplement.json": "dfb27daa9d1c75be47ae37eb916e4b3becf3abb16e1384536e7ef1331deae87c",
  "electron/workshop/workshop.json": "f236212daec5f838dd7337a15b8c2407f9b2a9c6b8135b7fdc1a5bb9392725de",
  "public/hemlock-logo.png": "ff048a38b8cce0b57522c1c2db1d2c06744394ae484101773e1a5e7589c02631",
  "study/excluded_v2.json": "63a3ce65cddebf3eb307aa79dedef5b7fe9a7b51d5dd346ce0fff3aea4899c42",
  "study/matrix.json": "fc40708e4cc3814f2dd65bace43cad53814a310278207780dde860c22a83a0ab",
  "study/observed.json": "fa1a4c68aaa956f6339b2688bb47a35d0bcd763cf0952b58de5ca823ac6f3225",
  "study/observed_v2.json": "661d16096a7572bdc5a84f085aad79dd209c3dfa43aa93ca50dbf20ca98a608d"
});
const root=path.resolve(__dirname,'..');
function file(id){
  if(typeof id!=='string'||!Object.hasOwn(pins,id))throw Error('UNKNOWN_STATIC_ASSET');
  const p=['electron/activation-ledger.json','electron/model_vocab.json'].includes(id)
    ?path.join(root,'../local-model-lab/inputs',path.basename(id)):path.join(root,id);
  const st=fs.lstatSync(p);
  if(!st.isFile()||st.nlink!==1||st.isSymbolicLink()||st.size>2*1024*1024||path.relative(p,fs.realpathSync.native(p))||
    crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')!==pins[id])throw Error('STATIC_ASSET_CHANGED');
  return p;
}
function local(name){if(typeof name!=='string')throw Error('UNKNOWN_STATIC_ASSET');return file('electron/'+name)}
module.exports=Object.freeze({file,local,pins});

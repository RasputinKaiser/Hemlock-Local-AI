"use strict";
// This capability opens a local native window only. There is no run IPC,
// clipboard hook, command parameter, process ID or configurable location.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const {spawn}=require("node:child_process");
const {exact}=require("./desktop_actions.cjs");
const {prepare}=require("./clinic_request.cjs");
const {decode,maxFrame}=require("./intake_review.cjs");
const app=path.resolve(__dirname,"../../operator"),py="C:\\Python314\\python.exe";
const pins=Object.freeze({
 "window.py":"f29bfd07cb98942616fc67bc0b05c25c4f75a7c54fbf7b64d99b9ee22a0c87c5",
 "parcel.py":"448a7cb8a85191d16ce08b87d9e7aa037aab7a32a81124671d20071c635606d4",
 "verify_case.py":"0626d2577012b2795f6db44fc2eda37d588c033899925601d09670e3d1d4628b",
 "workstation.py":"e2a4d5c186dcc6090ad989238b7c16552965f55b5baaa39b209c4c3d900b97fc",
 "contained.py":"431f09afe1b05dec4904c32154dad4b7bfb585b39f6c7650e5719aef22539356",
 "pins.json":"cffe56ee03d1bc3662faa709d98c34b5abcbd24d63ab1216ae6ce90c6762b9e6",
 "numpy-pins.json":"a2c6cdf725cd6e1c8c4c1fb97680f00a8a7b3ee997f8fde48e39db80df5a300f"
});
const need=(ok,msg="Native operator verification failed.")=>{if(!ok)throw Error(msg);};
function verify(file,expected){
 const st=fs.lstatSync(file);
 need(st.isFile()&&st.nlink===1&&!st.isSymbolicLink()&&!path.relative(file,fs.realpathSync.native(file)));
 need(crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex")===expected);
}
function installed(){
 verify(py,"467014615a5255aca450ae88100dd2caf887da87657f00e3c2171ec44a685aec");
 verify("C:\\Python314\\python314.dll","f1722bd369d79fecbc85f3ed2790c30c330b9413fd74332f95b086e60dfacc2a");
 for(const [name,digest] of Object.entries(pins))verify(path.join(app,name),digest);
 return true;
}
function handover(x){
 if(exact(x))return Buffer.alloc(0);
 need(exact(x,"request"),"Supply only the blind request.");
 const d=prepare(x.request);
 need(d.bytes<=65536,"Check the edited draft again.");
 return Buffer.from(d.json,"utf8");
}
const cap=4*Math.ceil(maxFrame/3)+100;
function native(body){
 installed();
 const keys=["SYSTEMROOT","WINDIR","COMSPEC","PROGRAMFILES","PROGRAMFILES(X86)","PROGRAMDATA","SYSTEMDRIVE","OS","PATHEXT",
  "PROCESSOR_ARCHITECTURE","TEMP","TMP","USERPROFILE","LOCALAPPDATA","APPDATA","NUMBER_OF_PROCESSORS","HOMEDRIVE","HOMEPATH",
  "CUDA_VISIBLE_DEVICES","CEDAR_GPU_DEADLINE"];
 const env=Object.fromEntries(keys.filter(k=>typeof process.env[k]==="string").map(k=>[k,process.env[k]]));
 env.PATH="C:\\Windows\\System32;C:\\Windows;C:\\Python314";
 return new Promise((resolve,reject)=>{
   const child=spawn(py,["-I","-B","-S","-u",path.join(app,"window.py")],{cwd:app,windowsHide:true,
        shell:false,stdio:["pipe","pipe","ignore"],env});
   let length=0,broken=false;const chunks=[];
   child.stdout.on("data",b=>{length+=b.length;if(length>cap){broken=true;return;}chunks.push(b);});
   child.stdin.on("error",()=>{broken=true;});child.stdout.on("error",()=>{broken=true;});
   child.on("error",()=>{broken=true;});
   child.once("close",code=>code===0&&!broken?resolve(Buffer.concat(chunks)):reject(Error("Native session unavailable or incomplete.")));
   child.stdin.end(body);
 });
}
function operatorGate({win,dialog,show,qaOperator}){
 let active=false;
 return Object.freeze({
    busy:()=>active,
    async open(input){
      const body=handover(input);
      need(!active,"Finish the existing operator window first.");
      if(show)need(win.isFocused()&&!win.isDestroyed(),"Focus the desktop to open the operator.");
      else need(typeof qaOperator==="function","Operator disabled in offscreen mode.");
      active=true;
      try{
        if(show){
          const q=await dialog.showMessageBox(win,{type:"question",title:"HemlockOS · Local operator",
            message:body.length?"Open the native operator with this private draft?":"Open the Windows experiment operator?",
            detail:body.length?"The draft includes private preservation prompts. The operator checks the prompts again. Only the separate window can confirm a run.":"Choose or paste a request there. Only the native window can verify an intake or approve a trial. Opening it starts no model.",
            defaultId:0,cancelId:0,buttons:["Cancel","Open operator"]});
          if(q.response!==1||win.isDestroyed())return {opened:false,review:null};
        }
        const result=decode(await (show?native(body):qaOperator(body)));
        return {...result,offlineFixture:!show};
      }catch{throw Error("The operator could not return a checked receipt. Reopen the operator and use Verify a result with the original intake line.");}
      finally{active=false;}
    }
 });
}
module.exports=Object.freeze({operatorGate,installed,handover,decode,pins});

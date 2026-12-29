"""Private stdin/stdout service for Hemlock. No listener except our authenticated child.
Requires a Windows CUDA lease for every session. Merely importing this file cannot start it."""
from contextlib import contextmanager
from pathlib import Path
from datetime import datetime, timezone
import ctypes
from ctypes import wintypes as w
import os, sys, time, json, re, hashlib, secrets, socket, subprocess, threading, http.client, queue

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
OUT = HERE.parents[1] / "local-results"
MODELS = json.loads((HERE/"lab_models.json").read_text(encoding="utf8"))
PS = str(Path(os.environ.get("SystemRoot",r"C:\Windows"))/"System32/WindowsPowerShell/v1.0/powershell.exe")
QUIET = getattr(subprocess,"CREATE_NO_WINDOW",0)
LIMIT = 600
SLOP = 180
def now():
    return datetime.now(timezone.utc).isoformat()
def must(value,message):
    if not value: raise RuntimeError(message)

def emit(**msg):
    print(json.dumps(msg,ensure_ascii=True,allow_nan=False),flush=True)

def ps(*args, timeout=18):
    r=subprocess.run([PS,"-NoProfile","-NonInteractive",*args],stdout=subprocess.PIPE,stderr=subprocess.PIPE,
                     stdin=subprocess.DEVNULL,timeout=timeout,creationflags=QUIET)
    must(r.returncode==0,"workstation evidence unavailable")
    return json.loads(r.stdout.decode("utf-8-sig"))

def workstation():
    return ps("-File",str(ROOT/"workstation/Get-CedarWorkstation.ps1"),"-WindowSeconds",str(LIMIT+SLOP),"-Json")

def qualify(r, need=LIMIT+SLOP,*,check_utilization=True):
    must(r["gpuWindow"]["status"]=="clear at check" and r["qwenState"]=="Ready","Cedar scheduler or GPU busy")
    must(r["pause"] is False and r["gpuHealthHold"] is False and r["godotRunning"] is False,"GPU hold, pause or game")
    must(r["secondsUntilQwen"]>=need and r["diskFreeGiB"]>=24 and
         r["gpu"]["usedMiB"]<3000 and (not check_utilization or r["gpu"]["utilizationPct"]<=15),"Insufficient time, memory, disk or GPU availability")
    must(r["gpu"]["totalMiB"]-r["gpu"]["usedMiB"]>=21000,"Not enough free VRAM")
    stamp=datetime.fromisoformat(r["checkedAt"].replace("Z","+00:00")).timestamp()
    must(-2<=time.time()-stamp<15,"Stale reservation evidence")

def admit(needed,samples):
    # The compositor sometimes straddles the extra utilization threshold on this desktop.
    # Retry only a utilization-only admission miss, before any process or request is started.
    for attempt in range(5):
        s=workstation()
        samples.append(dict(at=s["checkedAt"],gpu=s["gpu"],disk=s["diskFreeGiB"],runway=s["secondsUntilQwen"]))
        try: qualify(s,needed); return s
        except RuntimeError:
            if not (15<s["gpu"]["utilizationPct"]<=25 and attempt<4):raise
            qualify(s,needed,check_utilization=False)
            no_contender()
            time.sleep(.8)
    raise RuntimeError("No quiet GPU window")

def no_contender():
    # Only the count leaves PowerShell. Process arguments and user content stay private.
    n=ps("-Command",r"""
    $ErrorActionPreference='Stop'
    $busy=@(Get-CimInstance Win32_Process | Where-Object {
      $_.Name -match '^(Godot|llama-server|ollama_llama_server)' -or
      ($_.Name -match '^python' -and $_.CommandLine -match 'collect_real_branch_matched|fit_native_|fit_branch|cedar_[A-Za-z0-9_.-]*[.]py|cedar[A-Za-z0-9_.-]*train[A-Za-z0-9_.-]*[.]py|train[A-Za-z0-9_.-]*cedar[A-Za-z0-9_.-]*[.]py|record_native|native_[A-Za-z0-9_.-]*live|run_local_qwen|volume_large')
    })
    Write-Output $busy.Count
    """)
    must(n==0,"Another local job is active or waiting")

def hardware_events(start):
    milliseconds=max(1000,int((time.time()-start)*1000)+1000)
    return ps("-Command",r"""
    $ErrorActionPreference='Stop'
    $query=[System.Diagnostics.Eventing.Reader.EventLogQuery]::new('System',[System.Diagnostics.Eventing.Reader.PathType]::LogName,"*[System[TimeCreated[timediff(@SystemTime)<=%d]]]")
    $r=[System.Diagnostics.Eventing.Reader.EventLogReader]::new($query)
    $a=@()
    try {while($e=$r.ReadEvent()){
      if($e.ProviderName -match 'nvlddmkm|Display|WHEA|BugCheck|Kernel-Power'){
        $a+=[ordered]@{source=$e.ProviderName;id=$e.Id;level=$e.Level;utc=$e.TimeCreated.ToUniversalTime().ToString('o')}
      };$e.Dispose()
    }} finally {$r.Dispose()}
    [ordered]@{events=$a;diskFreeGiB=[math]::Round((Get-PSDrive C).Free/1GB,3)}|ConvertTo-Json -Depth 5 -Compress
    """%milliseconds)

@contextmanager
def exclusive():
    must(os.name=="nt" and ctypes.sizeof(ctypes.c_void_p)==8,"Windows x64 required")
    k=ctypes.WinDLL("kernel32",use_last_error=True)
    k.CreateMutexW.restype=w.HANDLE
    k.CreateMutexW.argtypes=[w.LPVOID,w.BOOL,w.LPCWSTR]
    k.WaitForSingleObject.argtypes=[w.HANDLE,w.DWORD];k.WaitForSingleObject.restype=w.DWORD
    k.ReleaseMutex.argtypes=[w.HANDLE];k.CloseHandle.argtypes=[w.HANDLE]
    h=k.CreateMutexW(None,False,r"Local\CedarNativeE2E")
    must(h,"GPU mutex unavailable")
    result=k.WaitForSingleObject(h,0)
    try:
        must(result==0,"Existing Cedar GPU owner or abandoned lock")
        yield
    finally:
        if result in (0,128): k.ReleaseMutex(h)
        k.CloseHandle(h)

@contextmanager
def child_job():
    # JOBOBJECT_EXTENDED_LIMIT_INFORMATION, x64. Kill only our child on any supervisor exit.
    k=ctypes.WinDLL("kernel32",use_last_error=True)
    k.CreateJobObjectW.restype=w.HANDLE
    k.SetInformationJobObject.argtypes=[w.HANDLE,ctypes.c_int,w.LPVOID,w.DWORD]
    k.AssignProcessToJobObject.argtypes=[w.HANDLE,w.HANDLE]
    k.CloseHandle.argtypes=[w.HANDLE]
    job=k.CreateJobObjectW(None,None)
    must(job,"Cannot create private child job")
    try:
        buf=ctypes.create_string_buffer(144)
        ctypes.c_uint32.from_buffer(buf,16).value=0x2000
        must(k.SetInformationJobObject(job,9,buf,144),"Cannot contain child")
        def attach(child):
            must(k.AssignProcessToJobObject(job,int(child._handle)),"Cannot contain process")
        yield attach
    finally:
        k.CloseHandle(job)

def file_check(p,h,size=None):
    must(p.is_file() and p.resolve()==p and p.stat().st_nlink==1 and
         (size is None or p.stat().st_size==size),"Missing or redirected "+p.name)
    before=p.stat()
    with p.open("rb") as f:
        must(hashlib.file_digest(f,"sha256").hexdigest()==h,"Mismatched "+p.name)
    st=p.stat()
    must((before.st_ino,before.st_mtime_ns,before.st_size)==(st.st_ino,st.st_mtime_ns,st.st_size),"File changed during verification")
    return st.st_ino,st.st_mtime_ns,st.st_size

def model_files(agent):
    m=MODELS[agent];loc=ROOT/"models"/m["folder"]; rt=ROOT/m["runtime"]
    return [(loc/r["file"],r["sha256"],r["size"]) for r in m["files"]]+[(rt/k,h,None) for k,h in m["runtimePins"].items()]

def server_command(agent,port):
    m=MODELS[agent]; loc=ROOT/"models"/m["folder"]; rt=ROOT/m["runtime"]
    model=loc/m["model"] if m["model"] else loc
    return [str(rt/"llama-server.exe"),"-m",str(model),"--alias",m["alias"],
            "--host","127.0.0.1","--port",str(port),"-c","4096","-np","1","-ngl","99",
            "--fit","on","-t","4","--reasoning-budget","0"]+(["--reasoning","off"] if agent=="qwen4" else [])

def request(port,key,path,body=None,timeout=3):
    conn=http.client.HTTPConnection("127.0.0.1",port,timeout=timeout)
    try:
        conn.request("POST" if body else "GET",path,None if body is None else json.dumps(body,allow_nan=False),
                     {"Content-Type":"application/json","Authorization":"Bearer "+key})
        res=conn.getresponse(); data=res.read(1024*1024+1)
        must(len(data)<=1024*1024,"Response too large")
        if res.status==503:return None
        must(res.status==200,"Runtime HTTP "+str(res.status))
        return json.loads(data)
    finally:conn.close()

class Service:
    def __init__(self,attach,until,sink,stop):
        self.attach=attach; self.until=until; self.sink=sink; self.stop=stop
        self.child=None;self.hot=None;self.pins={}
    def check(self):
        must(not self.stop.is_set() and time.monotonic()<self.until,"Lease ended")
        must(not any(p.exists() for p in [ROOT/"pause.flag",ROOT/"gpu-health-hold.json",ROOT/"benchmarks/cedar-native-hands-policy-dec17/pause.flag"]),"Cedar hold")
    def close(self):
        if self.child is not None:
            if self.child.poll() is None:
                try:self.child.kill()
                except OSError:pass
            self.child.wait(timeout=6)
            self.child=None
        self.hot=None
    def load(self,agent):
        self.check()
        if self.hot==agent and self.child and self.child.poll() is None:return 0,0
        self.close();t0=time.monotonic()
        emit(stage="checking",agent=agent)
        for p,h,size in model_files(agent):
            self.check()
            st=p.stat()
            if self.pins.get(p)!=(st.st_ino,st.st_mtime_ns,st.st_size):
                self.pins[p]=file_check(p,h,size)
        no_contender()
        s=admit(round(self.until-time.monotonic())+SLOP,self.sink['admission'])
        self.check()
        checked=round(1000*(time.monotonic()-t0)); t0=time.monotonic()
        emit(stage="loading",agent=agent)
        with socket.socket() as sock:
            sock.bind(("127.0.0.1",0));self.port=sock.getsockname()[1]
        self.key=secrets.token_hex(32)
        args=server_command(agent,self.port)
        env={k:os.environ[k] for k in ("SYSTEMROOT","PATH","TEMP","TMP","WINDIR","COMSPEC","SystemDrive","NUMBER_OF_PROCESSORS","PROCESSOR_ARCHITECTURE","APPDATA","LOCALAPPDATA","USERPROFILE","OS","PATHEXT","CEDAR_GPU_DEADLINE") if k in os.environ}
        env.update(LLAMA_API_KEY=self.key,PYTHONUNBUFFERED="1")
        if agent=="qwen4":
            env["PATH"]=str(ROOT/"benchmarks/qwen-exl3-dec18/toolchain/cuda/bin")+os.pathsep+env["PATH"]
        self.child=subprocess.Popen(args,cwd=Path(args[0]).parent,env=env,stdin=subprocess.DEVNULL,
                                    stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,creationflags=QUIET)
        self.attach(self.child)
        self.sink["loads"].append(dict(agent=agent,pid=self.child.pid,utc=now(),verifyMs=checked,
            before=s["gpu"],args=args[3:],modelRoot=MODELS[agent]["folder"]))
        while time.monotonic()-t0<185:
            self.check()
            must(self.child.poll() is None,"Runtime exited for "+agent)
            try:
                ready=request(self.port,self.key,"/health")
                if ready and ready.get("status")=="ok":break
            except (OSError,http.client.HTTPException):pass
            time.sleep(.25)
        else:raise RuntimeError("Runtime startup timed out")
        actual=request(self.port,self.key,"/v1/models")
        must([m["id"] for m in actual["data"]]==[MODELS[agent]["alias"]],"Wrong runtime identity")
        self.hot=agent
        load_ms=round((time.monotonic()-t0)*1000)
        self.sink["loads"][-1].update(loadMs=load_ms)
        return load_ms,checked

    def infer(self,msg):
        a=msg["agent"]; msgs=msg["messages"]; cap=msg["maxTokens"]
        if msg.get("prepare") is True:
            must(a in MODELS,"Invalid target")
            loadMs,verifyMs=self.load(a)
            return dict(agent=a,pid=self.child.pid,loadMs=loadMs,verifyMs=verifyMs)
        must(a in MODELS and type(cap) is int and 1<=cap<=512,"Bad request")
        must(type(msgs) is list and 0<len(msgs)<=24 and all(type(t) is dict and set(t)=={"role","content"} and
             t["role"] in ["system","assistant","user"] and isinstance(t["content"],str) for t in msgs),"Bad messages")
        ms,verify=self.load(a)
        self.check()
        emit(stage="generating",agent=a)
        body=dict(model=MODELS[a]["alias"],messages=msgs,max_tokens=cap,stream=False,temperature=0,
                  cache_prompt=False,chat_template_kwargs={"enable_thinking":False},seed=73021)
        start=time.monotonic()
        r=request(self.port,self.key,"/v1/chat/completions",body,timeout=min(90,max(.1,self.until-start),max(.1,msg.get('remainingMs',90000)/1000)))
        self.check()
        elapsed=round((time.monotonic()-start)*1000)
        must(r and r["model"]==body["model"] and len(r["choices"])==1 and self.child.poll() is None,"Runtime identity or response mismatch")
        choice=r["choices"][0]; text=choice["message"].get("content"); finish=choice.get("finish_reason")
        must(isinstance(text,str) and not choice["message"].get("tool_calls"),"Unsupported non-text response")
        u=r["usage"]; inp=u["prompt_tokens"]; out=u["completion_tokens"]
        must(type(inp) is int and 0<inp<=4096 and type(out) is int and 0<=out<=cap,"Invalid usage")
        self.sink["calls"]+=1
        return dict(text=text,finish=finish if finish in ("stop","length") else "other",promptTokens=inp,
                    outputTokens=out,elapsedMs=elapsed,loadMs=ms,verifyMs=verify,pid=self.child.pid,agent=a)

def supervise(target):
    samples=[]
    before=admit(LIMIT+SLOP,samples)
    start=time.time();start_mono=time.monotonic();until=start_mono+LIMIT
    deadline=start+LIMIT
    must(os.environ.get('CUDA_VISIBLE_DEVICES','0')=='0','CUDA disabled by caller')
    os.environ["CEDAR_GPU_DEADLINE"]=str(int(deadline))
    os.environ["PYTHONUNBUFFERED"]="1"
    health=dict(startedAt=now(),deadlineUnix=int(deadline),loads=[],calls=0,exitCode=1,initial=before,admission=samples,
                controller=hashlib.sha256(Path(__file__).read_bytes()).hexdigest())
    try:
        no_contender()
        with child_job() as attach:
            stop=threading.Event();q=queue.Queue()
            svc=Service(attach,until,health,stop)
            def receiver():
                try:
                    for line in sys.stdin.buffer:
                        if len(line)>262144:break
                        m=json.loads(line)
                        if m.get("stop") is True:break
                        if q.qsize()>2:break
                        q.put(m)
                finally:
                    stop.set();q.put(None)
            def watch():
                while not stop.wait(1):
                    if time.monotonic()>=until:break
                    try:svc.check()
                    except Exception:break
                if svc.child and svc.child.poll() is None:
                    try:svc.child.kill()
                    except OSError:pass
            threading.Thread(target=receiver,daemon=True).start()
            threading.Thread(target=watch,daemon=True).start()
            emit(stage="leased",deadline=int(deadline))
            try:
                while True:
                    try:msg=q.get(timeout=min(35,max(.01,until-time.monotonic())))
                    except queue.Empty:break
                    if msg is None:break
                    emit(stage="answer",answer=svc.infer(msg))
                health.update(exitCode=0)
            finally:svc.close()
    finally:
        health.update(elapsedSec=round(time.monotonic()-start_mono,3),finishedAt=now())
        try:health.update(hardware_events(start))
        except Exception:health.update(events=None,eventCheck="unavailable",exitCode=1)
        if health.get("events") or health.get("diskFreeGiB",0)<24:health["exitCode"]=1
        with (target/"gpu-health.json").open("x",encoding="utf8") as f:json.dump(health,f,indent=2)
    must(health["exitCode"]==0,"Review GPU health receipt")
    emit(stage="released",calls=health["calls"])

def main():
    must(len(sys.argv)==3 and sys.argv[1]=="--owned-session" and re.fullmatch("[0-9a-f]{32}",sys.argv[2]),"Start via Hemlock")
    target=OUT/sys.argv[2]
    must(target.is_dir() and target.resolve()==target and not (target/"gpu-health.json").exists(),"Invalid receipt folder")
    with exclusive():supervise(target)

if __name__=="__main__":
    try:main()
    except Exception as error:
        emit(stage="blocked",error=str(error) if type(error) is RuntimeError else type(error).__name__)
        sys.exit(2)
